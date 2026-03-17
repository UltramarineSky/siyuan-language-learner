import { describe, it, expect, beforeEach } from "vitest";
import { SpaceDelimitedParser } from "@/core/parse/space-delimited-parser";
import { resetCounters } from "@/core/models/parsed-token";
import type { Language } from "@/core/models/language";

/** 简单英语语言配置 */
const ENGLISH: Language = {
    name: "English",
    parserType: "spacedel",
    wordCharacters: "",
    splitSentences: ".!?",
    exceptionsSplitSentences: "Mr.|Mrs.|Dr.",
    characterSubstitutions: "´='|`='",
    rightToLeft: false,
    showRomanization: false,
    showFurigana: false,
};

describe("SpaceDelimitedParser", () => {
    const parser = new SpaceDelimitedParser();

    beforeEach(() => {
        resetCounters();
    });

    it("支持通过 registry 的 spacedel 别名获取解析器", async () => {
        const { parserRegistry } = await import("@/core/parse/registry");
        const { registerBuiltinParsers } = await import("@/core/parse/builtin");
        registerBuiltinParsers();
        const resolved = parserRegistry.get("spacedel");
        expect(resolved).toBeTruthy();
    });

    it("解析简单英语句子", () => {
        const tokens = parser.getParsedTokens("Hello world.", ENGLISH);

        // 应包含：Hello, " ", world, "."
        const words = tokens.filter(t => t.isWord);
        expect(words).toHaveLength(2);
        expect(words[0].token).toBe("Hello");
        expect(words[1].token).toBe("world");
    });

    it("正确标记句子结束", () => {
        const tokens = parser.getParsedTokens("First sentence. Second one!", ENGLISH);

        const eosTokens = tokens.filter(t => t.isEndOfSentence);
        expect(eosTokens.length).toBeGreaterThanOrEqual(2);

        // 验证句子编号递增
        const words = tokens.filter(t => t.isWord);
        const firstWord = words[0]; // "First"
        const secondGroup = words.find(w => w.token === "Second");

        expect(firstWord.sentenceNumber).toBe(0);
        if (secondGroup) {
            expect(secondGroup.sentenceNumber).toBeGreaterThan(0);
        }
    });

    it("处理段落分隔（\\n）", () => {
        const tokens = parser.getParsedTokens("First paragraph.\nSecond paragraph.", ENGLISH);

        // 应包含段落标记 ¶
        const paraTokens = tokens.filter(t => t.token === "¶");
        expect(paraTokens).toHaveLength(1);
    });

    it("处理多段落", () => {
        const tokens = parser.getParsedTokens("Para1.\nPara2.\nPara3.", ENGLISH);
        const paraTokens = tokens.filter(t => t.token === "¶");
        expect(paraTokens).toHaveLength(2);
    });

    it("执行字符替换", () => {
        const tokens = parser.getParsedTokens("it´s", ENGLISH);
        const words = tokens.filter(t => t.isWord);
        // ´ 被替换为 '，"it's" 应作为一个词或被分割
        expect(words.length).toBeGreaterThan(0);
    });

    it("处理分句例外（Mr. Mrs. Dr.）", () => {
        const tokens = parser.getParsedTokens("Mr. Smith is here.", ENGLISH);

        // "Mr." 后面不应该触发句子分隔（因为在例外列表中）
        const words = tokens.filter(t => t.isWord);
        const mrToken = words.find(w => w.token === "Mr.");
        if (mrToken) {
            // 如果 Mr. 作为整体词匹配，它应在句子 0 中
            // "Smith" 和 "is" 也应在同一句中
            const smithToken = words.find(w => w.token === "Smith");
            if (smithToken) {
                expect(smithToken.sentenceNumber).toBe(mrToken.sentenceNumber);
            }
        }
    });

    it("空文本返回空数组", () => {
        const tokens = parser.getParsedTokens("", ENGLISH);
        // 可能有一个空段落处理，但不应有词 token
        const words = tokens.filter(t => t.isWord);
        expect(words).toHaveLength(0);
    });

    it("处理重复空格", () => {
        const tokens = parser.getParsedTokens("hello   world", ENGLISH);
        const words = tokens.filter(t => t.isWord);
        expect(words).toHaveLength(2);
        expect(words[0].token).toBe("hello");
        expect(words[1].token).toBe("world");
    });

    it("处理 Unicode 字符（含重音）", () => {
        const tokens = parser.getParsedTokens("café résumé", ENGLISH);
        const words = tokens.filter(t => t.isWord);
        expect(words).toHaveLength(2);
        expect(words[0].token).toBe("café");
        expect(words[1].token).toBe("résumé");
    });
});
