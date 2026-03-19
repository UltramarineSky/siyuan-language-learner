/**
 * ReviewScheduler — 复习调度器
 *
 * 基于简化 FSRS（Free Spaced Repetition Scheduler）算法的间隔重复复习系统。
 * 核心参数：stability（稳定性）、difficulty（难度）、reps（重复次数）、lapses（遗忘次数）
 */

import { type Term, TermStatus, isLearning } from "@/core/models/term";
import { termRepository } from "@/adapters/repositories/term-repository";
import { protyleHighlighter } from "@/adapters/protyle-highlight";

/** 复习评分 */
export enum ReviewRating {
    /** 完全忘记 */
    AGAIN = 1,
    /** 困难回忆 */
    HARD = 2,
    /** 正常回忆 */
    GOOD = 3,
    /** 轻松回忆 */
    EASY = 4,
}

/** 复习统计 */
export interface ReviewStats {
    /** 待复习数 */
    dueCount: number;
    /** 今日已复习 */
    reviewedToday: number;
    /** 今日新学 */
    newToday: number;
    /** 今日学习总量 */
    learnedToday: number;
}

/** FSRS 算法参数 */
const FSRS_PARAMS = {
    /** 初始稳定性（天） */
    INITIAL_STABILITY: [0.4, 0.6, 2.4, 5.8] as readonly number[],
    /** 初始难度 */
    INITIAL_DIFFICULTY: 5.0,
    /** 难度权重 */
    DIFFICULTY_WEIGHT: 0.5,
    /** 稳定性增长因子 */
    STABILITY_FACTOR: 1.9,
    /** 遗忘后稳定性衰减 */
    LAPSE_FACTOR: 0.3,
    /** 期望留存率 */
    DESIRED_RETENTION: 0.9,
    /** 最小间隔（天） */
    MIN_INTERVAL: 1,
    /** 最大间隔（天） */
    MAX_INTERVAL: 365,
};

/** 一天的毫秒数 */
const DAY_MS = 24 * 60 * 60 * 1000;

export class ReviewScheduler {

    /**
     * 获取待复习词条列表
     * 返回 nextReviewAt <= 当前时间 的学习中词条，按 nextReviewAt 升序排列
     */
    async getDueTerms(languageId: number, limit: number = 50): Promise<Term[]> {
        const now = Date.now();
        const terms = await termRepository.getTermsForReview(languageId, now);

        /* 按 nextReviewAt 升序排列（最紧急的在前） */
        terms.sort((a, b) => (a.nextReviewAt ?? 0) - (b.nextReviewAt ?? 0));

        return limit > 0 ? terms.slice(0, limit) : terms;
    }

    /**
     * 获取新词（未知状态且未设定复习时间的词条）
     * 用于补充复习队列
     */
    async getNewTerms(languageId: number, limit: number = 20): Promise<Term[]> {
        const terms = await termRepository.getTermsByStatus(languageId, TermStatus.UNKNOWN);
        return terms.slice(0, limit);
    }

    /**
     * 记录复习结果，更新 FSRS 调度参数
     * 返回更新后的词条
     */
    async recordReview(termId: number, rating: ReviewRating): Promise<Term | null> {
        const term = await termRepository.getTerm(termId);
        if (!term) return null;

        const now = Date.now();

        /* 计算距上次复习的天数 */
        const elapsedDays = term.reviewedAt
            ? Math.max(0, (now - term.reviewedAt) / DAY_MS)
            : 0;

        if (term.reps === 0) {
            /* 首次复习：使用初始参数 */
            this.initializeCard(term, rating);
        } else if (rating === ReviewRating.AGAIN) {
            /* 遗忘：重置稳定性，增加遗忘计数 */
            this.handleLapse(term, elapsedDays);
        } else {
            /* 正常复习：更新稳定性和难度 */
            this.handleReview(term, rating, elapsedDays);
        }

        /* 更新通用字段 */
        term.reviewedAt = now;
        term.reviewCount += 1;
        term.reps += 1;
        term.elapsed = elapsedDays;
        term.updatedAt = now;

        /* 计算下次复习时间 */
        const intervalDays = this.calculateInterval(term.stability);
        term.nextReviewAt = now + intervalDays * DAY_MS;

        /* 根据复习评分更新学习状态 */
        this.updateStatusFromRating(term, rating);

        await termRepository.saveTerm(term);

        if (term.textLc) {
            protyleHighlighter.updateTermStatus(term.textLc, term.status);
        }

        return term;
    }

    /** 获取复习统计 */
    async getReviewStats(languageId: number): Promise<ReviewStats> {
        const now = Date.now();
        const todayStart = this.getTodayStart();

        /* 获取待复习词条 */
        const dueTerms = await termRepository.getTermsForReview(languageId, now);
        const dueCount = dueTerms.length;

        /* 获取该语言所有词条，统计今日数据 */
        const allTerms = await termRepository.getAllByLanguage(languageId);

        let reviewedToday = 0;
        let newToday = 0;

        for (const term of allTerms) {
            /* 今日复习过的词条 */
            if (term.reviewedAt && term.reviewedAt >= todayStart) {
                reviewedToday++;
            }
            /* 今日新创建的词条（首次遇到） */
            if (term.createdAt >= todayStart && term.status !== TermStatus.UNKNOWN) {
                newToday++;
            }
        }

        return {
            dueCount,
            reviewedToday,
            newToday,
            learnedToday: reviewedToday + newToday,
        };
    }

    // ======= FSRS 核心算法 =======

    /** 初始化卡片参数（首次复习） */
    private initializeCard(term: Term, rating: ReviewRating): void {
        const ratingIdx = rating - 1; // 0-3
        term.stability = FSRS_PARAMS.INITIAL_STABILITY[ratingIdx];
        term.difficulty = this.clampDifficulty(
            FSRS_PARAMS.INITIAL_DIFFICULTY - (rating - 3) * FSRS_PARAMS.DIFFICULTY_WEIGHT
        );
        term.lapses = rating === ReviewRating.AGAIN ? 1 : 0;
    }

    /** 处理遗忘（评分为 AGAIN） */
    private handleLapse(term: Term, elapsedDays: number): void {
        term.stability = Math.max(
            FSRS_PARAMS.INITIAL_STABILITY[0],
            term.stability * FSRS_PARAMS.LAPSE_FACTOR
        );
        term.difficulty = this.clampDifficulty(
            term.difficulty + 0.5
        );
        term.lapses += 1;
    }

    /** 处理正常复习（评分 HARD/GOOD/EASY） */
    private handleReview(term: Term, rating: ReviewRating, elapsedDays: number): void {
        /* 可提取性（retrievability）：基于实际间隔和稳定性 */
        const retrievability = Math.exp(-elapsedDays / (term.stability || 1));

        /* 稳定性增长因子 */
        let growthFactor: number;
        switch (rating) {
            case ReviewRating.HARD:
                growthFactor = FSRS_PARAMS.STABILITY_FACTOR * 0.6;
                break;
            case ReviewRating.GOOD:
                growthFactor = FSRS_PARAMS.STABILITY_FACTOR;
                break;
            case ReviewRating.EASY:
                growthFactor = FSRS_PARAMS.STABILITY_FACTOR * 1.5;
                break;
            default:
                growthFactor = FSRS_PARAMS.STABILITY_FACTOR;
        }

        /* 新稳定性 = 旧稳定性 * 增长因子 * (1 + (可提取性负对数) * 衰减因子) */
        const newStability = term.stability * growthFactor *
            (1 + Math.max(0, 1 - retrievability) * 0.5);

        term.stability = Math.min(newStability, FSRS_PARAMS.MAX_INTERVAL);

        /* 更新难度 */
        const difficultyDelta = (rating === ReviewRating.HARD) ? 0.3 :
            (rating === ReviewRating.EASY) ? -0.3 : 0;
        term.difficulty = this.clampDifficulty(term.difficulty + difficultyDelta);
    }

    /** 计算复习间隔（天数） */
    private calculateInterval(stability: number): number {
        /* 间隔 = stability * -ln(desired_retention) */
        const interval = stability * -Math.log(FSRS_PARAMS.DESIRED_RETENTION);
        return Math.min(
            FSRS_PARAMS.MAX_INTERVAL,
            Math.max(FSRS_PARAMS.MIN_INTERVAL, Math.round(interval))
        );
    }

    /** 限制难度在 1-10 范围内 */
    private clampDifficulty(d: number): number {
        return Math.min(10, Math.max(1, d));
    }

    /** 根据复习评分更新学习状态 */
    private updateStatusFromRating(term: Term, rating: ReviewRating): void {
        if (rating === ReviewRating.AGAIN) {
            /* 遗忘：降回 LEARNING_1 */
            term.status = TermStatus.LEARNING_1;
        } else if (rating === ReviewRating.EASY && term.reps >= 5) {
            /* 多次轻松回忆后升级为已掌握 */
            term.status = TermStatus.WELL_KNOWN;
        } else if (isLearning(term.status)) {
            /* 学习中：根据评分推进状态 */
            const increment = rating === ReviewRating.HARD ? 0 :
                rating === ReviewRating.GOOD ? 1 : 2;
            const newLevel = Math.min(5, term.status + increment);
            term.status = newLevel as TermStatus;
        } else if (term.status === TermStatus.UNKNOWN) {
            /* 未知词进入学习 */
            term.status = TermStatus.LEARNING_1;
        }
    }

    /** 获取今日零点时间戳 */
    private getTodayStart(): number {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    }
}

/** 全局单例 */
export const reviewScheduler = new ReviewScheduler();
