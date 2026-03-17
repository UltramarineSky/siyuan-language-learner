/**
 * StatsService — 学习统计服务
 *
 * 计算学习数据统计：
 * - 词汇总览（各状态分布）
 * - 每日学习曲线（过去 N 天的新增/复习数量）
 * - 按语言分布
 * - 复习预测（未来 7 天待复习数量）
 * - 学习连续天数（Streak）
 */

import type { Term } from "@/core/models/term";
import { TermStatus, isLearning } from "@/core/models/term";
import type { Language } from "@/core/models/language";
import { termRepository } from "@/adapters/repositories/term-repository";
import { languageRepository } from "@/adapters/repositories/language-repository";
import { parserRegistry } from "@/core/parse/registry";
import { db } from "@/adapters/repositories/database";

/** 一天的毫秒数 */
const DAY_MS = 24 * 60 * 60 * 1000;

/** 总览统计 */
export interface OverviewStats {
    /** 词条总数 */
    totalTerms: number;
    /** 各状态数量 */
    byStatus: Record<number, number>;
    /** 语言数量 */
    languageCount: number;
    /** 书籍数量 */
    bookCount: number;
    /** 已掌握词条数 */
    wellKnownCount: number;
    /** 学习中词条数（status 1-5） */
    learningCount: number;
}

/** 每日学习数据点 */
export interface DailyPoint {
    /** 日期标签（MM-DD） */
    label: string;
    /** 日期时间戳（零点） */
    date: number;
    /** 新增词条数 */
    newTerms: number;
    /** 复习词条数 */
    reviewed: number;
}

/** 语言分布数据 */
export interface LanguageDistribution {
    /** 语言名称 */
    name: string;
    /** 词条数 */
    count: number;
    /** 学习中数量 */
    learningCount: number;
    /** 已掌握数量 */
    wellKnownCount: number;
}

/** 复习预测数据 */
export interface ReviewForecast {
    /** 日期标签 */
    label: string;
    /** 待复习数量 */
    dueCount: number;
}

/** 文本难度统计 */
export interface TextDifficulty {
    /** 独立词数 */
    uniqueWords: number;
    /** 已知词数（status >= LEARNING_1 或 WELL_KNOWN 或 IGNORED） */
    knownWords: number;
    /** 未知词数（数据库中无记录或 status=UNKNOWN） */
    unknownWords: number;
    /** 学习中词数（status 1-5） */
    learningWords: number;
    /** 已知率（0-100） */
    knownPercent: number;
}

/** 阅读会话统计 */
export interface ReadingSessionStats {
    /** 总阅读时间（毫秒） */
    totalReadingTime: number;
    /** 总会话次数 */
    totalSessions: number;
    /** 总阅读页数 */
    totalPagesRead: number;
    /** 总新词数 */
    totalNewTerms: number;
    /** 平均每次会话时间（毫秒） */
    avgSessionTime: number;
    /** 今日阅读时间（毫秒） */
    todayReadingTime: number;
    /** 本周阅读时间（毫秒） */
    weekReadingTime: number;
}

/** 完整统计数据 */
export interface StatsData {
    overview: OverviewStats;
    dailyCurve: DailyPoint[];
    languageDistribution: LanguageDistribution[];
    reviewForecast: ReviewForecast[];
    streak: number;
    readingSession: ReadingSessionStats;
}

export class StatsService {

    /**
     * 获取完整统计数据
     */
    async getFullStats(days: number = 30): Promise<StatsData> {
        const [overview, dailyCurve, languageDistribution, reviewForecast, streak, readingSession] = await Promise.all([
            this.getOverview(),
            this.getDailyCurve(days),
            this.getLanguageDistribution(),
            this.getReviewForecast(7),
            this.getStreak(),
            this.getReadingSessionStats(),
        ]);

        return { overview, dailyCurve, languageDistribution, reviewForecast, streak, readingSession };
    }

    /**
     * 总览统计：词条总数、各状态分布
     */
    async getOverview(): Promise<OverviewStats> {
        const [allTerms, languages, bookCount] = await Promise.all([
            db.terms.toArray(),
            db.languages.count(),
            db.books.count(),
        ]);

        const byStatus: Record<number, number> = {};
        let wellKnownCount = 0;
        let learningCount = 0;

        for (const term of allTerms) {
            byStatus[term.status] = (byStatus[term.status] || 0) + 1;
            if (term.status === TermStatus.WELL_KNOWN) wellKnownCount++;
            if (term.status >= TermStatus.LEARNING_1 && term.status <= TermStatus.LEARNING_5) learningCount++;
        }

        return {
            totalTerms: allTerms.length,
            byStatus,
            languageCount: languages,
            bookCount,
            wellKnownCount,
            learningCount,
        };
    }

    /**
     * 每日学习曲线
     * 统计过去 N 天每天的新增和复习词条数
     */
    async getDailyCurve(days: number): Promise<DailyPoint[]> {
        const now = Date.now();
        const startDate = this.getDayStart(now - (days - 1) * DAY_MS);
        const allTerms = await db.terms.toArray();

        /* 初始化每日数据 */
        const points: DailyPoint[] = [];
        for (let i = 0; i < days; i++) {
            const dayStart = startDate + i * DAY_MS;
            const d = new Date(dayStart);
            points.push({
                label: `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
                date: dayStart,
                newTerms: 0,
                reviewed: 0,
            });
        }

        /* 遍历词条，统计各日数据 */
        for (const term of allTerms) {
            /* 新增统计（createdAt） */
            if (term.createdAt >= startDate) {
                const dayIdx = Math.floor((term.createdAt - startDate) / DAY_MS);
                if (dayIdx >= 0 && dayIdx < days) {
                    points[dayIdx].newTerms++;
                }
            }
            /* 复习统计（reviewedAt） */
            if (term.reviewedAt && term.reviewedAt >= startDate) {
                const dayIdx = Math.floor((term.reviewedAt - startDate) / DAY_MS);
                if (dayIdx >= 0 && dayIdx < days) {
                    points[dayIdx].reviewed++;
                }
            }
        }

        return points;
    }

    /**
     * 按语言分布统计
     */
    async getLanguageDistribution(): Promise<LanguageDistribution[]> {
        const languages = await languageRepository.getAll();
        const result: LanguageDistribution[] = [];

        for (const lang of languages) {
            const terms = await termRepository.getAllByLanguage(lang.id!);
            let learningCount = 0;
            let wellKnownCount = 0;

            for (const t of terms) {
                if (t.status >= TermStatus.LEARNING_1 && t.status <= TermStatus.LEARNING_5) learningCount++;
                if (t.status === TermStatus.WELL_KNOWN) wellKnownCount++;
            }

            result.push({
                name: lang.name,
                count: terms.length,
                learningCount,
                wellKnownCount,
            });
        }

        /* 按词条数降序 */
        result.sort((a, b) => b.count - a.count);
        return result;
    }

    /**
     * 复习预测：未来 N 天每天待复习数量
     */
    async getReviewForecast(days: number): Promise<ReviewForecast[]> {
        const now = Date.now();
        const allTerms = await db.terms.toArray();
        const result: ReviewForecast[] = [];

        for (let i = 0; i < days; i++) {
            const dayEnd = this.getDayStart(now) + (i + 1) * DAY_MS;
            const d = new Date(this.getDayStart(now) + i * DAY_MS);
            const label = i === 0 ? "今天" :
                i === 1 ? "明天" :
                `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

            let dueCount = 0;
            for (const term of allTerms) {
                if (term.nextReviewAt && term.nextReviewAt <= dayEnd) {
                    /* 只统计尚未过期到更早日期的词条（避免重复计数） */
                    const dayStart = this.getDayStart(now) + i * DAY_MS;
                    if (i === 0) {
                        /* 今天：包含所有到期的 */
                        if (term.nextReviewAt <= dayEnd) dueCount++;
                    } else {
                        /* 后续天：只计算当天到期的 */
                        if (term.nextReviewAt > dayStart && term.nextReviewAt <= dayEnd) dueCount++;
                    }
                }
            }

            result.push({ label, dueCount });
        }

        return result;
    }

    /**
     * 学习连续天数（Streak）
     * 从今天往回数，连续每天有复习/新增活动的天数
     */
    async getStreak(): Promise<number> {
        const now = Date.now();
        const todayStart = this.getDayStart(now);
        const allTerms = await db.terms.toArray();

        /* 收集有学习活动的日期集合 */
        const activeDays = new Set<number>();
        for (const term of allTerms) {
            if (term.reviewedAt) {
                activeDays.add(this.getDayStart(term.reviewedAt));
            }
            if (term.createdAt && term.status !== TermStatus.UNKNOWN) {
                activeDays.add(this.getDayStart(term.createdAt));
            }
        }

        /* 从今天往回数连续天数 */
        let streak = 0;
        let checkDay = todayStart;

        while (activeDays.has(checkDay)) {
            streak++;
            checkDay -= DAY_MS;
        }

        return streak;
    }

    /**
     * 文本难度统计
     * 解析文本中的独立词汇，与数据库中词条比对计算已知率
     */
    async getTextDifficulty(text: string, language: Language): Promise<TextDifficulty> {
        const parser = parserRegistry.get(language.parserType);
        if (!parser) {
            return { uniqueWords: 0, knownWords: 0, unknownWords: 0, learningWords: 0, knownPercent: 0 };
        }

        /* 提取独立词汇（小写去重） */
        const tokens = parser.getParsedTokens(text, language);
        const uniqueWordsSet = new Set<string>();
        for (const t of tokens) {
            if (t.isWord) {
                uniqueWordsSet.add(parser.getLowercase(t.token));
            }
        }

        const uniqueWordsList = [...uniqueWordsSet];
        if (uniqueWordsList.length === 0) {
            return { uniqueWords: 0, knownWords: 0, unknownWords: 0, learningWords: 0, knownPercent: 0 };
        }

        /* 批量查询已有词条 */
        const stored = await termRepository.getStoredTerms(language.id!, uniqueWordsList);

        let knownWords = 0;
        let learningWords = 0;
        let unknownWords = 0;

        for (const word of uniqueWordsList) {
            const term = stored.get(word);
            if (!term || term.status === TermStatus.UNKNOWN) {
                unknownWords++;
            } else if (isLearning(term.status)) {
                learningWords++;
                knownWords++;
            } else {
                /* WELL_KNOWN 或 IGNORED */
                knownWords++;
            }
        }

        const knownPercent = uniqueWordsList.length > 0
            ? Math.round((knownWords / uniqueWordsList.length) * 100)
            : 0;

        return {
            uniqueWords: uniqueWordsList.length,
            knownWords,
            unknownWords,
            learningWords,
            knownPercent,
        };
    }

    /**
     * 阅读会话统计
     * 汇总所有阅读会话数据，计算总时间、今日/本周阅读量
     */
    async getReadingSessionStats(): Promise<ReadingSessionStats> {
        const sessions = await db.readingSessions.toArray();
        const now = Date.now();
        const todayStart = this.getDayStart(now);
        /* 本周一零点 */
        const d = new Date(now);
        const dayOfWeek = d.getDay() || 7; /* 周日=7 */
        const weekStart = this.getDayStart(now - (dayOfWeek - 1) * DAY_MS);

        let totalReadingTime = 0;
        let totalPagesRead = 0;
        let totalNewTerms = 0;
        let todayReadingTime = 0;
        let weekReadingTime = 0;

        for (const s of sessions) {
            const duration = s.endTime - s.startTime;
            totalReadingTime += duration;
            totalPagesRead += s.pagesRead;
            totalNewTerms += s.newTermsCount;

            if (s.startTime >= todayStart) {
                todayReadingTime += duration;
            }
            if (s.startTime >= weekStart) {
                weekReadingTime += duration;
            }
        }

        return {
            totalReadingTime,
            totalSessions: sessions.length,
            totalPagesRead,
            totalNewTerms,
            avgSessionTime: sessions.length > 0 ? Math.round(totalReadingTime / sessions.length) : 0,
            todayReadingTime,
            weekReadingTime,
        };
    }

    /** 获取某时间戳对应的当天零点 */
    private getDayStart(timestamp: number): number {
        const d = new Date(timestamp);
        return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    }
}

/** 全局单例 */
export const statsService = new StatsService();
