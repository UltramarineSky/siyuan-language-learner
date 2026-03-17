# siyuan-language-learner 实施计划

## 概述

基于 Lute v3 架构、ob-language-learner 领域模型、plugin-sample-vite-svelte 模板，构建思源笔记多语言学习插件。

**技术栈**: TypeScript + Vite + Svelte + Dexie(IndexedDB)
**项目位置**: `e:\00Base\思源折腾\dev思源笔记\siyuan-language-learner\`
**已有设计文档**: `迁移实施方案.md`、`功能对照表.md`、`API 映射表.md`

---

## 一、项目结构

```
siyuan-language-learner/
├── src/
│   ├── index.ts                          # 插件入口（Plugin 子类）
│   ├── index.scss                        # 全局样式
│   │
│   ├── core/                             # 平台无关核心层
│   │   ├── models/                       # 领域模型
│   │   │   ├── term.ts                   # Term 词条（状态/翻译/注音/图像/标签/例句/父子关系/变形词）
│   │   │   ├── language.ts               # Language 语言配置（parser_type/word_chars/dictionaries）
│   │   │   ├── book.ts                   # Book 书籍（标题/语言/分页/音频/进度）
│   │   │   ├── page.ts                   # Page 页面（所属书籍/文本内容/阅读状态）
│   │   │   ├── text-item.ts              # TextItem 渲染单元（index/display_count/term/status/furigana）
│   │   │   └── parsed-token.ts           # ParsedToken 解析原子（token/is_word/sentence_number）
│   │   │
│   │   ├── parse/                        # 解析器体系（Lute 架构）
│   │   │   ├── abstract-parser.ts        # AbstractParser 抽象接口
│   │   │   ├── registry.ts               # ParserRegistry 解析器注册中心
│   │   │   ├── space-delimited-parser.ts # 空格分词解析器（英/法/西/德等）
│   │   │   ├── character-parser.ts       # 逐字解析器（古汉语）
│   │   │   ├── japanese-parser.ts        # 日语解析器（kuromoji.js — 含振假名生成）
│   │   │   └── chinese-parser.ts         # 中文解析器（jieba-wasm 或字典分词）
│   │   │
│   │   ├── render/                       # 阅读渲染引擎（Lute 架构）
│   │   │   ├── render-service.ts         # RenderService（token→textitem→段落/句子嵌套）
│   │   │   ├── calculate-textitems.ts    # TextItem 计算算法（多词重叠/display_count）
│   │   │   └── multiword-indexer.ts      # Aho-Corasick 多词短语索引器
│   │   │
│   │   ├── services/                     # 核心业务服务
│   │   │   ├── learner-service.ts        # 学习服务（扫描/加词/忽略/状态变更/变形词联动）
│   │   │   ├── review-scheduler.ts       # 复习调度器（FSRS 算法）
│   │   │   ├── context-extractor.ts      # 上下文抽取（句子/段落级）
│   │   │   ├── hotkey-service.ts         # 快捷键管理（可自定义映射）
│   │   │   ├── tts-service.ts            # TTS 语音朗读（Web Speech API + 外部 API）
│   │   │   ├── backup-service.ts         # 数据备份与恢复（JSON 导出/导入）
│   │   │   ├── import-export-service.ts  # 词条 CSV 批量导入/导出
│   │   │   └── anki-export-service.ts    # Anki 导出（AnkiConnect 通信 + 字段映射）
│   │   │
│   │   └── dictionary/                   # 词典系统
│   │       ├── dictionary-registry.ts    # 词典注册表
│   │       ├── dictionary-engine.ts      # 词典引擎接口
│   │       ├── engines/                  # 具体引擎
│   │       │   ├── iframe-engine.ts      # iframe 嵌入词典（有道/剑桥/DeepL/Bing）
│   │       │   └── ai-engine.ts          # AI 词典（OpenAI/Gemini/DeepSeek）
│   │       └── engine-configs.ts         # 预置词典配置（按语言分组、含句子翻译词典）
│   │
│   ├── adapters/                         # 思源适配层
│   │   ├── plugin-gateway.ts             # 插件 API 封装
│   │   ├── kernel-gateway.ts             # 内核 API 封装（复用 api.ts 模式）
│   │   ├── protyle-adapter.ts            # Protyle 观察与事件适配
│   │   ├── navigation.ts                 # 导航服务（openTab/openMobileFile）
│   │   ├── repositories/                 # 数据仓储
│   │   │   ├── settings-repository.ts    # 设置存储（loadData/saveData）
│   │   │   ├── term-repository.ts        # 词条存储（IndexedDB via Dexie）
│   │   │   ├── language-repository.ts    # 语言配置存储
│   │   │   ├── book-repository.ts        # 书籍/页面存储
│   │   │   └── block-state-repository.ts # 块状态存储（块属性）
│   │   └── sync/                         # 思源文档同步
│   │       └── doc-sync-service.ts       # IndexedDB ↔ 思源文档双向同步
│   │
│   ├── ui/                               # Svelte 界面层
│   │   ├── tabs/                         # Tab 页面
│   │   │   ├── ReadingTab.svelte         # 阅读学习页（核心交互页）
│   │   │   ├── VocabularyTab.svelte      # 词库总览页（含批量操作）
│   │   │   ├── ReviewTab.svelte          # 复习页
│   │   │   └── StatsTab.svelte           # 统计页
│   │   ├── dialogs/                      # 对话框
│   │   │   ├── TermDetailDialog.svelte   # 词条详情（含图像/变形词/父子关系编辑）
│   │   │   ├── AddTermDialog.svelte      # 手动添加词条
│   │   │   ├── DictionaryDialog.svelte   # 独立词典查询对话框
│   │   │   ├── ImportDialog.svelte       # CSV 导入对话框
│   │   │   ├── ExportDialog.svelte       # 导出对话框（CSV/Anki）
│   │   │   └── BackupDialog.svelte       # 备份/恢复对话框
│   │   ├── components/                   # 通用组件
│   │   │   ├── ReadingArea.svelte        # 阅读区域（交互式 HTML 渲染、振假名支持）
│   │   │   ├── TermPopup.svelte          # 词条悬浮弹窗（hover 触发、轻量预览）
│   │   │   ├── TermCard.svelte           # 词条卡片
│   │   │   ├── DictionaryPanel.svelte    # 词典面板（Tab 切换多词典、含句子翻译）
│   │   │   ├── ImageSearchPanel.svelte   # 图片搜索/上传面板
│   │   │   ├── AudioPlayer.svelte        # 音频播放器（播放/暂停/进度）
│   │   │   ├── PageNavigator.svelte      # 分页导航组件
│   │   │   ├── BulkActionBar.svelte      # 批量操作工具栏
│   │   │   ├── CountBar.svelte           # 统计条
│   │   │   └── StatusBadge.svelte        # 状态标记
│   │   ├── settings/                     # 设置面板
│   │   │   ├── SettingsPanel.svelte      # 设置主面板
│   │   │   ├── LanguageSettings.svelte   # 语言管理设置
│   │   │   ├── DictionarySettings.svelte # 词典管理设置
│   │   │   ├── HotkeySettings.svelte     # 快捷键自定义
│   │   │   ├── ThemeSettings.svelte      # 主题/状态颜色设置
│   │   │   └── AnkiSettings.svelte       # Anki 导出映射配置
│   │   ├── themes/                       # 主题系统
│   │   │   ├── theme-manager.ts          # 主题切换管理器
│   │   │   ├── light.scss                # 亮色主题
│   │   │   ├── dark.scss                 # 暗色主题
│   │   │   └── e-ink.scss                # E-Ink 黑白主题
│   │   └── store.ts                      # 全局响应式状态（Svelte writable）
│   │
│   ├── types/                            # 类型定义
│   │   ├── index.d.ts                    # 通用类型
│   │   └── api.d.ts                      # API 响应类型
│   │
│   └── i18n/                             # 国际化辅助
│       └── keys.ts                       # i18n key 常量
│
├── public/
│   └── i18n/
│       ├── zh_CN.json                    # 中文
│       └── en_US.json                    # 英文
│
├── plugin.json                           # 插件清单
├── package.json                          # 依赖与脚本
├── vite.config.ts                        # 构建配置
├── tsconfig.json                         # TypeScript 配置
├── svelte.config.js                      # Svelte 配置
└── icon.png                              # 插件图标
```

---

## 二、核心接口设计

### 2.1 ParsedToken（参考 Lute `lute/parse/base.py`）

```typescript
interface ParsedToken {
  token: string;              // 原始文本片段
  isWord: boolean;            // 是否为可学习的词
  isEndOfSentence: boolean;   // 是否为句子结束
  order: number;              // 全局排序号
  sentenceNumber: number;     // 所属句子编号
  paragraphNumber: number;    // 所属段落编号
  reading?: string;           // 注音/读音（日语解析器产出振假名）
}
```

### 2.2 AbstractParser（参考 Lute `AbstractParser`）

```typescript
abstract class AbstractParser {
  abstract name(): string;
  abstract getParsedTokens(text: string, language: Language): ParsedToken[];

  /** 检查解析器运行环境是否就绪（如 WASM 是否加载） */
  isSupported(): boolean { return true; }

  /** 获取词的读音/注音（日语返回振假名，其他语言可返回 null） */
  getReading(text: string): string | null { return null; }

  /** 获取小写形式（用于查询匹配） */
  getLowercase(text: string): string { return text.toLowerCase(); }

  /** 是否需要外部数据目录（如词典文件） */
  usesDataDirectory(): boolean { return false; }
}
```

### 2.3 Term（融合 Lute Term + ob ExpressionInfo + 补充字段）

```typescript
interface Term {
  id?: number;                // IndexedDB 自增主键
  languageId: number;         // 关联语言
  text: string;               // 原文
  textLc: string;             // 小写文本（查询用）
  tokenCount: number;         // token 数（1=单词, >1=短语）

  // —— 学习状态 ——
  status: TermStatus;         // 0=未知, 1-5=学习中, 98=忽略, 99=已掌握

  // —— 词条内容 ——
  translation: string;        // 翻译/释义
  romanization: string;       // 注音/罗马字/振假名
  image: string;              // 词条图像 URL 或 Base64 数据
  tags: string[];             // 标签
  notes: string;              // 笔记

  // —— 上下文 ——
  sentences: SampleSentence[]; // 例句（含原文、翻译、来源）
  sourceBlockId?: string;     // 来源块 ID
  sourceDocId?: string;       // 来源文档 ID

  // —— 词条关系 ——
  aliases: string[];          // 变形词/别名（共享学习状态）
  parentIds: number[];        // 父词条 ID（如 habló → hablar）
  linkStatus: boolean;        // 是否与父词条状态联动

  // —— 复习数据（FSRS） ——
  createdAt: number;          // 创建时间戳
  updatedAt: number;          // 更新时间戳
  reviewedAt?: number;        // 上次复习时间
  nextReviewAt?: number;      // 下次复习时间（FSRS 计算）
  reviewCount: number;        // 复习次数
  stability: number;          // FSRS 稳定性参数
  difficulty: number;         // FSRS 难度参数
  elapsed: number;            // FSRS 距上次复习天数
  reps: number;               // FSRS 重复次数
  lapses: number;             // FSRS 遗忘次数

  // —— 思源集成 ——
  syncDocId?: string;         // 同步到思源文档的 ID（双向同步用）
}

interface SampleSentence {
  text: string;               // 原文句子
  translation?: string;       // 句子翻译
  sourceDocId?: string;       // 来源文档 ID
  sourceBlockId?: string;     // 来源块 ID
}

enum TermStatus {
  UNKNOWN = 0,
  LEARNING_1 = 1, LEARNING_2 = 2, LEARNING_3 = 3,
  LEARNING_4 = 4, LEARNING_5 = 5,
  IGNORED = 98,
  WELL_KNOWN = 99,
}
```

### 2.4 TextItem（参考 Lute `text_item.py`）

```typescript
interface TextItem {
  index: number;              // token 数组中的位置
  text: string;               // 原始文本
  textLc: string;             // 小写文本
  isWord: boolean;            // 是否为词
  tokenCount: number;         // 原始 token 数
  displayCount: number;       // 实际显示 token 数（被重叠后可能 < tokenCount）
  sentenceNumber: number;     // 句子编号
  paragraphNumber: number;    // 段落编号
  term?: Term;                // 关联的 Term
  status: TermStatus;         // 词条状态
  spanId: string;             // DOM span ID
  cssClasses: string;         // CSS 类字符串
  displayText: string;        // 实际显示文本
  reading?: string;           // 注音/振假名（日语词条渲染为 <ruby> 标签）
}
```

### 2.5 Language（参考 Lute `language.py`）

```typescript
interface Language {
  id?: number;
  name: string;               // "English", "日本語", "普通话"
  parserType: string;         // 注册表中的解析器名
  wordCharacters: string;     // 词字符正则范围
  splitSentences: string;     // 句子分隔符 ".!?。！？"
  exceptionsSplitSentences: string;  // 分句例外 "Mr.|Mrs."
  characterSubstitutions: string;    // 字符替换 "´='|`='"
  rightToLeft: boolean;
  showRomanization: boolean;
  showFurigana: boolean;      // 是否显示振假名（日语专用）
  dictionaries: DictionaryConfig[];
}
```

### 2.6 DictionaryConfig（新增）

```typescript
interface DictionaryConfig {
  id?: number;
  name: string;               // 词典显示名称 "有道词典", "Cambridge"
  type: 'term' | 'sentence';  // 词级查词 或 句子翻译
  engineType: 'iframe' | 'ai' | 'api'; // 引擎类型
  displayMode: 'embedded' | 'popup';   // 嵌入显示 或 弹出窗口
  urlTemplate?: string;       // iframe 词典 URL 模板（[LUTE] 占位符）
  apiConfig?: {               // AI/API 词典配置
    provider: string;         // 供应商名称
    apiKey: string;           // API 密钥
    model?: string;           // 模型名
    prompt?: string;          // 自定义 prompt
  };
  sortOrder: number;          // 排序权重
  enabled: boolean;           // 是否启用
}
```

### 2.7 Book 与 Page（新增）

```typescript
interface Book {
  id?: number;
  title: string;              // 书名
  languageId: number;         // 关联语言
  sourceUrl?: string;         // 来源链接
  sourceDocId?: string;       // 思源文档 ID（如直接从文档导入）
  audioUrl?: string;          // 关联音频文件路径/URL
  tags: string[];             // 标签
  wordsPerPage: number;       // 每页字数（默认 250）
  splitMode: 'words' | 'sentences' | 'paragraphs'; // 分页模式
  totalPages: number;         // 总页数
  currentPage: number;        // 当前阅读页
  createdAt: number;
  updatedAt: number;
  lastOpenedAt?: number;      // 最近打开时间
  archived: boolean;          // 是否归档
}

interface Page {
  id?: number;
  bookId: number;             // 所属书籍
  pageNumber: number;         // 页码
  text: string;               // 页面文本内容
  isRead: boolean;            // 是否已读
  readAt?: number;            // 阅读时间
  wordsRead?: number;         // 本页阅读字数统计
}
```

### 2.8 HotkeyMapping（新增）

```typescript
interface HotkeyMapping {
  action: string;             // 动作标识符
  label: string;              // 显示名称（i18n key）
  defaultCode: string;        // 默认键码（event.code 格式，如 "Digit1"）
  currentCode: string;        // 用户自定义键码
  context: 'reading' | 'global'; // 作用域
}

/** 预置动作列表 */
const HOTKEY_ACTIONS = {
  SET_STATUS_1: 'set-status-1',     // 设置状态 1
  SET_STATUS_2: 'set-status-2',     // 设置状态 2
  SET_STATUS_3: 'set-status-3',     // 设置状态 3
  SET_STATUS_4: 'set-status-4',     // 设置状态 4
  SET_STATUS_5: 'set-status-5',     // 设置状态 5
  SET_WELL_KNOWN: 'set-well-known', // 设置已掌握
  SET_IGNORED: 'set-ignored',       // 设置忽略
  SAVE_TERM: 'save-term',           // 保存词条
  COPY_TERM: 'copy-term',           // 复制词条文本
  LOOKUP_SENTENCE: 'lookup-sentence', // 翻译整句
  EXPORT_ANKI: 'export-anki',       // 导出到 Anki
  TOGGLE_THEME: 'toggle-theme',     // 切换主题
  PAGE_NEXT: 'page-next',           // 下一页
  PAGE_PREV: 'page-prev',           // 上一页
  TOGGLE_FURIGANA: 'toggle-furigana', // 切换振假名显示
  PLAY_AUDIO: 'play-audio',         // 播放/暂停音频
  SPEAK_TERM: 'speak-term',         // TTS 朗读当前词
} as const;
```

### 2.9 AnkiExportSpec（新增）

```typescript
interface AnkiExportSpec {
  id?: number;
  name: string;               // 导出方案名称
  languageId: number;         // 关联语言
  deckName: string;           // Anki 牌组名
  modelName: string;          // Anki 笔记类型名
  fieldMapping: AnkiFieldMap[];  // 字段映射
  tags: string[];             // 自动添加到 Anki 卡片的标签
  enabled: boolean;
}

interface AnkiFieldMap {
  ankiField: string;          // Anki 字段名
  luteField: LuteExportField; // Lute 数据字段
}

type LuteExportField =
  | 'term'               // 词条原文
  | 'translation'        // 翻译
  | 'romanization'       // 注音
  | 'image'              // 图像
  | 'tags'               // 标签
  | 'sample_sentence'    // 例句原文
  | 'sentence_translation' // 例句翻译
  | 'sentence_cloze'     // 完形填空（词替换为 ____）
  | 'parent'             // 父词条
  | 'parent_translation' // 父词条翻译
  | 'parent_romanization' // 父词条注音
  | 'language'           // 语言名称
  | 'status'             // 学习状态
  | 'term_id';           // 词条 ID
```

---

## 三、分阶段实施计划

### 阶段 1：工程骨架与插件基础（M1-骨架）

**目标**: 插件可安装、可启动、能打开空白主 Tab

**文件清单**:
1. 基于 `plugin-sample-vite-svelte` 模板初始化项目
   - `package.json` — 依赖：siyuan, svelte, dexie, typescript, vite, sass
   - `plugin.json` — name: "siyuan-language-learner"
   - `vite.config.ts` — 复用模板配置
   - `tsconfig.json` / `svelte.config.js`
2. `src/index.ts` — Plugin 子类，onload 注册 TopBar + Tab
3. `src/adapters/plugin-gateway.ts` — 插件 API 封装
4. `src/adapters/kernel-gateway.ts` — 内核 API 封装（复用模板 api.ts）
5. `src/adapters/repositories/settings-repository.ts` — 设置读写
6. `src/ui/tabs/ReadingTab.svelte` — 空白阅读 Tab 骨架
7. `src/ui/settings/SettingsPanel.svelte` — 基础设置面板
8. `src/ui/store.ts` — 全局状态（Svelte writable stores）
9. `public/i18n/zh_CN.json` + `en_US.json` — 基础文案
10. `src/ui/themes/theme-manager.ts` — 主题切换管理器（CSS 变量体系）
11. `src/ui/themes/light.scss` + `dark.scss` — 基础主题定义

**验收**: 插件启动 → 顶栏按钮可点击 → 打开 Tab → 设置可保存/恢复 → 主题可切换

---

### 阶段 2：解析器体系与语言配置（M1-解析器）

**目标**: 建立 Lute 风格的解析器注册体系，支持英语分词

**文件清单**:
1. `src/core/models/parsed-token.ts` — ParsedToken 类（含全局计数器、段落编号）
2. `src/core/parse/abstract-parser.ts` — AbstractParser 抽象基类
3. `src/core/parse/registry.ts` — ParserRegistry 解析器注册中心
4. `src/core/parse/space-delimited-parser.ts` — 空格分词解析器
5. `src/core/models/language.ts` — Language 接口与预置语言定义
6. `src/adapters/repositories/language-repository.ts` — 语言配置存储

**预置语言定义**（出厂配置，用户可修改）:

| 语言 | 解析器 | 句子分隔符 | 词典预置 |
|------|--------|-----------|---------|
| English | space-delimited | .!? | Cambridge / Bing / DeepL |
| 日本語 | japanese | 。！？ | 有道 / Weblio / goo辞書 |
| 普通话 | chinese | 。！？ | 有道 / MDBG |
| Français | space-delimited | .!? | Larousse / DeepL |
| Deutsch | space-delimited | .!? | DWDS / DeepL |
| Español | space-delimited | .!?¡¿ | WordReference / DeepL |
| 古汉语 | character | 。！？ | 漢典 |

**验收**: 输入英文文本 → 返回 ParsedToken[] → 正确识别单词/标点/句子边界/段落边界

---

### 阶段 3：数据模型与存储层（M1-存储）

**目标**: IndexedDB 词条存储就绪，CRUD 完整

**文件清单**:
1. `src/core/models/term.ts` — Term 接口与 TermStatus 枚举
2. `src/adapters/repositories/term-repository.ts` — Dexie IndexedDB 存储
   - 数据库 schema 设计：

   ```typescript
   // Dexie schema 定义
   db.version(1).stores({
     terms: '++id, languageId, textLc, status, [languageId+textLc], [languageId+status], updatedAt, nextReviewAt',
     languages: '++id, name, parserType',
     books: '++id, languageId, title, lastOpenedAt, archived',
     pages: '++id, bookId, pageNumber, [bookId+pageNumber]',
     ankiSpecs: '++id, languageId, name',
   });
   ```

   - getStoredTerms(languageId, textLcList) — 批量查询
   - getTerm(id) / getTermByText(languageId, textLc) — 单条查询
   - getTermByAlias(languageId, aliasLc) — 通过变形词查询
   - saveTerm(term) — 新增/更新（自动同步 aliases 到关联词条）
   - deleteTerm(id) — 删除
   - getTermsByStatus(languageId, status) — 按状态查询
   - getTermsForReview(languageId, before: number) — 获取待复习词条
   - getTermStats(languageId?) — 统计各状态数量
   - searchTerms(query, options) — 全文搜索（支持筛选/排序/分页）
   - bulkSaveTerms(terms) — 批量保存（CSV 导入用）
3. `src/core/models/book.ts` — Book 接口
4. `src/core/models/page.ts` — Page 接口
5. `src/adapters/repositories/book-repository.ts` — 书籍/页面存储

**验收**: 词条 CRUD 操作正确 → IndexedDB 数据持久化 → 状态/变形词查询正确 → 书籍分页数据存储正确

---

### 阶段 4：阅读渲染引擎（M1-渲染）

**目标**: 文本 → 交互式 HTML 的完整渲染链路

**文件清单**:
1. `src/core/models/text-item.ts` — TextItem 接口与辅助方法
2. `src/core/render/multiword-indexer.ts` — Aho-Corasick 多词索引（用 ac-auto 库）
3. `src/core/render/calculate-textitems.ts` — TextItem 计算算法
   - 为每个 token 创建 TextItem
   - 匹配多词 Term → 创建多词 TextItem
   - 匹配变形词（aliases）→ 关联到对应 Term
   - 排序(index ASC, tokenCount DESC) → 从后往前写入 → displayCount
4. `src/core/render/render-service.ts` — RenderService
   - getTextItems(text, language) → TextItem[]
   - getParagraphs(text, language) → TextItem[][][] (段落/句子/项)
5. `src/core/services/learner-service.ts` — 学习服务
   - scanText(text, language) → 扫描文档提取候选词
   - updateTermStatus(termId, status) → 更新状态（含变形词联动 + 父子联动）
   - bulkUpdateStatus(termIds, status) → 批量更新
6. `src/core/services/context-extractor.ts` — 上下文抽取
   - extractSentence(textItems, index) → 获取当前词所在句子
   - extractParagraph(textItems, index) → 获取当前词所在段落

**验收**: 输入英文段落 → 渲染为带状态标记的 TextItem 列表 → 多词短语正确覆盖 → 变形词正确匹配

---

### 阶段 5：阅读界面与核心交互（M1-完成）

**目标**: 跑通最小学习闭环 — 阅读→识词→标记状态→持久化

**文件清单**:
1. `src/core/services/hotkey-service.ts` — 快捷键管理服务
   - 使用 event.code（非 event.key）确保多键盘布局兼容
   - registerHotkeys(context, handlers) → 注册快捷键
   - loadUserMapping() → 从设置加载自定义映射
2. `src/ui/components/ReadingArea.svelte` — 阅读区组件
   - 渲染 TextItem 为交互式 `<span>` 元素
   - 点击词 → 选中 → 弹出 TermPopup
   - 快捷键设置状态（默认 1-5/W/I，可自定义）
   - hover 高亮 + 状态颜色
   - 多选模式（Shift+Click 框选多个词）→ 弹出 BulkActionBar
   - 状态颜色映射（CSS 变量，跟随主题）
3. `src/ui/components/TermPopup.svelte` — 词条悬浮弹窗
   - hover 触发，延迟 300ms 显示
   - 展示：翻译、注音、图像缩略图、状态、标签
   - 快捷操作按钮（设置状态 1-5/W/I）
   - 点击"详情"展开为 TermDetailDialog
4. `src/ui/components/CountBar.svelte` — 统计条（已知/学习中/未知数量 + 百分比）
5. `src/ui/tabs/ReadingTab.svelte` — 完善阅读 Tab
   - 文本输入模式：粘贴文本 + 语言选择
   - 文档模式：从当前思源文档获取文本
   - 调用 RenderService 渲染
   - 显示 ReadingArea + CountBar
6. `src/index.scss` — 阅读样式（状态颜色 CSS 变量、hover 效果、字体）

   ```scss
   // 状态颜色 CSS 变量（可通过主题覆盖）
   :root {
     --ll-status-unknown: #ADD8E6;     // 浅蓝 — 未知
     --ll-status-1: #F5B7B1;           // 浅红 — 学习中 1
     --ll-status-2: #F9E79F;           // 浅黄 — 学习中 2
     --ll-status-3: #ABEBC6;           // 浅绿 — 学习中 3
     --ll-status-4: #AED6F1;           // 浅蓝绿 — 学习中 4
     --ll-status-5: #D2B4DE;           // 浅紫 — 学习中 5
     --ll-status-ignored: transparent;  // 透明 — 忽略
     --ll-status-wellknown: transparent; // 透明 — 已掌握
   }
   ```

7. `src/adapters/protyle-adapter.ts` — Protyle 文本提取
   - 从当前文档获取纯文本内容（递归提取所有叶子块文本）
   - eventBus 监听 switch-protyle → 自动切换文本来源

**验收**: 打开阅读 Tab → 输入/粘贴英文文本 → 单词按状态着色 → 点击弹出 Popup → 快捷键设置状态 → hover 显示译义 → 刷新后状态保持

---

### 阶段 6：词典系统与查词交互（M2-词典）

**目标**: 查词能力就绪，支持词级和句子级查询

**文件清单**:
1. `src/core/dictionary/dictionary-engine.ts` — 词典引擎接口

   ```typescript
   interface DictionaryEngine {
     name: string;
     type: 'term' | 'sentence';
     lookup(query: string, language: Language): Promise<DictionaryResult>;
   }

   interface DictionaryResult {
     html?: string;           // iframe 返回的 HTML
     url?: string;            // iframe URL
     text?: string;           // 纯文本结果
     translation?: string;    // AI 翻译结果
     pronunciation?: string;  // 发音
     examples?: string[];     // 例句
   }
   ```

2. `src/core/dictionary/dictionary-registry.ts` — 词典注册表
3. `src/core/dictionary/engines/iframe-engine.ts` — iframe 嵌入词典
   - URL 模板替换 `[LUTE]` → 实际查询词
   - 支持 embedded（面板内显示）和 popup（新窗口）两种模式
4. `src/core/dictionary/engines/ai-engine.ts` — AI 词典引擎
   - 支持 OpenAI / Gemini / DeepSeek 等多供应商
   - 可自定义 prompt（如 "请用中文解释这个日语单词的含义、词性、例句"）
5. `src/core/dictionary/engine-configs.ts` — 预置词典配置（参考 Lute 内置词典列表）
6. `src/ui/components/DictionaryPanel.svelte` — 词典面板
   - Tab 切换多个词典
   - 区分「词级词典」和「句子翻译」两个分组
   - 句子翻译：hover 词条后按快捷键 → 翻译整个句子
7. `src/ui/dialogs/TermDetailDialog.svelte` — 词条详情对话框
   - 编辑翻译、注音、笔记、标签
   - 编辑变形词（逗号分隔输入）
   - 设置/编辑父词条
   - 查看/编辑例句列表
   - 图片搜索/上传区
8. `src/ui/components/ImageSearchPanel.svelte` — 图片搜索/上传面板
   - 关键词搜索（Bing Image Search / 本地上传）
   - 点击选择图片 → 保存到词条
9. `src/ui/dialogs/DictionaryDialog.svelte` — 独立词典查询对话框
10. `src/ui/settings/DictionarySettings.svelte` — 词典管理设置
    - 添加/编辑/删除/排序词典
    - 按语言分组配置

**验收**: 点击单词 → 弹出词典面板 → 显示释义 → 可保存翻译到词条 → 可搜索/上传图片 → 快捷键触发整句翻译

---

### 阶段 7：基于思源文档的书籍管理与分页阅读（M2-书籍）

**目标**: 以思源文档为唯一内容来源，使用文档属性驱动书籍/分页/进度管理

**核心原则**:
- 不引入独立 `.txt` 或外部文本文件作为数据源
- 所有学习材料先进入思源，插件仅读取/标注/分页
- 书籍/分页/进度均通过“文档属性 + 插件数据”组合实现

**文档属性约定（示例）**:
- `custom-ll-book-id`: 书籍 ID
- `custom-ll-language`: 语言标识
- `custom-ll-book-title`: 书籍标题
- `custom-ll-book-archived`: 是否归档
- `custom-ll-page-size`: 每页字数
- `custom-ll-split-mode`: words / sentences / paragraphs
- `custom-ll-audio`: 关联音频资源路径/URL

**文件清单**:
1. `src/ui/tabs/BookListTab.svelte` — 书籍列表页
   - 从“带书籍属性的思源文档”聚合生成列表
   - 筛选/排序/归档状态基于文档属性
   - 操作：新建书籍文档 / 绑定现有文档 / 归档 / 删除（删除为可选）
2. `src/ui/dialogs/CreateBookDialog.svelte` — 创建/编辑书籍
   - 标题、语言选择
   - 内容来源：仅“思源文档”
   - 分页设置（字数/句子/段落）
   - 音频关联（可选，存储为文档属性）
3. `src/ui/components/PageNavigator.svelte` — 分页导航
   - 翻页、页码跳转、进度条
   - 已读标记写回插件数据（不修改正文）
4. `src/ui/components/AudioPlayer.svelte` — 音频播放器
5. `src/adapters/repositories/book-repository.ts` — 书籍/分页仓储
   - 书籍元数据来自“文档属性”
   - 分页结果与阅读进度存放在 IndexedDB
   - 文档变更时触发重分页（依据文档更新时间）
6. `src/adapters/kernel-gateway.ts` — 文档与属性访问
   - 读取/写入文档属性（`/api/attr/*`）
   - 读取文档内容（`/api/filetree/getDoc*` 或 SQL）

**验收**: 选择/创建思源文档 → 设为书籍 → 文档内容分页 → 分页阅读与进度持久化 → 文档更新后可重新分页

---

### 阶段 8：词库管理与复习系统（M2-复习）

**目标**: 完整的词库浏览、批量操作、间隔重复复习

**文件清单**:
1. `src/ui/tabs/VocabularyTab.svelte` — 词库总览
   - 筛选：按语言、状态、标签、来源文档、创建时间范围
   - 搜索：词条文本模糊搜索
   - 排序：按创建时间、更新时间、状态、下次复习时间
   - 分页：虚拟滚动或分页加载（大量词条性能）
   - 多选模式 + `BulkActionBar`：
     - 批量设置状态
     - 批量添加/移除标签
     - 批量删除
     - 批量导出（CSV / Anki）
   - 每条词条展示：文本、翻译、状态徽章、图像缩略图、标签
   - 点击进入 TermDetailDialog 编辑
2. `src/ui/components/BulkActionBar.svelte` — 批量操作工具栏
3. `src/core/services/review-scheduler.ts` — 复习调度器

   ```typescript
   /** 基于 FSRS 算法的复习调度器 */
   class ReviewScheduler {
     /** 获取待复习词条列表 */
     getDueTerms(languageId: number, limit?: number): Promise<Term[]>;

     /** 记录复习结果，更新调度参数 */
     recordReview(termId: number, rating: ReviewRating): Promise<Term>;

     /** 获取复习统计（今日待复习/已复习/新学） */
     getReviewStats(languageId: number): Promise<ReviewStats>;
   }

   enum ReviewRating {
     AGAIN = 1,    // 完全忘记
     HARD = 2,     // 困难回忆
     GOOD = 3,     // 正常回忆
     EASY = 4,     // 轻松回忆
   }

   interface ReviewStats {
     dueCount: number;        // 待复习数
     reviewedToday: number;   // 今日已复习
     newToday: number;        // 今日新学
     learnedToday: number;    // 今日学习总量
   }
   ```

4. `src/ui/tabs/ReviewTab.svelte` — 复习页面
   - 卡片正面：词条文本（可选：完形填空 cloze 模式——在例句中挖空）
   - 卡片背面：翻译、注音、图像、例句
   - 操作按钮：Again / Hard / Good / Easy（对应 FSRS 评分）
   - 进度条：今日完成 / 总待复习
   - 支持 TTS 自动朗读正面
5. `src/ui/dialogs/AddTermDialog.svelte` — 手动添加词条
6. `src/adapters/repositories/block-state-repository.ts` — 块状态存储

**验收**: 词库列表正确展示 → 筛选/搜索/排序正常 → 批量操作可用 → 复习卡片正确展示 → FSRS 调度正确 → 复习后下次复习时间更新

---

### 阶段 9：多语言解析器扩展（M2-M3）

**目标**: 支持日语（含振假名）、中文、古汉语

**文件清单**:
1. `src/core/parse/japanese-parser.ts` — 日语解析器
   - 集成 kuromoji.js 或 @aspect-dev/kuromoji
   - 分词 + 生成 reading（振假名/片假名读音）
   - ParsedToken.reading 字段填充
   - 处理日语特殊字符（长音符、促音 等）
   - 处理重复字符（踊り字：々、ゝ 等）
2. `src/core/parse/chinese-parser.ts` — 中文解析器
   - 集成 jieba-wasm 或 segmentit
   - 支持拼音标注（可选，集成 pinyin-pro 库）
3. `src/core/parse/character-parser.ts` — 逐字解析器（古汉语/文言文）
4. 语言定义文件扩展（日语/中文/古汉语配置 + 对应词典预置）
5. `src/ui/components/ReadingArea.svelte` — 扩展振假名渲染

   ```html
   <!-- 日语振假名渲染示例 -->
   <ruby>食<rp>(</rp><rt>た</rt><rp>)</rp></ruby>べる
   ```

   - 通过 CSS 控制振假名字号、颜色
   - 设置面板可开关振假名显示
6. `src/ui/settings/LanguageSettings.svelte` — 语言管理设置界面
   - 添加/编辑/删除语言
   - 配置解析器类型、词字符、分句规则
   - 配置关联词典列表

**验收**: 日语文本正确分词 → 振假名正确显示/可隐藏 → 中文文本正确分词 → 古汉语逐字模式正常 → 各语言词典正确跳转

---

### 阶段 10：思源深度集成（M3）

**目标**: 插件与思源编辑器、文档系统、笔记能力深度融合

**文件清单**:
1. **块菜单集成**（click-blockicon 事件）
   - 右键块图标 → "用语言学习器分析此块"
   - 选中文本 → "查词 / 添加到词库"
2. **文档标题菜单集成**（click-editortitleicon）
   - "扫描整篇文档" → 分析文档中所有生词
   - "导入为学习书籍" → 将当前文档内容创建为 Book
3. **命令注册**
   - `Ctrl+Shift+L` — 打开学习中心
   - `Ctrl+Shift+S` — 扫描当前文档
4. `src/adapters/navigation.ts` — 导航服务
   - openTab/openMobileFile 适配
   - 跳转到词条来源块（点击例句来源 → 定位到原文位置）
5. **文档自动扫描**（loaded-protyle-static 事件）
   - 打开文档时自动标记已知/学习中的词（轻量级，不修改文档内容）
   - 通过 CSS 注入方式在 Protyle 中高亮生词（不污染文档数据）
6. `src/adapters/sync/doc-sync-service.ts` — 词条 ↔ 思源文档双向同步
   - 每个词条可同步为一个思源子文档（存放在指定笔记本/目录下）
   - 文档 frontmatter（自定义属性）存储词条元数据
   - 支持从思源文档修改后同步回 IndexedDB
   - 利用思源反向链接：词条文档引用来源文档 → 关系图可视化
   - 设置项：启用/禁用同步、同步目标笔记本、同步频率
7. **思源闪卡集成**（可选）
   - 研究思源闪卡 API，将词条创建为思源闪卡
   - 复用思源内置的间隔重复调度，减少重复实现

**验收**: 块菜单/标题菜单操作可用 → 快捷键注册正常 → 文档自动扫描高亮 → 词条跳转来源正确 → 双向同步功能正确

---

### 阶段 11：TTS 语音、Anki 导出与数据互通（M3-M4）

**目标**: 语音朗读、Anki 导出、CSV 导入导出、数据备份

**文件清单**:
1. `src/core/services/tts-service.ts` — TTS 语音朗读服务

   ```typescript
   class TTSService {
     /** 使用 Web Speech API 朗读文本 */
     speak(text: string, lang: string): void;

     /** 获取可用语音列表 */
     getVoices(lang?: string): SpeechSynthesisVoice[];

     /** 停止朗读 */
     stop(): void;

     /** 设置语速/音调 */
     setRate(rate: number): void;
     setPitch(pitch: number): void;
   }
   ```

   - 基础方案：Web Speech API（浏览器原生，零依赖）
   - 增强方案（可选）：Edge TTS API / Google TTS API
   - 阅读界面：hover 词条 → 按快捷键朗读；自动朗读模式（可选）
   - 复习界面：卡片正面自动朗读

2. `src/core/services/anki-export-service.ts` — Anki 导出服务
   - 通过 AnkiConnect（默认 localhost:8765）通信
   - 查询可用 deck/model/fields
   - 根据 AnkiExportSpec 映射导出
   - 支持从词条列表批量导出
   - 支持阅读界面快捷键单条导出
   - 自动生成完形填空（sentence cloze）
3. `src/ui/settings/AnkiSettings.svelte` — Anki 导出映射配置
   - AnkiConnect URL 配置
   - 按语言创建导出方案
   - 字段映射拖拽配置
   - 连接测试
4. `src/core/services/import-export-service.ts` — CSV 导入/导出

   ```typescript
   class ImportExportService {
     /** 导出词条为 CSV */
     exportToCSV(languageId: number, filter?: TermFilter): string;

     /** 从 CSV 导入词条 */
     importFromCSV(csv: string, options: ImportOptions): Promise<ImportResult>;

     /** 导出完整数据库为 JSON（备份） */
     exportBackup(): Promise<string>;

     /** 从 JSON 备份恢复 */
     importBackup(json: string): Promise<void>;
   }

   interface ImportOptions {
     languageId: number;
     mode: 'create' | 'update' | 'both';  // 仅新增 / 仅更新 / 都处理
     defaultStatus?: TermStatus;           // 未指定状态时的默认值
   }
   ```

   CSV 格式（兼容 Lute 导出格式）：

   | 字段 | 必填 | 说明 |
   |------|------|------|
   | language | 是 | 语言名称 |
   | term | 是 | 词条原文 |
   | translation | 否 | 翻译 |
   | parent | 否 | 父词条（多个用逗号分隔） |
   | status | 否 | 1-5/W/I，默认 1 |
   | tags | 否 | 标签（逗号分隔） |
   | pronunciation | 否 | 注音 |
   | link_status | 否 | Y=与父词条状态联动 |
   | aliases | 否 | 变形词（逗号分隔） |

5. `src/ui/dialogs/ImportDialog.svelte` — CSV 导入对话框
   - 文件选择 + 预览
   - 导入模式选择
   - 冲突处理策略
   - 导入进度 + 结果报告
6. `src/ui/dialogs/ExportDialog.svelte` — 导出对话框
   - 选择导出格式（CSV / Anki）
   - 选择导出范围（全部 / 按语言 / 按状态 / 选中的词条）
7. `src/core/services/backup-service.ts` — 数据备份服务
   - 手动备份（导出完整数据库为 JSON）
   - 自动备份（每日自动备份到思源 data 目录，保留最近 N 份）
   - 恢复功能（从 JSON 文件恢复）
8. `src/ui/dialogs/BackupDialog.svelte` — 备份/恢复对话框

**验收**: TTS 朗读正常 → Anki 导出成功创建卡片 → CSV 导入/导出数据完整 → 备份/恢复功能正确

---

### 阶段 12：统计、移动端、发布准备（M4）

**目标**: 统计面板完善、移动端适配、发布就绪

**文件清单**:
1. `src/ui/tabs/StatsTab.svelte` — 统计面板
   - 总览卡片：总词条数、各状态分布（饼图/环形图）
   - 每日学习曲线：过去 30 天每日新增/复习词条数（折线图）
   - 已读字数统计：过去 30 天每日已读字数（柱状图）
   - 按语言分布：各语言词条数量对比
   - 按来源分布：各书籍/文档贡献的词条数
   - 复习预测：未来 7 天每日待复习数量
   - 学习连续天数（Streak）
2. 移动端兼容
   - ReadingArea 触摸交互：tap 选词（替代 hover）、长按弹出操作菜单
   - "快速设置状态"模式（Lute 移动端方案）：tap 直接设置状态 1
   - 响应式布局：词典面板改为底部抽屉
   - 滑动翻页
3. i18n 完善
   - 补全所有 zh_CN / en_US 文案
   - 可选：ja_JP（日语界面）
4. E-Ink 主题完善
   - `src/ui/themes/e-ink.scss` — 黑白高对比主题
   - 去除动画/渐变
5. 发布准备
   - README.md（功能介绍、截图、安装说明、使用教程）
   - preview.png（插件集市预览图）
   - icon.png（插件图标）
   - CHANGELOG.md
   - package.zip 构建脚本
   - 提交至思源插件集市

**验收**: 统计数据正确 → 图表渲染正常 → 移动端交互可用 → 多语言切换正常 → 插件集市发布成功

---

## 四、关键依赖

| 依赖 | 版本 | 用途 | 引入阶段 |
|------|------|------|---------|
| siyuan | ^1.1.2 | 思源插件 SDK（external） | 阶段 1 |
| svelte | ^4.x | UI 框架 | 阶段 1 |
| dexie | ^4.x | IndexedDB 封装 | 阶段 1 |
| sass | ^1.x | 样式预处理 | 阶段 1 |
| ac-auto | ^1.x | Aho-Corasick 多词匹配 | 阶段 4 |

日语/中文解析器依赖（阶段 9 引入）:
| 依赖 | 版本 | 用途 |
|------|------|------|
| kuromoji.js 或 @aspect-dev/kuromoji | latest | 日语分词 + 振假名 |
| jieba-wasm 或 segmentit | latest | 中文分词 |
| pinyin-pro | latest | 中文拼音标注（可选） |

统计图表依赖（阶段 12 引入）:
| 依赖 | 版本 | 用途 |
|------|------|------|
| chart.js 或 echarts | latest | 统计图表渲染 |

> **包体积考量**: kuromoji.js 词典文件约 20MB，应采用按需加载策略（首次使用日语时下载词典到 IndexedDB 缓存）。jieba-wasm 约 4MB，同理。

---

## 五、关键设计决策与技术要点

### 5.1 数据存储策略

| 数据类型 | 存储位置 | 理由 |
|---------|---------|------|
| 词条（terms） | IndexedDB（Dexie） | 高频读写、需要索引查询、支持批量操作 |
| 书籍/页面 | IndexedDB（Dexie） | 文本数据较大、需要分页读取 |
| 语言配置 | IndexedDB（Dexie） | 结构化数据、需要关联查询 |
| 插件设置 | 思源 saveData API | 轻量键值对、思源原生同步 |
| 快捷键映射 | 思源 saveData API | 轻量键值对 |
| 主题选择 | 思源 saveData API | 轻量键值对 |
| Anki 导出方案 | IndexedDB（Dexie） | 结构化数据、字段映射较复杂 |
| 数据备份 | JSON 文件（思源 data/storage 目录） | 可靠的文件级备份 |

### 5.2 变形词状态联动机制

```
用户修改 "eating" 状态为 3
  → learner-service 检查 "eating" 的 parentIds
  → 找到父词条 "eat"（linkStatus=true）
  → 更新 "eat" 状态为 3
  → 查找 "eat" 的所有子词条（eats, ate, eaten, eating）
  → 批量更新所有子词条状态为 3
  → 触发 UI 刷新
```

### 5.3 阅读渲染性能优化

- **虚拟化渲染**: 长文本分段渲染，仅渲染可见区域的 TextItem
- **批量 DOM 更新**: 状态变更时使用 `requestAnimationFrame` 合并多次 DOM 操作
- **Term 查询缓存**: RenderService 维护内存级 Map<textLc, Term>，减少 IndexedDB 查询
- **Aho-Corasick 预构建**: 多词短语索引器在语言切换时预构建，阅读时直接使用

### 5.4 思源文档同步方案

```
启用同步后:
  词条创建/更新 → doc-sync-service → 创建/更新思源子文档
    - 文档路径: /笔记本/语言学习/English/abandon.sy
    - 文档自定义属性:
      custom-ll-term-id: "123"
      custom-ll-status: "3"
      custom-ll-language: "English"
    - 文档内容: 翻译、注音、例句、笔记（Markdown 格式）
    - 文档中引用来源文档: ((sourceBlockId "来源文本"))

  思源文档修改 → 检测到自定义属性变更 → 同步回 IndexedDB
```

### 5.5 FSRS 复习算法参数

```typescript
// FSRS 默认参数（可通过设置调整）
const FSRS_DEFAULTS = {
  requestRetention: 0.9,     // 目标记忆保留率 90%
  maximumInterval: 36500,    // 最大间隔 100 年（天）
  w: [0.4, 0.6, 2.4, 5.8, 4.93, 0.94, 0.86, 0.01, 1.49, 0.14, 0.94, 2.18, 0.05, 0.34, 1.26, 0.29, 2.61],
};
```

### 5.6 快捷键架构

- 使用 `event.code`（如 `Digit1`、`KeyW`）而非 `event.key`（如 `1`、`w`），确保不同键盘布局下一致
- 快捷键仅在阅读区域获得焦点时生效（`context: 'reading'`），避免与思源全局快捷键冲突
- 全局快捷键通过思源 `addCommand` API 注册，遵循思源快捷键管理规范

### 5.7 主题系统架构

```scss
// 主题通过 CSS 变量实现，所有组件引用变量而非硬编码颜色
// 切换主题 = 切换 <body> 的 data-ll-theme 属性

body[data-ll-theme="dark"] {
  --ll-bg-primary: #1e1e1e;
  --ll-text-primary: #d4d4d4;
  --ll-status-unknown: #2a4a6b;
  // ...
}

// 用户可通过设置面板自定义任意状态颜色
// 自定义颜色存储在 settings-repository，注入为 CSS 变量覆盖
```

---

## 六、关键参考文件

| 文件 | 路径 | 用途 |
|------|------|------|
| 插件模板入口 | `参考代码\框架\plugin-sample-vite-svelte\src\index.ts` | Plugin 生命周期、addTab/addTopBar 模式 |
| 模板 API 封装 | `参考代码\框架\plugin-sample-vite-svelte\src\api.ts` | kernel-gateway.ts 的基础 |
| 模板设置工具 | `参考代码\框架\plugin-sample-vite-svelte\src\libs\setting-utils.ts` | 设置面板参考 |
| Lute 解析器基类 | `参考代码\language学习插件\lute-v3\lute\parse\base.py` | AbstractParser 接口设计 |
| Lute 注册中心 | `参考代码\language学习插件\lute-v3\lute\parse\registry.py` | ParserRegistry 设计 |
| Lute TextItem 计算 | `参考代码\language学习插件\lute-v3\lute\read\render\calculate_textitems.py` | 核心渲染算法 |
| Lute 多词索引 | `参考代码\language学习插件\lute-v3\lute\read\render\multiword_indexer.py` | Aho-Corasick 模式 |
| Lute 前端交互 | `参考代码\language学习插件\lute-v3\lute\static\js\lute.js` | 阅读交互参考 |
| Lute Anki 导出 | `参考代码\language学习插件\lute-v3\lute\ankiexport\` | Anki 导出逻辑参考 |
| Lute 词典配置 | `参考代码\language学习插件\lute-v3\lute\language\` | 预置语言+词典定义参考 |
| OB 领域模型 | `参考代码\language学习插件\ob-language-learner\src\db\interface.ts` | Term/ExpressionInfo 设计 |
| OB 存储抽象 | `参考代码\language学习插件\ob-language-learner\src\db\base.ts` | DbProvider 模式 |
| OB 解析器 | `参考代码\language学习插件\ob-language-learner\src\views\parser.ts` | TextParser 参考 |
| OB 变形词逻辑 | `参考代码\language学习插件\ob-language-learner\src\` | 变形词识别与状态同步参考 |
| 已有迁移方案 | `siyuan-language-learner\迁移实施方案.md` | 四层架构、里程碑 |
| 已有功能对照表 | `siyuan-language-learner\功能对照表.md` | 30项功能迁移分类 |
| 已有 API 映射表 | `siyuan-language-learner\API 映射表.md` | 38项 API 选型 |

---

## 七、里程碑总览

```
M1（阶段 1-5）: 最小可用产品
  ✓ 插件骨架 → 解析器 → 存储层 → 渲染引擎 → 阅读交互
  交付物: 英语阅读学习闭环（阅读→识词→标记→持久化）

M2（阶段 6-8）: 核心功能完善
  ✓ 词典系统 → 书籍管理 → 词库管理 → 复习系统
  交付物: 完整的单语言学习工具（查词/书籍/复习/词库管理）

M3（阶段 9-10）: 多语言 + 思源集成
  ✓ 日语/中文解析器 → 思源深度集成 → 文档同步
  交付物: 多语言支持 + 思源原生体验

M4（阶段 11-12）: 生态互通 + 发布
  ✓ TTS → Anki 导出 → CSV 导入导出 → 统计 → 移动端 → 发布
  交付物: 可发布到集市的完整插件
```

---

## 八、实施首步

**阶段1的第一步**: 基于 `plugin-sample-vite-svelte` 模板初始化项目：
1. 复制模板到 `siyuan-language-learner/` 目录
2. 修改 `plugin.json`（name/displayName/description）
3. 修改 `package.json`（name + 添加 dexie/sass 依赖）
4. 清理模板示例代码（hello.svelte 等）
5. 创建 `src/index.ts` 插件骨架（onload 注册 TopBar + Tab）
6. 创建空白 ReadingTab.svelte
7. 创建 `src/ui/themes/` 目录及基础主题文件
8. 创建 `src/ui/store.ts` 全局状态
9. 运行 `pnpm install && pnpm run dev` 验证插件可加载

---

## 九、评估与改进建议（基于参考产品）

### 9.1 参考产品要点摘要

**LinguaCafe（核心要点）**
- 书籍来源多样：纯文本/文件/电子书/字幕/网页等（强调“导入即章节化”）
- 章节级难度统计：唯一词、已知词、生词比例用于评估阅读难度
- 处理级别与分页上限：分“简单/详细”处理与每章字数上限

**LingKuma（核心要点）**
- 跨端覆盖：浏览器扩展 + 移动端 + WebDAV/Docker 同步
- 阅读入口多形态：网页/PDF/YouTube/EPUB 适配

**ob-language-learner（核心要点）**
- 多源词典 + AI 辅助 + 阅读模式统计
- 词条状态分级与词库管理体验完善

> 参考来源：
> - LinguaCafe 书籍来源与处理：`参考代码/language学习插件/LinguaCafe/manual/Usage and features.md`
> - LingKuma 跨端与入口形态：`参考代码/language学习插件/LingKuma/README.md`
> - ob-language-learner 功能概览：`参考代码/language学习插件/ob-language-learner/README.md`

---

### 9.2 分期优先级改进建议（在不改变“思源文档为唯一内容源”前提下）

**P0（建议纳入 M1～M2）**
1. **章节/文档难度统计前置**
   - 在 ReadingTab 或 StatsTab 增加“唯一词/已知词/生词比例”等统计
   - 用于快速判断文本难度与阅读收益
2. **词典优先级与分组策略明确**
   - DictionarySettings 支持排序、优先级、分组（词级/句级）
3. **阅读统计提前落地**
   - 词数、生词数、学习比例应在 M2 出现，形成闭环

**P1（建议纳入 M2～M3）**
1. **多来源导入 → 统一落为思源文档**
   - 网页/字幕/PDF 先转 Markdown，再写入思源文档并设置书籍属性
   - 保持“思源文档为唯一内容源”的主轴
2. **分页与重分页策略明确**
   - 设置分页上限、重分页触发条件与手动重分页入口

**P2（建议纳入 M3～M4）**
1. **分层同步策略**
   - 先做“设置/词库 JSON 备份”
   - 再考虑 WebDAV/Docker 同步能力
2. **移动端交互适配说明**
   - tap 代替 hover、底部词典抽屉、滑动翻页

---

### 9.3 风险与约束提示（补充到对应阶段）

1. **性能边界**
   - 章节过长会拖慢阅读，需设置分页上限与提示
2. **解析器体积与缓存失效**
   - kuromoji/jieba 词典体积大，应按需加载并设缓存失效策略
3. **多来源导入的合法性与稳定性**
   - 网页/字幕/视频导入需“用户确认导入”与失败提示

---

### 9.4 建议写入位置（可选指引）

- 将 P0 建议插入“阶段 5-8”的验收与功能描述中
- 将 P1 建议合并到“阶段 7：基于思源文档的书籍管理与分页阅读”
- 将 P2 建议补充到“阶段 12：统计、移动端、发布准备”

