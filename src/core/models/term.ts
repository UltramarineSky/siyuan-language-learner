/**
 * Term — 词条模型
 *
 * 融合 Lute Term + ob-language-learner ExpressionInfo 的完整词条定义。
 * 包含学习状态、翻译内容、变形词关系、FSRS 复习参数、思源集成字段。
 */

/** 词条学习状态 */
export enum TermStatus {
    /** 未知（新词，首次遇到） */
    UNKNOWN = 0,
    /** 学习中 — 级别 1（刚开始） */
    LEARNING_1 = 1,
    /** 学习中 — 级别 2 */
    LEARNING_2 = 2,
    /** 学习中 — 级别 3 */
    LEARNING_3 = 3,
    /** 学习中 — 级别 4 */
    LEARNING_4 = 4,
    /** 学习中 — 级别 5（接近掌握） */
    LEARNING_5 = 5,
    /** 忽略（不需要学习的词，如专有名词） */
    IGNORED = 98,
    /** 已掌握（完全熟悉，不再高亮） */
    WELL_KNOWN = 99,
}

/** 判断状态是否为学习中（1-5） */
export function isLearning(status: TermStatus): boolean {
    return status >= TermStatus.LEARNING_1 && status <= TermStatus.LEARNING_5;
}

/** 判断状态是否需要高亮显示（未知 + 学习中） */
export function needsHighlight(status: TermStatus): boolean {
    return status === TermStatus.UNKNOWN || isLearning(status);
}

/** 所有合法的状态值列表 */
export const ALL_STATUSES: TermStatus[] = [
    TermStatus.UNKNOWN,
    TermStatus.LEARNING_1,
    TermStatus.LEARNING_2,
    TermStatus.LEARNING_3,
    TermStatus.LEARNING_4,
    TermStatus.LEARNING_5,
    TermStatus.IGNORED,
    TermStatus.WELL_KNOWN,
];

/** 例句 */
export interface SampleSentence {
    /** 原文句子 */
    text: string;
    /** 句子翻译 */
    translation?: string;
    /** 来源文档 ID */
    sourceDocId?: string;
    /** 来源块 ID */
    sourceBlockId?: string;
}

/** 状态变更记录 */
export interface StatusChange {
    /** 变更前状态 */
    fromStatus: TermStatus;
    /** 变更后状态 */
    toStatus: TermStatus;
    /** 变更时间戳 */
    timestamp: number;
    /** 变更原因/备注 */
    reason?: string;
}

/** 词条完整接口 */
export interface Term {
    /** IndexedDB 自增主键 */
    id?: number;
    /** 关联语言 ID */
    languageId: number;
    /** 原文 */
    text: string;
    /** 小写文本（查询/匹配用） */
    textLc: string;
    /** token 数量（1=单词, >1=多词短语） */
    tokenCount: number;

    // —— 学习状态 ——
    /** 词条状态 */
    status: TermStatus;
    /** 状态变更历史（最多保留 50 条，按时间倒序） */
    statusHistory: StatusChange[];

    // —— 词条内容 ——
    /** 翻译/释义 */
    translation: string;
    /** 注音/罗马字/振假名 */
    romanization: string;
    /** 词条图像（URL 或 Base64 数据） */
    image: string;
    /** 标签列表 */
    tags: string[];
    /** 备注 */
    notes: string;

    // —— 上下文 ——
    /** 例句列表 */
    sentences: SampleSentence[];
    /** 来源块 ID */
    sourceBlockId?: string;
    /** 来源文档 ID */
    sourceDocId?: string;

    // —— 词条关系 ——
    /** 变形词/别名列表（共享学习状态） */
    aliases: string[];
    /** 小写别名列表（Dexie 多值索引用，由 aliases 派生） */
    aliasesLc: string[];
    /** 父词条 ID 列表（如 habló → hablar） */
    parentIds: number[];
    /** 是否与父词条状态联动 */
    linkStatus: boolean;

    // —— 复习数据（FSRS 算法） ——
    /** 创建时间戳 */
    createdAt: number;
    /** 更新时间戳 */
    updatedAt: number;
    /** 上次复习时间 */
    reviewedAt?: number;
    /** 下次复习时间（FSRS 计算） */
    nextReviewAt?: number;
    /** 复习次数 */
    reviewCount: number;
    /** FSRS 稳定性参数 */
    stability: number;
    /** FSRS 难度参数 */
    difficulty: number;
    /** FSRS 距上次复习天数 */
    elapsed: number;
    /** FSRS 重复次数 */
    reps: number;
    /** FSRS 遗忘次数 */
    lapses: number;

    // —— 思源集成 ——
    /** 同步到思源文档的 ID */
    syncDocId?: string;
}

/** 创建新词条的工厂函数 */
export function createTerm(
    languageId: number,
    text: string,
    tokenCount: number = 1,
): Term {
    const now = Date.now();
    return {
        languageId,
        text,
        textLc: text.toLowerCase(),
        tokenCount,
        status: TermStatus.UNKNOWN,
        statusHistory: [],
        translation: "",
        romanization: "",
        image: "",
        tags: [],
        notes: "",
        sentences: [],
        aliases: [],
        aliasesLc: [],
        parentIds: [],
        linkStatus: false,
        createdAt: now,
        updatedAt: now,
        reviewCount: 0,
        stability: 0,
        difficulty: 0,
        elapsed: 0,
        reps: 0,
        lapses: 0,
    };
}

/** 同步 aliasesLc 字段（由 aliases 派生，保存前调用） */
export function syncAliasesLc(term: Term): void {
    term.aliasesLc = term.aliases.map(a => a.toLowerCase());
}

/** 记录状态变更到历史（限制最多 50 条，按时间倒序） */
export function recordStatusChange(
    term: Term,
    newStatus: TermStatus,
    reason?: string,
): void {
    if (term.status === newStatus) return;

    const change: StatusChange = {
        fromStatus: term.status,
        toStatus: newStatus,
        timestamp: Date.now(),
        reason,
    };

    /* 添加到历史开头（倒序） */
    term.statusHistory = [change, ...term.statusHistory];

    /* 限制最多 50 条 */
    if (term.statusHistory.length > 50) {
        term.statusHistory = term.statusHistory.slice(0, 50);
    }

    /* 更新状态 */
    term.status = newStatus;
    term.updatedAt = change.timestamp;
}
