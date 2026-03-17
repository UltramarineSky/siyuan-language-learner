/**
 * MultiwordTermIndexer — 多词短语索引器
 *
 * 参考 Lute lute/read/render/multiword_indexer.py。
 * 使用 Aho-Corasick 自动机在 token 序列中高效查找所有多词 Term 匹配。
 *
 * 工作原理：
 * 1. 将所有多词 Term 的 textLc 加入自动机（用 ZWS 包裹确保边界匹配）
 * 2. 将 token 列表用 ZWS 连接为一个长字符串
 * 3. 一次扫描找到所有匹配，返回 (termTextLc, tokenIndex) 元组
 */

const ZWS = "\u200B";

/** Aho-Corasick 自动机节点 */
interface AcNode {
    children: Map<string, AcNode>;
    fail: AcNode | null;
    /** 该节点对应的完整模式（如匹配成功则非 null） */
    output: string[];
}

function createNode(): AcNode {
    return {
        children: new Map(),
        fail: null,
        output: [],
    };
}

/**
 * 多词短语索引器
 * 内部维护 Aho-Corasick 自动机
 */
export class MultiwordTermIndexer {

    private root: AcNode;
    private finalized: boolean = false;

    constructor() {
        this.root = createNode();
    }

    /** 添加一个多词 Term（textLc 格式，token 之间用 ZWS 分隔） */
    add(termTextLc: string): void {
        /* 用 ZWS 包裹，确保只匹配完整 token 边界 */
        const pattern = ZWS + termTextLc + ZWS;
        let node = this.root;

        for (const ch of pattern) {
            let child = node.children.get(ch);
            if (!child) {
                child = createNode();
                node.children.set(ch, child);
            }
            node = child;
        }

        node.output.push(termTextLc);
        this.finalized = false;
    }

    /** 构建 fail 指针（BFS） */
    private buildFailLinks(): void {
        const queue: AcNode[] = [];

        /* 第一层子节点的 fail 指向 root */
        for (const child of this.root.children.values()) {
            child.fail = this.root;
            queue.push(child);
        }

        while (queue.length > 0) {
            const current = queue.shift()!;

            for (const [ch, child] of current.children) {
                queue.push(child);

                let failNode = current.fail;
                while (failNode && !failNode.children.has(ch)) {
                    failNode = failNode.fail;
                }

                child.fail = failNode ? failNode.children.get(ch)! : this.root;
                if (child.fail === child) {
                    child.fail = this.root;
                }

                /* 合并 fail 链上的 output */
                child.output = child.output.concat(child.fail.output);
            }
        }

        this.finalized = true;
    }

    /**
     * 在 token 序列中搜索所有多词匹配
     * @param lcTokens 小写 token 列表
     * @returns 匹配结果数组 [termTextLc, tokenStartIndex]
     */
    searchAll(lcTokens: string[]): Array<[string, number]> {
        if (!this.finalized) {
            this.buildFailLinks();
        }

        /* 构建搜索字符串：ZWS + token1 + ZWS + token2 + ZWS + ... */
        const content = ZWS + lcTokens.join(ZWS) + ZWS;

        /* 预计算所有 ZWS 的字符位置 → token 索引映射 */
        const zwsPositions: number[] = [];
        for (let i = 0; i < content.length; i++) {
            if (content[i] === ZWS) {
                zwsPositions.push(i);
            }
        }

        const results: Array<[string, number]> = [];
        let node = this.root;

        for (let i = 0; i < content.length; i++) {
            const ch = content[i];

            while (node !== this.root && !node.children.has(ch)) {
                node = node.fail!;
            }

            node = node.children.get(ch) || this.root;

            /* 检查当前节点及 fail 链上的所有 output */
            for (const termText of node.output) {
                /* 匹配结束位置回推到匹配开始的 ZWS 位置 */
                const patternLen = ZWS.length + termText.length + ZWS.length;
                const startCharPos = i - patternLen + 1;

                /* 将字符位置转为 token 索引 */
                const tokenIndex = zwsPositions.indexOf(startCharPos);
                if (tokenIndex >= 0) {
                    results.push([termText, tokenIndex]);
                }
            }
        }

        return results;
    }

    /** 判断索引器是否为空 */
    get isEmpty(): boolean {
        return this.root.children.size === 0;
    }
}
