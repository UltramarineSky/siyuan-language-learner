/**
 * BookService — 书籍管理服务
 *
 * 负责书籍的创建、文本分页、思源文档导入、阅读进度管理。
 * 支持三种分页模式：按字数 / 按句子 / 按段落。
 */

import type { Book, SplitMode } from "@/core/models/book";
import { createBook, DEFAULT_WORDS_PER_PAGE } from "@/core/models/book";
import type { Language } from "@/core/models/language";
import { bookRepository } from "@/adapters/repositories/book-repository";
import { languageRepository } from "@/adapters/repositories/language-repository";
import { exportMdContent, getBlockAttrs, setBlockAttrs, sql } from "@/adapters/kernel-gateway";
import { markdownToPlainText } from "@/core/utils/markdown-utils";

/** 文档属性前缀 */
const ATTR_PREFIX = "custom-ll-";
const ATTR_BOOK_ID = `${ATTR_PREFIX}book-id`;
const ATTR_LANGUAGE = `${ATTR_PREFIX}language`;
const ATTR_BOOK_TITLE = `${ATTR_PREFIX}book-title`;

export class BookService {

    // ======================== 书籍创建 ========================

    /**
     * 从纯文本创建书籍
     * 自动分页并保存到 IndexedDB
     */
    async createFromText(
        title: string,
        text: string,
        languageId: number,
        splitMode: SplitMode = "words",
        wordsPerPage: number = DEFAULT_WORDS_PER_PAGE,
    ): Promise<Book> {
        const pages = this.splitText(text, splitMode, wordsPerPage);
        const book = createBook(title, languageId, pages.length);
        book.splitMode = splitMode;
        book.wordsPerPage = wordsPerPage;

        const bookId = await bookRepository.saveBook(book);
        book.id = bookId;

        await bookRepository.replacePages(bookId, pages);
        return book;
    }

    /**
     * 从思源文档创建书籍
     * 导出文档 Markdown，去除标记后分页
     */
    async createFromDocument(
        docId: string,
        languageId: number,
        splitMode: SplitMode = "words",
        wordsPerPage: number = DEFAULT_WORDS_PER_PAGE,
    ): Promise<Book> {
        /* 导出文档内容 */
        const result = await exportMdContent(docId);
        const markdown = (result as any)?.content || "";
        const plainText = markdownToPlainText(markdown);

        if (!plainText.trim()) {
            throw new Error("文档内容为空");
        }

        /* 获取文档标题 */
        const attrs = await getBlockAttrs(docId);
        const title = attrs?.title || attrs?.name || "未命名书籍";

        /* 创建书籍 */
        const pages = this.splitText(plainText, splitMode, wordsPerPage);
        const book = createBook(title, languageId, pages.length);
        book.splitMode = splitMode;
        book.wordsPerPage = wordsPerPage;
        book.sourceDocId = docId;

        const bookId = await bookRepository.saveBook(book);
        book.id = bookId;

        await bookRepository.replacePages(bookId, pages);

        /* 写入文档属性标记 */
        await setBlockAttrs(docId, {
            [ATTR_BOOK_ID]: String(bookId),
            [ATTR_LANGUAGE]: String(languageId),
            [ATTR_BOOK_TITLE]: title,
        });

        return book;
    }

    // ======================== 分页逻辑 ========================

    /**
     * 将文本按指定模式分页
     * 返回每页文本的数组
     */
    splitText(text: string, mode: SplitMode, wordsPerPage: number): string[] {
        switch (mode) {
            case "words":
                return this.splitByWords(text, wordsPerPage);
            case "sentences":
                return this.splitBySentences(text, wordsPerPage);
            case "paragraphs":
                return this.splitByParagraphs(text, wordsPerPage);
            default:
                return this.splitByWords(text, wordsPerPage);
        }
    }

    /** 按字数分页 */
    private splitByWords(text: string, wordsPerPage: number): string[] {
        const words = text.split(/\s+/).filter(Boolean);
        if (words.length === 0) return [text];

        const pages: string[] = [];
        for (let i = 0; i < words.length; i += wordsPerPage) {
            pages.push(words.slice(i, i + wordsPerPage).join(" "));
        }
        return pages;
    }

    /** 按句子分页（每页 N 个句子，N 基于 wordsPerPage / 15 估算） */
    private splitBySentences(text: string, wordsPerPage: number): string[] {
        const sentences = text.split(/(?<=[.!?。！？])\s+/).filter(s => s.trim());
        if (sentences.length === 0) return [text];

        const sentencesPerPage = Math.max(1, Math.round(wordsPerPage / 15));
        const pages: string[] = [];
        for (let i = 0; i < sentences.length; i += sentencesPerPage) {
            pages.push(sentences.slice(i, i + sentencesPerPage).join(" "));
        }
        return pages;
    }

    /** 按段落分页（每页 N 个段落，N 基于 wordsPerPage / 50 估算） */
    private splitByParagraphs(text: string, wordsPerPage: number): string[] {
        const paragraphs = text.split(/\n\s*\n/).filter(p => p.trim());
        if (paragraphs.length === 0) return [text];

        const parasPerPage = Math.max(1, Math.round(wordsPerPage / 50));
        const pages: string[] = [];
        for (let i = 0; i < paragraphs.length; i += parasPerPage) {
            pages.push(paragraphs.slice(i, i + parasPerPage).join("\n\n"));
        }
        return pages;
    }

    // ======================== 阅读进度 ========================

    /** 更新当前阅读页码 */
    async updateCurrentPage(bookId: number, pageNumber: number): Promise<void> {
        const book = await bookRepository.getBook(bookId);
        if (!book) return;
        book.currentPage = pageNumber;
        await bookRepository.saveBook(book);
        await bookRepository.touchBook(bookId);
    }

    /** 标记当前页为已读并翻到下一页 */
    async markReadAndNext(bookId: number, currentPage: number): Promise<number> {
        await bookRepository.markPageRead(bookId, currentPage);

        const book = await bookRepository.getBook(bookId);
        if (!book) return currentPage;

        const nextPage = Math.min(currentPage + 1, book.totalPages);
        await this.updateCurrentPage(bookId, nextPage);
        return nextPage;
    }

    /** 获取书籍阅读进度信息 */
    async getProgress(bookId: number): Promise<{
        currentPage: number;
        totalPages: number;
        readPages: number;
        percent: number;
    }> {
        const book = await bookRepository.getBook(bookId);
        if (!book) return { currentPage: 1, totalPages: 1, readPages: 0, percent: 0 };

        const readPages = await bookRepository.getReadPageCount(bookId);
        const percent = book.totalPages > 0 ? Math.round((readPages / book.totalPages) * 100) : 0;

        return {
            currentPage: book.currentPage,
            totalPages: book.totalPages,
            readPages,
            percent,
        };
    }

    // ======================== 书籍查询 ========================

    /** 从思源文档属性发现所有书籍标记的文档 */
    async discoverBooksFromDocuments(): Promise<Array<{
        docId: string;
        bookId: number;
        title: string;
        languageId: number;
    }>> {
        try {
            const rows = await sql(
                `SELECT block_id, value FROM attributes WHERE name = '${ATTR_BOOK_ID}'`
            );
            if (!rows || rows.length === 0) return [];

            const results: Array<{
                docId: string;
                bookId: number;
                title: string;
                languageId: number;
            }> = [];

            for (const row of rows) {
                const docId = row.block_id;
                const bookId = parseInt(row.value, 10);
                if (isNaN(bookId)) continue;

                const attrs = await getBlockAttrs(docId);
                results.push({
                    docId,
                    bookId,
                    title: attrs?.[ATTR_BOOK_TITLE] || "未命名",
                    languageId: parseInt(attrs?.[ATTR_LANGUAGE] || "0", 10),
                });
            }

            return results;
        } catch {
            return [];
        }
    }

    /** 重新分页（文档内容更新后调用） */
    async repaginate(bookId: number): Promise<void> {
        const book = await bookRepository.getBook(bookId);
        if (!book?.sourceDocId) return;

        const result = await exportMdContent(book.sourceDocId);
        const markdown = (result as any)?.content || "";
        const plainText = markdownToPlainText(markdown);

        const pages = this.splitText(plainText, book.splitMode, book.wordsPerPage);

        book.totalPages = pages.length;
        book.currentPage = Math.min(book.currentPage, pages.length);
        await bookRepository.saveBook(book);
        await bookRepository.replacePages(bookId, pages);
    }
}

/** 全局单例 */
export const bookService = new BookService();
