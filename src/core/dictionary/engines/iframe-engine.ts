/**
 * IframeEngine — iframe 嵌入词典引擎
 *
 * 将在线词典网站通过 URL 模板嵌入到面板中。
 * URL 模板中的 [LUTE] 占位符会被替换为实际查询词。
 */

import type { Language } from "@/core/models/language";
import type {
    DictionaryEngine,
    DictionaryEngineType,
    DictionaryConfig,
    DictionaryResult,
} from "../dictionary-engine";

export class IframeEngine implements DictionaryEngine {
    readonly name = "iframe 嵌入词典";
    readonly engineType: DictionaryEngineType = "iframe";

    async lookup(
        query: string,
        _language: Language,
        config: DictionaryConfig,
    ): Promise<DictionaryResult> {
        if (!config.urlTemplate) {
            return { error: "未配置 URL 模板" };
        }

        const encoded = encodeURIComponent(query);
        const url = config.urlTemplate
            .replace(/\[LUTE\]/g, encoded)
            .replace(/\{term\}/g, encoded)
            .replace(/\{query\}/g, encoded);

        return { url };
    }
}

/** 全局单例 */
export const iframeEngine = new IframeEngine();
