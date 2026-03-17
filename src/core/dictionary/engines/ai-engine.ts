/**
 * AiEngine — AI 翻译词典引擎
 *
 * 支持 OpenAI / DeepSeek / 其他兼容 OpenAI API 格式的供应商。
 * 功能：
 * - 流式传输（SSE 解析，逐块回调）
 * - 指数退避重试（仅 5xx / 429，最多 3 次）
 * - 分状态码中文错误提示
 * - 持久化缓存（IndexedDB + LRU 淘汰 + 7 天 TTL）
 */

import type { Language } from "@/core/models/language";
import type {
    DictionaryEngine,
    DictionaryEngineType,
    DictionaryConfig,
    DictionaryResult,
    OnChunkCallback,
} from "../dictionary-engine";
import { aiCacheService } from "@/core/services/ai-cache-service";

/** 默认翻译 prompt */
const DEFAULT_TERM_PROMPT = `你是一个多语言词典助手。请为以下单词提供简洁的翻译和解释。
语言: {language}
单词: {query}

请按以下格式回复：
翻译: <翻译>
词性: <词性>
例句: <一个例句及翻译>`;

const DEFAULT_SENTENCE_PROMPT = `你是一个翻译助手。请将以下{language}句子翻译为中文，并简要解释关键词汇。

句子: {query}`;

/** 供应商默认 API 地址 */
const PROVIDER_BASE_URLS: Record<string, string> = {
    openai: "https://api.openai.com/v1",
    deepseek: "https://api.deepseek.com/v1",
    siliconflow: "https://api.siliconflow.cn/v1",
};

/** 供应商默认模型 */
const PROVIDER_DEFAULT_MODELS: Record<string, string> = {
    openai: "gpt-4o-mini",
    deepseek: "deepseek-chat",
    siliconflow: "Qwen/Qwen2.5-7B-Instruct",
};

/** 最大重试次数 */
const MAX_RETRIES = 3;

/** 可重试的 HTTP 状态码 */
function isRetryable(status: number): boolean {
    return status === 429 || (status >= 500 && status <= 599);
}

/** 根据 HTTP 状态码生成中文错误提示 */
function getErrorMessage(status: number, body: string): string {
    switch (status) {
        case 400: return `请求参数错误：模型名称或 prompt 格式不正确`;
        case 401: return `API 密钥无效或已过期，请检查密钥配置`;
        case 403: return `API 密钥权限不足，无法访问所选模型`;
        case 404: return `API 端点或模型不存在，请检查 URL 和模型名称`;
        case 429: return `请求过于频繁，已触发速率限制，稍后将自动重试`;
        case 500: return `AI 服务内部错误，稍后将自动重试`;
        case 502: return `AI 服务网关错误，稍后将自动重试`;
        case 503: return `AI 服务暂时不可用，稍后将自动重试`;
        default:
            if (status >= 500) return `AI 服务错误 (${status})，稍后将自动重试`;
            return `API 请求失败 (${status}): ${body.slice(0, 200)}`;
    }
}

/** 构建请求参数 */
function buildRequestParams(query: string, language: Language, config: DictionaryConfig) {
    const api = config.apiConfig!;
    const provider = api.provider || "openai";
    const baseUrl = api.baseUrl || PROVIDER_BASE_URLS[provider] || PROVIDER_BASE_URLS.openai;
    const model = api.model || PROVIDER_DEFAULT_MODELS[provider] || "gpt-4o-mini";

    const defaultPrompt = config.type === "sentence"
        ? DEFAULT_SENTENCE_PROMPT
        : DEFAULT_TERM_PROMPT;
    const prompt = (api.prompt || defaultPrompt)
        .replace(/\{language\}/g, language.name)
        .replace(/\{query\}/g, query);

    return { baseUrl, model, prompt, apiKey: api.apiKey };
}

export class AiEngine implements DictionaryEngine {
    readonly name = "AI 翻译词典";
    readonly engineType: DictionaryEngineType = "ai";

    /**
     * 非流式查询（带缓存 + 重试）
     */
    async lookup(
        query: string,
        language: Language,
        config: DictionaryConfig,
    ): Promise<DictionaryResult> {
        if (!config.apiConfig?.apiKey) {
            return { error: "未配置 API 密钥" };
        }

        /* 检查缓存 */
        const cacheKey = `${config.id}:${query}`;
        const cached = await aiCacheService.get(cacheKey);
        if (cached) {
            return cached;
        }

        const { baseUrl, model, prompt, apiKey } = buildRequestParams(query, language, config);

        for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
            try {
                const response = await fetch(`${baseUrl}/chat/completions`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${apiKey}`,
                    },
                    body: JSON.stringify({
                        model,
                        messages: [{ role: "user", content: prompt }],
                        max_tokens: 500,
                        temperature: 0.3,
                    }),
                });

                if (!response.ok) {
                    const errorText = await response.text();
                    /* 可重试错误：指数退避后重试 */
                    if (isRetryable(response.status) && attempt < MAX_RETRIES) {
                        await delay(getBackoffMs(attempt));
                        continue;
                    }
                    return { error: getErrorMessage(response.status, errorText) };
                }

                const data = await response.json();
                const content = data.choices?.[0]?.message?.content || "";

                const result: DictionaryResult = {
                    text: content,
                    translation: extractTranslation(content),
                };

                /* 写入缓存 */
                await aiCacheService.set(cacheKey, result);

                return result;
            } catch (err) {
                /* 网络错误：重试 */
                if (attempt < MAX_RETRIES) {
                    await delay(getBackoffMs(attempt));
                    continue;
                }
                return { error: `网络连接失败: ${(err as Error).message}` };
            }
        }

        return { error: "查询失败：已达最大重试次数" };
    }

    /**
     * 流式查询（带缓存 + SSE 解析 + onChunk 回调 + 重试）
     */
    async lookupStream(
        query: string,
        language: Language,
        config: DictionaryConfig,
        onChunk: OnChunkCallback,
    ): Promise<DictionaryResult> {
        if (!config.apiConfig?.apiKey) {
            return { error: "未配置 API 密钥" };
        }

        /* 检查缓存 */
        const cacheKey = `${config.id}:${query}`;
        const cached = await aiCacheService.get(cacheKey);
        if (cached) {
            /* 缓存命中：直接返回，不触发流式回调 */
            return cached;
        }

        const { baseUrl, model, prompt, apiKey } = buildRequestParams(query, language, config);

        for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
            try {
                const response = await fetch(`${baseUrl}/chat/completions`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${apiKey}`,
                    },
                    body: JSON.stringify({
                        model,
                        messages: [{ role: "user", content: prompt }],
                        max_tokens: 500,
                        temperature: 0.3,
                        stream: true,
                    }),
                });

                if (!response.ok) {
                    const errorText = await response.text();
                    if (isRetryable(response.status) && attempt < MAX_RETRIES) {
                        await delay(getBackoffMs(attempt));
                        continue;
                    }
                    return { error: getErrorMessage(response.status, errorText) };
                }

                /* 解析 SSE 流 */
                const content = await this.parseSSEStream(response, onChunk);

                const result: DictionaryResult = {
                    text: content,
                    translation: extractTranslation(content),
                };

                /* 写入缓存 */
                await aiCacheService.set(cacheKey, result);

                return result;
            } catch (err) {
                if (attempt < MAX_RETRIES) {
                    await delay(getBackoffMs(attempt));
                    continue;
                }
                return { error: `网络连接失败: ${(err as Error).message}` };
            }
        }

        return { error: "查询失败：已达最大重试次数" };
    }

    /** 解析 SSE 流，逐块拼接内容并触发回调 */
    private async parseSSEStream(response: Response, onChunk: OnChunkCallback): Promise<string> {
        const reader = response.body!.getReader();
        const decoder = new TextDecoder();
        let accumulated = "";
        let buffer = "";

        try {
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });

                /* 按行解析 SSE */
                const lines = buffer.split("\n");
                /* 保留最后一个可能不完整的行 */
                buffer = lines.pop() || "";

                for (const line of lines) {
                    const trimmed = line.trim();
                    if (!trimmed || trimmed === "data: [DONE]") continue;
                    if (!trimmed.startsWith("data: ")) continue;

                    try {
                        const json = JSON.parse(trimmed.slice(6));
                        const delta = json.choices?.[0]?.delta?.content;
                        if (delta) {
                            accumulated += delta;
                            onChunk(accumulated);
                        }
                    } catch {
                        /* 跳过无法解析的行 */
                    }
                }
            }
        } finally {
            reader.releaseLock();
        }

        return accumulated;
    }
}

/** 尝试从 AI 回复中提取翻译行 */
function extractTranslation(text: string): string | undefined {
    const match = text.match(/翻译[:：]\s*(.+)/);
    return match ? match[1].trim() : undefined;
}

/** 指数退避延时（1s → 2s → 4s） */
function getBackoffMs(attempt: number): number {
    return Math.min(1000 * Math.pow(2, attempt), 8000);
}

/** 延时工具 */
function delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/** 全局单例 */
export const aiEngine = new AiEngine();
