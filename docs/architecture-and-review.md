# 思源语言学习插件：现有功能与实现架构（源码导向）

> 说明：以源码为准，README 仅作为背景参考。

## 1. 总体架构（分层与职责）

**入口层（Plugin 生命周期 + UI 容器）**

- 插件入口：注册 Tab、命令、顶栏按钮、初始化数据库、解析器、词典引擎、思源深度集成。
- 入口文件：[`src/index.ts`](siyuan-language-learner/src/index.ts:1)

**适配层（SiYuan/IndexedDB/Editor）**

- 思源 API 封装：[`src/adapters/kernel-gateway.ts`](siyuan-language-learner/src/adapters/kernel-gateway.ts:1)
- 插件设置持久化封装：[`src/adapters/plugin-gateway.ts`](siyuan-language-learner/src/adapters/plugin-gateway.ts:1)
- 思源深度集成（菜单/命令/高亮/划词）：[`src/adapters/siyuan-integration.ts`](siyuan-language-learner/src/adapters/siyuan-integration.ts:1)
- Protyle 高亮系统：[`src/adapters/protyle-highlight.ts`](siyuan-language-learner/src/adapters/protyle-highlight.ts:1)
- Protyle 生命周期管理：[`src/adapters/protyle-manager.ts`](siyuan-language-learner/src/adapters/protyle-manager.ts:1)

**领域核心（模型 + 服务）**

- 语言/词条/书籍/页面模型：
  - [`src/core/models/language.ts`](siyuan-language-learner/src/core/models/language.ts:1)
  - [`src/core/models/term.ts`](siyuan-language-learner/src/core/models/term.ts:1)
  - [`src/core/models/book.ts`](siyuan-language-learner/src/core/models/book.ts:1)
  - [`src/core/models/page.ts`](siyuan-language-learner/src/core/models/page.ts:1)
- 解析器体系：注册表 + 内置解析器
  - Registry：[`src/core/parse/registry.ts`](siyuan-language-learner/src/core/parse/registry.ts:1)
  - 内置解析器注册：[`src/core/parse/builtin.ts`](siyuan-language-learner/src/core/parse/builtin.ts:1)
  - 英文/空格类：[`src/core/parse/space-delimited-parser.ts`](siyuan-language-learner/src/core/parse/space-delimited-parser.ts:1)
  - 中文分词：[`src/core/parse/chinese-parser.ts`](siyuan-language-learner/src/core/parse/chinese-parser.ts:1)
  - 日语分词：[`src/core/parse/japanese-parser.ts`](siyuan-language-learner/src/core/parse/japanese-parser.ts:1)
  - 古汉语逐字：[`src/core/parse/character-parser.ts`](siyuan-language-learner/src/core/parse/character-parser.ts:1)
- 渲染链路：text → tokens → TextItem
  - 渲染服务：[`src/core/render/render-service.ts`](siyuan-language-learner/src/core/render/render-service.ts:1)
  - TextItem 计算算法：[`src/core/render/calculate-textitems.ts`](siyuan-language-learner/src/core/render/calculate-textitems.ts:1)
  - 多词索引器（Aho-Corasick）：[`src/core/render/multiword-indexer.ts`](siyuan-language-learner/src/core/render/multiword-indexer.ts:1)
- 词典引擎：Iframe + AI
  - 引擎接口：[`src/core/dictionary/dictionary-engine.ts`](siyuan-language-learner/src/core/dictionary/dictionary-engine.ts:1)
  - 注册表：[`src/core/dictionary/dictionary-registry.ts`](siyuan-language-learner/src/core/dictionary/dictionary-registry.ts:1)
  - 默认配置 + 注册：[`src/core/dictionary/engine-configs.ts`](siyuan-language-learner/src/core/dictionary/engine-configs.ts:1)
  - Iframe 引擎：[`src/core/dictionary/engines/iframe-engine.ts`](siyuan-language-learner/src/core/dictionary/engines/iframe-engine.ts:1)
  - AI 引擎（流式+重试+缓存）：[`src/core/dictionary/engines/ai-engine.ts`](siyuan-language-learner/src/core/dictionary/engines/ai-engine.ts:1)
- 关键业务服务：
  - 学习/词条状态：[`src/core/services/learner-service.ts`](siyuan-language-learner/src/core/services/learner-service.ts:1)
  - 书籍与分页：[`src/core/services/book-service.ts`](siyuan-language-learner/src/core/services/book-service.ts:1)
  - 复习调度（简化 FSRS）：[`src/core/services/review-scheduler.ts`](siyuan-language-learner/src/core/services/review-scheduler.ts:1)
  - 统计：[`src/core/services/stats-service.ts`](siyuan-language-learner/src/core/services/stats-service.ts:1)
  - 导入导出：[`src/core/services/import-export-service.ts`](siyuan-language-learner/src/core/services/import-export-service.ts:1)
  - Anki 导出：[`src/core/services/anki-export-service.ts`](siyuan-language-learner/src/core/services/anki-export-service.ts:1)
  - AI 缓存：[`src/core/services/ai-cache-service.ts`](siyuan-language-learner/src/core/services/ai-cache-service.ts:1)
  - 备份恢复：[`src/core/services/backup-service.ts`](siyuan-language-learner/src/core/services/backup-service.ts:1)
  - TTS 朗读：[`src/core/services/tts-service.ts`](siyuan-language-learner/src/core/services/tts-service.ts:1)
  - 快捷键：[`src/core/services/hotkey-service.ts`](siyuan-language-learner/src/core/services/hotkey-service.ts:1)
  - 调试：[`src/core/services/debug-service.ts`](siyuan-language-learner/src/core/services/debug-service.ts:1)

**数据访问层（Repository）**

- Dexie 数据库定义与迁移：[`src/adapters/repositories/database.ts`](siyuan-language-learner/src/adapters/repositories/database.ts:1)
- 语言/词条/书籍/阅读会话存储：
  - 语言：[`src/adapters/repositories/language-repository.ts`](siyuan-language-learner/src/adapters/repositories/language-repository.ts:1)
  - 词条：[`src/adapters/repositories/term-repository.ts`](siyuan-language-learner/src/adapters/repositories/term-repository.ts:1)
  - 书籍：[`src/adapters/repositories/book-repository.ts`](siyuan-language-learner/src/adapters/repositories/book-repository.ts:1)
  - 阅读会话：[`src/adapters/repositories/reading-session-repository.ts`](siyuan-language-learner/src/adapters/repositories/reading-session-repository.ts:1)

**UI 层（Svelte）**

- 学习中心入口容器（多视图切换）：[`src/ui/tabs/ReadingTab.svelte`](siyuan-language-learner/src/ui/tabs/ReadingTab.svelte:1)
- 阅读区域：[`src/ui/components/ReadingArea.svelte`](siyuan-language-learner/src/ui/components/ReadingArea.svelte:1)
- 词典面板：[`src/ui/components/DictionaryPanel.svelte`](siyuan-language-learner/src/ui/components/DictionaryPanel.svelte:1)
- 词条弹窗：[`src/ui/components/TermPopup.svelte`](siyuan-language-learner/src/ui/components/TermPopup.svelte:1)
- 书籍阅读与管理：
  - 列表：[`src/ui/tabs/BookListTab.svelte`](siyuan-language-learner/src/ui/tabs/BookListTab.svelte:1)
  - 阅读：[`src/ui/tabs/BookReaderTab.svelte`](siyuan-language-learner/src/ui/tabs/BookReaderTab.svelte:1)
  - 创建书籍：[`src/ui/dialogs/CreateBookDialog.svelte`](siyuan-language-learner/src/ui/dialogs/CreateBookDialog.svelte:1)
- 词库：[`src/ui/tabs/VocabularyTab.svelte`](siyuan-language-learner/src/ui/tabs/VocabularyTab.svelte:1)
- 复习：[`src/ui/tabs/ReviewTab.svelte`](siyuan-language-learner/src/ui/tabs/ReviewTab.svelte:1)
- 统计：[`src/ui/tabs/StatsTab.svelte`](siyuan-language-learner/src/ui/tabs/StatsTab.svelte:1)
- 设置面板：[`src/ui/settings/SettingsPanel.svelte`](siyuan-language-learner/src/ui/settings/SettingsPanel.svelte:1)

---

## 2. 数据流（关键链路）

### 2.1 插件启动与初始化

1. 初始化调试服务与配置 → 数据库连接 → 注册解析器/词典 → 初始化语言预设 → 注册思源集成。
2. 入口：[`src/index.ts`](siyuan-language-learner/src/index.ts:32)

**关键数据流**

- `ensureReady()` 打开 Dexie DB，并设置超时保护：[`src/adapters/repositories/database.ts`](siyuan-language-learner/src/adapters/repositories/database.ts:88)
- 解析器注册：[`src/core/parse/builtin.ts`](siyuan-language-learner/src/core/parse/builtin.ts:13)
- 词典引擎注册：[`src/core/dictionary/engine-configs.ts`](siyuan-language-learner/src/core/dictionary/engine-configs.ts:15)
- 语言预置写入：[`src/adapters/repositories/language-repository.ts`](siyuan-language-learner/src/adapters/repositories/language-repository.ts:44)

### 2.2 文本阅读链路

**输入来源**

- 学习中心手动输入 → “开始阅读”创建学习文档并打开：
  - [`src/ui/tabs/ReadingTab.svelte`](siyuan-language-learner/src/ui/tabs/ReadingTab.svelte:206)
- 思源菜单：块/文档扫描/右键查词 → `openTab` 传入 `initialText`/`initialBookId`：
  - [`src/adapters/siyuan-integration.ts`](siyuan-language-learner/src/adapters/siyuan-integration.ts:264)

**渲染链路**

```
text -> parser.getParsedTokens() -> TermRepository.getStoredTerms()
     -> MultiwordTermIndexer -> calculateTextItems()
     -> paragraphs -> ReadingArea UI
```

- 渲染服务：[`src/core/render/render-service.ts`](siyuan-language-learner/src/core/render/render-service.ts:20)
- TextItem 计算：[`src/core/render/calculate-textitems.ts`](siyuan-language-learner/src/core/render/calculate-textitems.ts:60)
- UI 渲染组件：[`src/ui/components/ReadingArea.svelte`](siyuan-language-learner/src/ui/components/ReadingArea.svelte:1)

### 2.3 词条状态更新

- 阅读区点击 → 弹窗/快捷键 → `LearnerService.updateTermStatus`
- 入口：[`src/ui/components/TermPopup.svelte`](siyuan-language-learner/src/ui/components/TermPopup.svelte:1)
- 逻辑：[`src/core/services/learner-service.ts`](siyuan-language-learner/src/core/services/learner-service.ts:48)
- 状态历史记录：[`src/core/models/term.ts`](siyuan-language-learner/src/core/models/term.ts:190)

### 2.4 词典查询

- UI 侧栏触发 AI 或 iframe 查询 → DictionaryRegistry
- UI：[`src/ui/components/DictionaryPanel.svelte`](siyuan-language-learner/src/ui/components/DictionaryPanel.svelte:67)
- 注册表：[`src/core/dictionary/dictionary-registry.ts`](siyuan-language-learner/src/core/dictionary/dictionary-registry.ts:30)
- AI 引擎（流式、重试、缓存）：[`src/core/dictionary/engines/ai-engine.ts`](siyuan-language-learner/src/core/dictionary/engines/ai-engine.ts:96)
- AI 缓存：[`src/core/services/ai-cache-service.ts`](siyuan-language-learner/src/core/services/ai-cache-service.ts:21)

### 2.5 书籍管理与阅读会话

- 书籍创建与分页：[`src/core/services/book-service.ts`](siyuan-language-learner/src/core/services/book-service.ts:26)
- 页面阅读与会话记录：[`src/ui/tabs/BookReaderTab.svelte`](siyuan-language-learner/src/ui/tabs/BookReaderTab.svelte:83)
- 阅读会话表：[`src/adapters/repositories/reading-session-repository.ts`](siyuan-language-learner/src/adapters/repositories/reading-session-repository.ts:1)

### 2.6 复习调度

- ReviewTab 加载 due + new → `ReviewScheduler.recordReview()` → 更新 FSRS 字段和状态。
- UI：[`src/ui/tabs/ReviewTab.svelte`](siyuan-language-learner/src/ui/tabs/ReviewTab.svelte:45)
- 调度器：[`src/core/services/review-scheduler.ts`](siyuan-language-learner/src/core/services/review-scheduler.ts:64)

### 2.7 数据导入导出/备份

- CSV 导入导出：[`src/core/services/import-export-service.ts`](siyuan-language-learner/src/core/services/import-export-service.ts:44)
- 备份恢复：[`src/core/services/backup-service.ts`](siyuan-language-learner/src/core/services/backup-service.ts:47)
- UI 对话框：[`src/ui/dialogs/ImportDialog.svelte`](siyuan-language-learner/src/ui/dialogs/ImportDialog.svelte:1)、[`src/ui/dialogs/ExportDialog.svelte`](siyuan-language-learner/src/ui/dialogs/ExportDialog.svelte:1)、[`src/ui/dialogs/BackupDialog.svelte`](siyuan-language-learner/src/ui/dialogs/BackupDialog.svelte:1)

---

## 3. 关键模块/入口清单（Claude 快速定位）

**插件生命周期入口**

- [`src/index.ts`](siyuan-language-learner/src/index.ts:1)

**核心业务入口**

- 阅读渲染：[`src/core/render/render-service.ts`](siyuan-language-learner/src/core/render/render-service.ts:17)
- 学习/词条状态：[`src/core/services/learner-service.ts`](siyuan-language-learner/src/core/services/learner-service.ts:12)
- 书籍：[`src/core/services/book-service.ts`](siyuan-language-learner/src/core/services/book-service.ts:22)
- 复习：[`src/core/services/review-scheduler.ts`](siyuan-language-learner/src/core/services/review-scheduler.ts:58)
- 统计：[`src/core/services/stats-service.ts`](siyuan-language-learner/src/core/services/stats-service.ts:113)
- 词典：[`src/core/dictionary/dictionary-registry.ts`](siyuan-language-learner/src/core/dictionary/dictionary-registry.ts:16)

**UI 入口**

- 学习中心容器：[`src/ui/tabs/ReadingTab.svelte`](siyuan-language-learner/src/ui/tabs/ReadingTab.svelte:1)
- 阅读区：[`src/ui/components/ReadingArea.svelte`](siyuan-language-learner/src/ui/components/ReadingArea.svelte:1)
- 词典侧栏：[`src/ui/components/DictionaryPanel.svelte`](siyuan-language-learner/src/ui/components/DictionaryPanel.svelte:1)
- 书籍阅读：[`src/ui/tabs/BookReaderTab.svelte`](siyuan-language-learner/src/ui/tabs/BookReaderTab.svelte:1)
- 词库：[`src/ui/tabs/VocabularyTab.svelte`](siyuan-language-learner/src/ui/tabs/VocabularyTab.svelte:1)
- 复习：[`src/ui/tabs/ReviewTab.svelte`](siyuan-language-learner/src/ui/tabs/ReviewTab.svelte:1)
- 统计：[`src/ui/tabs/StatsTab.svelte`](siyuan-language-learner/src/ui/tabs/StatsTab.svelte:1)

---

## 4. 扩展点（可插拔/可配置）

**解析器扩展**

- 新增解析器：实现 `AbstractParser`，注册到 `ParserRegistry`。
- 入口：[`src/core/parse/abstract-parser.ts`](siyuan-language-learner/src/core/parse/abstract-parser.ts:15)
- 注册：[`src/core/parse/registry.ts`](siyuan-language-learner/src/core/parse/registry.ts:15)

**词典引擎扩展**

- 新增引擎：实现 `DictionaryEngine`，注册到 `DictionaryRegistry`。
- 接口：[`src/core/dictionary/dictionary-engine.ts`](siyuan-language-learner/src/core/dictionary/dictionary-engine.ts:67)
- 注册：[`src/core/dictionary/dictionary-registry.ts`](siyuan-language-learner/src/core/dictionary/dictionary-registry.ts:19)

**词典配置扩展（每语言可配置）**

- 配置持久化在 `Language.dictionaryConfigs`：[`src/core/models/language.ts`](siyuan-language-learner/src/core/models/language.ts:14)
- 设置 UI：[`src/ui/settings/DictionarySettings.svelte`](siyuan-language-learner/src/ui/settings/DictionarySettings.svelte:1)

**渲染/样式扩展**

- 仿生阅读（Bionic Reading）：[`src/core/render/bionic-service.ts`](siyuan-language-learner/src/core/render/bionic-service.ts:8)
- 阅读渲染（TextItem/Span）：[`src/ui/components/ReadingArea.svelte`](siyuan-language-learner/src/ui/components/ReadingArea.svelte:1)

**思源集成扩展**

- 添加菜单/命令/事件：[`src/adapters/siyuan-integration.ts`](siyuan-language-learner/src/adapters/siyuan-integration.ts:39)

---

## 5. 已知问题与改进建议（基于源码）

### 5.1 数据库结构与索引可视化

**现状**

- `database.ts` 维护 schema 与迁移；表包括 `languages/terms/books/pages/readingSessions/aiCache`。
- 索引主要集中在 term 的 `textLc/status/aliasesLc`。[`src/adapters/repositories/database.ts`](siyuan-language-learner/src/adapters/repositories/database.ts:46)

**改进建议**

- 将表结构/索引显式输出到 docs（并与版本号绑定），便于迁移与调试。
- 建议在文档内给出索引用途与查询路径说明（例如 `getStoredTerms` 使用复合索引 + 多值索引）。

### 5.2 词条状态更新与父子联动

**现状**

- `updateTermStatus()` 已支持父子联动与 aliases 共享。[`src/core/services/learner-service.ts`](siyuan-language-learner/src/core/services/learner-service.ts:48)

**改进建议**

- 对“父子联动”补充 UI/设置说明，避免用户误解状态传播机制。
- 在 `TermDetailDialog` 增加父子关系编辑入口（目前仅有 aliases）。

### 5.3 渲染性能与多词索引

**现状**

- 多词索引器基于 Aho-Corasick。[`src/core/render/multiword-indexer.ts`](siyuan-language-learner/src/core/render/multiword-indexer.ts:35)
- `renderService.getTextItems()` 每次会从 DB 拉全量多词词条构建索引。[`src/core/render/render-service.ts`](siyuan-language-learner/src/core/render/render-service.ts:56)

**改进建议**

- 对多词索引器加入缓存（以 `languageId` + `terms.updatedAt` 为键），减少高频阅读渲染的重建成本。
- 渲染流程建议加入性能计时（已具备 `debugService` 可复用）。

### 5.4 Protyle 高亮机制的局限

**现状**

- CSS Highlight API + fallback `<mark>`，但对 `Highlight` 的 Range 删除没有细粒度支持，改用“标记块未处理”策略。[`src/adapters/protyle-highlight.ts`](siyuan-language-learner/src/adapters/protyle-highlight.ts:246)

**改进建议**

- 将 `processedBlocks` 替换为 blockId→Ranges 映射，以便精确撤销/更新。
- 增加对多语言文档的语言判定策略（当前 `resolveLanguage()` 仅取第一个语言）。[`src/adapters/protyle-highlight.ts`](siyuan-language-learner/src/adapters/protyle-highlight.ts:580)

### 5.5 Review 调度算法可配置性

**现状**

- FSRS 参数是固定常量。[`src/core/services/review-scheduler.ts`](siyuan-language-learner/src/core/services/review-scheduler.ts:35)

**改进建议**

- 允许在设置中配置 FSRS 参数或提供“难度曲线”预设，以适配不同用户节奏。
- 将 `MAX_INTERVAL/MIN_INTERVAL` 等参数移入可配置项。

### 5.6 Anki 导出结果与错误处理

**现状**

- 批量导出时 `canAddNotes` 失败会逐条尝试；失败只统计数量。[`src/core/services/anki-export-service.ts`](siyuan-language-learner/src/core/services/anki-export-service.ts:123)

**改进建议**

- 在 UI 上展示失败项详情（当前只 `console.log`）。[`src/ui/tabs/VocabularyTab.svelte`](siyuan-language-learner/src/ui/tabs/VocabularyTab.svelte:185)

### 5.7 词条搜索与性能

**现状**

- `searchTerms()` 先用索引过滤再内存检索。[`src/adapters/repositories/term-repository.ts`](siyuan-language-learner/src/adapters/repositories/term-repository.ts:177)

**改进建议**

- 当词条规模较大时（数十万），前端内存过滤可能成为瓶颈。建议增加前缀索引或基于 Web Worker 进行查询。

### 5.8 统计与阅读会话

**现状**

- 阅读会话统计只在书籍阅读时保存，纯文本阅读未记录会话。[`src/ui/tabs/BookReaderTab.svelte`](siyuan-language-learner/src/ui/tabs/BookReaderTab.svelte:94)

**改进建议**

- 在纯文本阅读流程添加会话统计（例如 ReadingTab 完成阅读时记录）。

---

## 6. 关键数据结构（数据库表）

**Dexie 表结构**

- `languages`：语言配置。索引：`name`/`parserType`
- `terms`：词条数据。复合索引：`[languageId+textLc]`、`[languageId+status]`，多值索引：`*aliasesLc`、`*tags`
- `books`：书籍信息。索引：`languageId`、`title`、`lastOpenedAt`
- `pages`：书籍分页。复合索引：`[bookId+pageNumber]`
- `readingSessions`：阅读会话。
- `aiCache`：AI 词典缓存（key + accessedAt + createdAt）

参考：[`src/adapters/repositories/database.ts`](siyuan-language-learner/src/adapters/repositories/database.ts:46)

---

## 7. 建议的 Claude 评估重点（供进一步改进）

1. **渲染链路性能**：`renderService → calculateTextItems` 的执行成本与缓存策略。
2. **词典引擎扩展**：新增第三方 API 引擎（非 iframe / AI）。
3. **高亮策略**：多语言文档的语言识别与按块策略。
4. **复习算法**：FSRS 参数可配置与数据可视化。
5. **数据一致性**：词条 alias / parent 联动机制的 UI 表达与冲突处理。

---

## 8. 代码引用索引（便于 Claude 定位）

- 插件入口：[`src/index.ts`](siyuan-language-learner/src/index.ts:1)
- 思源集成：[`src/adapters/siyuan-integration.ts`](siyuan-language-learner/src/adapters/siyuan-integration.ts:1)
- 渲染链路：[`src/core/render/render-service.ts`](siyuan-language-learner/src/core/render/render-service.ts:1)
- 词条服务：[`src/core/services/learner-service.ts`](siyuan-language-learner/src/core/services/learner-service.ts:1)
- 复习调度：[`src/core/services/review-scheduler.ts`](siyuan-language-learner/src/core/services/review-scheduler.ts:1)
- 统计服务：[`src/core/services/stats-service.ts`](siyuan-language-learner/src/core/services/stats-service.ts:1)
- 词典引擎：[`src/core/dictionary/dictionary-registry.ts`](siyuan-language-learner/src/core/dictionary/dictionary-registry.ts:1)
- Protyle 高亮：[`src/adapters/protyle-highlight.ts`](siyuan-language-learner/src/adapters/protyle-highlight.ts:1)
- 设置面板：[`src/ui/settings/SettingsPanel.svelte`](siyuan-language-learner/src/ui/settings/SettingsPanel.svelte:1)
