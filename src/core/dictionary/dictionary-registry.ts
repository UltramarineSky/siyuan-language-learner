/**
 * DictionaryRegistry — 词典注册表
 *
 * 管理所有已注册的词典引擎，按 engineType 分发查询请求。
 */

import type { Language } from "@/core/models/language";
import type {
    DictionaryEngine,
    DictionaryEngineType,
    DictionaryConfig,
    DictionaryResult,
    OnChunkCallback,
} from "./dictionary-engine";

export class DictionaryRegistry {
    private engines = new Map<DictionaryEngineType, DictionaryEngine>();

    /** 注册引擎 */
    register(engine: DictionaryEngine): void {
        this.engines.set(engine.engineType, engine);
    }

    /** 获取引擎 */
    get(type: DictionaryEngineType): DictionaryEngine | undefined {
        return this.engines.get(type);
    }

    /** 查询词典 */
    async lookup(
        query: string,
        language: Language,
        config: DictionaryConfig,
    ): Promise<DictionaryResult> {
        const engine = this.engines.get(config.engineType);
        if (!engine) {
            return { error: `未找到引擎: ${config.engineType}` };
        }
        try {
            return await engine.lookup(query, language, config);
        } catch (err) {
            return { error: `查询失败: ${(err as Error).message}` };
        }
    }

    /** 流式查询词典（引擎不支持流式时回退到普通查询） */
    async lookupStream(
        query: string,
        language: Language,
        config: DictionaryConfig,
        onChunk: OnChunkCallback,
    ): Promise<DictionaryResult> {
        const engine = this.engines.get(config.engineType);
        if (!engine) {
            return { error: `未找到引擎: ${config.engineType}` };
        }
        try {
            if (engine.lookupStream) {
                return await engine.lookupStream(query, language, config, onChunk);
            }
            return await engine.lookup(query, language, config);
        } catch (err) {
            return { error: `查询失败: ${(err as Error).message}` };
        }
    }

    /** 列出已注册的引擎类型 */
    listEngineTypes(): DictionaryEngineType[] {
        return [...this.engines.keys()];
    }
}

/** 全局单例 */
export const dictionaryRegistry = new DictionaryRegistry();
