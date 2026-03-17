# siyuan-language-learner 改进可行性评估

> 生成时间：2026-03-15
> 基于改进建议文档 `siyuan-language-learner-实施计划 - 改进.md` 的可行性分析

---

## 一、参考项目代码清单

### 1.1 LingKuma（Chrome 浏览器扩展）

**项目位置**：`E:\00Base\思源折腾\dev思源笔记\参考代码\language学习插件\LingKuma\`

**技术栈**：Chrome Extension Manifest V3 / 原生 JavaScript / IndexedDB / Webpack 5 / Express.js + MongoDB（服务端）

**关键文件与借鉴点**：

| 文件路径 | 代码量 | 核心内容 | 借鉴价值 |
|----------|--------|----------|----------|
| `background.js` | ~4343行 | IndexedDB 管理、消息路由、AI 请求代理、`ensureDB()` 初始化防护、`mergeWordRecords()` 数据合并 | 数据库就绪等待机制、数据合并策略 |
| `src/service/a2_hightlight.js` | - | **ScopeObserver 高亮引擎**：CSS Custom Highlight API + IntersectionObserver + MutationObserver + 分块处理（50节点/块、20ms间隔） | **高亮引擎架构设计**（最核心参考） |
| `src/service/a3_aiFragen.js` | - | 双 AI 系统：翻译+分析，SSE 流式传输，多供应商支持（智谱/OhMyGPT/自定义），API Key 池管理 | AI 流式传输、多供应商架构 |
| `src/service/a7_words_boom.js` | - | **句子爆破**：Shadow DOM 隔离、CSS Highlights API 句子高亮、Intl.Segmenter 分词、DPR 缩放补偿 | 句子爆破功能设计 |
| `src/service/a1_loadKnowWords.js` | - | 单词加载与高亮初始化、`highlightManager` 全局单例、`batchGetWordStatus()` 轻量批量查询 | 轻量查询接口设计 |
| `src/utils/dataAccessLayer.js` | - | 数据访问抽象层：本地/云端双写模式、`dualWrite` 配置 | 双写架构模式 |
| `src/plugin/tts.js` | - | TTS 调度器：多提供商注册（Edge TTS/Chrome TTS/MiniMaxi/自定义） | TTS 多提供商架构 |
| `src/plugin/edge_tts.js` | - | Edge TTS WebSocket 实现：`wss://speech.platform.bing.com`、多语言语音映射 | 高质量 TTS 实现 |
| `src/plugin/bionic.js` | - | Bionic Reading 模式：加粗单词前半部分 | 阅读辅助功能 |
| `src/plugin/readingRuler.js` | - | 阅读标尺：跟随鼠标的半透明行高亮覆盖层 | 阅读辅助功能 |
| `src/utils/sentenseOoOo.js` | - | TTS 同步逐词高亮：`highlightSpecificWords`、语言自适应时长 | TTS 同步高亮 |
| `src/utils/cloudAPI.js` | - | 云端 API 客户端：REST 同步、冲突解决 | 云同步参考 |
| `server/models/Word.js` | - | MongoDB 词汇数据模型：`statusHistory` 时间戳历史、`__v` 版本号 | 状态变更历史设计 |
| `server/routes/serverSync.js` | - | 服务器同步路由：merge/overwrite 两种合并模式 | 同步合并策略 |

**LingKuma 核心架构特征**：
- **有序加载链**：Content Scripts 通过 `a0`→`a7` 编号确保加载顺序
- **Shadow DOM 隔离**：所有弹窗 UI 使用 closed Shadow DOM 防止样式污染
- **三层存储**：L1 JS Map 缓存 → L2 IndexedDB → L3 MongoDB/WebDAV
- **消息总线**：`chrome.runtime.sendMessage` 中央路由器处理 40+ 种消息类型
- **CSS Custom Highlight API**：不修改 DOM 结构的高性能文本高亮

---

### 1.2 ob-ll-d7（dashell7/obsidian-language-learner）

**项目位置**：`E:\00Base\思源折腾\dev思源笔记\参考代码\language学习插件\ob-language-learner\`

**技术栈**：Obsidian 插件 / Vue 3 Composition API / Dexie（IndexedDB）/ unified + retext-english（NLCST） / ac-auto（Aho-Corasick）

**关键文件与借鉴点**：

| 文件路径 | 核心内容 | 借鉴价值 |
|----------|----------|----------|
| `src/db/idb.ts` | Dexie v2 IndexedDB schema：`*tags` 和 `*aliases` **多值索引**、`&expression` 唯一索引 | **Dexie 多值索引设计**（最核心参考） |
| `src/db/file_db.ts` | 数据访问层：Alias 缓存（5分钟 TTL）、短语 Automaton 惰性构建、`invalidateAliasCache()` 失效机制 | 缓存+失效策略 |
| `src/views/parser.ts` | NLCST 解析管道：`unified().use(retextEnglish).use(addPhrases).use(addMarkdown).use(stringfy2HTML)`、LRU 渲染缓存（30条） | 插件式解析管道模式 |
| `src/dictionary/ai/engine.ts` | AI 引擎：**`PersistentCache`** 持久化 LRU 缓存（内存+localStorage，200条）、指数退避重试（1s→2s→4s，上限15s）、分状态码中文错误提示 | **AI 缓存持久化、错误处理**（核心参考） |
| `src/views/ReadingArea.vue` | 阅读视图：分页系统、**"结束阅读并转入下一页"** 按钮（批量将 Unknown 设为 Ignore）、底部笔记抽屉 | **"结束阅读"工作流**（核心参考） |
| `src/settings.ts` | 配置体系：`function_key`（Ctrl/Alt/Meta/禁用）划词触发配置、`use_fileDB` 双重持久化开关 | 划词修饰键配置 |
| `src/views/CountBar.vue` | 实时统计栏：unknown/learn/ignore 三项统计 | 阅读统计 UI |

**ob-ll-d7 核心架构特征**：
- **双重持久化**：IndexedDB + Markdown 文件（YAML frontmatter）同时存储词条
- **NLCST 语法树**：unified 生态的学术级英文解析，天然支持句子边界
- **Dexie 多值索引**：`*aliases` 和 `*tags` 实现 O(1) 变形词和标签查询
- **AI 持久化缓存**：跨会话的 LRU 缓存，避免重复 API 调用
- **精细错误处理**：按 HTTP 状态码提供中文友好提示 + 指数退避重试

---

### 1.3 与当前项目的技术栈对比

| 维度 | siyuan-language-learner | LingKuma | ob-ll-d7 |
|------|------------------------|----------|----------|
| 宿主平台 | 思源笔记（Electron） | Chrome 浏览器 | Obsidian（Electron） |
| UI 框架 | Svelte 4 | 原生 DOM + Shadow DOM | Vue 3 |
| 数据库 | Dexie v4（IndexedDB） | 原生 IndexedDB | Dexie v2（IndexedDB） |
| 解析器 | 自研 AbstractParser（Lute 架构） | Intl.Segmenter + kuromoji | unified + retext-english |
| 短语匹配 | MultiwordTermIndexer（Aho-Corasick） | Aho-Corasick | ac-auto |
| AI 集成 | OpenAI/DeepSeek/SiliconFlow | 智谱/OhMyGPT/自定义 | OpenAI/Gemini/DeepSeek/硅基流动 |
| 高亮技术 | TreeWalker + DOM替换（`<mark>`） | CSS Custom Highlight API | span 包裹 + class 注入 |
| 运行时依赖 | dexie（唯一） | 无（原生 JS） | dexie + unified 全家桶 |

---

## 二、P0 改进可行性评估（建议纳入 M1-M2）

### P0-1 章节/文档难度统计前置

| 维度 | 评估 |
|------|------|
| **技术可行性** | **高**。已有 `RenderService.getTextItems()` 可生成完整 TextItem 列表，`StatsService` 有词条统计逻辑。只需组合调用：解析文本 → 查询已知词 → 计算未知比例/状态分布 |
| **实际价值** | **高**。用户能在开始阅读前了解文本难度，辅助选材决策 |
| **实施难度** | Low |
| **依赖关系** | 无 |
| **风险** | 低。大文本解析需异步执行并显示进度 |

**涉及文件**：
- `src\core\services\stats-service.ts` — 新增 `getTextDifficulty(text, language)` 方法
- `src\core\render\render-service.ts` — 复用 `getTextItems()` 链路
- `src\ui\tabs\BookListTab.svelte` — 展示难度指标

**技术方案**：
1. 在 `StatsService` 新增 `getTextDifficulty(text: string, language: Language)` 方法
2. 内部调用 `renderService.getTextItems()` 获取 TextItem 列表
3. 统计各 status 分布，计算 unknownRatio / learningRatio / knownRatio
4. 返回 `DifficultyStats { totalWords, uniqueWords, unknownCount, unknownRatio, statusDistribution, difficultyLevel }`
5. 在 `BookListTab` 和 `CreateBookDialog` 中调用展示

---

### P0-2 词典优先级与分组策略

| 维度 | 评估 |
|------|------|
| **技术可行性** | **高**。`DictionaryConfig` 已有 `sortOrder` 和 `type`（"term"/"sentence"）字段，`Language.dictionaryConfigs` 已支持持久化 |
| **实际价值** | 中高。分组能提升查词效率 |
| **实施难度** | Low |
| **依赖关系** | 无 |
| **风险** | 无。纯 UI 层改动 |

**涉及文件**：
- `src\ui\components\DictionaryPanel.svelte` — Tab 分组渲染
- `src\core\dictionary\engine-configs.ts` — 优先级排序逻辑
- `src\ui\settings\DictionarySettings.svelte` — 拖拽排序

**技术方案**：将 `dictConfigs` 按 `type` 分为 `termDicts` 和 `sentenceDicts` 两组，Tab 栏分区显示。

---

### P0-3 阅读统计提前落地

| 维度 | 评估 |
|------|------|
| **技术可行性** | **高**。`StatsService.getFullStats()` 已实现完整统计。核心改进是精化阅读时长和每日词汇增长记录 |
| **实际价值** | **高**。学习统计是核心激励机制 |
| **实施难度** | Low-Medium |
| **依赖关系** | 无 |
| **风险** | 阅读时长追踪需处理页面切换/后台/关闭等边界情况 |

**涉及文件**：
- `src\core\services\stats-service.ts` — 增强统计维度
- `src\adapters\repositories\database.ts` — 新增 `readingSessions` 表
- `src\ui\tabs\StatsTab.svelte` — 可视化改进

**技术方案**：新增 `ReadingSession` 模型（`{ id, startTime, endTime, languageId, bookId, wordsRead, newTermsMarked }`），数据库 v3 新增表，在 ReadingTab/BookReaderTab 的 onMount/onDestroy 中记录。

---

### P0-4 高亮引擎性能优化前置（ScopeObserver 模式）

| 维度 | 评估 |
|------|------|
| **技术可行性** | **中**。当前 `ProtyleHighlighter` 使用 TreeWalker + 正则 + DOM 替换（`<mark>` 标签），对大文档性能不佳且可能破坏 Protyle 编辑器状态。CSS Custom Highlight API 是更优方案（Chrome 105+），思源 Electron 版本通常满足 |
| **实际价值** | **高**。大文档高亮是核心体验 |
| **实施难度** | **High** |
| **依赖关系** | 无，但建议其他 P0 完成后实施 |
| **风险** | **高**。1) 需验证思源 Electron 版本兼容性；2) 从 DOM 替换迁移到 Highlight API 是架构级改动；3) 需 IntersectionObserver 分块处理大文档 |

**涉及文件**：
- `src\adapters\protyle-highlight.ts` — 完全重写为 ScopeHighlighter
- `src\adapters\siyuan-integration.ts` — 更新调用方式

**技术方案**（参考 LingKuma `a2_hightlight.js`）：
```
ScopeHighlighter
├── 检测 CSS.highlights 可用性（提供回退方案）
├── loadTermMap：仅加载 {textLc: status} 轻量结构
├── IntersectionObserver：注册所有 [data-node-id] 块，仅处理可见区域
├── processChunk：TreeWalker遍历 → 正则匹配 → 创建 Range → CSS.highlights.set()
│   ├── 分块处理：50 节点/块，20ms 间隔
│   └── 自适应延迟：处理时间 >50ms 则加倍间隔
├── MutationObserver：100ms 节流监听 DOM 变化
└── 暗色模式联动：dark- 前缀高亮组
```

---

### P0-5 Dexie 多值索引（`*aliases`, `*tags`）

| 维度 | 评估 |
|------|------|
| **技术可行性** | **高**。Dexie 原生支持多值索引（`*field` 语法）。当前变形词查询 `getTermByAlias()` 和 `getStoredTerms()` 的全表扫描可完全消除 |
| **实际价值** | **高**。变形词查询 O(N×M) → O(log N)，标签筛选从全表扫描变为索引查询 |
| **实施难度** | Medium |
| **依赖关系** | 无 |
| **风险** | 中。需处理 aliases 小写化（存储 `aliasesLc` 计算字段） |

**涉及文件**：
- `src\adapters\repositories\database.ts` — v3 升级加 `*aliasesLc, *tags` 索引
- `src\adapters\repositories\term-repository.ts` — 重写 `getTermByAlias` 和 `getStoredTerms`
- `src\core\models\term.ts` — Term 增加 `aliasesLc: string[]`

**技术方案**（参考 ob-ll-d7 `idb.ts`）：
```typescript
// database.ts v3 升级
this.version(3).stores({
    terms: "++id, languageId, textLc, status, [languageId+textLc], [languageId+status], updatedAt, nextReviewAt, *aliasesLc, *tags",
}).upgrade(tx => {
    return tx.table("terms").toCollection().modify(term => {
        term.aliasesLc = (term.aliases || []).map((a: string) => a.toLowerCase());
    });
});

// term-repository.ts 优化后
async getTermByAlias(aliasLc: string): Promise<Term | undefined> {
    return db.terms.where("aliasesLc").equals(aliasLc).first();  // O(log N)
}
```

---

### P0-6 数据库就绪等待+超时机制

| 维度 | 评估 |
|------|------|
| **技术可行性** | **高**。Dexie 的 `db.open()` 返回 Promise，配合 `Promise.race()` 实现超时 |
| **实际价值** | 中。防止 IndexedDB 不可用时无提示失败 |
| **实施难度** | Low |
| **依赖关系** | 无 |
| **风险** | 低 |

**涉及文件**：
- `src\adapters\repositories\database.ts` — 增加 `ensureReady()` 方法
- `src\index.ts` — 在 `onload()` 中调用

**技术方案**（参考 LingKuma `background.js` 的 `ensureDB()`）：
```typescript
export async function ensureReady(timeoutMs: number = 5000): Promise<void> {
    const openPromise = db.open();
    const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("数据库连接超时")), timeoutMs)
    );
    await Promise.race([openPromise, timeoutPromise]);
}
```

---

## 三、P1 改进可行性评估（建议纳入 M2-M3）

### P1-1 多来源导入 → 统一落为思源文档

| 维度 | 评估 |
|------|------|
| **技术可行性** | 高。`kernel-gateway.ts` 已封装 `createDocWithMd()` API |
| **实际价值** | 高。扩大内容来源 |
| **实施难度** | Medium |
| **风险** | 网页抓取需处理 CORS；epub/pdf 解析需额外依赖 |

**涉及文件**：`book-service.ts`、`CreateBookDialog.svelte`

---

### P1-2 分页与重分页策略 + "结束阅读"工作流

| 维度 | 评估 |
|------|------|
| **技术可行性** | 高。`BookService.splitText()` 已支持三种分页模式 |
| **实际价值** | **高**。批量处理大幅提升阅读效率（Lute v3/LingQ 经典流程） |
| **实施难度** | Medium |
| **风险** | 低 |

**涉及文件**：`learner-service.ts`、`BookReaderTab.svelte`、`BulkActionBar.svelte`

**技术方案**（参考 ob-ll-d7 `ReadingArea.vue`）：阅读结束时将当前页所有 `UNKNOWN` 状态词批量设为 `WELL_KNOWN`，大幅减少后续页面的生词密度。

---

### P1-3 AI 流式传输 + 句子爆破

| 维度 | 评估 |
|------|------|
| **技术可行性** | 高。OpenAI 兼容 API 原生支持 `stream: true` |
| **实际价值** | **高**。流式输出改善等待体验，句子爆破是高价值功能 |
| **实施难度** | Medium |
| **风险** | SSE 解析需处理不完整 JSON 和网络中断 |

**涉及文件**：`ai-engine.ts`、`dictionary-engine.ts`、`DictionaryPanel.svelte`

**技术方案**（参考 LingKuma `a3_aiFragen.js`）：使用 `fetch` + `response.body.getReader()` 读取 SSE，逐 chunk 解析 `data: {...}` 行，通过 `onChunk` 回调实时更新 UI。

---

### P1-4 AI 查询持久化缓存

| 维度 | 评估 |
|------|------|
| **技术可行性** | 高。当前 `DictionaryPanel` 有内存级缓存 |
| **实际价值** | **高**。避免重复 API 调用（省钱），加速重复查词 |
| **实施难度** | Low-Medium |
| **依赖关系** | P0-5（数据库升级） |
| **风险** | 缓存键需包含 prompt 版本号 |

**涉及文件**：`database.ts`（新增 `aiCache` 表）、新增 `ai-cache-service.ts`、`ai-engine.ts`

**技术方案**（参考 ob-ll-d7 `PersistentCache`）：使用 Dexie 表存储 AI 缓存（比 localStorage 更可靠、容量更大），7 天 TTL + LRU 淘汰。

---

### P1-5 AI 错误友好提示 + 重试机制

| 维度 | 评估 |
|------|------|
| **技术可行性** | 高 |
| **实际价值** | 中 |
| **实施难度** | Low |
| **风险** | 无。注意 4xx 错误不应重试 |

**涉及文件**：`ai-engine.ts`

**技术方案**（参考 ob-ll-d7 `engine.ts`）：指数退避重试（1s→2s→4s，仅 5xx/429），分状态码中文提示（401=Key无效、429=频率过高等）。

---

### P1-6 状态变更历史（statusHistory）

| 维度 | 评估 |
|------|------|
| **技术可行性** | 高 |
| **实际价值** | 中。支持学习轨迹回溯、撤销误操作 |
| **实施难度** | Low |
| **风险** | 历史记录增长需限制（建议最近 50 条） |

**涉及文件**：`term.ts`、`learner-service.ts`、`TermDetailDialog.svelte`

**技术方案**（参考 LingKuma `Word.js` 的 `statusHistory`）：`statusHistory: Array<{ status: TermStatus; timestamp: number }>`，在 `updateTermStatus()` 中追加记录。

---

### P1-7 解析管道后处理插件 + 缩写词例外处理

| 维度 | 评估 |
|------|------|
| **技术可行性** | 中。需在解析器和渲染之间插入后处理管道 |
| **实际价值** | 中。处理 "Mr." "U.S.A." 等缩写避免误分句 |
| **实施难度** | Medium |
| **风险** | 后处理管道设计需避免过度工程 |

**涉及文件**：`abstract-parser.ts`、`space-delimited-parser.ts`、`render-service.ts`

**技术方案**（参考 ob-ll-d7 `parser.ts` 的 `.use()` 管道模式）：内置常见缩写词列表，在分句时排除。

---

### P1-8 划词搜索修饰键配置

| 维度 | 评估 |
|------|------|
| **技术可行性** | 高 |
| **实际价值** | 中。减少右键菜单操作步骤 |
| **实施难度** | Low |
| **风险** | 需避免与思源自身快捷键冲突 |

**涉及文件**：`hotkey-service.ts`、`siyuan-integration.ts`

**技术方案**（参考 ob-ll-d7 `settings.ts` 的 `function_key`）：配置修饰键（Ctrl/Alt/Meta/禁用），通过 `mouseup` 事件监听触发查词。

---

## 四、P2 改进可行性评估（建议纳入 M3-M4）

### P2-1 分层同步策略（JSON → WebDAV → 双写）

| 维度 | 评估 |
|------|------|
| **技术可行性** | 中 |
| **实施难度** | High |
| **风险** | **高**。并发冲突、数据一致性是经典分布式难题 |

**建议**：先用 `BackupService` 的定期 JSON 导出过渡，远期引入 WebDAV。

---

### P2-2 双重持久化（IndexedDB + 思源文档实时双写）

| 维度 | 评估 |
|------|------|
| **技术可行性** | 中。思源提供 `createDocWithMd/updateBlock` API |
| **实施难度** | High |
| **风险** | **高**。写入频率控制、批量同步性能 |

**涉及文件**：`term-repository.ts`、`kernel-gateway.ts`

---

### P2-3 移动端交互适配

| 维度 | 评估 |
|------|------|
| **技术可行性** | 中。`index.ts` 已检测 `isMobile` |
| **实施难度** | Medium |
| **风险** | Svelte 组件需大面积 CSS 调整 |

---

### P2-4 TTS 多提供商 + 同步高亮

| 维度 | 评估 |
|------|------|
| **技术可行性** | 中 |
| **实施难度** | High |
| **风险** | Edge TTS WebSocket 可能因 API 变化不稳定 |

**涉及文件**：`tts-service.ts`

**技术方案**（参考 LingKuma `tts.js` + `edge_tts.js`）：`TTSProvider` 接口 + 多提供商注册。

---

### P2-5 阅读辅助功能（Bionic Reading / Reading Ruler）

| 维度 | 评估 |
|------|------|
| **技术可行性** | **高** |
| **实施难度** | **Low** |
| **风险** | 无 |

**涉及文件**：`ReadingArea.svelte`

**技术方案**（参考 LingKuma `bionic.js` + `readingRuler.js`）：
- Bionic Reading：`<b>${word.slice(0, midpoint)}</b>${word.slice(midpoint)}`
- Reading Ruler：跟随鼠标的 CSS overlay

---

### P2-6 视频/字幕学习集成

| 维度 | 评估 |
|------|------|
| **技术可行性** | **低-中** |
| **实施难度** | High |
| **风险** | **高**。视频播放器选型、思源 iframe 限制 |

**建议**：暂缓。与核心阅读功能差异大，建议作为独立插件。

---

### P2-7 阅读内笔记抽屉

| 维度 | 评估 |
|------|------|
| **技术可行性** | 高 |
| **实施难度** | Medium |
| **风险** | 低。注意不与 DictionaryPanel 竞争空间 |

**涉及文件**：`ReadingTab.svelte`

**技术方案**（参考 ob-ll-d7 `ReadingArea.vue` 的 `NDrawer`）：底部可调节高度的笔记面板。

---

## 五、已知问题修复评估

| 问题 | 当前状态 | 建议方案 | 难度 | 批次 |
|------|----------|----------|------|------|
| searchTerms 全表加载 | `toArray()` 后内存 filter | `where().filter()` 链式查询 | Med | B1 |
| 变形词查询 O(N×M) | 双重循环全表匹配 | P0-5 多值索引直接解决 | Med | B1 |
| CSV 导入逐条保存 | 逐行 `saveTerm()` | `db.terms.bulkPut()` + 事务 | Low | B0 |
| markdownToPlainText 重复 | BookService 和 SiyuanIntegration 各一份 | 提取到 `core/utils/markdown-utils.ts` | 极低 | B0 |
| 无测试代码 | 无测试框架 | 引入 vitest，先覆盖核心算法 | Med | B0 |
| API 引擎类型未实现 | `"api"` 类型声明但无实现 | 实现或删除 | Low | B3 |
| Store 未被广泛使用 | writable store 定义但组件用本地状态 | 统一状态管理 | Med | B3 |

---

## 六、可行性评估总表

| 改进项 | 可行性 | 价值 | 难度 | 依赖 | 风险 | 建议批次 |
|--------|--------|------|------|------|------|----------|
| **P0-1** 难度统计 | 高 | 高 | Low | 无 | 低 | B1 |
| **P0-2** 词典分组 | 高 | 中高 | Low | 无 | 无 | B1 |
| **P0-3** 阅读统计增强 | 高 | 高 | Low-Med | 无 | 低 | B1 |
| **P0-4** 高亮引擎重写 | 中 | 高 | High | 无 | **高** | B2 |
| **P0-5** Dexie 多值索引 | 高 | 高 | Med | 无 | 中 | B1 |
| **P0-6** 数据库就绪等待 | 高 | 中 | Low | 无 | 低 | B0 |
| **P1-1** 多来源导入 | 高 | 高 | Med | 无 | 中 | B3 |
| **P1-2** "结束阅读"工作流 | 高 | 高 | Med | 无 | 低 | B3 |
| **P1-3** AI 流式传输 | 高 | 高 | Med | 无 | 中 | B2 |
| **P1-4** AI 缓存持久化 | 高 | 高 | Low-Med | P0-5 | 低 | B2 |
| **P1-5** AI 错误提示+重试 | 高 | 中 | Low | 无 | 无 | B2 |
| **P1-6** 状态变更历史 | 高 | 中 | Low | 无 | 低 | B2 |
| **P1-7** 解析后处理+缩写 | 中 | 中 | Med | 无 | 中 | B3 |
| **P1-8** 划词修饰键 | 高 | 中 | Low | 无 | 低 | B3 |
| **P2-1** 分层同步策略 | 中 | 高 | High | P0-6 | **高** | B4 |
| **P2-2** 双重持久化 | 中 | 高 | High | P2-1 | **高** | B4 |
| **P2-3** 移动端适配 | 中 | 高 | Med | 无 | 中 | B4 |
| **P2-4** TTS 多提供商 | 中 | 中高 | High | 无 | 中 | B4 |
| **P2-5** 阅读辅助 | 高 | 中 | Low | 无 | 无 | B4 |
| **P2-6** 视频/字幕 | 低-中 | 高 | High | P1-2 | **高** | **暂缓** |
| **P2-7** 笔记抽屉 | 高 | 中 | Med | 无 | 低 | B4 |
