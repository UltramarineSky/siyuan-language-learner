/**
 * ContextExtractor — 上下文抽取服务
 *
 * 从 TextItem 列表中提取指定词所在的句子或段落上下文。
 * 用于自动采集例句、词典查询上下文等场景。
 */

import { type TextItem } from "@/core/models/text-item";

/**
 * 提取指定 TextItem 所在的句子
 * 通过 sentenceNumber 匹配同一句中的所有 TextItem
 */
export function extractSentence(textItems: TextItem[], index: number): TextItem[] {
    if (index < 0 || index >= textItems.length) return [];

    const target = textItems[index];
    return textItems.filter(ti =>
        ti.sentenceNumber === target.sentenceNumber &&
        ti.paragraphNumber === target.paragraphNumber &&
        ti.text !== "¶"
    );
}

/**
 * 提取指定 TextItem 所在的段落
 * 通过 paragraphNumber 匹配同一段中的所有 TextItem
 */
export function extractParagraph(textItems: TextItem[], index: number): TextItem[] {
    if (index < 0 || index >= textItems.length) return [];

    const target = textItems[index];
    return textItems.filter(ti =>
        ti.paragraphNumber === target.paragraphNumber &&
        ti.text !== "¶"
    );
}

/** 将 TextItem 列表拼接为纯文本（用于显示或保存例句） */
export function textItemsToPlainText(items: TextItem[]): string {
    const parts: string[] = [];
    let lastParagraph: number | null = null;

    for (const item of items) {
        if (item.text === "¶") {
            lastParagraph = null;
            continue;
        }

        if (lastParagraph !== null && item.paragraphNumber !== lastParagraph) {
            const lastPart = parts[parts.length - 1] ?? "";
            if (lastPart.length > 0 && !lastPart.endsWith(" ")) {
                parts.push(" ");
            }
        }

        parts.push(item.displayText);
        lastParagraph = item.paragraphNumber;
    }

    return parts.join("").replace(/\u200B/g, "");
}

/**
 * 获取指定词的上下文文本（句子级）
 * 返回格式化的句子文本，用于作为例句保存
 */
export function getSentenceText(textItems: TextItem[], index: number): string {
    const sentence = extractSentence(textItems, index);
    return textItemsToPlainText(sentence).trim();
}

/**
 * 获取指定词在 TextItem 列表中的索引
 * 通过 spanId 查找
 */
export function findTextItemIndex(textItems: TextItem[], spanId: string): number {
    return textItems.findIndex(ti => ti.spanId === spanId);
}
