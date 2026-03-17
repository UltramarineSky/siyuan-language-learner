/**
 * ChineseParser — 中文分词解析器
 *
 * 使用 Intl.Segmenter API 进行词级分词，零外部依赖。
 * 相比 ClassicalChineseParser（逐字解析），本解析器以"词"为单位分割：
 * - 「我喜欢学习」→ [我, 喜欢, 学习]（而非逐字 [我, 喜, 欢, 学, 习]）
 *
 * 适用于现代中文（普通话），古汉语仍使用 ClassicalChineseParser。
 */

import { ParsedToken, resetCounters } from "@/core/models/parsed-token";
import { AbstractParser } from "@/core/parse/abstract-parser";
import type { Language } from "@/core/models/language";

/** CJK 统一汉字范围 */
const CJK_WORD_REGEX = /[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF]/;

/** 默认中文句子分隔符 */
const DEFAULT_SPLIT_SENTENCES_ZH = "。！？";

export class ChineseParser extends AbstractParser {

    private segmenter: Intl.Segmenter | null = null;

    name(): string {
        return "Chinese";
    }

    isSupported(): boolean {
        try {
            new Intl.Segmenter("zh", { granularity: "word" });
            return true;
        } catch {
            return false;
        }
    }

    /** 获取或创建分词器实例（懒初始化） */
    private getSegmenter(): Intl.Segmenter {
        if (!this.segmenter) {
            this.segmenter = new Intl.Segmenter("zh", { granularity: "word" });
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
        const splitChars = new Set(lang.splitSentences.trim() || DEFAULT_SPLIT_SENTENCES_ZH);

        for (const segment of segments) {
            const word = segment.segment;
            if (!word) continue;

            // 判断是否为可学习的中文词
            const isWord = segment.isWordLike === true && this.isChineseWord(word);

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

    /** 判断分词结果是否包含中文字符 */
    private isChineseWord(word: string): boolean {
        for (const ch of word) {
            if (CJK_WORD_REGEX.test(ch)) return true;
        }
        return false;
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
