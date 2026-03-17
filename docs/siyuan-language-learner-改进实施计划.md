# siyuan-language-learner 改进实施计划

> 生成时间：2026-03-15
> 基于改进评估文档的分批实施路线图

---

## 一、实施批次总览

```
B0（基础设施）→ B1（P0 核心优化）→ B2（高亮引擎 + AI 增强）→ B3（P1 后半）→ B4（P2 选择性）
```

| 批次 | 目标 | 改进项数 | 整体难度 |
|------|------|----------|----------|
| B0 | 测试框架 + 低悬果修复 | 5 | Low |
| B1 | 数据库性能 + 功能增强 | 5 | Medium |
| B2 | 架构级高亮升级 + AI 体验 | 5 | High |
| B3 | P1 后半 + 代码质量 | 5 | Medium |
| B4 | P2 选择性实施 | 5 | Medium-High |

---

## 二、批次 B0：基础设施修复

**目标**：建立测试框架，修复低成本高收益问题，为后续改进打基础。

### B0-1 引入 vitest 测试框架

**涉及文件**：
- `package.json` — 添加 devDependencies
- 新建 `vitest.config.ts` — 复用 vite.config.ts 的 alias 配置
- 新建 `src\__tests__\` 目录

**实施步骤**：
1. `pnpm add -D vitest`
2. 创建 `vitest.config.ts`：
```typescript
import { defineConfig } from "vitest/config";
import { resolve } from "path";

export default defineConfig({
    test: {
        globals: true,
        environment: "jsdom",
    },
    resolve: {
        alias: {
            "@": resolve(__dirname, "src"),
        },
    },
});
```
3. 在 `package.json` 添加 `"test": "vitest run"` 脚本
4. 首批测试目标：
   - `calculate-textitems.test.ts` — 验证单词/多词匹配/覆盖逻辑
   - `multiword-indexer.test.ts` — 验证 Aho-Corasick 正确性
   - `review-scheduler.test.ts` — 验证 FSRS 参数计算

---

### B0-2 markdownToPlainText 去重

**涉及文件**：
- 新建 `src\core\utils\markdown-utils.ts`
- `src\core\services\book-service.ts` — 移除内部实现，改用导入
- `src\adapters\siyuan-integration.ts` — 移除内部实现，改用导入

**实施步骤**：
1. 将 `BookService` 第 153-182 行的 `markdownToPlainText()` 提取到 `markdown-utils.ts`
2. 两处引用同一函数
3. 删除 `SiyuanIntegration` 第 324-343 行的重复实现

---

### B0-3 CSV 导入批量化

**涉及文件**：
- `src\core\services\import-export-service.ts`

**实施步骤**：
1. `importFromCSV()` 中将逐行 `await termRepository.saveTerm(term)` 改为：
```typescript
const termsToSave: Term[] = [];
// 循环中只构造 term 对象，push 到数组
// ...
// 最后批量写入
await db.transaction("rw", db.terms, async () => {
    for (const term of termsToSave) {
        await db.terms.put(term);
    }
});
```
2. 预期效果：导入性能提升 10-50 倍

---

### B0-4 数据库就绪等待（P0-6）

**涉及文件**：
- `src\adapters\repositories\database.ts`
- `src\index.ts`

**实施步骤**：
1. 在 `database.ts` 增加：
```typescript
let dbReadyPromise: Promise<void> | null = null;

export async function ensureReady(timeoutMs: number = 5000): Promise<void> {
    if (!dbReadyPromise) {
        dbReadyPromise = new Promise<void>((resolve, reject) => {
            const openPromise = db.open().then(() => resolve());
            const timeoutId = setTimeout(
                () => reject(new Error("数据库连接超时")),
                timeoutMs
            );
            openPromise.then(() => clearTimeout(timeoutId));
        });
    }
    return dbReadyPromise;
}
```
2. 在 `index.ts` 的 `onload()` 中最先调用 `await ensureReady()`
3. 超时时调用 `showMessage("数据库连接超时，请刷新重试")`

---

### B0-5 核心算法单元测试

**涉及文件**：
- 新建 `src\__tests__\calculate-textitems.test.ts`
- 新建 `src\__tests__\multiword-indexer.test.ts`
- 新建 `src\__tests__\review-scheduler.test.ts`

**测试覆盖范围**：
- `calculateTextItems`：单词匹配、多词覆盖、边界情况（空文本、全标点、超长单词）
- `MultiwordTermIndexer`：AC 自动机构建、最长匹配、重叠处理
- `ReviewScheduler`：FSRS 参数计算、各评分（AGAIN/HARD/GOOD/EASY）的状态变化、间隔计算

---

## 三、批次 B1：P0 核心优化

**目标**：数据库性能优化 + 统计和词典功能增强。

### B1-1 Dexie 多值索引 + 变形词优化（P0-5 + 已知问题3）

**涉及文件**：
- `src\adapters\repositories\database.ts` — v3 升级
- `src\adapters\repositories\term-repository.ts` — 重写查询方法
- `src\core\models\term.ts` — 增加 `aliasesLc` 字段

**实施步骤**：

1. **Term 模型扩展**（`term.ts`）：
```typescript
interface Term {
    // ... 现有字段 ...
    /** 别名小写版本（用于多值索引查询） */
    aliasesLc: string[];
}
```

2. **数据库 v3 升级**（`database.ts`）：
```typescript
this.version(3).stores({
    terms: "++id, languageId, textLc, status, [languageId+textLc], [languageId+status], updatedAt, nextReviewAt, *aliasesLc, *tags",
    readingSessions: "++id, languageId, bookId, startTime"
}).upgrade(tx => {
    return tx.table("terms").toCollection().modify(term => {
        term.aliasesLc = (term.aliases || []).map((a: string) => a.toLowerCase());
    });
});
```

3. **重写查询方法**（`term-repository.ts`）：
```typescript
// 变形词查询：O(N×M) → O(log N)
async getTermByAlias(aliasLc: string, languageId: number): Promise<Term | undefined> {
    return db.terms.where("aliasesLc").equals(aliasLc)
        .filter(t => t.languageId === languageId)
        .first();
}

// getStoredTerms 中的未匹配词查询优化
const aliasMatches = await db.terms
    .where("aliasesLc").anyOf(remaining)
    .filter(t => t.languageId === languageId)
    .toArray();
```

4. **saveTerm 同步 aliasesLc**：
```typescript
async saveTerm(term: Term): Promise<Term> {
    term.aliasesLc = (term.aliases || []).map(a => a.toLowerCase());
    // ... 其余保存逻辑 ...
}
```

---

### B1-2 searchTerms 优化（已知问题2）

**涉及文件**：
- `src\adapters\repositories\term-repository.ts`

**实施步骤**：
```typescript
async searchTerms(query: string, options: SearchOptions = {}): Promise<{ terms: Term[]; total: number }> {
    const { languageId, status, sortBy = "updatedAt", sortDirection = "desc", offset = 0, limit = 50 } = options;

    // 利用复合索引缩小范围
    let collection;
    if (languageId != null && status != null) {
        collection = db.terms.where("[languageId+status]").equals([languageId, status]);
    } else if (languageId != null) {
        collection = db.terms.where("languageId").equals(languageId);
    } else {
        collection = db.terms.toCollection();
    }

    // 仅在有搜索词时过滤
    const queryLc = query?.toLowerCase();
    if (queryLc) {
        collection = collection.filter(t =>
            t.textLc.includes(queryLc) || t.translation?.toLowerCase().includes(queryLc)
        );
    }

    const terms = await collection.toArray();
    // 排序 + 分页
    terms.sort((a, b) => {
        const aVal = a[sortBy] ?? 0;
        const bVal = b[sortBy] ?? 0;
        return sortDirection === "desc" ? bVal - aVal : aVal - bVal;
    });
    return { terms: terms.slice(offset, offset + limit), total: terms.length };
}
```

---

### B1-3 文本难度统计（P0-1）

**涉及文件**：
- `src\core\services\stats-service.ts` — 新增方法
- `src\ui\tabs\BookListTab.svelte` — 展示难度指标
- `src\ui\dialogs\CreateBookDialog.svelte` — 创建时预览难度

**实施步骤**：
```typescript
// stats-service.ts
interface DifficultyStats {
    totalWords: number;      // 总词数
    uniqueWords: number;     // 唯一词数
    unknownCount: number;    // 未知词数
    unknownRatio: number;    // 未知比例 (0-1)
    statusDistribution: Record<TermStatus, number>;  // 各状态分布
    difficultyLevel: "easy" | "medium" | "hard" | "very-hard";  // 难度等级
}

async getTextDifficulty(text: string, language: Language): Promise<DifficultyStats> {
    const textItems = await renderService.getTextItems(text, language);
    const wordItems = textItems.filter(ti => ti.isWord);
    const uniqueWords = new Set(wordItems.map(ti => ti.textLc));
    // 统计各状态分布...
    // unknownRatio < 0.05 = easy, < 0.15 = medium, < 0.30 = hard, else very-hard
}
```

---

### B1-4 词典分组（P0-2）

**涉及文件**：
- `src\ui\components\DictionaryPanel.svelte`
- `src\core\dictionary\engine-configs.ts`

**实施步骤**：
1. 将 `dictConfigs` 按 `type` 分组：
```typescript
$: termDicts = dictConfigs.filter(d => d.type === "term" || !d.type);
$: sentenceDicts = dictConfigs.filter(d => d.type === "sentence");
```
2. Tab 栏分为两个区域："词典" 和 "句子翻译"
3. 自动选中第一个高优先级（`sortOrder` 最小）词典

---

### B1-5 阅读会话记录（P0-3）

**涉及文件**：
- `src\adapters\repositories\database.ts` — v3 新增 `readingSessions` 表（与 B1-1 合并）
- `src\core\services\stats-service.ts` — 新增 `getReadingTime()` 统计
- `src\ui\tabs\ReadingTab.svelte` — 记录会话
- `src\ui\tabs\StatsTab.svelte` — 展示阅读时长

**实施步骤**：
```typescript
// 新模型
interface ReadingSession {
    id?: number;
    startTime: number;
    endTime?: number;
    languageId: number;
    bookId?: number;
    wordsRead: number;
    newTermsMarked: number;
}

// 在 ReadingTab onMount/onDestroy 中记录
onMount(() => {
    sessionStart = Date.now();
});
onDestroy(() => {
    if (sessionStart) {
        readingSessionRepo.save({
            startTime: sessionStart,
            endTime: Date.now(),
            languageId: currentLanguageId,
            wordsRead: wordCount,
            newTermsMarked: markedCount,
        });
    }
});
```

---

## 四、批次 B2：高亮引擎 + AI 增强

**目标**：架构级高亮引擎升级，AI 交互体验大幅提升。

### B2-1 高亮引擎重写为 ScopeHighlighter（P0-4）

**涉及文件**：
- `src\adapters\protyle-highlight.ts` — 完全重写
- `src\adapters\siyuan-integration.ts` — 更新调用方式

**核心架构**：
```typescript
class ScopeHighlighter {
    // 状态分组高亮对象
    private highlights: Map<string, Highlight> = new Map();
    // 可见性监控
    private intersectionOb: IntersectionObserver;
    // DOM 变更监听（100ms 节流）
    private mutationOb: MutationObserver;
    // 轻量词条缓存 {textLc: status}
    private termMap: Map<string, TermStatus> = new Map();
    // 文本分词缓存（LRU 1000 条）
    private textCache: Map<string, SegmentResult[]> = new Map();
    // 分块参数
    private chunkSize = 50;
    private chunkDelay = 20;

    /** 高亮指定 Protyle 编辑器 */
    async highlightProtyle(protyleEl: HTMLElement, languages: Language[]): Promise<void> {
        // 1. 检测 CSS.highlights API 可用性
        if (!("highlights" in CSS)) {
            return this.fallbackHighlight(protyleEl, languages);
        }

        // 2. 加载轻量词条 Map
        this.termMap = await this.loadTermMap(languages);

        // 3. 初始化状态分组 Highlight 对象
        for (const status of [1, 2, 3, 4, 5, 98, 99]) {
            const hl = new Highlight();
            this.highlights.set(`ll-status-${status}`, hl);
            CSS.highlights.set(`ll-status-${status}`, hl);
        }

        // 4. IntersectionObserver 注册所有内容块
        this.intersectionOb = new IntersectionObserver(
            entries => this.handleVisibility(entries),
            { rootMargin: "200px" }
        );
        const blocks = protyleEl.querySelectorAll("[data-node-id]");
        blocks.forEach(b => this.intersectionOb.observe(b));

        // 5. MutationObserver 100ms 节流
        let mutTimer: number | null = null;
        this.mutationOb = new MutationObserver(mutations => {
            if (mutTimer) return;
            mutTimer = window.setTimeout(() => {
                this.handleMutations(mutations);
                mutTimer = null;
            }, 100);
        });
        this.mutationOb.observe(protyleEl, { childList: true, subtree: true, characterData: true });
    }

    /** 分块处理文本节点 */
    private async processChunked(nodes: Text[]): Promise<void> {
        for (let i = 0; i < nodes.length; i += this.chunkSize) {
            const chunk = nodes.slice(i, i + this.chunkSize);
            const start = performance.now();
            for (const textNode of chunk) {
                this.processTextNode(textNode);
            }
            const elapsed = performance.now() - start;
            // 自适应延迟
            const delay = elapsed > 50 ? this.chunkDelay * 2 : this.chunkDelay;
            if (i + this.chunkSize < nodes.length) {
                await new Promise(r => setTimeout(r, delay));
            }
        }
    }

    /** 单个文本节点处理：创建 Range 加入对应 Highlight */
    private processTextNode(textNode: Text): void {
        const text = textNode.textContent || "";
        // 使用语言对应的分词器提取词语位置
        // 查询 termMap 获取状态
        // 创建 Range → 加入 highlights.get(`ll-status-${status}`)
    }

    /** 回退方案：保留原有 <mark> 标签注入方式 */
    private fallbackHighlight(protyleEl: HTMLElement, languages: Language[]): void {
        // 保留现有 ProtyleHighlighter 的逻辑
    }

    /** 清理所有高亮 */
    dispose(): void {
        this.intersectionOb?.disconnect();
        this.mutationOb?.disconnect();
        this.highlights.forEach((_, key) => CSS.highlights.delete(key));
        this.highlights.clear();
        this.termMap.clear();
    }
}
```

**CSS 样式**（`index.scss`）：
```scss
// 亮色模式
::highlight(ll-status-1) { background-color: rgba(255, 150, 150, 0.35); }
::highlight(ll-status-2) { background-color: rgba(255, 200, 120, 0.35); }
::highlight(ll-status-3) { background-color: rgba(255, 255, 120, 0.35); }
::highlight(ll-status-4) { background-color: rgba(150, 255, 150, 0.35); }
::highlight(ll-status-5) { background-color: rgba(150, 200, 255, 0.35); }

// 暗色模式
[data-theme-mode="dark"] {
    ::highlight(ll-status-1) { background-color: rgba(200, 80, 80, 0.4); }
    // ...
}
```

**性能预算**：
| 指标 | 目标值 |
|------|--------|
| 首屏高亮延迟 | < 200ms |
| 全文扫描（1000 词） | < 500ms |
| 全文扫描（10000 词） | < 3s（分块+视口优先） |
| Mutation 响应延迟 | < 150ms |

---

### B2-2 AI 流式传输（P1-3）

**涉及文件**：
- `src\core\dictionary\engines\ai-engine.ts` — 新增 `lookupStream()` 方法
- `src\core\dictionary\dictionary-engine.ts` — 接口扩展
- `src\ui\components\DictionaryPanel.svelte` — 流式渲染

**实施步骤**：
```typescript
// ai-engine.ts
async lookupStream(
    query: string,
    language: Language,
    config: DictionaryConfig,
    onChunk: (partialText: string) => void
): Promise<DictionaryResult> {
    const { url, headers, body } = this.buildRequest(query, language, config);
    body.stream = true;

    const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
    });

    if (!response.ok) {
        throw new Error(AI_ERROR_MESSAGES[response.status] || `HTTP ${response.status}`);
    }

    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let fullText = "";

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        for (const line of chunk.split("\n")) {
            if (line.startsWith("data: ") && line !== "data: [DONE]") {
                try {
                    const json = JSON.parse(line.slice(6));
                    const delta = json.choices?.[0]?.delta?.content || "";
                    fullText += delta;
                    onChunk(fullText);
                } catch { /* 忽略不完整 JSON */ }
            }
        }
    }

    return { text: fullText, translation: this.extractTranslation(fullText) };
}
```

---

### B2-3 AI 缓存持久化（P1-4）

**涉及文件**：
- `src\adapters\repositories\database.ts` — v4 新增 `aiCache` 表
- 新建 `src\core\services\ai-cache-service.ts`
- `src\core\dictionary\engines\ai-engine.ts` — 集成缓存

**实施步骤**：
```typescript
// database.ts v4
this.version(4).stores({
    aiCache: "queryKey, createdAt"
});

// ai-cache-service.ts
interface AICacheEntry {
    queryKey: string;    // word|model|promptHash
    result: string;
    createdAt: number;
}

class AICacheService {
    private readonly TTL = 7 * 24 * 60 * 60 * 1000; // 7 天
    private readonly MAX_SIZE = 500;

    async get(word: string, model: string, promptHash: string): Promise<string | null> {
        const key = `${word}|${model}|${promptHash}`;
        const cached = await db.aiCache.get(key);
        if (cached && Date.now() - cached.createdAt < this.TTL) {
            return cached.result;
        }
        if (cached) await db.aiCache.delete(key); // 过期清除
        return null;
    }

    async set(word: string, model: string, promptHash: string, result: string): Promise<void> {
        const key = `${word}|${model}|${promptHash}`;
        await db.aiCache.put({ queryKey: key, result, createdAt: Date.now() });
        await this.evictIfNeeded();
    }

    private async evictIfNeeded(): Promise<void> {
        const count = await db.aiCache.count();
        if (count > this.MAX_SIZE) {
            const oldest = await db.aiCache.orderBy("createdAt").limit(count - this.MAX_SIZE).toArray();
            await db.aiCache.bulkDelete(oldest.map(e => e.queryKey));
        }
    }
}
```

---

### B2-4 AI 错误处理增强（P1-5）

**涉及文件**：
- `src\core\dictionary\engines\ai-engine.ts`

**实施步骤**：
```typescript
const AI_ERROR_MESSAGES: Record<number, string> = {
    401: "API Key 无效或未设置，请在设置中检查",
    403: "API Key 没有权限或账户受限",
    404: "API 端点不存在，请检查 URL 配置",
    408: "请求超时，请检查网络连接",
    429: "请求过于频繁，请稍后重试",
    500: "AI 服务端错误，请稍后重试",
    502: "网关错误，AI 服务暂时不可用",
    503: "AI 服务繁忙，请稍后重试",
};

const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

async lookupWithRetry(query: string, ...args): Promise<DictionaryResult> {
    const maxRetries = 3;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        if (attempt > 0) {
            const delayMs = Math.min(15000, 1000 * Math.pow(2, attempt - 1));
            await new Promise(r => setTimeout(r, delayMs));
        }
        try {
            return await this.lookup(query, ...args);
        } catch (e) {
            const status = e.status || 0;
            if (!RETRYABLE_STATUS.has(status) || attempt === maxRetries) {
                return { error: AI_ERROR_MESSAGES[status] || e.message };
            }
        }
    }
}
```

---

### B2-5 状态变更历史（P1-6）

**涉及文件**：
- `src\core\models\term.ts`
- `src\core\services\learner-service.ts`
- `src\ui\dialogs\TermDetailDialog.svelte`

**实施步骤**：
```typescript
// term.ts
interface StatusChange {
    status: TermStatus;
    timestamp: number;
    source?: "manual" | "review" | "bulk" | "finish-reading";
}

interface Term {
    // ... 现有字段 ...
    /** 状态变更历史（最近 50 条） */
    statusHistory: StatusChange[];
}

// learner-service.ts
async updateTermStatus(term: Term, newStatus: TermStatus, source = "manual"): Promise<Term> {
    const history = term.statusHistory || [];
    history.push({ status: newStatus, timestamp: Date.now(), source });
    // 限制最近 50 条
    if (history.length > 50) history.splice(0, history.length - 50);
    term.statusHistory = history;
    term.status = newStatus;
    term.updatedAt = Date.now();
    return await termRepository.saveTerm(term);
}
```

---

## 五、批次 B3：P1 后半 + 代码质量

### B3-1 "结束阅读"工作流（P1-2）

**涉及文件**：
- `src\core\services\learner-service.ts` — 新增 `finishReading()` 方法
- `src\ui\tabs\BookReaderTab.svelte` — 新增按钮

**实施步骤**：
```typescript
// learner-service.ts
async finishReading(
    textItems: TextItem[],
    defaultStatus: TermStatus = TermStatus.WELL_KNOWN
): Promise<number> {
    const unknownItems = textItems.filter(
        ti => ti.isWord && ti.status === TermStatus.UNKNOWN
    );
    const uniqueWords = [...new Set(unknownItems.map(ti => ti.textLc))];

    await db.transaction("rw", db.terms, async () => {
        for (const wordLc of uniqueWords) {
            await this.ensureTermExists(wordLc, languageId, defaultStatus);
        }
    });

    return uniqueWords.length;
}
```

BookReaderTab 中增加"结束阅读"按钮，点击时弹出确认对话框："将本页 N 个未标记词设为已掌握？"

---

### B3-2 缩写词例外处理（P1-7）

**涉及文件**：
- `src\core\parse\space-delimited-parser.ts`

**实施步骤**：
```typescript
const ABBREVIATIONS = new Set([
    "Mr.", "Mrs.", "Ms.", "Dr.", "Prof.", "Sr.", "Jr.",
    "Inc.", "Ltd.", "Corp.", "Co.",
    "vs.", "etc.", "e.g.", "i.e.", "al.",
    "Jan.", "Feb.", "Mar.", "Apr.", "Aug.", "Sept.", "Oct.", "Nov.", "Dec.",
]);

// 在 isEndOfSentence 判断中排除缩写词
private isEndOfSentence(token: string, nextChar: string): boolean {
    if (ABBREVIATIONS.has(token)) return false;
    // ... 现有逻辑 ...
}
```

---

### B3-3 划词搜索修饰键（P1-8）

**涉及文件**：
- `src\core\services\hotkey-service.ts`
- `src\adapters\siyuan-integration.ts`

**实施步骤**：在设置中添加修饰键选项（Ctrl/Alt/Meta/禁用），通过 `mouseup` 事件 + 修饰键检测触发查词弹窗。

---

### B3-4 API 引擎处理

**涉及文件**：
- `src\core\dictionary\dictionary-engine.ts`

**决策**：删除 `"api"` 类型声明（当前无实现且无需求），保持代码整洁。若未来需要可重新添加。

---

### B3-5 Store 统一状态管理

**涉及文件**：
- `src\ui\store.ts`
- 各 Tab 和 Component

**实施步骤**：将 `currentLanguage`、`selectedTextItem`、`isReadingMode` 等核心状态迁移到 store，减少 props drilling。逐步替换，不一次性重构。

---

## 六、批次 B4：P2 选择性实施

按投入产出比排序：

### B4-1 阅读辅助（P2-5）— 推荐优先

**Bionic Reading**（`ReadingArea.svelte`）：
```typescript
function bionicTransform(word: string): string {
    const midpoint = Math.ceil(word.length / 2);
    return `<b>${word.slice(0, midpoint)}</b>${word.slice(midpoint)}`;
}
```

**Reading Ruler**（`ReadingArea.svelte`）：
跟随鼠标的 CSS overlay，可配置高度/颜色/透明度。

---

### B4-2 笔记抽屉（P2-7）

在 `ReadingTab.svelte` 底部添加可拖拽高度的笔记面板，内容关联到 Book/Page。

---

### B4-3 移动端适配（P2-3）

响应式 CSS + 触摸手势支持，`index.ts` 中已有 `isMobile` 检测。

---

### B4-4 TTS 多提供商（P2-4）

`TTSProvider` 接口 + 注册机制，内置 WebSpeech/EdgeTTS/自定义 三个提供商。

---

### B4-5 同步策略（P2-1/P2-2）

先用 `BackupService` 定期 JSON 导出过渡。远期考虑 WebDAV 同步 + 思源文档双写。

---

## 七、数据库版本升级策略

| 版本 | 批次 | 变更内容 |
|------|------|----------|
| v2 | 已完成 | Language 新增 `dictionaryConfigs` 字段 |
| v3 | B1 | terms 表增加 `*aliasesLc, *tags` 多值索引；新增 `readingSessions` 表 |
| v4 | B2 | 新增 `aiCache` 表 |

**升级原则**：
- 同一批次的所有 schema 变更合并在一个版本中
- 升级钩子必须幂等（多次执行结果一致）
- 测试升级路径：v2→v3、v2→v4（跳版本）

---

## 八、注意事项

1. **高亮引擎风险最高**：B2-1 是架构级改动，需先验证思源 Electron 版本的 CSS.highlights 支持，保留回退方案
2. **不建议并行开发**：B2-1（高亮重写）和 B2-2-4（AI 增强）应串行实施
3. **性能缓存策略**：`MultiwordTermIndexer` AC 自动机应惰性构建 + 语言切换时失效，`StatsService` 统计结果应定时刷新
4. **暂缓视频/字幕**：P2-6 与核心功能差异大，建议作为独立插件
5. **渐进式迁移**：全局单例不一次性重构，新增服务使用构造函数注入，旧服务保持现状
