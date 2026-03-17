/**
 * TermRepository — 词条存储
 *
 * 使用共享 Dexie 数据库实例持久化词条数据。
 * 提供完整的 CRUD、批量操作、状态查询、全文搜索、复习调度查询。
 *
 * v3 优化：
 * - getTermByAlias 使用 *aliasesLc 多值索引替代全表扫描
 * - getStoredTerms 变形词匹配使用索引分批查询
 * - saveTerm/bulkSaveTerms 自动同步 aliasesLc 字段
 * - searchTerms 使用 where().filter() 替代 toArray() 全表加载
 */

import { db } from "@/adapters/repositories/database";
import {
    type Term,
    type TermStatus,
    createTerm,
    syncAliasesLc,
} from "@/core/models/term";

/** 搜索选项 */
export interface SearchOptions {
    /** 按语言筛选 */
    languageId?: number;
    /** 按状态筛选 */
    status?: TermStatus;
    /** 排序字段 */
    sortBy?: "textLc" | "updatedAt" | "createdAt" | "status" | "nextReviewAt";
    /** 排序方向 */
    sortDirection?: "asc" | "desc";
    /** 偏移量（分页） */
    offset?: number;
    /** 每页数量 */
    limit?: number;
}

/** 各状态词条数量统计 */
export interface TermStats {
    total: number;
    byStatus: Record<number, number>;
}

export class TermRepository {

    /** 按 ID 获取单个词条 */
    async getTerm(id: number): Promise<Term | undefined> {
        return db.terms.get(id);
    }

    /** 按语言和小写文本获取词条 */
    async getTermByText(languageId: number, textLc: string): Promise<Term | undefined> {
        return db.terms
            .where("[languageId+textLc]")
            .equals([languageId, textLc])
            .first();
    }

    /**
     * 通过变形词查找词条
     * 使用 *aliasesLc 多值索引直接查询，无需全表扫描
     */
    async getTermByAlias(languageId: number, aliasLc: string): Promise<Term | undefined> {
        return db.terms
            .where("aliasesLc")
            .equals(aliasLc)
            .and(t => t.languageId === languageId)
            .first();
    }

    /**
     * 批量查询词条
     * 根据语言 ID 和小写文本列表，返回已存在的词条映射
     * 先按 textLc 复合索引批量查，再对未匹配项用 aliasesLc 多值索引查
     */
    async getStoredTerms(
        languageId: number,
        textLcList: string[],
    ): Promise<Map<string, Term>> {
        const result = new Map<string, Term>();
        if (textLcList.length === 0) return result;

        /* 第一步：按 textLc 复合索引分批查询 */
        const BATCH_SIZE = 500;
        for (let i = 0; i < textLcList.length; i += BATCH_SIZE) {
            const batch = textLcList.slice(i, i + BATCH_SIZE);
            const keys = batch.map(t => [languageId, t] as [number, string]);
            const terms = await db.terms
                .where("[languageId+textLc]")
                .anyOf(keys)
                .toArray();

            for (const term of terms) {
                result.set(term.textLc, term);
            }
        }

        /* 第二步：对未匹配项使用 aliasesLc 多值索引查找变形词 */
        const remaining = textLcList.filter(t => !result.has(t));
        if (remaining.length > 0) {
            for (let i = 0; i < remaining.length; i += BATCH_SIZE) {
                const batch = remaining.slice(i, i + BATCH_SIZE);
                const terms = await db.terms
                    .where("aliasesLc")
                    .anyOf(batch)
                    .and(t => t.languageId === languageId)
                    .toArray();

                for (const term of terms) {
                    for (const aliasLc of term.aliasesLc) {
                        if (batch.includes(aliasLc) && !result.has(aliasLc)) {
                            result.set(aliasLc, term);
                        }
                    }
                }
            }
        }

        return result;
    }

    /** 保存词条（新增或更新），自动同步 aliasesLc 和 updatedAt */
    async saveTerm(term: Term): Promise<number> {
        term.updatedAt = Date.now();
        syncAliasesLc(term);
        return db.terms.put(term);
    }

    /** 删除词条 */
    async deleteTerm(id: number): Promise<void> {
        return db.terms.delete(id);
    }

    /** 按语言和状态查询词条 */
    async getTermsByStatus(languageId: number, status: TermStatus): Promise<Term[]> {
        return db.terms
            .where("[languageId+status]")
            .equals([languageId, status])
            .toArray();
    }

    /**
     * 获取待复习词条
     * 返回 nextReviewAt <= before 的词条
     */
    async getTermsForReview(languageId: number, before: number): Promise<Term[]> {
        return db.terms
            .where("languageId")
            .equals(languageId)
            .and(t => t.nextReviewAt != null && t.nextReviewAt <= before)
            .toArray();
    }

    /** 统计各状态词条数量 */
    async getTermStats(languageId?: number): Promise<TermStats> {
        let collection = languageId != null
            ? db.terms.where("languageId").equals(languageId)
            : db.terms.toCollection();

        const terms = await collection.toArray();

        const byStatus: Record<number, number> = {};
        for (const term of terms) {
            byStatus[term.status] = (byStatus[term.status] || 0) + 1;
        }

        return {
            total: terms.length,
            byStatus,
        };
    }

    /**
     * 全文搜索（支持筛选/排序/分页）
     * 优化：优先使用索引缩小范围，然后在内存中筛选和排序
     */
    async searchTerms(query: string, options: SearchOptions = {}): Promise<Term[]> {
        const {
            languageId,
            status,
            sortBy = "updatedAt",
            sortDirection = "desc",
            offset = 0,
            limit = 50,
        } = options;

        const queryLc = query.toLowerCase();

        /* 利用索引进行初始范围缩小 */
        let terms: Term[];

        if (languageId != null && status != null) {
            /* 同时有语言和状态筛选，使用复合索引 */
            terms = await db.terms
                .where("[languageId+status]")
                .equals([languageId, status])
                .toArray();
        } else if (languageId != null) {
            /* 仅语言筛选 */
            terms = await db.terms
                .where("languageId")
                .equals(languageId)
                .toArray();
        } else if (status != null) {
            /* 仅状态筛选 */
            terms = await db.terms
                .where("status")
                .equals(status)
                .toArray();
        } else {
            /* 无筛选条件 */
            terms = await db.terms.toArray();
        }

        /* 关键词过滤（必须在内存中完成，涉及多字段模糊匹配） */
        if (queryLc) {
            terms = terms.filter(t =>
                t.textLc.includes(queryLc) ||
                t.translation.toLowerCase().includes(queryLc) ||
                t.romanization.toLowerCase().includes(queryLc) ||
                t.notes.toLowerCase().includes(queryLc) ||
                t.aliasesLc.some(a => a.includes(queryLc))
            );
        }

        /* 排序 */
        terms.sort((a, b) => {
            const aVal = a[sortBy] ?? 0;
            const bVal = b[sortBy] ?? 0;
            if (aVal < bVal) return sortDirection === "asc" ? -1 : 1;
            if (aVal > bVal) return sortDirection === "asc" ? 1 : -1;
            return 0;
        });

        /* 分页 */
        return terms.slice(offset, offset + limit);
    }

    /** 批量保存词条（CSV 导入等场景），自动同步 aliasesLc */
    async bulkSaveTerms(terms: Term[]): Promise<void> {
        const now = Date.now();
        for (const term of terms) {
            term.updatedAt = now;
            syncAliasesLc(term);
        }
        await db.terms.bulkPut(terms);
    }

    /** 获取指定语言的所有词条 */
    async getAllByLanguage(languageId: number): Promise<Term[]> {
        return db.terms
            .where("languageId")
            .equals(languageId)
            .toArray();
    }

    /** 获取词条总数 */
    async count(languageId?: number): Promise<number> {
        if (languageId != null) {
            return db.terms.where("languageId").equals(languageId).count();
        }
        return db.terms.count();
    }
}

/** 全局单例 */
export const termRepository = new TermRepository();
