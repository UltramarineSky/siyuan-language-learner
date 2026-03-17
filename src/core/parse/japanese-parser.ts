/**
 * JapaneseParser — 日语解析器
 *
 * 使用 Intl.Segmenter API 进行词级分词，零外部依赖。
 * Intl.Segmenter 在 Chromium 87+ 内置支持，思源笔记基于 Electron 完全兼容。
 *
 * 特性：
 * - 词级分割（word granularity），自动识别词边界
 * - 振假名（reading）通过 ParsedToken.reading 字段传递，由外部数据补充
 * - 句子边界由 language.splitSentences 字符集判定
 * - 段落由换行符分隔
 */

import { ParsedToken, resetCounters } from "@/core/models/parsed-token";
import { AbstractParser } from "@/core/parse/abstract-parser";
import type { Language } from "@/core/models/language";

/** CJK 统一汉字范围（用于判断字符类型） */
const CJK_REGEX = /[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF]/;
/** 平假名范围 */
const HIRAGANA_REGEX = /[\u3040-\u309F]/;
/** 片假名范围 */
const KATAKANA_REGEX = /[\u30A0-\u30FF\u31F0-\u31FF\uFF65-\uFF9F]/;
/** 日语可学习字符（汉字 + 假名） */
const JP_WORD_REGEX = /[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF\u3040-\u309F\u30A0-\u30FF\u31F0-\u31FF\uFF65-\uFF9F]/;

/** 默认日语句子分隔符 */
const DEFAULT_SPLIT_SENTENCES_JP = "。！？";

export class JapaneseParser extends AbstractParser {

    private segmenter: Intl.Segmenter | null = null;

    name(): string {
        return "Japanese";
    }

    isSupported(): boolean {
        try {
            new Intl.Segmenter("ja", { granularity: "word" });
            return true;
        } catch {
            return false;
        }
    }

    /** 获取或创建分词器实例（懒初始化） */
    private getSegmenter(): Intl.Segmenter {
        if (!this.segmenter) {
            this.segmenter = new Intl.Segmenter("ja", { granularity: "word" });
        }
        return this.segmenter;
    }

    getParsedTokens(text: string, language: Language): ParsedToken[] {
        resetCounters();

        // 清理零宽空格
        text = text.replace(/\u200B/g, "");
        // 统一换行符
        text = text.replace(/\r\n/g, "\n");
        // 替换花括号
        text = text.replace(/\{/g, "[");
        text = text.replace(/\}/g, "]");

        // 执行字符替换
        text = this.applySubstitutions(text, language.characterSubstitutions);

        const tokens: ParsedToken[] = [];
        const paras = text.split("\n");

        for (let i = 0; i < paras.length; i++) {
            this.parseParagraph(paras[i], language, tokens);
            if (i < paras.length - 1) {
                tokens.push(new ParsedToken("¶", false, true));
            }
        }

        return tokens;
    }

    /** 解析单个段落 */
    private parseParagraph(text: string, lang: Language, tokens: ParsedToken[]): void {
        if (!text.trim()) return;

        const segmenter = this.getSegmenter();
        const segments = segmenter.segment(text);
        const splitChars = new Set(lang.splitSentences.trim() || DEFAULT_SPLIT_SENTENCES_JP);

        for (const segment of segments) {
            const word = segment.segment;
            if (!word) continue;

            // Intl.Segmenter 的 isWordLike 标记是否为"词"
            // 对日语：汉字、假名组成的片段为 true，标点空格为 false
            const isWord = segment.isWordLike === true && this.isJapaneseWord(word);

            // 判断是否为句子结束
            let isEos = false;
            for (const ch of word) {
                if (splitChars.has(ch)) {
                    isEos = true;
                    break;
                }
            }

            tokens.push(new ParsedToken(word, isWord, isEos));
        }
    }

    /** 判断分词结果是否为日语可学习词（汉字或假名组成） */
    private isJapaneseWord(word: string): boolean {
        // 至少包含一个日语字符（汉字或假名）
        for (const ch of word) {
            if (JP_WORD_REGEX.test(ch)) return true;
        }
        return false;
    }

    /**
     * 日语小写化：片假名 → 平假名统一
     * 确保「コンピュータ」和「こんぴゅーた」能匹配同一词条
     */
    getLowercase(text: string): string {
        let result = "";
        for (const ch of text) {
            const code = ch.codePointAt(0)!;
            // 片假名 (U+30A1-U+30F6) → 平假名 (U+3041-U+3096)
            if (code >= 0x30A1 && code <= 0x30F6) {
                result += String.fromCodePoint(code - 0x60);
            } else {
                result += ch.toLowerCase();
            }
        }
        return result;
    }

    /** 执行字符替换 */
    private applySubstitutions(text: string, substitutions: string): string {
        if (!substitutions) return text;
        const replacements = substitutions.split("|");
        for (const replacement of replacements) {
            const fromTo = replacement.trim().split("=");
            if (fromTo.length >= 2) {
                const from = fromTo[0].trim();
                const to = fromTo[1].trim();
                if (from) {
                    text = text.split(from).join(to);
                }
            }
        }
        return text;
    }
}
