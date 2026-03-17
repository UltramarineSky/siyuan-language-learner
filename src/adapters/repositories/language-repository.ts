/**
 * LanguageRepository — 语言配置存储
 *
 * 使用共享 Dexie 数据库实例持久化语言配置。
 * 首次启动时自动写入预置语言。
 */

import { db } from "@/adapters/repositories/database";
import { type Language, PRESET_LANGUAGES } from "@/core/models/language";

export class LanguageRepository {

    /** 获取所有语言配置 */
    async getAll(): Promise<Language[]> {
        return db.languages.toArray();
    }

    /** 按 ID 获取语言 */
    async getById(id: number): Promise<Language | undefined> {
        return db.languages.get(id);
    }

    /** 按名称获取语言 */
    async getByName(name: string): Promise<Language | undefined> {
        return db.languages.where("name").equals(name).first();
    }

    /** 保存语言配置（新增或更新） */
    async save(language: Language): Promise<number> {
        return db.languages.put(language);
    }

    /** 删除语言配置 */
    async delete(id: number): Promise<void> {
        return db.languages.delete(id);
    }

    /** 获取语言总数 */
    async count(): Promise<number> {
        return db.languages.count();
    }

    /**
     * 初始化预置语言
     * 仅在数据库为空时写入，不会覆盖用户修改
     */
    async initPresets(): Promise<void> {
        const count = await this.count();
        if (count > 0) return;

        await db.languages.bulkAdd(PRESET_LANGUAGES);
        console.log(`已初始化 ${PRESET_LANGUAGES.length} 种预置语言`);
    }
}

/** 全局单例 */
export const languageRepository = new LanguageRepository();
