/**
 * 预置词典配置 + 引擎注册初始化
 *
 * 按语言分组提供默认的 iframe 词典配置。
 * registerDictionaryEngines() 在插件 onload 时调用。
 */

import type { DictionaryConfig } from "./dictionary-engine";
import type { Language } from "@/core/models/language";
import { dictionaryRegistry } from "./dictionary-registry";
import { iframeEngine } from "./engines/iframe-engine";
import { aiEngine } from "./engines/ai-engine";

/** 注册所有内置词典引擎到注册表 */
export function registerDictionaryEngines(): void {
    dictionaryRegistry.register(iframeEngine);
    dictionaryRegistry.register(aiEngine);
}

/** 通用词典（适用于多种语言） */
const COMMON_DICTS: DictionaryConfig[] = [
    {
        id: "google-translate",
        name: "Google 翻译",
        type: "term",
        engineType: "iframe",
        displayMode: "embedded",
        urlTemplate: "https://translate.google.com/?sl=auto&tl=zh-CN&text=[LUTE]&op=translate",
        sortOrder: 90,
        enabled: true,
    },
];

/** 按语言名称的预置词典映射 */
const LANGUAGE_DICTS: Record<string, DictionaryConfig[]> = {
    English: [
        {
            id: "en-cambridge",
            name: "Cambridge Dictionary",
            type: "term",
            engineType: "iframe",
            displayMode: "embedded",
            urlTemplate: "https://dictionary.cambridge.org/dictionary/english-chinese-simplified/[LUTE]",
            sortOrder: 10,
            enabled: false,
        },
        {
            id: "en-youdao",
            name: "有道词典",
            type: "term",
            engineType: "iframe",
            displayMode: "embedded",
            urlTemplate: "https://dict.youdao.com/result?word=[LUTE]&lang=en",
            sortOrder: 20,
            enabled: true,
        },
    ],
    Français: [
        {
            id: "fr-larousse",
            name: "Larousse",
            type: "term",
            engineType: "iframe",
            displayMode: "embedded",
            urlTemplate: "https://www.larousse.fr/dictionnaires/francais-chinois/[LUTE]",
            sortOrder: 10,
            enabled: true,
        },
    ],
    Deutsch: [
        {
            id: "de-dict-cc",
            name: "dict.cc",
            type: "term",
            engineType: "iframe",
            displayMode: "embedded",
            urlTemplate: "https://www.dict.cc/?s=[LUTE]",
            sortOrder: 10,
            enabled: true,
        },
    ],
    Español: [
        {
            id: "es-wordreference",
            name: "WordReference",
            type: "term",
            engineType: "iframe",
            displayMode: "embedded",
            urlTemplate: "https://www.wordreference.com/es/en/translation.asp?spen=[LUTE]",
            sortOrder: 10,
            enabled: true,
        },
    ],
    "日本語": [
        {
            id: "ja-jisho",
            name: "Jisho",
            type: "term",
            engineType: "iframe",
            displayMode: "embedded",
            urlTemplate: "https://jisho.org/search/[LUTE]",
            sortOrder: 10,
            enabled: true,
        },
    ],
    "普通话": [
        {
            id: "zh-zdic",
            name: "汉典",
            type: "term",
            engineType: "iframe",
            displayMode: "embedded",
            urlTemplate: "https://www.zdic.net/hans/[LUTE]",
            sortOrder: 10,
            enabled: true,
        },
    ],
    "古汉语": [
        {
            id: "gzh-zdic",
            name: "汉典（古汉语）",
            type: "term",
            engineType: "iframe",
            displayMode: "embedded",
            urlTemplate: "https://www.zdic.net/hans/[LUTE]",
            sortOrder: 10,
            enabled: true,
        },
    ],
};

/**
 * 获取指定语言的预置词典配置列表
 * 合并语言专有词典 + 通用词典
 */
export function getPresetDictionaries(languageName: string): DictionaryConfig[] {
    const langDicts = LANGUAGE_DICTS[languageName] || [];
    return [...langDicts, ...COMMON_DICTS];
}

/** 获取所有支持的语言名称 */
export function getSupportedLanguages(): string[] {
    return Object.keys(LANGUAGE_DICTS);
}

/**
 * 获取语言的词典配置（统一入口）
 * 优先使用 Language 记录中持久化的用户配置，无则回退到预置词典
 */
export function getDictionaryConfigs(language: Language): DictionaryConfig[] {
    if (language.dictionaryConfigs && language.dictionaryConfigs.length > 0) {
        return language.dictionaryConfigs;
    }
    return getPresetDictionaries(language.name);
}
