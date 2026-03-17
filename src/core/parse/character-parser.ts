/**
 * ClassicalChineseParser — 逐字解析器
 *
 * 参考 Lute lute/parse/character_parser.py：
 * - 用于古汉语/文言文等无空格分隔的语言
 * - 去除所有空格，逐字符生成 ParsedToken
 * - 每个字符判断是否为"词字符"（通过 language.wordCharacters 正则匹配）
 */

import { ParsedToken, resetCounters } from "@/core/models/parsed-token";
import { AbstractParser } from "@/core/parse/abstract-parser";
import type { Language } from "@/core/models/language";

/** 默认词字符：CJK 统一汉字 + 扩展区 */
const DEFAULT_CJK_WORD_CHARS = "\\u4E00-\\u9FFF\\u3400-\\u4DBF\\uF900-\\uFAFF";

export class ClassicalChineseParser extends AbstractParser {

    name(): string {
        return "Classical Chinese";
    }

    getParsedTokens(text: string, language: Language): ParsedToken[] {
        resetCounters();

        // 去除所有空格和制表符
        text = text.replace(/[ \t]+/g, "");

        // 执行字符替换
        if (language.characterSubstitutions) {
            const replacements = language.characterSubstitutions.split("|");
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
        }

        // 统一换行符，替换花括号
        text = text.replace(/\r\n/g, "\n");
        text = text.replace(/\{/g, "[");
        text = text.replace(/\}/g, "]");
        // 换行替换为段落标记
        text = text.replace(/\n/g, "¶");
        text = text.trim();

        const tokens: ParsedToken[] = [];

        // 构造词字符正则
        const wordChars = language.wordCharacters.trim() || DEFAULT_CJK_WORD_CHARS;
        const wordPattern = new RegExp(`[${wordChars}]`, "u");

        // 句子分隔符集合
        const splitChars = new Set(language.splitSentences.trim());

        // 逐字符解析
        for (const char of text) {
            const isWordChar = wordPattern.test(char);
            let isEos = splitChars.has(char);

            if (char === "¶") {
                isEos = true;
            }

            tokens.push(new ParsedToken(char, isWordChar, isEos));
        }

        return tokens;
    }
}
