/**
 * BackupService — 数据备份与恢复服务
 *
 * 将完整数据库导出为 JSON，支持从 JSON 恢复。
 * 备份文件存储在思源 data/storage/petal/siyuan-language-learner/ 目录。
 */

import { db } from "@/adapters/repositories/database";
import { putFile, getFile, removeFile } from "@/adapters/kernel-gateway";
import type { Term } from "@/core/models/term";
import type { Language } from "@/core/models/language";
import type { Book } from "@/core/models/book";
import type { Page } from "@/core/models/page";

/** 备份数据结构 */
export interface BackupData {
    /** 备份格式版本 */
    version: 1;
    /** 备份时间戳 */
    timestamp: number;
    /** 插件版本 */
    pluginVersion: string;
    /** 数据 */
    data: {
        languages: Language[];
        terms: Term[];
        books: Book[];
        pages: Page[];
    };
}

/** 备份文件信息 */
export interface BackupInfo {
    /** 文件名 */
    filename: string;
    /** 备份时间 */
    timestamp: number;
    /** 文件大小（字节） */
    size: number;
}

const BACKUP_DIR = "/data/storage/petal/siyuan-language-learner/backups";
const PLUGIN_VERSION = "0.1.0";

export class BackupService {

    /**
     * 导出完整数据库为 JSON 字符串
     */
    async exportBackup(): Promise<string> {
        const [languages, terms, books, pages] = await Promise.all([
            db.languages.toArray(),
            db.terms.toArray(),
            db.books.toArray(),
            db.pages.toArray(),
        ]);

        const backup: BackupData = {
            version: 1,
            timestamp: Date.now(),
            pluginVersion: PLUGIN_VERSION,
            data: { languages, terms, books, pages },
        };

        return JSON.stringify(backup, null, 2);
    }

    /**
     * 从 JSON 字符串恢复数据库
     * 清空现有数据后导入
     */
    async importBackup(json: string): Promise<{
        languages: number;
        terms: number;
        books: number;
        pages: number;
    }> {
        const backup: BackupData = JSON.parse(json);

        /* 验证格式 */
        if (!backup.version || !backup.data) {
            throw new Error("无效的备份文件格式");
        }

        const { languages, terms, books, pages } = backup.data;

        /* 在事务中清空并重新导入 */
        await db.transaction("rw", [db.languages, db.terms, db.books, db.pages], async () => {
            await db.languages.clear();
            await db.terms.clear();
            await db.books.clear();
            await db.pages.clear();

            if (languages?.length) await db.languages.bulkAdd(languages);
            if (terms?.length) await db.terms.bulkAdd(terms);
            if (books?.length) await db.books.bulkAdd(books);
            if (pages?.length) await db.pages.bulkAdd(pages);
        });

        return {
            languages: languages?.length || 0,
            terms: terms?.length || 0,
            books: books?.length || 0,
            pages: pages?.length || 0,
        };
    }

    /**
     * 保存备份到思源 data 目录
     */
    async saveToSiyuan(): Promise<string> {
        const json = await this.exportBackup();
        const filename = `backup-${this.formatDate(Date.now())}.json`;
        const path = `${BACKUP_DIR}/${filename}`;

        const blob = new Blob([json], { type: "application/json" });
        await putFile(path, false, blob);

        return filename;
    }

    /**
     * 触发浏览器下载备份文件
     */
    async downloadBackup(): Promise<void> {
        const json = await this.exportBackup();
        const filename = `ll-backup-${this.formatDate(Date.now())}.json`;

        const blob = new Blob([json], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
    }

    /**
     * 从文件内容恢复
     */
    async restoreFromFile(file: File): Promise<{
        languages: number;
        terms: number;
        books: number;
        pages: number;
    }> {
        const text = await file.text();
        return this.importBackup(text);
    }

    /** 格式化日期为文件名安全字符串 */
    private formatDate(timestamp: number): string {
        const d = new Date(timestamp);
        return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}-${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}${String(d.getSeconds()).padStart(2, "0")}`;
    }
}

/** 全局单例 */
export const backupService = new BackupService();
