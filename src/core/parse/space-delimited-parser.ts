/**
 * SpaceDelimitedParser — 空格分词解析器
 *
 * 参考 Lute lute/parse/space_delimited_parser.py：
 * - 处理英语、法语、西班牙语、德语等以空格为分隔的语言
 * - 按段落（\n）分割 → 逐段按 wordCharacters 正则提取词 → 词间内容为标点/空格
 * - 句子边界由 splitSentences 字符集决定
 * - 字符替换（characterSubstitutions）在解析前执行
 */

import { ParsedToken, resetCounters } from "@/core/models/parsed-token";
import { AbstractParser } from "@/core/parse/abstract-parser";
import type { Language } from "@/core/models/language";

/**
 * 默认词字符正则范围
 * 简化版：涵盖拉丁字母、重音字母、西里尔字母等常见 Unicode 字母类
 * Lute 原版遍历全部 Unicode 类别生成 10KB 范围字符串，此处采用 Unicode 属性简写
 */
const DEFAULT_WORD_CHARS = "\\p{L}\\p{M}\\p{Sk}";

/** 默认句子分隔符（Unicode ATerm + STerm 常用子集） */
const DEFAULT_SPLIT_SENTENCES = ".!?";

/** 默认缩写词例外列表（不应被视为句子结束） */
const DEFAULT_ABBREVIATIONS = [
    "Mr.", "Mrs.", "Ms.", "Dr.", "Prof.", "Sr.", "Jr.",
    "Inc.", "Ltd.", "Corp.", "Co.",
    "vs.", "etc.", "e.g.", "i.e.", "al.",
    "Jan.", "Feb.", "Mar.", "Apr.", "Aug.", "Sept.", "Oct.", "Nov.", "Dec.",
    "St.", "Ave.", "Blvd.", "Rd.", "Apt.",
].join("|");

export class SpaceDelimitedParser extends AbstractParser {

    name(): string {
        return "Space Delimited";
    }

    getParsedTokens(text: string, language: Language): ParsedToken[] {
        resetCounters();

        // 清理多余空格和零宽空格
        let cleanText = text.replace(/ +/g, " ");
        cleanText = cleanText.replace(/\u200B/g, "");

        return this.parseToTokens(cleanText, language);
    }

    /** 将文本解析为 ParsedToken 数组 */
    private parseToTokens(text: string, lang: Language): ParsedToken[] {
        // 执行字符替换
        text = this.applySubstitutions(text, lang.characterSubstitutions);

        // 统一换行符，替换花括号
        text = text.replace(/\r\n/g, "\n");
        text = text.replace(/\{/g, "[");
        text = text.replace(/\}/g, "]");

        const tokens: ParsedToken[] = [];
        const paras = text.split("\n");

        for (let i = 0; i < paras.length; i++) {
            this.parseParagraph(paras[i], lang, tokens);
            // 段落之间插入段落标记（最后一段不插入）
            if (i < paras.length - 1) {
                tokens.push(new ParsedToken("¶", false, true));
            }
        }

        return tokens;
    }

    /** 解析单个段落，将 token 追加到数组 */
    private parseParagraph(text: string, lang: Language, tokens: ParsedToken[]): void {
        if (!text) return;

        const wordChars = lang.wordCharacters.trim() || DEFAULT_WORD_CHARS;

        // 构造词匹配正则
        // 处理分句例外（如 Mr. Mrs.）
        const splitEx = lang.exceptionsSplitSentences.trim() || DEFAULT_ABBREVIATIONS;
        let pattern: RegExp;
        if (splitEx) {
            // 将 "Mr.|Mrs." 转为 "Mr\.|Mrs\." 的正则交替
            const escapedEx = splitEx.split("|").map(s => s.replace(/\./g, "\\.")).join("|");
            pattern = new RegExp(`(${escapedEx}|[${wordChars}]+)`, "gui");
        } else {
            pattern = new RegExp(`([${wordChars}]+)`, "gui");
        }

        // 找到所有"词" token 及其位置
        const wordTokens: Array<{ text: string; start: number }> = [];
        let match: RegExpExecArray | null;
        while ((match = pattern.exec(text)) !== null) {
            if (match[0] !== "") {
                wordTokens.push({ text: match[0], start: match.index });
            }
        }

        // 句子分隔符集合
        const splitChars = lang.splitSentences.trim() || DEFAULT_SPLIT_SENTENCES;
        const splitSet = new Set(splitChars);

        /** 添加非词 token（标点、空格等） */
        const addNonWords = (s: string): void => {
            if (!s) return;
            // 检查是否包含句子结束标记
            let hasEos = false;
            for (const ch of s) {
                if (splitSet.has(ch)) {
                    hasEos = true;
                    break;
                }
            }
            tokens.push(new ParsedToken(s, false, hasEos));
        };

        // 遍历词 token，将词前的非词部分也加入
        let pos = 0;
        for (const wt of wordTokens) {
            // 词前的非词部分
            if (wt.start > pos) {
                addNonWords(text.substring(pos, wt.start));
            }
            // 词本身
            tokens.push(new ParsedToken(wt.text, true, false));
            pos = wt.start + wt.text.length;
        }

        // 处理最后一个词之后的剩余内容
        if (pos < text.length) {
            addNonWords(text.substring(pos));
        }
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
