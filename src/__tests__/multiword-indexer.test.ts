import { describe, it, expect } from "vitest";
import { MultiwordTermIndexer } from "@/core/render/multiword-indexer";

describe("MultiwordTermIndexer", () => {
    it("初始状态为空", () => {
        const indexer = new MultiwordTermIndexer();
        expect(indexer.isEmpty).toBe(true);
    });

    it("添加模式后非空", () => {
        const indexer = new MultiwordTermIndexer();
        indexer.add("look\u200Bup");
        expect(indexer.isEmpty).toBe(false);
    });

    it("在 token 序列中匹配二词短语", () => {
        const indexer = new MultiwordTermIndexer();
        indexer.add("look\u200Bup");

        const tokens = ["i", "look", "up", "words"];
        const results = indexer.searchAll(tokens);

        expect(results).toHaveLength(1);
        expect(results[0][0]).toBe("look\u200Bup");
        expect(results[0][1]).toBe(1); // tokenIndex = 1（"look" 的位置）
    });

    it("在 token 序列中匹配三词短语", () => {
        const indexer = new MultiwordTermIndexer();
        indexer.add("look\u200Bforward\u200Bto");

        const tokens = ["i", "look", "forward", "to", "it"];
        const results = indexer.searchAll(tokens);

        expect(results).toHaveLength(1);
        expect(results[0][0]).toBe("look\u200Bforward\u200Bto");
        expect(results[0][1]).toBe(1);
    });

    it("同时匹配多个不同短语", () => {
        const indexer = new MultiwordTermIndexer();
        indexer.add("look\u200Bup");
        indexer.add("right\u200Bnow");

        const tokens = ["look", "up", "the", "word", "right", "now"];
        const results = indexer.searchAll(tokens);

        expect(results).toHaveLength(2);
        const texts = results.map(r => r[0]);
        expect(texts).toContain("look\u200Bup");
        expect(texts).toContain("right\u200Bnow");
    });

    it("不匹配不存在的短语", () => {
        const indexer = new MultiwordTermIndexer();
        indexer.add("look\u200Bup");

        const tokens = ["i", "look", "down"];
        const results = indexer.searchAll(tokens);

        expect(results).toHaveLength(0);
    });

    it("匹配重叠出现的短语", () => {
        const indexer = new MultiwordTermIndexer();
        indexer.add("a\u200Bb");

        // "a b" 出现两次
        const tokens = ["a", "b", "c", "a", "b"];
        const results = indexer.searchAll(tokens);

        expect(results).toHaveLength(2);
        expect(results[0][1]).toBe(0);
        expect(results[1][1]).toBe(3);
    });

    it("空 token 列表返回空结果", () => {
        const indexer = new MultiwordTermIndexer();
        indexer.add("look\u200Bup");

        const results = indexer.searchAll([]);
        expect(results).toHaveLength(0);
    });

    it("处理单 token 列表（不应匹配二词短语）", () => {
        const indexer = new MultiwordTermIndexer();
        indexer.add("look\u200Bup");

        const results = indexer.searchAll(["look"]);
        expect(results).toHaveLength(0);
    });
});
