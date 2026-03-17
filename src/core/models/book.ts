/**
 * Book — 书籍模型
 *
 * 用于管理用户导入的阅读文本，支持自动分页和进度追踪。
 */

/** 分页模式 */
export type SplitMode = "words" | "sentences" | "paragraphs";

/** 书籍接口 */
export interface Book {
    /** IndexedDB 自增主键 */
    id?: number;
    /** 书名 */
    title: string;
    /** 关联语言 ID */
    languageId: number;
    /** 来源链接 */
    sourceUrl?: string;
    /** 思源文档 ID（从文档导入时记录） */
    sourceDocId?: string;
    /** 关联音频文件路径/URL */
    audioUrl?: string;
    /** 标签列表 */
    tags: string[];
    /** 每页字数（默认 250） */
    wordsPerPage: number;
    /** 分页模式 */
    splitMode: SplitMode;
    /** 总页数 */
    totalPages: number;
    /** 当前阅读页码（从 1 开始） */
    currentPage: number;
    /** 创建时间戳 */
    createdAt: number;
    /** 更新时间戳 */
    updatedAt: number;
    /** 最近打开时间 */
    lastOpenedAt?: number;
    /** 是否归档 */
    archived: boolean;
}

/** 默认每页字数 */
export const DEFAULT_WORDS_PER_PAGE = 250;

/** 创建新书籍的工厂函数 */
export function createBook(
    title: string,
    languageId: number,
    totalPages: number = 1,
): Book {
    const now = Date.now();
    return {
        title,
        languageId,
        tags: [],
        wordsPerPage: DEFAULT_WORDS_PER_PAGE,
        splitMode: "words",
        totalPages,
        currentPage: 1,
        createdAt: now,
        updatedAt: now,
        lastOpenedAt: now,
        archived: false,
    };
}
