/**
 * DictionaryEngine — 词典引擎接口
 *
 * 定义统一的词典查询协议，支持 iframe 嵌入、AI 翻译等多种引擎。
 */

import type { Language } from "@/core/models/language";

/** 词典查询结果 */
export interface DictionaryResult {
    /** iframe 嵌入的 URL */
    url?: string;
    /** 引擎返回的 HTML 片段 */
    html?: string;
    /** 纯文本结果 */
    text?: string;
    /** 翻译文本 */
    translation?: string;
    /** 发音/注音 */
    pronunciation?: string;
    /** 例句列表 */
    examples?: string[];
    /** 是否正在加载（用于 UI 展示中间状态） */
    loading?: boolean;
    /** 错误信息 */
    error?: string;
}

/** 流式回调：每次收到新内容块时调用 */
export type OnChunkCallback = (accumulated: string) => void;

/** 词典引擎类型 */
export type DictionaryEngineType = "iframe" | "ai";

/** 词典展示模式 */
export type DictionaryDisplayMode = "embedded" | "popup";

/** 词典配置 */
export interface DictionaryConfig {
    /** 配置 ID */
    id: string;
    /** 词典显示名称 */
    name: string;
    /** 词典类型：词级查词 或 句子翻译 */
    type: "term" | "sentence";
    /** 引擎类型 */
    engineType: DictionaryEngineType;
    /** 展示模式 */
    displayMode: DictionaryDisplayMode;
    /** iframe URL 模板（[LUTE] 为查询词占位符） */
    urlTemplate?: string;
    /** AI/API 配置 */
    apiConfig?: {
        provider: string;
        apiKey: string;
        model?: string;
        baseUrl?: string;
        prompt?: string;
    };
    /** 排序权重（越小越靠前） */
    sortOrder: number;
    /** 是否启用 */
    enabled: boolean;
}

/** 词典引擎接口 */
export interface DictionaryEngine {
    /** 引擎名称 */
    readonly name: string;
    /** 引擎类型 */
    readonly engineType: DictionaryEngineType;
    /** 查询词条 */
    lookup(query: string, language: Language, config: DictionaryConfig): Promise<DictionaryResult>;
    /** 流式查询词条（可选，不支持流式的引擎无需实现） */
    lookupStream?(query: string, language: Language, config: DictionaryConfig, onChunk: OnChunkCallback): Promise<DictionaryResult>;
}
