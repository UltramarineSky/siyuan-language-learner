/**
 * 数据库定义 — Dexie IndexedDB 单例
 *
 * 统一管理所有表的 schema，供各 Repository 共享。
 * 版本升级在此集中维护，避免多处定义冲突。
 */

import Dexie, { type Table } from "dexie";
import { type Language } from "@/core/models/language";
import { type Term } from "@/core/models/term";
import { type Book } from "@/core/models/book";
import { type Page } from "@/core/models/page";

/** 阅读会话记录 */
export interface ReadingSession {
    /** 自增主键 */
    id?: number;
    /** 关联语言 ID */
    languageId: number;
    /** 关联书籍 ID */
    bookId: number;
    /** 会话开始时间 */
    startTime: number;
    /** 会话结束时间 */
    endTime: number;
    /** 阅读页数 */
    pagesRead: number;
    /** 新遇到的词条数 */
    newTermsCount: number;
}

/** AI 查询缓存条目 */
export interface AiCacheEntry {
    /** 缓存键（configId:queryWord） */
    key: string;
    /** 结果文本 */
    text: string;
    /** 提取的翻译 */
    translation?: string;
    /** 创建时间戳 */
    createdAt: number;
    /** 最后访问时间戳（LRU 排序用） */
    accessedAt: number;
}

export class LanguageLearnerDB extends Dexie {
    languages!: Table<Language, number>;
    terms!: Table<Term, number>;
    books!: Table<Book, number>;
    pages!: Table<Page, number>;
    readingSessions!: Table<ReadingSession, number>;
    aiCache!: Table<AiCacheEntry, string>;

    constructor() {
        super("siyuan-language-learner");

        this.version(1).stores({
            languages: "++id, name, parserType",
            terms: "++id, languageId, textLc, status, [languageId+textLc], [languageId+status], updatedAt, nextReviewAt",
            books: "++id, languageId, title, lastOpenedAt, archived",
            pages: "++id, bookId, pageNumber, [bookId+pageNumber]",
        });

        /* v2: Language 新增 dictionaryConfigs 字段（非索引，无需改 stores 声明） */
        this.version(2).stores({});

        /* v3: terms 新增 *aliasesLc/*tags 多值索引；新增 readingSessions 表 */
        this.version(3).stores({
            terms: "++id, languageId, textLc, status, [languageId+textLc], [languageId+status], updatedAt, nextReviewAt, *aliasesLc, *tags",
            readingSessions: "++id, languageId, bookId, startTime",
        }).upgrade(tx => {
            /* 迁移：为已有词条补充 aliasesLc 字段 */
            return tx.table("terms").toCollection().modify(term => {
                term.aliasesLc = (term.aliases || []).map((a: string) => a.toLowerCase());
            });
        });

        /* v4: AI 查询缓存表 */
        this.version(4).stores({
            aiCache: "key, accessedAt, createdAt",
        });
    }
}

/** 全局数据库单例 */
export const db = new LanguageLearnerDB();

/**
 * 确保数据库连接就绪，带超时保护
 * 插件启动时调用，防止 IndexedDB 不可用时无提示挂起
 */
export async function ensureReady(timeoutMs: number = 5000): Promise<void> {
    if (db.isOpen()) return;

    const openPromise = db.open();
    const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`数据库连接超时（${timeoutMs}ms）`)), timeoutMs)
    );
    await Promise.race([openPromise, timeoutPromise]);
}
