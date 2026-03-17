/**
 * BookRepository — 书籍与页面存储
 *
 * 使用共享 Dexie 数据库实例管理书籍和页面数据。
 * 支持书籍 CRUD、分页管理、阅读进度追踪。
 */

import { db } from "@/adapters/repositories/database";
import { type Book } from "@/core/models/book";
import { type Page, createPage } from "@/core/models/page";

export class BookRepository {

    // ======================== 书籍操作 ========================

    /** 按 ID 获取书籍 */
    async getBook(id: number): Promise<Book | undefined> {
        return db.books.get(id);
    }

    /** 获取指定语言的所有书籍 */
    async getBooksByLanguage(languageId: number): Promise<Book[]> {
        return db.books
            .where("languageId")
            .equals(languageId)
            .toArray();
    }

    /** 获取未归档的书籍，按最近打开时间排序 */
    async getActiveBooks(languageId?: number): Promise<Book[]> {
        let books: Book[];
        if (languageId != null) {
            books = await db.books
                .where("languageId")
                .equals(languageId)
                .toArray();
        } else {
            books = await db.books.toArray();
        }

        return books
            .filter(b => !b.archived)
            .sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0));
    }

    /** 获取已归档的书籍 */
    async getArchivedBooks(languageId?: number): Promise<Book[]> {
        let books: Book[];
        if (languageId != null) {
            books = await db.books
                .where("languageId")
                .equals(languageId)
                .toArray();
        } else {
            books = await db.books.toArray();
        }

        return books.filter(b => b.archived);
    }

    /** 保存书籍（新增或更新） */
    async saveBook(book: Book): Promise<number> {
        book.updatedAt = Date.now();
        return db.books.put(book);
    }

    /** 删除书籍及其所有页面 */
    async deleteBook(id: number): Promise<void> {
        await db.transaction("rw", db.books, db.pages, async () => {
            await db.pages.where("bookId").equals(id).delete();
            await db.books.delete(id);
        });
    }

    /** 更新最近打开时间 */
    async touchBook(id: number): Promise<void> {
        await db.books.update(id, {
            lastOpenedAt: Date.now(),
            updatedAt: Date.now(),
        });
    }

    /** 切换归档状态 */
    async toggleArchive(id: number): Promise<void> {
        const book = await db.books.get(id);
        if (!book) return;
        await db.books.update(id, {
            archived: !book.archived,
            updatedAt: Date.now(),
        });
    }

    // ======================== 页面操作 ========================

    /** 获取书籍的指定页面 */
    async getPage(bookId: number, pageNumber: number): Promise<Page | undefined> {
        return db.pages
            .where("[bookId+pageNumber]")
            .equals([bookId, pageNumber])
            .first();
    }

    /** 获取书籍的所有页面 */
    async getPages(bookId: number): Promise<Page[]> {
        return db.pages
            .where("bookId")
            .equals(bookId)
            .sortBy("pageNumber");
    }

    /** 保存页面 */
    async savePage(page: Page): Promise<number> {
        return db.pages.put(page);
    }

    /** 标记页面为已读 */
    async markPageRead(bookId: number, pageNumber: number): Promise<void> {
        const page = await this.getPage(bookId, pageNumber);
        if (!page) return;

        page.isRead = true;
        page.readAt = Date.now();
        await db.pages.put(page);
    }

    /**
     * 批量创建页面（文本分页导入时使用）
     * 先清除该书籍的旧页面，再写入新页面
     */
    async replacePages(bookId: number, texts: string[]): Promise<void> {
        const pages = texts.map((text, i) => createPage(bookId, i + 1, text));

        await db.transaction("rw", db.pages, async () => {
            await db.pages.where("bookId").equals(bookId).delete();
            await db.pages.bulkAdd(pages);
        });
    }

    /** 获取书籍的已读页面数 */
    async getReadPageCount(bookId: number): Promise<number> {
        return db.pages
            .where("bookId")
            .equals(bookId)
            .and(p => p.isRead)
            .count();
    }

    /** 获取书籍总页数 */
    async getPageCount(bookId: number): Promise<number> {
        return db.pages
            .where("bookId")
            .equals(bookId)
            .count();
    }
}

/** 全局单例 */
export const bookRepository = new BookRepository();
