/**
 * Page — 页面模型
 *
 * 书籍分页后的单页内容，记录文本和阅读状态。
 */

/** 页面接口 */
export interface Page {
    /** IndexedDB 自增主键 */
    id?: number;
    /** 所属书籍 ID */
    bookId: number;
    /** 页码（从 1 开始） */
    pageNumber: number;
    /** 页面文本内容 */
    text: string;
    /** 是否已读 */
    isRead: boolean;
    /** 阅读完成时间 */
    readAt?: number;
    /** 本页阅读字数统计 */
    wordsRead?: number;
}

/** 创建新页面的工厂函数 */
export function createPage(
    bookId: number,
    pageNumber: number,
    text: string,
): Page {
    return {
        bookId,
        pageNumber,
        text,
        isRead: false,
    };
}
