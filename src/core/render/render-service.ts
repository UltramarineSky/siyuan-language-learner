/**
 * RenderService — 阅读渲染服务
 *
 * 参考 Lute lute/read/render/service.py。
 * 整合解析器、词条存储、多词索引器，提供完整的 text → TextItem 渲染链路。
 */

import { type Language } from "@/core/models/language";
import { type TextItem } from "@/core/models/text-item";
import { type Term } from "@/core/models/term";
import { parserRegistry } from "@/core/parse/registry";
import { termRepository } from "@/adapters/repositories/term-repository";
import { MultiwordTermIndexer } from "@/core/render/multiword-indexer";
import { calculateTextItems } from "@/core/render/calculate-textitems";
import { ZWS } from "@/core/models/text-item";

export class RenderService {

    /**
     * 渲染文本为 TextItem 列表（核心方法）
     *
     * @param text - 原始文本
     * @param language - 语言配置（必须有 id）
     * @returns TextItem 列表
     */
    async getTextItems(text: string, language: Language): Promise<TextItem[]> {
        const parser = parserRegistry.get(language.parserType);
        if (!parser) {
            throw new Error(`未找到解析器: ${language.parserType}`);
        }

        /* Step 1: 解析文本为 token */
        const tokens = parser.getParsedTokens(text, language);
        if (tokens.length === 0) return [];

        /* Step 2: 收集所有词 token 的小写文本 */
        const getLowercase = (t: string) => parser.getLowercase(t);
        const wordTextLcs: string[] = [];
        for (const t of tokens) {
            if (t.isWord) {
                const lc = getLowercase(t.token);
                if (!wordTextLcs.includes(lc)) {
                    wordTextLcs.push(lc);
                }
            }
        }

        /* Step 3: 从数据库批量查询已知词条 */
        const storedTerms = await termRepository.getStoredTerms(
            language.id!,
            wordTextLcs,
        );
        const terms = [...storedTerms.values()];

        /* Step 4: 构建多词索引器 */
        const indexer = await this.buildMultiwordIndexer(language.id!);

        /* Step 5: 计算 TextItem */
        return calculateTextItems(tokens, terms, language.id!, getLowercase, indexer);
    }

    /**
     * 渲染文本为段落/句子/TextItem 三级嵌套结构
     * 返回 TextItem[][][]：段落 → 句子 → TextItem
     */
    async getParagraphs(text: string, language: Language): Promise<TextItem[][][]> {
        const textItems = await this.getTextItems(text, language);
        return groupIntoParagraphs(textItems);
    }

    /**
     * 构建当前语言的多词索引器
     * 从数据库加载所有 tokenCount > 1 的词条
     */
    private async buildMultiwordIndexer(languageId: number): Promise<MultiwordTermIndexer | undefined> {
        const allTerms = await termRepository.getAllByLanguage(languageId);
        const multiwordTerms = allTerms.filter(t => t.tokenCount > 1);

        if (multiwordTerms.length === 0) return undefined;

        const indexer = new MultiwordTermIndexer();
        for (const t of multiwordTerms) {
            indexer.add(t.textLc);
        }
        return indexer;
    }
}

/**
 * 将 TextItem 列表按段落和句子分组
 * 返回三级嵌套数组：段落 → 句子 → TextItem
 */
function groupIntoParagraphs(textItems: TextItem[]): TextItem[][][] {
    const paragraphs: TextItem[][][] = [];
    let currentSentences: TextItem[][] = [];
    let currentSentence: TextItem[] = [];

    for (const ti of textItems) {
        /* ¶ 标记段落分隔 */
        if (ti.text === "¶") {
            if (currentSentence.length > 0) {
                currentSentences.push(currentSentence);
                currentSentence = [];
            }
            if (currentSentences.length > 0) {
                paragraphs.push(currentSentences);
                currentSentences = [];
            }
            continue;
        }

        currentSentence.push(ti);

        /* 检查句子边界（通过 sentenceNumber 变化检测） */
        /* 当下一个 TextItem 的 sentenceNumber 不同时，结束当前句子 */
    }

    /* 处理最后一个句子和段落 */
    if (currentSentence.length > 0) {
        currentSentences.push(currentSentence);
    }
    if (currentSentences.length > 0) {
        paragraphs.push(currentSentences);
    }

    /* 按句子编号重新分组每个段落内的句子 */
    const result: TextItem[][][] = [];
    for (const para of paragraphs) {
        /* 将段落内所有 TextItem 展平后按句子编号分组 */
        const allItems = para.flat();
        const sentenceMap = new Map<number, TextItem[]>();

        for (const ti of allItems) {
            const sn = ti.sentenceNumber;
            if (!sentenceMap.has(sn)) {
                sentenceMap.set(sn, []);
            }
            sentenceMap.get(sn)!.push(ti);
        }

        /* 按句子编号排序 */
        const sortedSentences = [...sentenceMap.entries()]
            .sort((a, b) => a[0] - b[0])
            .map(([, items]) => items);

        result.push(sortedSentences);
    }

    return result;
}

/** 全局单例 */
export const renderService = new RenderService();
