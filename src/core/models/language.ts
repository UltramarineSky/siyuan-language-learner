/**
 * Language — 语言配置接口与预置语言定义
 *
 * 参考 Lute lute/models/language.py：
 * - parserType 指向注册表中的解析器名
 * - wordCharacters 定义"词"字符的正则字符类
 * - splitSentences 定义句子分隔符
 * - exceptionsSplitSentences 定义分句例外（如 "Mr." "Mrs."）
 * - characterSubstitutions 定义字符替换规则
 */

import type { DictionaryConfig } from "@/core/dictionary/dictionary-engine";

export interface Language {
    id?: number;
    /** 语言显示名称 */
    name: string;
    /** 解析器注册名（对应 ParserRegistry 中的 key） */
    parserType: string;
    /** 词字符正则字符类内容（不含方括号），留空使用解析器默认值 */
    wordCharacters: string;
    /** 句子分隔符字符集 */
    splitSentences: string;
    /** 分句例外（如 "Mr.|Mrs.|Dr."，以 | 分隔） */
    exceptionsSplitSentences: string;
    /** 字符替换规则（如 "´='|`='"，以 | 分隔） */
    characterSubstitutions: string;
    /** 是否从右到左书写 */
    rightToLeft: boolean;
    /** 是否显示注音/罗马字 */
    showRomanization: boolean;
    /** 是否显示振假名（日语专用） */
    showFurigana: boolean;
    /** 用户自定义词典配置（持久化到 IndexedDB），为空时使用预置词典 */
    dictionaryConfigs?: DictionaryConfig[];
}

// ======================== 预置语言定义 ========================

/** 默认英语句子分隔符 */
const SPLIT_SENTENCES_LATIN = ".!?";
/** 默认中日韩句子分隔符 */
const SPLIT_SENTENCES_CJK = "。！？";

/** 创建预置语言的工厂函数 */
function defineLanguage(overrides: Partial<Language> & Pick<Language, "name" | "parserType">): Language {
    return {
        wordCharacters: "",
        splitSentences: SPLIT_SENTENCES_LATIN,
        exceptionsSplitSentences: "Mr.|Mrs.|Dr.|etc.",
        characterSubstitutions: "´='|`='",
        rightToLeft: false,
        showRomanization: false,
        showFurigana: false,
        ...overrides,
    };
}

/** 内置预置语言列表（用户可修改） */
export const PRESET_LANGUAGES: Language[] = [
    defineLanguage({
        name: "English",
        parserType: "spacedel",
        splitSentences: SPLIT_SENTENCES_LATIN,
        exceptionsSplitSentences: "Mr.|Mrs.|Ms.|Dr.|Prof.|Sr.|Jr.|etc.",
    }),
    defineLanguage({
        name: "Français",
        parserType: "spacedel",
        splitSentences: SPLIT_SENTENCES_LATIN,
        exceptionsSplitSentences: "M.|Mme.|Mlle.|Dr.|etc.",
        characterSubstitutions: "´='|`='|'='",
    }),
    defineLanguage({
        name: "Deutsch",
        parserType: "spacedel",
        splitSentences: SPLIT_SENTENCES_LATIN,
        exceptionsSplitSentences: "Hr.|Fr.|Dr.|Prof.|etc.",
    }),
    defineLanguage({
        name: "Español",
        parserType: "spacedel",
        splitSentences: ".!?¡¿",
        exceptionsSplitSentences: "Sr.|Sra.|Dr.|Dra.|etc.",
    }),
    defineLanguage({
        name: "日本語",
        parserType: "japanese",
        splitSentences: SPLIT_SENTENCES_CJK,
        exceptionsSplitSentences: "",
        characterSubstitutions: "",
        showFurigana: true,
        showRomanization: false,
    }),
    defineLanguage({
        name: "普通话",
        parserType: "chinese",
        splitSentences: SPLIT_SENTENCES_CJK,
        exceptionsSplitSentences: "",
        characterSubstitutions: "",
        showRomanization: true,
    }),
    defineLanguage({
        name: "古汉语",
        parserType: "classicalchinese",
        splitSentences: SPLIT_SENTENCES_CJK,
        exceptionsSplitSentences: "",
        characterSubstitutions: "",
    }),
];
