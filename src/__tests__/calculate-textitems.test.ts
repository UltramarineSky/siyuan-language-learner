import { describe, it, expect, beforeEach } from "vitest";
import { calculateTextItems } from "@/core/render/calculate-textitems";
import { MultiwordTermIndexer } from "@/core/render/multiword-indexer";
import { resetCounters, ParsedToken } from "@/core/models/parsed-token";
import { type Term, TermStatus, createTerm, syncAliasesLc } from "@/core/models/term";

/** 辅助函数：创建简单的已知词条 */
function makeTerm(text: string, status: TermStatus = TermStatus.LEARNING_1, languageId: number = 1): Term {
    const term = createTerm(languageId, text);
    term.id = Math.floor(Math.random() * 10000);
    term.status = status;
    return term;
}

/** 辅助函数：创建多词短语 Term */
function makePhraseTerm(text: string, tokenCount: number, status: TermStatus = TermStatus.LEARNING_1): Term {
    const term = createTerm(1, text, tokenCount);
    term.id = Math.floor(Math.random() * 10000);
    term.status = status;
    return term;
}

describe("calculateTextItems", () => {
    beforeEach(() => {
        resetCounters();
    });

    it("将简单英语句子解析为 TextItem 列表", () => {
        const tokens: ParsedToken[] = [
            new ParsedToken("I", true),
            new ParsedToken(" ", false),
            new ParsedToken("am", true),
            new ParsedToken(" ", false),
            new ParsedToken("happy", true),
            new ParsedToken(".", false, true),
        ];

        const result = calculateTextItems(tokens, [], 1, t => t.toLowerCase());

        // 每个 token 都应生成一个 TextItem
        expect(result.length).toBe(6);

        // 词 token 应标记为 isWord
        expect(result[0].isWord).toBe(true);
        expect(result[0].text).toBe("I");

        // 空格/标点不是 isWord
        expect(result[1].isWord).toBe(false);
        expect(result[1].text).toBe(" ");
    });

    it("已知词条应关联 Term 并设置状态", () => {
        const tokens: ParsedToken[] = [
            new ParsedToken("hello", true),
            new ParsedToken(" ", false),
            new ParsedToken("world", true),
        ];

        const helloTerm = makeTerm("hello", TermStatus.LEARNING_3);
        const result = calculateTextItems(tokens, [helloTerm], 1, t => t.toLowerCase());

        // "hello" 应该关联到已有 Term
        const helloItem = result.find(ti => ti.textLc === "hello");
        expect(helloItem).toBeDefined();
        expect(helloItem!.term).toBeDefined();
        expect(helloItem!.status).toBe(TermStatus.LEARNING_3);

        // "world" 应该是未知词
        const worldItem = result.find(ti => ti.textLc === "world");
        expect(worldItem).toBeDefined();
        expect(worldItem!.status).toBe(TermStatus.UNKNOWN);
    });

    it("多词短语通过 Aho-Corasick 索引器匹配", () => {
        // 注意：calculateTextItems 的 tokensLc 包含所有 token（含空格），
        // 多词 Term 的 textLc 用 ZWS 连接词 token，空格 token 会中断匹配。
        // 因此测试纯词 token 序列（不含空格 token），模拟解析器输出被预处理后的场景。
        const tokens: ParsedToken[] = [
            new ParsedToken("I", true),
            new ParsedToken("look", true),
            new ParsedToken("up", true),
            new ParsedToken("words", true),
        ];

        const lookUpTerm = makePhraseTerm("look\u200Bup", 2, TermStatus.LEARNING_2);

        const indexer = new MultiwordTermIndexer();
        indexer.add("look\u200Bup");

        const result = calculateTextItems(tokens, [lookUpTerm], 1, t => t.toLowerCase(), indexer);

        // 应该有多词 TextItem（tokenCount=2）且显示
        const multiwordItems = result.filter(ti => ti.tokenCount > 1);
        expect(multiwordItems.length).toBeGreaterThanOrEqual(1);

        const lookUpItem = multiwordItems.find(ti => ti.textLc === "look\u200Bup");
        expect(lookUpItem).toBeDefined();
        expect(lookUpItem!.status).toBe(TermStatus.LEARNING_2);
    });

    it("多词短语覆盖单词 TextItem", () => {
        const tokens: ParsedToken[] = [
            new ParsedToken("look", true),
            new ParsedToken("up", true),
        ];

        const lookUpTerm = makePhraseTerm("look\u200Bup", 2, TermStatus.LEARNING_1);
        const indexer = new MultiwordTermIndexer();
        indexer.add("look\u200Bup");

        const result = calculateTextItems(tokens, [lookUpTerm], 1, t => t.toLowerCase(), indexer);

        // 多词短语应该显示
        const phraseItem = result.find(ti => ti.tokenCount === 2);
        expect(phraseItem).toBeDefined();
        expect(phraseItem!.displayCount).toBeGreaterThan(0);
    });

    it("变形词通过 aliases 匹配", () => {
        const tokens: ParsedToken[] = [
            new ParsedToken("running", true),
        ];

        const runTerm = makeTerm("run", TermStatus.LEARNING_2);
        runTerm.aliases = ["runs", "running", "ran"];
        syncAliasesLc(runTerm);

        const result = calculateTextItems(tokens, [runTerm], 1, t => t.toLowerCase());

        // "running" 应通过 aliases 匹配到 "run" 的 Term
        const runningItem = result.find(ti => ti.textLc === "running");
        expect(runningItem).toBeDefined();
        expect(runningItem!.term).toBeDefined();
        expect(runningItem!.status).toBe(TermStatus.LEARNING_2);
    });

    it("段落标记正确设置段落编号", () => {
        const tokens: ParsedToken[] = [
            new ParsedToken("hello", true),
            new ParsedToken("¶", false, true),
            new ParsedToken("world", true),
        ];

        const result = calculateTextItems(tokens, [], 1, t => t.toLowerCase());

        const helloItem = result.find(ti => ti.textLc === "hello");
        const worldItem = result.find(ti => ti.textLc === "world");
        expect(helloItem!.paragraphNumber).toBe(0);
        expect(worldItem!.paragraphNumber).toBe(1);
    });

    it("空 token 列表返回空结果", () => {
        const result = calculateTextItems([], [], 1, t => t.toLowerCase());
        expect(result).toHaveLength(0);
    });
});
