/**
 * AiCacheService — AI 查询缓存服务
 *
 * 使用 IndexedDB 持久化 AI 查询结果，避免重复调用 API。
 * 特性：
 * - 7 天 TTL（过期自动清理）
 * - LRU 淘汰（超出容量限制时删除最久未访问的条目）
 * - 查询时自动更新 accessedAt
 */

import { db, type AiCacheEntry } from "@/adapters/repositories/database";
import type { DictionaryResult } from "@/core/dictionary/dictionary-engine";

/** 缓存 TTL：7 天（毫秒） */
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** 最大缓存条目数 */
const MAX_ENTRIES = 500;

export class AiCacheService {

    /** 查询缓存，命中则更新 accessedAt */
    async get(cacheKey: string): Promise<DictionaryResult | null> {
        const entry = await db.aiCache.get(cacheKey);
        if (!entry) return null;

        /* TTL 过期检查 */
        if (Date.now() - entry.createdAt > CACHE_TTL_MS) {
            await db.aiCache.delete(cacheKey);
            return null;
        }

        /* 更新访问时间（LRU） */
        await db.aiCache.update(cacheKey, { accessedAt: Date.now() });

        return {
            text: entry.text,
            translation: entry.translation,
        };
    }

    /** 写入缓存 */
    async set(cacheKey: string, result: DictionaryResult): Promise<void> {
        if (!result.text) return;

        const now = Date.now();
        const entry: AiCacheEntry = {
            key: cacheKey,
            text: result.text,
            translation: result.translation,
            createdAt: now,
            accessedAt: now,
        };

        await db.aiCache.put(entry);

        /* 异步执行 LRU 淘汰（不阻塞当前操作） */
        this.evictIfNeeded();
    }

    /** LRU 淘汰：超出容量时删除最久未访问的条目 */
    private async evictIfNeeded(): Promise<void> {
        const count = await db.aiCache.count();
        if (count <= MAX_ENTRIES) return;

        /* 按 accessedAt 升序排列，删除最旧的 */
        const toDelete = count - MAX_ENTRIES;
        const oldest = await db.aiCache
            .orderBy("accessedAt")
            .limit(toDelete)
            .primaryKeys();

        if (oldest.length > 0) {
            await db.aiCache.bulkDelete(oldest);
        }
    }

    /** 清理过期条目（可在启动时调用） */
    async cleanExpired(): Promise<number> {
        const cutoff = Date.now() - CACHE_TTL_MS;
        const expired = await db.aiCache
            .where("createdAt")
            .below(cutoff)
            .primaryKeys();

        if (expired.length > 0) {
            await db.aiCache.bulkDelete(expired);
        }
        return expired.length;
    }

    /** 清空所有缓存 */
    async clear(): Promise<void> {
        await db.aiCache.clear();
    }
}

/** 全局单例 */
export const aiCacheService = new AiCacheService();
