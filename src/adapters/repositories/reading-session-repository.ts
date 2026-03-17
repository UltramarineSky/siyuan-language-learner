/**
 * ReadingSessionRepository — 阅读会话存储
 *
 * 管理阅读会话记录的 CRUD 和统计查询。
 */

import { db, type ReadingSession } from "@/adapters/repositories/database";

export class ReadingSessionRepository {

    /** 保存阅读会话 */
    async save(session: ReadingSession): Promise<number> {
        return db.readingSessions.put(session);
    }

    /** 获取指定语言的阅读会话 */
    async getByLanguage(languageId: number): Promise<ReadingSession[]> {
        return db.readingSessions
            .where("languageId")
            .equals(languageId)
            .toArray();
    }

    /** 获取指定书籍的阅读会话 */
    async getByBook(bookId: number): Promise<ReadingSession[]> {
        return db.readingSessions
            .where("bookId")
            .equals(bookId)
            .toArray();
    }

    /** 获取指定时间范围内的阅读会话 */
    async getByTimeRange(startTime: number, endTime: number): Promise<ReadingSession[]> {
        return db.readingSessions
            .where("startTime")
            .between(startTime, endTime)
            .toArray();
    }

    /** 获取所有阅读会话 */
    async getAll(): Promise<ReadingSession[]> {
        return db.readingSessions.toArray();
    }
}

/** 全局单例 */
export const readingSessionRepository = new ReadingSessionRepository();
