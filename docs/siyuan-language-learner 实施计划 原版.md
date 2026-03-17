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
│   │   │   ├── term.ts                   # Term 词条（状态/翻译/注音/标签/例句/父子关系）
│   │   │   ├── language.ts               # Language 语言配置（parser_type/word_chars/dictionaries）
│   │   │   ├── book.ts                   # Book/Text 书籍与页面
│   │   │   ├── text-item.ts              # TextItem 渲染单元（index/display_count/term/status）
│   │   │   └── parsed-token.ts           # ParsedToken 解析原子（token/is_word/sentence_number）
│   │   │
│   │   ├── parse/                        # 解析器体系（Lute 架构）
│   │   │   ├── abstract-parser.ts        # AbstractParser 抽象接口
│   │   │   ├── registry.ts               # ParserRegistry 解析器注册中心
│   │   │   ├── space-delimited-parser.ts # 空格分词解析器（英/法/西/德等）
│   │   │   ├── character-parser.ts       # 逐字解析器（古汉语）
│   │   │   ├── japanese-parser.ts        # 日语解析器（kuromoji.js/TinySegmenter）
│   │   │   └── chinese-parser.ts         # 中文解析器（jieba-wasm 或字典分词）
│   │   │
│   │   ├── render/                       # 阅读渲染引擎（Lute 架构）
│   │   │   ├── render-service.ts         # RenderService（token→textitem→段落/句子嵌套）
│   │   │   ├── calculate-textitems.ts    # TextItem 计算算法（多词重叠/display_count）
│   │   │   └── multiword-indexer.ts      # Aho-Corasick 多词短语索引器
│   │   │
│   │   ├── services/                     # 核心业务服务
│   │   │   ├── learner-service.ts        # 学习服务（扫描/加词/忽略/状态变更）
│   │   │   ├── review-scheduler.ts       # 复习调度器（间隔重复算法）
│   │   │   └── context-extractor.ts      # 上下文抽取（句子/段落级）
│   │   │
│   │   └── dictionary/                   # 词典系统
│   │       ├── dictionary-registry.ts    # 词典注册表
│   │       ├── dictionary-engine.ts      # 词典引擎接口
│   │       ├── engines/                  # 具体引擎
│   │       │   ├── iframe-engine.ts      # iframe 嵌入词典（有道/剑桥/DeepL）
│   │       │   └── ai-engine.ts          # AI 词典（OpenAI/Gemini/DeepSeek）
│   │       └── engine-configs.ts         # 预置词典配置
│   │
│   ├── adapters/                         # 思源适配层
│   │   ├── plugin-gateway.ts             # 插件 API 封装
│   │   ├── kernel-gateway.ts             # 内核 API 封装（复用 api.ts 模式）
│   │   ├── protyle-adapter.ts            # Protyle 观察与事件适配
│   │   ├── navigation.ts                 # 导航服务（openTab/openMobileFile）
│   │   └── repositories/                 # 数据仓储
│   │       ├── settings-repository.ts    # 设置存储（loadData/saveData）
│   │       ├── term-repository.ts        # 词条存储（IndexedDB via Dexie）
│   │       ├── language-repository.ts    # 语言配置存储
│   │       └── block-state-repository.ts # 块状态存储（块属性）
│   │
│   ├── ui/                               # Svelte 界面层
│   │   ├── tabs/                         # Tab 页面
│   │   │   ├── ReadingTab.svelte         # 阅读学习页（核心交互页）
│   │   │   ├── VocabularyTab.svelte      # 词库总览页
│   │   │   ├── ReviewTab.svelte          # 复习页
│   │   │   └── StatsTab.svelte           # 统计页
│   │   ├── dialogs/                      # 对话框
│   │   │   ├── TermDetailDialog.svelte   # 词条详情
│   │   │   ├── AddTermDialog.svelte      # 手动添加词条
│   │   │   └── DictionaryDialog.svelte   # 词典查询
│   │   ├── components/                   # 通用组件
│   │   │   ├── ReadingArea.svelte        # 阅读区域（交互式 HTML 渲染）
│   │   │   ├── TermCard.svelte           # 词条卡片
│   │   │   ├── DictionaryPanel.svelte    # 词典面板
│   │   │   ├── CountBar.svelte           # 统计条
│   │   │   └── StatusBadge.svelte        # 状态标记
│   │   ├── settings/                     # 设置面板
│   │   │   └── SettingsPanel.svelte      # 设置主面板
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
}
```

### 2.2 AbstractParser（参考 Lute `AbstractParser`）

```typescript
abstract class AbstractParser {
  abstract name(): string;
  abstract getParsedTokens(text: string, language: Language): ParsedToken[];
  isSupported(): boolean { return true; }
  getReading(text: string): string | null { return null; }
  getLowercase(text: string): string { return text.toLowerCase(); }
  usesDataDirectory(): boolean { return false; }
}
```

### 2.3 Term（融合 Lute Term + ob ExpressionInfo）

```typescript
interface Term {
  id?: number;                // IndexedDB 自增主键
  languageId: number;         // 关联语言
  text: string;               // 原文
  textLc: string;             // 小写文本（查询用）
  tokenCount: number;         // token 数（1=单词, >1=短语）
  status: TermStatus;         // 0=未知, 1-5=学习中, 98=忽略, 99=已掌握
  translation: string;        // 翻译/释义
  romanization: string;       // 注音/罗马字
  tags: string[];             // 标签
  notes: string;              // 笔记
  sentences: string[];        // 例句
  aliases: string[];          // 变形词/别名
  parentIds: number[];        // 父词条 ID
  sourceBlockId?: string;     // 来源块 ID
  sourceDocId?: string;       // 来源文档 ID
  createdAt: number;          // 创建时间戳
  updatedAt: number;          // 更新时间戳
  reviewedAt?: number;        // 上次复习时间
  reviewCount: number;        // 复习次数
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
  term?: Term;                // 关联的 Term
  status: TermStatus;         // 词条状态
  spanId: string;             // DOM span ID
  cssClasses: string;         // CSS 类字符串
  displayText: string;        // 实际显示文本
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
  dictionaries: DictionaryConfig[];
}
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

**验收**: 插件启动 → 顶栏按钮可点击 → 打开 Tab → 设置可保存/恢复

---

### 阶段 2：解析器体系与语言配置（M1-解析器）

**目标**: 建立 Lute 风格的解析器注册体系，支持英语分词

**文件清单**:
1. `src/core/models/parsed-token.ts` — ParsedToken 类（含全局计数器）
2. `src/core/parse/abstract-parser.ts` — AbstractParser 抽象基类
3. `src/core/parse/registry.ts` — ParserRegistry 注册中心
4. `src/core/parse/space-delimited-parser.ts` — 空格分词解析器
5. `src/core/models/language.ts` — Language 接口与预置语言定义
6. `src/adapters/repositories/language-repository.ts` — 语言配置存储

**验收**: 输入英文文本 → 返回 ParsedToken[] → 正确识别单词/标点/句子边界

---

### 阶段 3：数据模型与存储层（M1-存储）

**目标**: IndexedDB 词条存储就绪，CRUD 完整

**文件清单**:
1. `src/core/models/term.ts` — Term 接口与 TermStatus 枚举
2. `src/adapters/repositories/term-repository.ts` — Dexie IndexedDB 存储
   - 数据库 schema（terms 表 + languages 表）
   - getStoredTerms(textLcList) — 批量查询
   - getTerm(id/textLc) — 单条查询
   - saveTerm(term) — 新增/更新
   - deleteTerm(id) — 删除
   - getTermsByStatus(status) — 按状态查询
   - getTermStats() — 统计
3. `src/core/models/book.ts` — Book/Text 接口（可选，阶段3后置）

**验收**: 词条 CRUD 操作正确 → IndexedDB 数据持久化 → 状态查询正确

---

### 阶段 4：阅读渲染引擎（M1-渲染）

**目标**: 文本 → 交互式 HTML 的完整渲染链路

**文件清单**:
1. `src/core/models/text-item.ts` — TextItem 接口与辅助方法
2. `src/core/render/multiword-indexer.ts` — Aho-Corasick 多词索引（用 ac-auto 库）
3. `src/core/render/calculate-textitems.ts` — TextItem 计算算法
   - 为每个 token 创建 TextItem
   - 匹配多词 Term → 创建多词 TextItem
   - 排序(index ASC, tokenCount DESC) → 从后往前写入 → displayCount
4. `src/core/render/render-service.ts` — RenderService
   - getTextItems(text, language) → TextItem[]
   - getParagraphs(text, language) → TextItem[][][] (段落/句子/项)
5. `src/core/services/learner-service.ts` — 学习服务
   - scanText(text, language) → 扫描文档提取候选词
   - updateTermStatus(termId, status) → 更新状态
   - bulkUpdateStatus(termIds, status) → 批量更新

**验收**: 输入英文段落 → 渲染为带状态标记的 TextItem 列表 → 多词短语正确覆盖

---

### 阶段 5：阅读界面与核心交互（M1-完成）

**目标**: 跑通最小学习闭环 — 阅读→识词→标记状态

**文件清单**:
1. `src/ui/components/ReadingArea.svelte` — 阅读区组件
   - 渲染 TextItem 为交互式 `<span>` 元素
   - 点击词 → 选中/弹出操作
   - 快捷键 1-5 设置状态、W=已掌握、I=忽略
   - hover 高亮 + tooltip
   - 状态颜色映射（CSS 变量）
2. `src/ui/components/CountBar.svelte` — 统计条（已知/学习中/未知数量）
3. `src/ui/tabs/ReadingTab.svelte` — 完善阅读 Tab
   - 文本输入区 + 语言选择
   - 调用 RenderService 渲染
   - 显示 ReadingArea + CountBar
4. `src/index.scss` — 阅读样式（状态颜色、hover 效果、字体）
5. `src/adapters/protyle-adapter.ts` — Protyle 文本提取
   - 从当前文档获取文本内容
   - eventBus 监听 switch-protyle

**验收**: 打开阅读 Tab → 输入/粘贴英文文本 → 单词按状态着色 → 点击设置状态 → 刷新后状态保持

---

### 阶段 6：词典系统（M2）

**目标**: 查词能力就绪

**文件清单**:
1. `src/core/dictionary/dictionary-engine.ts` — 词典引擎接口
2. `src/core/dictionary/dictionary-registry.ts` — 词典注册表
3. `src/core/dictionary/engines/iframe-engine.ts` — iframe 嵌入词典
4. `src/core/dictionary/engines/ai-engine.ts` — AI 词典引擎
5. `src/core/dictionary/engine-configs.ts` — 预置词典配置
6. `src/ui/components/DictionaryPanel.svelte` — 词典面板（Tab 切换多词典）
7. `src/ui/dialogs/TermDetailDialog.svelte` — 词条详情对话框
8. `src/ui/dialogs/DictionaryDialog.svelte` — 独立词典查询对话框

**验收**: 点击单词 → 弹出词典面板 → 显示释义 → 可保存到词条

---

### 阶段 7：词库管理与复习（M2）

**文件清单**:
1. `src/ui/tabs/VocabularyTab.svelte` — 词库总览（筛选/搜索/排序/分页）
2. `src/core/services/review-scheduler.ts` — 复习调度器
3. `src/ui/tabs/ReviewTab.svelte` — 复习页面
4. `src/ui/dialogs/AddTermDialog.svelte` — 手动添加词条
5. `src/core/services/context-extractor.ts` — 上下文抽取
6. `src/adapters/repositories/block-state-repository.ts` — 块状态存储

---

### 阶段 8：多语言解析器扩展（M2-M3）

**文件清单**:
1. `src/core/parse/character-parser.ts` — 逐字解析器（古汉语）
2. `src/core/parse/japanese-parser.ts` — 日语解析器
3. `src/core/parse/chinese-parser.ts` — 中文解析器
4. 语言定义文件扩展（日语/中文配置）

---

### 阶段 9：思源深度集成（M3）

**文件清单**:
1. 块菜单集成（click-blockicon 事件）
2. 文档标题菜单集成（click-editortitleicon）
3. 命令注册（快捷键扫描/打开学习中心）
4. `src/adapters/navigation.ts` — 跳转到来源块
5. 文档自动扫描（loaded-protyle-static 事件）

---

### 阶段 10：统计、导入导出、发布准备（M4）

**文件清单**:
1. `src/ui/tabs/StatsTab.svelte` — 统计面板
2. 导入/导出功能
3. i18n 完善
4. 移动端兼容
5. README + preview.png + package.zip

---

## 四、关键依赖

| 依赖 | 版本 | 用途 |
|------|------|------|
| siyuan | ^1.1.2 | 思源插件 SDK（external） |
| svelte | ^4.x | UI 框架 |
| dexie | ^4.x | IndexedDB 封装 |
| ac-auto | ^1.x | Aho-Corasick 多词匹配 |
| sass | ^1.x | 样式预处理 |

日语/中文解析器依赖（阶段8引入）:
- kuromoji.js 或 @aspect-dev/kuromoji（日语分词）
- jieba-wasm 或 segmentit（中文分词）

---

## 五、关键参考文件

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
| OB 领域模型 | `参考代码\language学习插件\ob-language-learner\src\db\interface.ts` | Term/ExpressionInfo 设计 |
| OB 存储抽象 | `参考代码\language学习插件\ob-language-learner\src\db\base.ts` | DbProvider 模式 |
| OB 解析器 | `参考代码\language学习插件\ob-language-learner\src\views\parser.ts` | TextParser 参考 |
| 已有迁移方案 | `siyuan-language-learner\迁移实施方案.md` | 四层架构、里程碑 |
| 已有功能对照表 | `siyuan-language-learner\功能对照表.md` | 30项功能迁移分类 |
| 已有 API 映射表 | `siyuan-language-learner\API 映射表.md` | 38项 API 选型 |

---

## 六、实施首步

**阶段1的第一步**: 基于 `plugin-sample-vite-svelte` 模板初始化项目：
1. 复制模板到 `siyuan-language-learner/` 目录
2. 修改 `plugin.json`（name/displayName/description）
3. 修改 `package.json`（name + 添加 dexie/ac-auto 依赖）
4. 清理模板示例代码（hello.svelte 等）
5. 创建 `src/index.ts` 插件骨架（onload 注册 TopBar + Tab）
6. 创建空白 ReadingTab.svelte
7. 运行 `pnpm install && pnpm run dev` 验证插件可加载
