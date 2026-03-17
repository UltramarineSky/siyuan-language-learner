# siyuan-language-learner 改进可行性评估与实施计划

## 一、可行性评估总表

| 改进项 | 可行性 | 价值 | 难度 | 依赖 | 风险 | 批次 |
|--------|--------|------|------|------|------|------|
| **P0-1** 难度统计 | 高 | 高 | Low | 无 | 低 | B1 |
| **P0-2** 词典分组 | 高 | 中高 | Low | 无 | 无 | B1 |
| **P0-3** 阅读统计增强 | 高 | 高 | Low-Med | 无 | 低 | B1 |
| **P0-4** 高亮引擎重写 | 中 | 高 | High | 无 | **高** | B2 |
| **P0-5** Dexie多值索引 | 高 | 高 | Med | 无 | 中 | B1 |
| **P0-6** 数据库就绪等待 | 高 | 中 | Low | 无 | 低 | B0 |
| **P1-1** 多来源导入 | 高 | 高 | Med | 无 | 中 | B3 |
| **P1-2** "结束阅读"工作流 | 高 | 高 | Med | 无 | 低 | B3 |
| **P1-3** AI流式传输 | 高 | 高 | Med | 无 | 中 | B2 |
| **P1-4** AI缓存持久化 | 高 | 高 | Low-Med | P0-5 | 低 | B2 |
| **P1-5** AI错误提示+重试 | 高 | 中 | Low | 无 | 无 | B2 |
| **P1-6** 状态变更历史 | 高 | 中 | Low | 无 | 低 | B2 |
| **P1-7** 解析后处理+缩写 | 中 | 中 | Med | 无 | 中 | B3 |
| **P1-8** 划词修饰键 | 高 | 中 | Low | 无 | 低 | B3 |
| **P2-1** 分层同步策略 | 中 | 高 | High | P0-6 | **高** | B4 |
| **P2-2** 双重持久化 | 中 | 高 | High | P2-1 | **高** | B4 |
| **P2-3** 移动端适配 | 中 | 高 | Med | 无 | 中 | B4 |
| **P2-4** TTS多提供商 | 中 | 中高 | High | 无 | 中 | B4 |
| **P2-5** 阅读辅助 | 高 | 中 | Low | 无 | 无 | B4 |
| **P2-6** 视频/字幕 | 低-中 | 高 | High | P1-2 | **高** | **暂缓** |
| **P2-7** 笔记抽屉 | 高 | 中 | Med | 无 | 低 | B4 |
| 已知问题: searchTerms | - | - | Med | - | - | B1 |
| 已知问题: 变形词O(NM) | - | - | Med | - | - | B1 |
| 已知问题: CSV逐条保存 | - | - | Low | - | - | B0 |
| 已知问题: md去重 | - | - | 极低 | - | - | B0 |
| 已知问题: 无测试 | - | - | Med | - | - | B0 |
| 已知问题: API引擎未实现 | - | - | Low | - | - | B3 |
| 已知问题: Store未用 | - | - | Med | - | - | B3 |

## 二、分批实施方案

### 批次 B0：基础设施修复

**目标**：建立测试框架，修复低成本高收益问题。

| # | 改进项 | 涉及文件 |
|---|--------|----------|
| 1 | 引入 vitest 测试框架 | `package.json`, 新建 `vitest.config.ts` |
| 2 | markdownToPlainText 去重 | 提取到 `src\core\utils\markdown-utils.ts`，修改 `book-service.ts`, `siyuan-integration.ts` |
| 3 | CSV 导入批量化（`bulkPut` + 事务） | `src\core\services\import-export-service.ts` |
| 4 | P0-6 数据库就绪等待 | `src\adapters\repositories\database.ts`, `src\index.ts` |
| 5 | 核心算法单元测试 | 新建 `src\__tests__\` 覆盖 calculateTextItems/MultiwordIndexer/ReviewScheduler |

### 批次 B1：P0 核心优化

**目标**：数据库性能优化 + 功能增强。

| # | 改进项 | 涉及文件 | 关键技术 |
|---|--------|----------|----------|
| 1 | P0-5 多值索引 + 变形词优化 | `database.ts`(v3升级), `term-repository.ts`, `term.ts` | `*aliasesLc, *tags` 索引，`getTermByAlias` 改为索引查询 |
| 2 | searchTerms 优化 | `term-repository.ts` | `where().filter()` 替代全表 `toArray()` |
| 3 | P0-1 文本难度统计 | `stats-service.ts`, `BookListTab.svelte`, `CreateBookDialog.svelte` | 新增 `getTextDifficulty()` |
| 4 | P0-2 词典分组 | `DictionaryPanel.svelte`, `engine-configs.ts` | 按 type(term/sentence) 分组 Tab |
| 5 | P0-3 阅读会话记录 | `database.ts`(readingSessions表), `stats-service.ts`, `StatsTab.svelte` | `ReadingSession` 模型 |

**B1-1 数据库 v3 升级关键**：
```typescript
this.version(3).stores({
    terms: "++id, languageId, textLc, status, [languageId+textLc], [languageId+status], updatedAt, nextReviewAt, *aliasesLc, *tags",
    readingSessions: "++id, languageId, bookId, startTime"
}).upgrade(tx => {
    return tx.table("terms").toCollection().modify(term => {
        term.aliasesLc = (term.aliases || []).map(a => a.toLowerCase());
    });
});
```

### 批次 B2：高亮引擎 + AI 增强

**目标**：架构级高亮升级，AI 体验提升。

| # | 改进项 | 涉及文件 | 关键技术 |
|---|--------|----------|----------|
| 1 | P0-4 高亮引擎重写 | `protyle-highlight.ts` 完全重写 | CSS Custom Highlight API + IntersectionObserver + MutationObserver + 分块50节点/20ms |
| 2 | P1-3 AI 流式传输 | `ai-engine.ts`, `DictionaryPanel.svelte` | `response.body.getReader()` + SSE 解析 + `onChunk` 回调 |
| 3 | P1-4 AI 缓存持久化 | `database.ts`(v4), 新增 `ai-cache-service.ts`, `ai-engine.ts` | `aiCache` 表 + LRU 淘汰 + 7天TTL |
| 4 | P1-5 AI 错误处理 | `ai-engine.ts` | 指数退避重试(1s→2s→4s，仅5xx/429)，分状态码中文提示 |
| 5 | P1-6 状态变更历史 | `term.ts`, `learner-service.ts`, `TermDetailDialog.svelte` | `statusHistory: StatusChange[]` 字段，限制50条 |

**B2-1 ScopeHighlighter 核心架构**：
```typescript
class ScopeHighlighter {
    private highlights: Map<string, Highlight>;   // status -> Highlight
    private observer: IntersectionObserver;        // 可见性监控
    private mutOb: MutationObserver;               // DOM变更监听(100ms节流)
    private termMap: Map<string, TermStatus>;      // 轻量词条缓存

    highlightProtyle(protyleEl): void {
        // 1. 检测 CSS.highlights 可用性（回退方案保留）
        // 2. loadTermMap：仅加载 {textLc: status} 轻量结构
        // 3. IntersectionObserver 注册所有 [data-node-id] 块
        // 4. processChunk: TreeWalker遍历 → 正则匹配 → 创建 Range → CSS.highlights.set()
        // 5. MutationObserver 100ms 节流重算变更区域
    }
}
```

### 批次 B3：P1 后半 + 代码质量

| # | 改进项 | 涉及文件 |
|---|--------|----------|
| 1 | P1-2 "结束阅读"工作流 | `learner-service.ts`, `BookReaderTab.svelte` |
| 2 | P1-7 缩写词例外处理 | `space-delimited-parser.ts` |
| 3 | P1-8 划词搜索修饰键 | `hotkey-service.ts`, `siyuan-integration.ts` |
| 4 | API 引擎实现或删除 | `dictionary-engine.ts` |
| 5 | Store 统一状态管理 | `store.ts`, 各 Tab/Component |

### 批次 B4：P2 选择性实施

按投入产出比排序：

| # | 改进项 | 难度 | 推荐原因 |
|---|--------|------|----------|
| 1 | P2-5 阅读辅助(Bionic/Ruler) | Low | 实现简单 + 体验加分 |
| 2 | P2-7 笔记抽屉 | Med | 架构适配好 |
| 3 | P2-3 移动端适配 | Med | 扩大使用场景 |
| 4 | P2-4 TTS 多提供商 | High | 提升听读体验 |
| 5 | P2-1/2 同步策略 | High | 长期需求，先用 BackupService JSON 导出过渡 |

**暂缓**：P2-6 视频/字幕（与核心功能差异大，建议独立插件）

## 三、关键文件清单

以下是改进计划涉及的核心文件：

- `src\adapters\repositories\database.ts` — 数据库 schema 升级中枢（v3多值索引+v4 AI缓存表）
- `src\adapters\repositories\term-repository.ts` — 性能优化核心（searchTerms/变形词查询）
- `src\adapters\protyle-highlight.ts` — 高亮引擎重写目标
- `src\core\dictionary\engines\ai-engine.ts` — AI 流式/缓存/重试
- `src\core\services\stats-service.ts` — 难度统计/阅读统计扩展
- `src\core\models\term.ts` — 新增 aliasesLc/statusHistory 字段
- `src\core\services\learner-service.ts` — 状态变更历史记录/结束阅读批量标记
- `src\ui\components\DictionaryPanel.svelte` — 词典分组/AI流式渲染
- `src\ui\tabs\BookReaderTab.svelte` — 结束阅读工作流
- `src\ui\tabs\StatsTab.svelte` — 阅读统计/难度指标展示

## 四、注意事项

1. **数据库升级策略**：B1(v3) 和 B2(v4) 的 schema 变更各集中在一次 PR 中，升级钩子必须幂等
2. **高亮引擎风险**：CSS Custom Highlight API 需验证思源 Electron 版本兼容性（Chrome 105+），保留 <mark> 回退方案
3. **不建议同时做**：B2-1(高亮重写) 和 B2-2-4(AI增强) 应串行实施，避免调试困难
4. **性能缓存策略**：`MultiwordTermIndexer` AC 自动机和 `StatsService` 统计结果应引入缓存 + 失效机制

## 五、输出文件规划

将以下文档写入 `E:\00Base\思源折腾\dev思源笔记\siyuan-language-learner\docs\`：

1. **`docs\siyuan-language-learner-改进评估.md`**
   - 参考项目代码清单（LingKuma + ob-ll-d7 的关键文件路径和分析）
   - 每项改进的详细可行性评估（技术方案、涉及文件、风险）
   - 可行性评估总表

2. **`docs\siyuan-language-learner-改进实施计划.md`**
   - 分批实施路线图（B0-B4）
   - 每批次的具体代码级方案
   - 数据库升级策略
   - 注意事项
