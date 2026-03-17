/**
 * calculate-textitems — TextItem 计算算法
 *
 * 参考 Lute lute/read/render/calculate_textitems.py。
 * 核心算法：将 ParsedToken 列表和 Term 列表转换为可渲染的 TextItem 列表。
 *
 * 算法流程：
 * 1. 为所有 token 创建单词 TextItem
 * 2. 查找多词 Term 匹配（通过 Aho-Corasick 或回退正则）→ 创建多词 TextItem
 * 3. 按 (index ASC, tokenCount DESC) 排序
 * 4. 从后往前写入输出数组 — 较大的多词项覆盖较小的
 * 5. 统计每个 TextItem 的实际显示 token 数（displayCount）
 * 6. 过滤掉完全被覆盖的项（displayCount=0）
 * 7. 设置段落编号
 */

import { type ParsedToken } from "@/core/models/parsed-token";
import {
    type TextItem,
    ZWS,
    createTextItem,
    refreshTextItem,
} from "@/core/models/text-item";
import { type Term, TermStatus, createTerm } from "@/core/models/term";
import { type MultiwordTermIndexer } from "@/core/render/multiword-indexer";

/**
 * 为未被任何 Term 覆盖的词创建 status=0 的临时 Term
 * 确保每个词 token 都有对应的 TextItem
 */
function createMissingTerms(
    tokens: ParsedToken[],
    termMap: Map<string, Term>,
    languageId: number,
    getLowercase: (text: string) => string,
): Term[] {
    /** 收集所有词 token 的小写文本 → 原文映射（取最后一次出现的大小写形式） */
    const lcToOriginal = new Map<string, string>();
    for (const t of tokens) {
        if (t.isWord) {
            const lc = getLowercase(t.token);
            lcToOriginal.set(lc, t.token);
        }
    }

    /** 找出未在 termMap 中的词 */
    const missing: Term[] = [];
    for (const [lc, original] of lcToOriginal) {
        if (!termMap.has(lc)) {
            const term = createTerm(languageId, original, 1);
            term.status = TermStatus.UNKNOWN;
            missing.push(term);
        }
    }

    return missing;
}

/**
 * 核心算法：计算要渲染的 TextItem 列表
 *
 * @param tokens - 解析器产出的 ParsedToken 列表
 * @param terms - 数据库中已存在的 Term 列表
 * @param languageId - 当前语言 ID
 * @param getLowercase - 小写化函数（解析器提供）
 * @param indexer - 可选的多词索引器
 */
export function calculateTextItems(
    tokens: ParsedToken[],
    terms: Term[],
    languageId: number,
    getLowercase: (text: string) => string,
    indexer?: MultiwordTermIndexer,
): TextItem[] {
    /* Step 1：为未知词创建临时 Term */
    const termMap = new Map<string, Term>();
    for (const t of terms) {
        termMap.set(t.textLc, t);
        /* 同时将变形词也映射到该 Term */
        for (const alias of t.aliases) {
            const aliasLc = alias.toLowerCase();
            if (!termMap.has(aliasLc)) {
                termMap.set(aliasLc, t);
            }
        }
    }

    const missingTerms = createMissingTerms(tokens, termMap, languageId, getLowercase);
    for (const t of missingTerms) {
        termMap.set(t.textLc, t);
    }

    /* 预计算 token 的原文和小写列表 */
    const tokensOrig = tokens.map(t => t.token);
    const tokensLc = tokensOrig.map(t => getLowercase(t));

    const textItems: TextItem[] = [];

    /** 辅助函数：创建并添加 TextItem */
    function addTextItem(index: number, count: number): void {
        let textOrig: string;
        let textLc: string;

        if (count > 1) {
            textOrig = tokensOrig.slice(index, index + count).join(ZWS);
            textLc = tokensLc.slice(index, index + count).join(ZWS);
        } else {
            textOrig = tokensOrig[index];
            textLc = tokensLc[index];
        }

        const sentenceNumber = tokens[index].sentenceNumber;
        const term = termMap.get(textLc);

        const ti = createTextItem(index, textOrig, textLc, count, sentenceNumber, term);
        ti.isWord = tokens[index].isWord || term !== undefined;
        /* 将解析器产出的 reading（如振假名）传递到 TextItem */
        if (count === 1 && tokens[index].reading && !ti.reading) {
            ti.reading = tokens[index].reading;
        }
        textItems.push(ti);
    }

    /* Step 2：为每个 token 创建单词 TextItem */
    for (let i = 0; i < tokens.length; i++) {
        addTextItem(i, 1);
    }

    /* Step 3：查找多词匹配 */
    if (indexer && !indexer.isEmpty) {
        /* 使用 Aho-Corasick 索引器（高性能路径） */
        const matches = indexer.searchAll(tokensLc);
        for (const [termTextLc, tokenIndex] of matches) {
            const mwTerm = termMap.get(termTextLc);
            if (mwTerm) {
                addTextItem(tokenIndex, mwTerm.tokenCount);
            }
        }
    } else {
        /* 回退方案：遍历所有多词 Term，用 ZWS 边界匹配 */
        const multiwordTerms = [...termMap.values()].filter(t => t.tokenCount > 1);
        if (multiwordTerms.length > 0) {
            const content = ZWS + tokensLc.join(ZWS) + ZWS;
            const zwsPositions: number[] = [];
            for (let i = 0; i < content.length; i++) {
                if (content[i] === ZWS) {
                    zwsPositions.push(i);
                }
            }

            for (const mwt of multiwordTerms) {
                const searchPattern = ZWS + mwt.textLc + ZWS;
                let pos = 0;
                /* 使用前瞻式搜索，处理重叠匹配 */
                while (pos < content.length) {
                    const found = content.indexOf(searchPattern, pos);
                    if (found === -1) break;
                    const tokenIndex = zwsPositions.indexOf(found);
                    if (tokenIndex >= 0) {
                        addTextItem(tokenIndex, mwt.tokenCount);
                    }
                    pos = found + 1;
                }
            }
        }
    }

    /* Step 4：排序 (index ASC, tokenCount DESC) */
    textItems.sort((a, b) => {
        if (a.index !== b.index) return a.index - b.index;
        return b.tokenCount - a.tokenCount;
    });

    /* Step 5：从后往前写入输出数组 */
    const outputIds = new Array<number>(tokens.length).fill(-1);

    /* 反向遍历：较大的多词项覆盖较小的 */
    for (let i = textItems.length - 1; i >= 0; i--) {
        const ti = textItems[i];
        const end = Math.min(ti.index + ti.tokenCount, tokens.length);
        for (let c = ti.index; c < end; c++) {
            outputIds[c] = i;
        }
    }

    /* Step 6：统计每个 TextItem 的 displayCount */
    const idCounts = new Map<number, number>();
    for (const id of outputIds) {
        idCounts.set(id, (idCounts.get(id) || 0) + 1);
    }

    for (let i = 0; i < textItems.length; i++) {
        textItems[i].displayCount = idCounts.get(i) || 0;
    }

    /* Step 7：过滤掉完全被覆盖的项 */
    const result = textItems.filter(ti => ti.displayCount > 0);

    /* Step 8：设置段落编号并刷新计算属性 */
    let currentParagraph = 0;
    for (const ti of result) {
        ti.paragraphNumber = currentParagraph;
        refreshTextItem(ti);
        if (ti.text === "¶") {
            currentParagraph += 1;
        }
    }

    return result;
}
