/**
 * ParsedToken — 解析原子
 *
 * 参考 Lute lute/parse/base.py 的 ParsedToken 设计：
 * - 类级计数器（sentenceNumber / order）在解析时自动递增
 * - isEndOfSentence 触发句子编号递增
 * - paragraphNumber 由段落标记（¶）驱动
 */

/** 类级计数器，每次解析新文本前需调用 resetCounters() */
let clsSentenceNumber = 0;
let clsOrder = 0;

/** 重置全局计数器（每次调用 parser.getParsedTokens 前必须调用） */
export function resetCounters(): void {
    clsSentenceNumber = 0;
    clsOrder = 0;
}

export class ParsedToken {
    /** 原始文本片段 */
    readonly token: string;
    /** 是否为可学习的词（标点/空格等为 false） */
    readonly isWord: boolean;
    /** 是否为句子结束标记 */
    readonly isEndOfSentence: boolean;
    /** 全局排序号（在整段文本中的位置） */
    readonly order: number;
    /** 所属句子编号 */
    readonly sentenceNumber: number;
    /** 注音/读音（日语解析器产出振假名，其他语言通常为 null） */
    reading: string | null;

    constructor(token: string, isWord: boolean, isEndOfSentence: boolean = false) {
        this.token = token;
        this.isWord = isWord;
        this.isEndOfSentence = isEndOfSentence;
        this.reading = null;

        // 分配排序号
        clsOrder += 1;
        this.order = clsOrder;

        // 分配句子编号（先赋值再递增，使当前 token 属于当前句子）
        this.sentenceNumber = clsSentenceNumber;

        if (this.isEndOfSentence) {
            clsSentenceNumber += 1;
        }
    }

    /** 是否为段落结束标记 */
    get isEndOfParagraph(): boolean {
        return this.token.trim() === "¶";
    }

    toString(): string {
        return `<"${this.token}" (word: ${this.isWord}, eos: ${this.isEndOfSentence})>`;
    }
}
