/**
 * LearnerService — 学习服务
 *
 * 核心业务逻辑：扫描文本提取候选词、更新词条状态（含变形词联动和父子联动）。
 */

import { type Term, type TermStatus, createTerm, recordStatusChange } from "@/core/models/term";
import { type Language } from "@/core/models/language";
import { parserRegistry } from "@/core/parse/registry";
import { termRepository } from "@/adapters/repositories/term-repository";
import { protyleHighlighter } from "@/adapters/protyle-highlight";

export class LearnerService {

    /**
     * 扫描文本，提取所有未知词（数据库中尚未存在的词）
     * 用于首次加载文本时批量发现新词
     */
    async scanText(text: string, language: Language): Promise<string[]> {
        const parser = parserRegistry.get(language.parserType);
        if (!parser) return [];

        const tokens = parser.getParsedTokens(text, language);
        const getLowercase = (t: string) => parser.getLowercase(t);

        /* 收集所有独特的词 token */
        const uniqueWords = new Set<string>();
        for (const t of tokens) {
            if (t.isWord) {
                uniqueWords.add(getLowercase(t.token));
            }
        }

        /* 查询数据库中已存在的词 */
        const stored = await termRepository.getStoredTerms(
            language.id!,
            [...uniqueWords],
        );

        /* 返回未知词列表 */
        return [...uniqueWords].filter(w => !stored.has(w));
    }

    /**
     * 更新词条状态（记录变更历史）
     * 含变形词联动：如果词条有 aliases，关联的变形词也会同步更新状态
     * 含父子联动：如果 linkStatus 为 true，父词条状态也会同步更新
     */
    async updateTermStatus(termId: number, status: TermStatus, reason?: string): Promise<void> {
        const term = await termRepository.getTerm(termId);
        if (!term) return;

        /* 记录状态变更到历史 */
        recordStatusChange(term, status, reason);
        await termRepository.saveTerm(term);

        /* 同步高亮缓存 */
        if (term.textLc) {
            protyleHighlighter.updateTermStatus(term.textLc, status);
        }

        /* 父子联动：如果启用了 linkStatus，同步更新父词条 */
        if (term.linkStatus && term.parentIds.length > 0) {
            for (const parentId of term.parentIds) {
                const parent = await termRepository.getTerm(parentId);
                if (parent && parent.status !== status) {
                    recordStatusChange(parent, status, `联动自子词条: ${term.text}`);
                    await termRepository.saveTerm(parent);

                    if (parent.textLc) {
                        protyleHighlighter.updateTermStatus(parent.textLc, status);
                    }
                }
            }
        }
    }

    /** 批量更新词条状态 */
    async bulkUpdateStatus(termIds: number[], status: TermStatus, reason?: string): Promise<void> {
        for (const id of termIds) {
            await this.updateTermStatus(id, status, reason);
        }
    }

    /**
     * 确保词条存在：如果数据库中没有该词，则创建一个新的 status=0 的词条
     * 返回已存在或新创建的词条
     */
    async ensureTerm(
        languageId: number,
        text: string,
        tokenCount: number = 1,
    ): Promise<Term> {
        const textLc = text.toLowerCase();
        const existing = await termRepository.getTermByText(languageId, textLc);
        if (existing) return existing;

        /* 检查变形词 */
        const aliasMatch = await termRepository.getTermByAlias(languageId, textLc);
        if (aliasMatch) return aliasMatch;

        /* 创建新词条 */
        const term = createTerm(languageId, text, tokenCount);
        const id = await termRepository.saveTerm(term);
        term.id = id;
        return term;
    }

    /**
     * 保存词条（更新翻译、注音、标签等内容字段）
     */
    async saveTerm(term: Term): Promise<void> {
        term.updatedAt = Date.now();
        await termRepository.saveTerm(term);
    }

    /** 删除词条 */
    async deleteTerm(termId: number): Promise<void> {
        await termRepository.deleteTerm(termId);
    }

    /**
     * 结束阅读工作流：将文本中所有未标记的词批量设为指定状态
     *
     * @param text - 阅读的文本内容
     * @param language - 语言配置
     * @param defaultStatus - 默认状态（默认为 WELL_KNOWN = 99）
     * @returns 处理的词条数量
     */
    async finishReading(
        text: string,
        language: Language,
        defaultStatus: TermStatus = 99, // WELL_KNOWN
    ): Promise<number> {
        const parser = parserRegistry.get(language.parserType);
        if (!parser) return 0;

        const tokens = parser.getParsedTokens(text, language);
        const getLowercase = (t: string) => parser.getLowercase(t);

        /* 收集所有独特的词 token */
        const uniqueWords = new Set<string>();
        for (const t of tokens) {
            if (t.isWord) {
                uniqueWords.add(getLowercase(t.token));
            }
        }

        if (uniqueWords.size === 0) return 0;

        /* 查询数据库中已存在的词 */
        const stored = await termRepository.getStoredTerms(
            language.id!,
            [...uniqueWords],
        );

        /* 找出未标记的词（数据库中不存在的词） */
        const unmarkedWords = [...uniqueWords].filter(w => !stored.has(w));

        if (unmarkedWords.length === 0) return 0;

        /* 批量创建词条并设置状态 */
        const termsToCreate: Term[] = [];
        for (const wordLc of unmarkedWords) {
            const term = createTerm(language.id!, wordLc, 1);
            recordStatusChange(term, defaultStatus, "结束阅读");
            termsToCreate.push(term);
        }

        /* 批量保存 */
        await termRepository.bulkSaveTerms(termsToCreate);

        for (const term of termsToCreate) {
            if (term.textLc) {
                protyleHighlighter.updateTermStatus(term.textLc, defaultStatus);
            }
        }

        return unmarkedWords.length;
    }
}

/** 全局单例 */
export const learnerService = new LearnerService();
