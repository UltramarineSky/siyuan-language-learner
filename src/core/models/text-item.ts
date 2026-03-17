/**
 * TextItem — 渲染单元
 *
 * 参考 Lute lute/read/render/text_item.py。
 * 每个 TextItem 代表阅读界面中的一个可渲染单元（单词或标点/空格）。
 * 多词短语匹配后，部分 token 会被覆盖，通过 displayCount 控制实际显示的 token 数。
 */

import { type Term, TermStatus } from "@/core/models/term";

/** 零宽空格，用于连接多词 TextItem 的各个 token */
export const ZWS = "\u200B";

export interface TextItem {
    /** 在 tokens 数组中的起始索引 */
    index: number;
    /** 原始文本（多词时用 ZWS 连接） */
    text: string;
    /** 小写文本 */
    textLc: string;
    /** 是否为可学习的词 */
    isWord: boolean;
    /** 原始 token 数量（1=单词, >1=多词短语） */
    tokenCount: number;
    /** 实际显示的 token 数（被覆盖后可能 < tokenCount） */
    displayCount: number;
    /** 句子编号 */
    sentenceNumber: number;
    /** 段落编号 */
    paragraphNumber: number;
    /** 关联的 Term（undefined 表示该位置未被任何 Term 覆盖） */
    term?: Term;
    /** 词条状态 */
    status: TermStatus;
    /** DOM span ID */
    spanId: string;
    /** CSS 类字符串 */
    cssClasses: string;
    /** 实际显示文本（被覆盖时只显示尾部 displayCount 个 token） */
    displayText: string;
    /** 注音/振假名 */
    reading?: string;
}

/** 创建 TextItem */
export function createTextItem(
    index: number,
    text: string,
    textLc: string,
    tokenCount: number,
    sentenceNumber: number,
    term?: Term,
): TextItem {
    const isWord = term !== undefined || false;
    const status = term?.status ?? TermStatus.UNKNOWN;

    return {
        index,
        text,
        textLc,
        isWord,
        tokenCount,
        displayCount: tokenCount,
        sentenceNumber,
        paragraphNumber: 0,
        term,
        status,
        spanId: `ID-${sentenceNumber}-${index}`,
        cssClasses: "",
        displayText: text,
        reading: term?.romanization || undefined,
    };
}

/** 计算 TextItem 的实际显示文本（尾部 displayCount 个 token） */
export function computeDisplayText(item: TextItem): string {
    const toks = item.text.split(ZWS);
    const displayToks = toks.slice(-item.displayCount);
    return displayToks.join(ZWS);
}

/** 计算 TextItem 的 HTML 显示文本（移除 ZWS） */
export function computeHtmlDisplayText(item: TextItem): string {
    return computeDisplayText(item).replace(new RegExp(ZWS, "g"), "");
}

/** 计算 TextItem 的 CSS 类字符串 */
export function computeCssClasses(item: TextItem): string {
    if (!item.isWord) {
        return "textitem";
    }

    const classes = ["textitem", "click", "word"];

    /* 状态类 */
    if (item.term?.id != null) {
        classes.push(`word${item.term.id}`);
        classes.push(`status${item.status}`);
    } else {
        classes.push("status0");
    }

    /* 被覆盖标记 */
    if (item.displayText !== item.text) {
        classes.push("overlapped");
    }

    return classes.join(" ");
}

/** 刷新 TextItem 的计算属性（displayText / cssClasses / spanId） */
export function refreshTextItem(item: TextItem): void {
    item.displayText = computeDisplayText(item);
    item.cssClasses = computeCssClasses(item);
    item.spanId = `ID-${item.sentenceNumber}-${item.index}`;
    item.status = item.term?.status ?? TermStatus.UNKNOWN;
}
