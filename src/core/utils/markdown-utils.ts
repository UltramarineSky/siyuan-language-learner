/**
 * Markdown 文本处理工具
 *
 * 提供 Markdown → 纯文本转换，去除所有标记语法。
 * 包含思源笔记 IAL（Inline Attribute List）移除。
 */

/**
 * 将 Markdown 文本转换为纯文本
 * 去除标题、加粗、斜体、行内代码、链接、图片、代码块、HTML 标签、
 * 水平线、列表标记、引用标记、思源 IAL 属性，并合并多余空行。
 */
export function markdownToPlainText(md: string): string {
    return md
        /* 去除代码块（优先处理，避免内部内容被其他规则误匹配） */
        .replace(/```[\s\S]*?```/g, "")
        /* 去除图片（优先于链接，避免 ![alt](url) 被链接规则部分匹配） */
        .replace(/!\[.*?\]\(.+?\)/g, "")
        /* 去除标题标记 */
        .replace(/^#{1,6}\s+/gm, "")
        /* 去除加粗/斜体 */
        .replace(/\*\*(.+?)\*\*/g, "$1")
        .replace(/\*(.+?)\*/g, "$1")
        .replace(/__(.+?)__/g, "$1")
        .replace(/_(.+?)_/g, "$1")
        /* 去除行内代码 */
        .replace(/`(.+?)`/g, "$1")
        /* 去除链接（保留文本） */
        .replace(/\[(.+?)\]\(.+?\)/g, "$1")
        /* 去除 HTML 标签 */
        .replace(/<[^>]+>/g, "")
        /* 去除水平线 */
        .replace(/^[-*_]{3,}\s*$/gm, "")
        /* 去除列表标记 */
        .replace(/^[\s]*[-*+]\s+/gm, "")
        .replace(/^[\s]*\d+\.\s+/gm, "")
        /* 去除引用标记 */
        .replace(/^>\s*/gm, "")
        /* 去除思源 IAL 属性（如 {: id="..." updated="..."} ） */
        .replace(/\{:.*?\}\s*$/gm, "")
        /* 合并多余空行 */
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}
