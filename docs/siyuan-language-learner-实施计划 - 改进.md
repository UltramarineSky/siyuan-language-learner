# 1.评估与改进建议（基于参考产品）

### 参考产品要点摘要

**LinguaCafe（核心要点）**
- 书籍来源多样：纯文本/文件/电子书/字幕/网页等（强调"导入即章节化"）
- 章节级难度统计：唯一词、已知词、生词比例用于评估阅读难度
- 处理级别与分页上限：分"简单/详细"处理与每章字数上限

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

# 2.LingKuma 深度分析与可借鉴点

> 参考来源：
> - [LingKuma GitHub](https://github.com/lingkuma/LingKuma) — 项目源码与 README
> - [LingKuma DeepWiki](https://deepwiki.com/lingkuma/LingKuma) — 架构分析（核心架构、词汇管理、数据存储、阅读辅助等）
> - 源码文件：`a2_hightlight.js`（高亮引擎）、`dataAccessLayer.js`（数据访问层）、`a7_words_boom.js`（句子爆破）、`sentenseOoOo.js`（TTS 同步高亮）

#### 2.2.1 架构概述

LingKuma 是一款 Manifest V3 浏览器扩展，核心特点：
- **6 阶段内容脚本注入**：分阶段加载（a1_settings → a2_highlight → a3_aiFragen → ... → a7_words_boom），按功能模块化
- **消息传递架构**：content ↔ background 通信，带指数退避重试（最多 3 次，间隔 500/1000/2000ms）
- **三层存储**：L1 JS Map 缓存 → L2 IndexedDB → L3 云端（MongoDB / WebDAV）
- **多语言处理**：kuromoji.js（日语）、Intl.Segmenter（中/韩/英）、Aho-Corasick（自定义短语）

#### 2.2.2 高亮引擎（ScopeObserver 类）

LingKuma 的高亮引擎是其最核心的技术组件，设计精密：

| 特性              | LingKuma 实现                                                | 当前计划对应                   |
| ----------------- | ------------------------------------------------------------ | ------------------------------ |
| **高亮技术**      | CSS Custom Highlight API + 动态 Highlight 组                 | 计划中已提及，但细节不足       |
| **视口优先**      | IntersectionObserver + 视口内节点优先处理                    | 已有概念，缺少具体实现         |
| **暗色模式**      | 动态检测 + `dark-` 前缀高亮组（如 `dark-state1`）            | 有主题系统，但高亮未联动       |
| **分块处理**      | 50 节点/块，20ms 间隔，自适应延迟（>50ms 处理时间则加倍）    | 未涉及                         |
| **文本缓存**      | LRU 缓存（1000 条，text+languageSettings 为键）              | 有 Term 查询缓存，无文本级缓存 |
| **Mutation 监听** | MutationObserver + 100ms 节流批量处理                        | 未涉及                         |
| **Range 管理**    | 三层 Map 结构（allUnknown / all / view），视口外自动回收     | 仅提及 Range 池                |
| **状态分级**      | 6 级：0=未知 → 1-4=学习 → 5=已掌握(隐藏)，每级独立 Highlight 组 | 已有 8 级状态体系              |
| **语言检测**      | 每页动态检测日语主导页，自动切换 kuromoji 分词器             | 未涉及                         |

**关键源码模式（ScopeObserver 核心流程）**：
```
initWalk()
  → scanDocument() — 收集所有文本节点
  → processVisibleTextNodesFirst() — 视口内优先
    → processTextNodesInChunks(visibleNodes, chunkSize=50, chunkDelay=20ms)
      → processTextNode() — 单节点处理
        → 语言路由: processJapaneseText / processIntlSegmenterText / processWesternText
        → 状态查询: wordDetailsFromDB[wordLower].status
        → Range 创建 + 分组: CSS.highlights.set(darkModePrefix + "state" + status, highlight)
    → processTextNodesInChunks(otherNodes) — 后台处理视口外
  → newMutOb() — 持续监听 DOM 变化，100ms 节流
  → newTextParentSecOb() — IntersectionObserver 监听可见性变化
```

#### 2.2.3 数据存储架构

LingKuma 的三层存储设计值得借鉴：

**IndexedDB 结构**：
- `vocabDB.wordDetails`：常规词汇数据（主键 `word`，索引 `status` / `isCustom`）
- `customPhrasesDB.customPhrases`：自定义短语独立存储（索引 `language` / `status`）

**词汇记录结构**：
```javascript
{
  word: "hello",           // 主键（小写）
  term: "Hello",           // 原始大小写
  status: "1",             // "0"-"5" 六级
  language: "en",          // ISO 639-1
  translations: ["你好"],   // 用户添加翻译（数组）
  tags: ["greeting"],      // 标签
  sentences: [{            // 例句（含来源 URL）
    sentence: "Hello world!",
    translation: "你好世界！",
    url: "https://example.com"
  }],
  statusHistory: {         // 时间戳键控的状态变更历史
    "1640000000000": {status: "0", createTime: 1640000000000},
    "1650000000000": {status: "1", createTime: 1650000000000}
  },
  __v: 3,                  // 云端版本号（冲突解决用）
  isCustom: false          // 是否为自定义短语
}
```

**与当前计划的关键差异**：

| 维度         | LingKuma                                                     | 当前计划（Dexie）                  |
| ------------ | ------------------------------------------------------------ | ---------------------------------- |
| 主键策略     | `word`（小写文本作主键）                                     | `++id` 自增主键 + `textLc` 索引    |
| 短语存储     | 独立 `customPhrasesDB` 数据库                                | 统一 `terms` 表（tokenCount 区分） |
| 状态历史     | `statusHistory` 字段记录所有变更                             | 仅 `createdAt` / `updatedAt`       |
| 版本控制     | `__v` 字段 + 字段级智能合并                                  | 无版本控制                         |
| 批量查询     | `batchGetWordStatus()` 仅返回 {word, status, isCustom} 轻量结构 | `getStoredTerms()` 返回完整 Term   |
| 双写机制     | `dualWrite=true` 同时写本地+云端，云端失败不影响本地         | 无双写概念                         |
| 数据库初始化 | `ensureDB()` 包装器 + 请求队列 + 自动重试                    | 依赖 Dexie 自动初始化              |

**云同步架构**：
- **双写模式**：`cloudConfig.dualWrite=true` 时，所有写入同时发往本地 IndexedDB 和云端 REST API
- **冲突解决**：基于 `__v` 版本号 + `statusHistory` 最新时间戳的字段级智能合并
- **合并策略**：`merge`（合并云端+本地数组）vs `overwrite`（本地覆盖云端，用于删除场景）
- **自托管支持**：Docker 部署自托管服务器 或 官方云服务（OAuth 认证）
- **WebDAV 备份**：独立于实时同步的手动备份/恢复通道

#### 2.2.4 AI 系统

LingKuma 的双 AI 系统：
- **翻译 AI**（a3_aiFragen.js）：支持 OpenAI / Gemini / DeepSeek / Groq 等多供应商，SSE 流式传输实时显示
- **分析 AI**：深层语法分析、例句生成、词源解释
- **Sentence Explosion**（a7_words_boom.js）：点击/悬停词汇时，弹出当前句子中所有未知词（状态 0-4）的批量翻译面板
  - Shadow DOM 样式隔离
  - 可配置触发模式（click/hover）、布局（vertical/horizontal）、翻译数量
  - 高亮当前句子 + 下划线标记

#### 2.2.5 TTS 与阅读辅助

**TTS 系统**：
- 多提供商：Edge TTS（高质量）、Minimax TTS（多样化语音）、自定义 URL 端点
- Offscreen 音频播放：绕过内容脚本音频限制，隐藏浏览器上下文中运行
- TTS 同步高亮：`highlightSpecificWords` 函数使用 CSS Highlights API 创建与音频同步的逐词高亮效果
  - 语言自适应时长：`msPerChar`=100ms（默认）、`msPerCharZh`=200ms（中文）、`msPerCharJa`=200ms（日文）
  - 主题适应：RGB 亮度计算自动选择高亮色

**阅读辅助**：
- **Bionic Reading**：加粗每个单词前半部分，利用外周视觉加速阅读
  - DOM 结构：`.highlight-wrapper` span 替换原文本节点，`data-original` 保存原始文本
- **Reading Ruler**：高亮当前阅读行的覆盖层
  - 可配置：高度/颜色/透明度/反转模式（backdrop-filter 变暗周围）
  - 跟随鼠标垂直位置

---

### 2.3 基于 LingKuma 的改进建议

#### 2.3.1 高亮引擎改进（影响阶段 5、10）

**现状**：当前计划在阶段 5 有基础状态着色，阶段 10 有 Protyle 高亮，但缺少生产级性能优化细节。

**建议改进**：

**A. 引入 ScopeObserver 模式的分层高亮架构**

在 `src/adapters/protyle-adapter.ts` 中实现类似 ScopeObserver 的观察者：

```typescript
class ProtyleHighlightObserver {
  // 三层 Range 缓存
  private allRanges: Map<Element, Map<Text, Range[]>>;      // 所有已处理
  private viewRanges: Map<Element, Map<Text, Range[]>>;     // 视口内活跃
  private unknownRanges: Map<Element, Map<Text, Range[]>>;  // 未知词专用

  // 视口管理
  private intersectionOb: IntersectionObserver;  // 段落可见性监听
  private mutationOb: MutationObserver;          // DOM 变更监听（100ms 节流）

  // 文本处理
  private textCache: Map<string, ProcessResult>;  // LRU 文本缓存（1000 条）
  private chunkSize: number = 50;                 // 每块处理节点数
  private chunkDelay: number = 20;                // 块间延迟（ms）

  // 核心流程
  async initScan(protyleElement: HTMLElement): Promise<void>;
  processVisibleFirst(allNodes: Text[]): void;
  processChunked(nodes: Text[], callback?: () => void): void;
  handleVisibilityChange(entries: IntersectionObserverEntry[]): void;
  handleMutation(mutations: MutationRecord[]): void;
}
```

**关键借鉴点**：
1. **视口优先处理** — 先高亮可见区域，后台处理其余部分（用户感知延迟从全文扫描时间降至首屏扫描时间）
2. **自适应分块** — 50 节点/块 + 20ms 间隔，处理时间 >50ms 时自动加倍延迟，避免阻塞主线程
3. **100ms Mutation 节流** — 思源编辑器频繁 DOM 更新时批量处理，减少重复计算
4. **LRU 文本缓存** — 相同文本+语言配置组合直接返回缓存结果，避免重复分词

**B. 暗色模式高亮联动**

当前计划有独立主题系统，但高亮颜色未与暗色模式联动。借鉴 LingKuma 的 `dark-` 前缀机制：

```typescript
// 动态高亮组名
const prefix = isDarkMode ? "dark-" : "";
const highlightGroup = prefix + "state" + status;

// CSS 注册（两套颜色）
::highlight(state1) { background-color: var(--ll-status-1-light); }
::highlight(dark-state1) { background-color: var(--ll-status-1-dark); }
```

**建议**：在 `ThemeSettings.svelte` 中为每个状态提供亮色/暗色两套颜色配置，高亮引擎根据当前主题自动切换。

**C. 语言自动检测**

借鉴 LingKuma 的页面语言检测机制，在打开文档时自动判断主导语言：
- 日语假名字符比例 > 阈值 → 自动启用 kuromoji 分词器
- 减少用户手动选择语言的操作步骤

#### 2.3.2 数据层改进（影响阶段 3）

**A. 引入状态变更历史**

当前 Term 模型仅有 `createdAt` / `updatedAt`，建议借鉴 LingKuma 的 `statusHistory`：

```typescript
interface Term {
  // ... 现有字段 ...

  // 新增：状态变更历史
  statusHistory: Record<number, { status: TermStatus; createTime: number }>;
}
```

**价值**：
- 支持统计面板展示"学习轨迹"（词条从未知到掌握的时间线）
- 支持复习算法参考历史遗忘模式
- 支持"撤销状态变更"功能
- 为未来云同步冲突解决提供时间戳依据

**B. 轻量查询接口**

借鉴 LingKuma 的 `batchGetWordStatus()` 模式，在 `term-repository.ts` 中增加轻量查询：

```typescript
// 高亮引擎专用：仅返回状态和类型，减少内存占用
async getWordStatusMap(languageId: number): Promise<Map<string, { status: TermStatus; isPhrase: boolean }>>;

// 批量状态查询：仅返回必要字段
async batchGetStatus(textLcList: string[]): Promise<Array<{ textLc: string; status: TermStatus }>>;
```

**C. 数据库初始化防护**

借鉴 LingKuma 的 `ensureDB()` 模式，在 Dexie 层增加初始化状态管理：

```typescript
class TermRepository {
  private ready: Promise<void>;
  private pendingOps: Array<{ execute: () => Promise<any>; resolve: Function; reject: Function }> = [];

  // 所有操作通过 ensureReady() 包装，数据库未就绪时自动排队
  private async ensureReady<T>(operation: () => Promise<T>): Promise<T> {
    await this.ready;
    return operation();
  }
}
```

**D. 短语独立存储评估**

LingKuma 将自定义短语分离到 `customPhrasesDB`，优化查询性能。当前计划使用统一 `terms` 表。

**建议**：保持统一 `terms` 表（Dexie 复合索引足够高效），但增加 `[languageId+tokenCount]` 复合索引，方便 Aho-Corasick 构建时快速筛选多词短语：

```typescript
db.version(2).stores({
  terms: '++id, languageId, textLc, status, [languageId+textLc], [languageId+status], [languageId+tokenCount], updatedAt, nextReviewAt',
});
```

#### 2.3.3 云同步与备份改进（影响阶段 11、12）

**现状**：当前计划仅有 JSON 备份和基础恢复，无实时同步能力。

**建议分层演进**：

| 阶段 | 能力                | 实现方式                                            | 对应里程碑 |
| ---- | ------------------- | --------------------------------------------------- | ---------- |
| L0   | 本地 JSON 备份/恢复 | 现有 `backup-service.ts`（已计划）                  | M3-M4      |
| L1   | WebDAV 手动同步     | 新增 `webdav-sync-service.ts`，支持坚果云/NextCloud | M4         |
| L2   | 版本控制与冲突解决  | 借鉴 LingKuma `__v` + `statusHistory` 合并策略      | M4+        |
| L3   | 实时双写（可选）    | 自定义 REST API 后端，双写模式（本地+云端）         | 远期       |

**L1 WebDAV 实现建议**：

```typescript
class WebDAVSyncService {
  // 配置
  config: { url: string; username: string; password: string };

  // 上传备份（设置 + 词库分离，借鉴 LingKuma 分离策略）
  async uploadBackup(): Promise<void>;

  // 下载并恢复
  async downloadAndRestore(mode: 'merge' | 'overwrite'): Promise<void>;

  // 合并策略（借鉴 LingKuma mergeWordRecords）
  private mergeRecords(local: Term, remote: Term): Term {
    // 以 statusHistory 最新时间戳决定 status 取值
    // translations/tags/sentences 数组合并去重
    // overwrite 模式：本地覆盖远端（用于删除传播）
  }
}
```

#### 2.3.4 AI 功能增强（影响阶段 6）

**现状**：当前计划有 AI 词典引擎（ai-engine.ts），但功能较单一。

**借鉴 LingKuma 的改进**：

**A. SSE 流式传输**

AI 翻译结果通过 SSE 流式显示，用户无需等待完整响应：

```typescript
class AIEngine implements DictionaryEngine {
  async *lookupStream(query: string, language: Language): AsyncGenerator<string> {
    const response = await fetch(apiUrl, { method: 'POST', body: JSON.stringify(payload) });
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      yield decoder.decode(value);
    }
  }
}
```

**B. Sentence Explosion（句子爆破）**

借鉴 LingKuma 的 `a7_words_boom.js`，在阅读界面增加"句子内生词批量查询"功能：

```typescript
// 用户点击/悬停某个词时，自动提取该句中所有未知词（status 0-4），批量请求 AI 翻译
interface SentenceExplosion {
  triggerMode: 'click' | 'hover';
  layout: 'vertical' | 'horizontal';
  translationCount: 'all' | '1' | '2' | '3';
  highlightSentence: boolean;
  highlightColor: string;
}
```

**价值**：大幅减少逐词查词次数，特别适合阅读生词密集的文本。

**C. 多供应商支持强化**

当前计划仅列出 OpenAI/Gemini/DeepSeek。建议扩展：

| 供应商             | 特点                    | 建议优先级 |
| ------------------ | ----------------------- | ---------- |
| OpenAI             | 通用能力强              | P0         |
| DeepSeek           | 中文/日语优秀，性价比高 | P0         |
| Gemini             | 多语言，免费额度        | P1         |
| Groq               | 推理速度极快            | P1         |
| 本地模型（Ollama） | 离线可用，隐私友好      | P2         |

#### 2.3.5 TTS 系统增强（影响阶段 11）

**现状**：当前计划仅有 Web Speech API + 可选 Edge TTS API。

**借鉴 LingKuma 的改进**：

**A. 多 TTS 提供商架构**

```typescript
interface TTSProvider {
  name: string;
  speak(text: string, lang: string, voice?: string): Promise<void>;
  getVoices(lang: string): Promise<TTSVoice[]>;
  stop(): void;
}

class TTSService {
  private providers: Map<string, TTSProvider> = new Map();

  // 注册多个提供商
  register(provider: TTSProvider): void;

  // 按优先级选择提供商
  async speak(text: string, lang: string): Promise<void> {
    const provider = this.selectProvider(lang);
    await provider.speak(text, lang);
  }
}
```

内置提供商：
- `WebSpeechProvider`：浏览器原生，零依赖（P0）
- `EdgeTTSProvider`：高质量，需网络（P1）
- `CustomURLProvider`：自定义 API 端点（P2）

**B. TTS 同步逐词高亮**

借鉴 LingKuma 的 `highlightSpecificWords` 功能，TTS 播放时逐词高亮当前朗读位置：

```typescript
// 语言自适应时长
const CHAR_DURATION: Record<string, number> = {
  default: 100,  // ms/字符
  zh: 200,
  ja: 200,
  ko: 150,
};
```

#### 2.3.6 阅读辅助功能（新增建议，影响阶段 12）

借鉴 LingKuma 的阅读辅助功能，建议在 M4 阶段考虑以下增强：

**A. Bionic Reading 模式**

加粗每个单词前半部分，利用固定/外周视觉加速阅读。实现方式：

```typescript
function bionicTransform(word: string): string {
  const midpoint = Math.ceil(word.length / 2);
  return `<b>${word.slice(0, midpoint)}</b>${word.slice(midpoint)}`;
}
```

**适用场景**：英语/法语/德语等空格分隔语言的阅读模式，可作为 ReadingArea 的可选渲染模式。

**B. Reading Ruler（阅读标尺）**

在阅读区域添加跟随鼠标的半透明行高亮覆盖层：

```typescript
interface ReadingRulerConfig {
  height: number;       // 像素高度（默认 24）
  color: string;        // 颜色
  opacity: number;      // 透明度 0-1
  isInverted: boolean;  // 反转模式：除当前行外变暗
}
```

**适用场景**：长文本阅读防丢行，特别是 E-Ink 设备上效果显著。

#### 2.3.7 性能优化体系化（影响阶段 5、10）

基于 LingKuma 源码分析，建议将性能优化从零散提示升级为体系化方案：

**A. 性能预算表**

| 指标                   | 目标值           | 测量方式                  |
| ---------------------- | ---------------- | ------------------------- |
| 首屏高亮延迟           | < 200ms          | Performance.mark()        |
| 全文扫描（1000 词）    | < 500ms          | 后台完成，不阻塞 UI       |
| 全文扫描（10000 词）   | < 3s             | 分块+视口优先             |
| 内存占用（活跃 Range） | < 2000 个        | IntersectionObserver 回收 |
| Mutation 响应延迟      | < 150ms          | 节流 100ms + 处理 < 50ms  |
| 词条查询（批量）       | < 50ms / 1000 词 | 轻量 Map 查询             |

**B. 关键优化策略汇总**

```
┌─────────────────────────────────────────────────┐
│              性能优化策略全景                      │
├─────────────────────────────────────────────────┤
│ 渲染层                                           │
│  ├── 视口优先处理（IntersectionObserver）          │
│  ├── 分块处理（50节点/块，20ms间隔）               │
│  ├── 自适应延迟（处理>50ms时加倍间隔）             │
│  ├── requestAnimationFrame 调度                  │
│  └── Range 视口回收（保持活跃 <2000）             │
│                                                  │
│ 数据层                                           │
│  ├── L1 内存 Map 缓存（wordStatusMap）            │
│  ├── LRU 文本缓存（1000条）                       │
│  ├── 轻量批量查询（仅 status + isPhrase）         │
│  ├── Aho-Corasick 预构建（语言切换时）            │
│  └── Dexie 复合索引优化                           │
│                                                  │
│ 监听层                                           │
│  ├── MutationObserver 100ms 节流                 │
│  ├── IntersectionObserver 可见性驱动              │
│  └── 去抖标志位（mutPairFlag）防重复处理           │
└─────────────────────────────────────────────────┘
```

---

### 2.4 分期优先级改进建议（在不改变"思源文档为唯一内容源"前提下）

**P0（建议纳入 M1～M2）**
1. **章节/文档难度统计前置**
   - 在 ReadingTab 或 StatsTab 增加"唯一词/已知词/生词比例"等统计
   - 用于快速判断文本难度与阅读收益
2. **词典优先级与分组策略明确**
   - DictionarySettings 支持排序、优先级、分组（词级/句级）
3. **阅读统计提前落地**
   - 词数、生词数、学习比例应在 M2 出现，形成闭环
4. **高亮引擎性能优化前置**（新增，基于 LingKuma）
   - 视口优先 + 分块处理 + 文本缓存在 M1 阶段 5 就应实现
   - 避免后期重构高亮引擎

**P1（建议纳入 M2～M3）**
1. **多来源导入 → 统一落为思源文档**
   - 网页/字幕/PDF 先转 Markdown，再写入思源文档并设置书籍属性
   - 保持"思源文档为唯一内容源"的主轴
2. **分页与重分页策略明确**
   - 设置分页上限、重分页触发条件与手动重分页入口
3. **AI 流式传输 + 句子爆破**（新增，基于 LingKuma）
   - AI 翻译 SSE 流式显示
   - 句子内生词批量查询面板
4. **状态变更历史**（新增，基于 LingKuma）
   - Term 模型增加 statusHistory 字段，为未来同步和统计打基础

**P2（建议纳入 M3～M4）**
1. **分层同步策略**
   - 先做"设置/词库 JSON 备份"
   - 再做 WebDAV 同步 + 版本控制冲突解决
2. **移动端交互适配说明**
   - tap 代替 hover、底部词典抽屉、滑动翻页
3. **TTS 多提供商 + 同步高亮**（新增，基于 LingKuma）
   - 多 TTS 提供商注册架构
   - TTS 播放时逐词高亮
4. **阅读辅助功能**（新增，基于 LingKuma）
   - Bionic Reading 模式（英语等空格语言）
   - Reading Ruler（阅读标尺）

---

### 2.5 风险与约束提示（补充到对应阶段）

1. **性能边界**
   - 章节过长会拖慢阅读，需设置分页上限与提示
   - CSS Custom Highlight API Range 对象 >10000 个时内存占用显著增加，必须实现视口回收（参考 LingKuma 的三层 Range 缓存策略）
2. **解析器体积与缓存失效**
   - kuromoji/jieba 词典体积大，应按需加载并设缓存失效策略
   - 借鉴 LingKuma 的自动语言检测，减少用户手动选择语言的步骤
3. **多来源导入的合法性与稳定性**
   - 网页/字幕/视频导入需"用户确认导入"与失败提示
4. **CSS Custom Highlight API 兼容性**（新增）
   - Chrome 105+、Edge 105+、Safari 17.2+ 支持
   - Firefox 尚未支持（截至 2026 年初）
   - 思源笔记基于 Electron（Chromium 内核），兼容性无问题
   - 但若未来考虑 Web 端，需准备降级方案（传统 span 包裹 + 背景色）
5. **暗色模式高亮一致性**（新增）
   - 高亮颜色必须适配亮色/暗色两套主题，避免对比度不足
   - 建议参考 LingKuma 的 RGB 亮度计算自动调整方案

---

### 2.6 建议写入位置（可选指引）

- 将 P0 建议插入"阶段 5-8"的验收与功能描述中
  - 特别是 **2.3.1 高亮引擎改进** 应合并到阶段 5 的 ReadingArea 实现中
  - **2.3.7 性能预算表** 应作为阶段 5 的验收标准
- 将 P1 建议合并到"阶段 7：基于思源文档的书籍管理与分页阅读"
  - **2.3.2 数据层改进** 应回溯到阶段 3 的 Dexie schema 设计
  - **2.3.4 AI 功能增强** 应合并到阶段 6 的词典系统
- 将 P2 建议补充到"阶段 12：统计、移动端、发布准备"
  - **2.3.3 云同步改进** 可作为阶段 12 后的扩展路线图
  - **2.3.5 TTS 增强** 和 **2.3.6 阅读辅助** 合并到阶段 11-12

---

# 3.dashell7/obsidian-language-learner参考改进

### 3.1 dashell7/obsidian-language-learner 深度分析与可借鉴点

> 参考来源：
> - [dashell7/obsidian-language-learner GitHub](https://github.com/dashell7/obsidian-language-learner) — 项目源码与 README
> - [DeepWiki 架构分析](https://deepwiki.com/dashell7/obsidian-language-learner) — 三层架构、数据流、配置系统
> - 源码文件：`idb.ts`（IndexedDB schema）、`file_db.ts`（数据访问层）、`parser.ts`（文本解析与高亮）、`ai/engine.ts`（AI 引擎）、`ReadingArea.vue`（阅读视图）、`settings.ts`（配置体系）

#### 3.1.1 项目概况

dashell7/obsidian-language-learner（以下简称 ob-ll-d7）是对 asa-world 原版 ob-language-learner 的深度改进分支，同为 Obsidian 插件，技术栈与 siyuan-language-learner 最为接近：

| 维度       | ob-ll-d7                                            | siyuan-language-learner（计划）  |
| ---------- | --------------------------------------------------- | -------------------------------- |
| 宿主平台   | Obsidian（Electron）                                | 思源笔记（Electron）             |
| UI 框架    | Vue 3 Composition API                               | Svelte                           |
| 数据库     | Dexie（IndexedDB）                                  | Dexie（IndexedDB）               |
| NLP 解析   | unified + retext-english（NLCST 语法树）            | 自研 AbstractParser（Lute 架构） |
| 短语匹配   | ac-auto（Aho-Corasick）                             | ac-auto（Aho-Corasick）          |
| AI 集成    | OpenAI/Gemini/DeepSeek/硅基流动 + 自定义 prompt     | OpenAI/Gemini/DeepSeek           |
| 词典系统   | 有道/剑桥/Google/AI，优先级排序                     | iframe 嵌入 + AI，按语言分组     |
| 数据持久化 | 双重：IndexedDB + Markdown 文件（YAML frontmatter） | 单一：IndexedDB                  |
| 视频/音频  | 集成 Media Extended 插件，frontmatter 驱动          | 基础 Audio 播放                  |
| 统计可视化 | ECharts                                             | 待定（chart.js / echarts）       |

**核心差异**：ob-ll-d7 作为同生态的 Obsidian 插件，其架构决策和实现模式对 siyuan-language-learner 有最直接的参考价值——它们面临几乎相同的技术约束（Electron 环境、笔记软件插件 API、本地优先数据）。

#### 3.1.2 双重持久化机制（IndexedDB + Markdown 文件）

ob-ll-d7 最具特色的设计是**双重持久化**——同一份词汇数据同时存储在 IndexedDB 和 Vault 中的 Markdown 文件。

**IndexedDB schema（Dexie v2）**：
```typescript
// src/db/idb.ts
this.version(2).stores({
  expressions: "++id, &expression, status, t, date, *tags, *aliases",
  sentences: "++id, &text"
});
```

**Expression 接口**：
```typescript
interface Expression {
  id?: number;
  expression: string;    // 词条原文（唯一索引）
  meaning: string;       // 翻译/释义
  status: number;        // 状态码
  t: string;             // 类型：WORD / PHRASE
  date: number;          // 创建/更新时间戳
  notes: string[];       // 笔记（数组）
  tags: Set<string>;     // 标签（Set）
  sentences: Set<number>; // 关联例句 ID（Set）
  aliases: string[];     // 别名/变形词（多值索引 *aliases）
}
```

**Markdown 文件存储**（`04-Resources/words.md`）：
- 每个词条存储为 YAML frontmatter 格式
- 插件设置中 `use_fileDB: true` 启用双重持久化
- `auto_refresh_db: true` 自动同步 IndexedDB ↔ Markdown

**与当前计划的对比**：

| 维度       | ob-ll-d7                                | 当前计划                             |
| ---------- | --------------------------------------- | ------------------------------------ |
| 唯一性约束 | `&expression` 唯一索引                  | `[languageId+textLc]` 复合索引       |
| 类型区分   | `t` 字段（WORD/PHRASE），字符串类型     | `tokenCount` 字段（1=单词，>1=短语） |
| 别名索引   | `*aliases` 多值索引（Dexie 原生支持）   | `aliases: string[]` 字段，需手动查询 |
| 标签存储   | `*tags` 多值索引 + `Set<string>`        | `tags: string[]` 普通数组            |
| 例句关联   | `Set<number>` 引用 sentences 表 ID      | 内嵌 `SampleSentence[]` 数组         |
| 文件备份   | 实时双写到 Markdown（YAML frontmatter） | 手动 JSON 备份                       |

#### 3.1.3 文本解析引擎（TextParser 类）

ob-ll-d7 使用 `unified` + `retext-english` 构建 NLCST 语法树管道，这是与当前计划差异最大的地方。

**解析管道**：
```typescript
// src/views/parser.ts
this.processor = unified()
  .use(retextEnglish)       // 英文 → NLCST 语法树
  .use(this.addPhrases())   // 短语匹配注入（Aho-Corasick）
  .use(this.addMarkdown())  // Markdown 元素处理
  .use(this.stringfy2HTML()); // 语法树 → 交互式 HTML
```

**关键实现细节**：

1. **NLCST 语法树**：文本先解析为符合语言学规范的 NLCST 树（Root → Paragraph → Sentence → Word/WhiteSpace/Punctuation），天然支持句子边界识别
2. **Aho-Corasick 短语匹配**：`addPhrases()` 插件在语法树上叠加短语匹配，将连续的 WordNode 合并为 PhraseNode
3. **渲染缓存**：LRU 缓存（30 条），`htmlCache` 存储渲染结果，`countCache` 存储统计结果
4. **音频嵌入处理**：识别 `![[filename.mp3]]` 格式，替换为占位符后解析，最终还原为 HTML5 audio 元素
5. **数据库就绪等待**：`countWords()` 方法内置 5 秒超时等待数据库就绪

**解析流程**：
```
text2HTML(text)
  → processAudioEmbeds(text) — 音频嵌入 → 占位符
  → db.getStoredWords({article, words:[]}) — Aho-Corasick 查找已知短语
  → processor.parse(text) — NLCST 语法树生成
  → addPhrases() — 短语节点注入
  → addMarkdown() — Markdown 元素处理（标题/列表/粗体等）
  → stringfy2HTML() — 遍历语法树生成 <span> 元素
    → 每个 WordNode → <span class="word langr-status-{status}" data-text="{word}">
    → 每个 PhraseNode → <span class="phrase langr-status-{status}">
```

**与当前计划解析器的对比**：

| 维度          | ob-ll-d7（NLCST）          | 当前计划（Lute 架构）         |
| ------------- | -------------------------- | ----------------------------- |
| 解析基础      | unified 生态（NLCST 标准） | 自研 AbstractParser           |
| 句子识别      | 语法树原生支持             | 手动 `isEndOfSentence` 标记   |
| 扩展性        | 插件式管道（.use()）       | 注册中心模式                  |
| 多语言        | 仅英文（retext-english）   | 多语言（空格/日语/中文/字符） |
| 短语匹配      | 后处理注入                 | RenderService 内嵌            |
| 输出格式      | 直接 HTML 字符串           | TextItem[] → Svelte 组件渲染  |
| Markdown 保留 | 支持（标题/列表/粗体渲染） | 不保留（纯文本提取）          |

#### 3.1.4 AI 引擎设计

ob-ll-d7 的 AI 引擎有几个值得借鉴的设计：

**A. 持久化 LRU 缓存**

```typescript
// src/dictionary/ai/engine.ts
class PersistentCache<V> {
  private memCache = new Map<string, V>();
  private storageKey: string;
  private maxSize: number;  // 默认 200

  // 内存 + localStorage 双重缓存
  // 插件重启后缓存仍然有效
  // LRU 淘汰策略
}
const queryCache = new PersistentCache<any>("langr-ai-cache", 200);
```

**价值**：AI 查询结果跨会话持久化，避免重复调用 API 浪费 token。当前计划未考虑 AI 查询结果持久化。

**B. 指数退避重试**

```typescript
// 最多 3 次重试，间隔 1s → 2s → 4s（指数退避，上限 15s）
for (let attempt = 0; attempt <= maxRetries; attempt++) {
  if (attempt > 0) {
    const delayMs = Math.min(15000, 1000 * Math.pow(2, attempt - 1));
    await sleep(delayMs);
  }
  // 仅 408/409/425/429/500-504 可重试
}
```

**C. 精细化错误提示**

针对不同 HTTP 状态码提供中文友好错误信息（401=Key 无效、403=权限受限、404=端点不存在、429=频率过高等），配合 emoji 图标。

**D. 多 AI 供应商预配置**

```typescript
const AI_PROVIDERS = {
  openai:      { url: "https://api.openai.com/v1/chat/completions", models: [...] },
  gemini:      { url: "https://generativelanguage.googleapis.com/...", models: [...] },
  deepseek:    { url: "https://api.deepseek.com/chat/completions", models: [...] },
  siliconflow: { url: "https://api.siliconflow.cn/v1/chat/completions", models: [...] },
  custom:      { url: "", models: [] }  // 用户自定义端点
};
```

**E. 翻译与查词分离 prompt**

- `ai.prompt`：查词用（词根词缀、例句、同反义词解析）
- `ai.trans_prompt`：整句翻译用（`{sentence}` 占位符）

#### 3.1.5 阅读视图与交互设计

ob-ll-d7 的 ReadingArea.vue 有几个值得注意的设计：

**A. 分页阅读系统**

使用 Naive UI 的 `NPagination` 组件实现分页：
- `totalLines`：文档总行数
- `pageSize`：每页显示行数（可选择）
- "结束阅读并转入下一页" / "结束阅读" 按钮
- 阅读结束时批量将未标记词设为 Ignore

**B. 笔记抽屉**

底部可调节高度的 `NDrawer` 组件，阅读过程中随时记录笔记，不中断阅读流：
```html
<NDrawer v-model:show="activeNotes" placement="bottom" :default-height="250" resizable>
  <NInput v-model:value="notes" type="textarea" :autosize="{ minRows: 5 }" />
</NDrawer>
```

**C. 视频/音频集成**

通过文档 frontmatter 驱动：
- `langr-video`：视频源 URL → 集成 Media Extended 插件渲染，可拖拽调整高度
- 音频嵌入：`![[filename.mp3]]` → HTML5 `<audio>` 元素
- 视频容器可调整大小（150px～800px，拖拽手柄）

**D. 实时统计栏**

`CountBar` 组件实时显示三项统计：
- `unknown`：未知词数
- `learn`：学习中词数
- `ignore`：已忽略词数

**E. 划词搜索交互**

通过 `function_key`（默认 Ctrl）+ 选中文本触发查词弹窗，可配置为 Alt/Meta/禁用。

#### 3.1.6 Alias 缓存与短语 Automaton 机制

ob-ll-d7 的 `FileDb` 类在别名和短语查询上有精细的缓存设计：

**Alias 缓存**（5 分钟 TTL）：
```typescript
private aliasCache: Map<string, Expression> | null = null;
private readonly ALIAS_CACHE_TTL = 300000; // 5分钟

async getAliasCache(): Promise<Map<string, Expression>> {
  // 全表扫描所有 aliases，构建 alias→Expression 映射
  // 缓存 5 分钟后失效
  // 数据变更时手动调用 invalidateAliasCache()
}
```

**短语 Automaton 缓存**（5 分钟 TTL + 惰性构建）：
```typescript
private phraseAutomaton: Automaton | null = null;

async getPhraseAutomaton(): Promise<Automaton | null> {
  const phraseMap = await this.getPhraseCache();
  if (!this.phraseAutomaton) {
    // 惰性构建 Aho-Corasick 自动机
    this.phraseAutomaton = await createAutomaton([...phraseMap.keys()]);
  }
  return this.phraseAutomaton;
}
```

**关键优化点**：
- Aho-Corasick 自动机惰性构建，仅在首次需要时创建
- 短语缓存失效（`invalidatePhraseCache()`）同时清除 automaton
- 查询时合并 IndexedDB + Markdown 文件两个数据源

---

### 3.2 基于 ob-ll-d7 的改进建议

#### 3.2.1 双重持久化策略（影响阶段 3、10）

**现状**：当前计划仅使用 IndexedDB 存储词条，通过 `doc-sync-service.ts` 可选同步到思源文档。

**建议改进**：借鉴 ob-ll-d7 的双重持久化，强化思源文档同步的实用性。

**A. 实时双写模式**

在 `term-repository.ts` 中增加可选的实时双写，每次词条变更同时写入 IndexedDB 和思源文档：

```typescript
class TermRepository {
  private dualWriteEnabled: boolean;

  async saveTerm(term: Term): Promise<Term> {
    // 1. 写入 IndexedDB（主存储）
    const saved = await this.db.terms.put(term);

    // 2. 可选：实时同步到思源文档（双写模式）
    if (this.dualWriteEnabled && term.syncDocId) {
      await this.docSyncService.syncTermToDoc(saved);
    }

    // 3. 失效缓存
    this.invalidateCache();
    return saved;
  }
}
```

**价值**：
- 思源用户可直接在文档树中浏览所有词条
- 利用思源的全文搜索能力检索词条
- 利用思源的反向链接查看词条在哪些文档中出现
- 利用思源的同步功能（S3/WebDAV）自动跨端同步词条数据

**B. YAML frontmatter 格式建议**

借鉴 ob-ll-d7 的 Markdown 存储格式，定义思源文档中的词条属性：

```markdown
# abandon

custom-ll-expression: abandon
custom-ll-meaning: 放弃、抛弃
custom-ll-status: 3
custom-ll-language: English
custom-ll-tags: TOEFL, CET6
custom-ll-aliases: abandons, abandoned, abandoning, abandonment
custom-ll-date: 1710500000000
custom-ll-review-at: 1711000000000

---

## 翻译
放弃、抛弃、遗弃

## 例句
- The project was **abandoned** due to lack of funding.
  项目因缺乏资金而被放弃。

## 笔记
词根 a-（=away）+ bandon（=control）→ 失去控制 → 放弃
```

#### 3.2.2 Dexie 多值索引优化（影响阶段 3）

**现状**：当前计划中 `aliases` 和 `tags` 为普通数组字段，查询时需手动遍历。

**借鉴 ob-ll-d7 的 Dexie 多值索引**（`*tags`、`*aliases`）：

```typescript
// 当前计划 schema（v1）
terms: '++id, languageId, textLc, status, [languageId+textLc], [languageId+status], updatedAt, nextReviewAt'

// 建议优化 schema（v2）
terms: '++id, languageId, textLc, status, [languageId+textLc], [languageId+status], [languageId+tokenCount], *aliases, *tags, updatedAt, nextReviewAt'
```

**`*aliases` 多值索引**的价值：

```typescript
// 变形词查询：从 O(N) 全表扫描降为 O(1) 索引查询
// 当前方式（无索引）：
const all = await db.terms.where('languageId').equals(langId).toArray();
const match = all.find(t => t.aliases.includes(aliasLc));

// 优化后（多值索引）：
const match = await db.terms.where('aliases').equals(aliasLc).first();
```

**`*tags` 多值索引**的价值：
```typescript
// 按标签筛选词条：直接索引查询
const toeflWords = await db.terms.where('tags').equals('TOEFL').toArray();
```

#### 3.2.3 AI 查询持久化缓存（影响阶段 6）

**现状**：当前计划的 AI 词典引擎未提及缓存策略，每次查词都会调用 API。

**借鉴 ob-ll-d7 的 `PersistentCache`**：

```typescript
// 新增：src/core/services/ai-cache-service.ts
class AICacheService {
  private cache: Dexie.Table<AIQueryResult, string>;

  constructor(db: Dexie) {
    // 利用已有的 Dexie 实例存储 AI 缓存（比 localStorage 更可靠）
    db.version(N).stores({
      ...existingStores,
      aiCache: 'queryKey, createdAt'  // queryKey = word + model + promptHash
    });
  }

  async lookup(word: string, model: string, promptHash: string): Promise<string | null> {
    const key = `${word}|${model}|${promptHash}`;
    const cached = await this.cache.get(key);
    if (cached && Date.now() - cached.createdAt < 7 * 86400000) { // 7天有效期
      return cached.result;
    }
    return null;
  }

  async store(word: string, model: string, promptHash: string, result: string): Promise<void> {
    const key = `${word}|${model}|${promptHash}`;
    await this.cache.put({ queryKey: key, result, createdAt: Date.now() });
  }
}
```

**价值**：
- 避免重复 API 调用，节省 token 费用
- 跨会话持久化（IndexedDB 存储比 localStorage 更可靠、容量更大）
- 7 天 TTL 避免缓存过期内容
- 查词结果离线可用

#### 3.2.4 NLCST 解析管道的评估与借鉴（影响阶段 2、9）

**现状**：当前计划采用 Lute 风格的自研 AbstractParser 体系。

**ob-ll-d7 的 NLCST 方案优劣分析**：

| 维度          | NLCST（ob-ll-d7）        | AbstractParser（当前计划）  | 评估         |
| ------------- | ------------------------ | --------------------------- | ------------ |
| 英文解析质量  | 优秀（学术级语法树）     | 良好（空格分词 + 正则）     | NLCST 更精确 |
| 多语言支持    | 差（仅英文）             | 优秀（日/中/古汉语/欧语）   | 当前计划更好 |
| 句子边界      | 原生支持（SentenceNode） | 手动标记                    | NLCST 更准确 |
| 缩写处理      | 原生支持（如 Mr./Dr.）   | 需 exceptionsSplitSentences | NLCST 更完善 |
| Markdown 保留 | 支持（插件式处理）       | 不保留                      | NLCST 更丰富 |
| 包体积        | ~30KB（unified 全家桶）  | 0（自研）                   | 当前计划更轻 |
| 扩展性        | 插件式管道               | 注册中心模式                | 各有优势     |

**建议**：不替换当前 AbstractParser 体系，但借鉴 NLCST 的两个优点：

**A. 强化句子边界识别**

在 `space-delimited-parser.ts` 中增加缩写词例外处理（借鉴 NLCST 的缩写词数据库）：

```typescript
// 内置常见缩写词列表（不作为句子结束标记）
const ABBREVIATIONS = new Set([
  'Mr.', 'Mrs.', 'Ms.', 'Dr.', 'Prof.', 'Sr.', 'Jr.',
  'Inc.', 'Ltd.', 'Corp.', 'Co.',
  'vs.', 'etc.', 'e.g.', 'i.e.', 'al.',
  'Jan.', 'Feb.', 'Mar.', 'Apr.', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.',
]);
```

**B. 插件式解析管道模式**

借鉴 unified 的 `.use()` 管道模式，在解析器注册中心增加后处理插件支持：

```typescript
class ParserRegistry {
  // 现有：解析器注册
  registerParser(name: string, parser: AbstractParser): void;

  // 新增：后处理插件注册（如短语合并、Markdown 保留、特殊标记等）
  registerPostProcessor(name: string, processor: PostProcessor): void;

  // 解析流程：parser.parse(text) → postProcessors.reduce(...)
  async parse(text: string, language: Language): Promise<ParsedToken[]> {
    const parser = this.getParser(language.parserType);
    let tokens = parser.getParsedTokens(text, language);
    for (const pp of this.postProcessors) {
      tokens = pp.process(tokens, language);
    }
    return tokens;
  }
}

interface PostProcessor {
  name: string;
  process(tokens: ParsedToken[], language: Language): ParsedToken[];
}
```

#### 3.2.5 阅读视图增强（影响阶段 5、7）

**A. "结束阅读"工作流**

借鉴 ob-ll-d7 的"结束阅读并转入下一页"按钮逻辑：阅读结束时，自动将页面中所有 `Unknown` 状态的词批量设为 `Ignored`（已知不需要学习的常见词），大幅减少后续页面的生词数量。

```typescript
// 新增到 ReadingTab.svelte 或 ReadingArea.svelte
async function finishReading(autoIgnore: boolean = true) {
  if (autoIgnore) {
    // 获取当前页所有未标记的词
    const unknownWords = currentTextItems
      .filter(item => item.isWord && item.status === TermStatus.UNKNOWN);

    // 批量设置为"已掌握"
    await learnerService.bulkUpdateStatus(
      unknownWords.map(w => w.textLc),
      TermStatus.WELL_KNOWN
    );
  }

  // 翻到下一页
  if (currentPage < totalPages) {
    currentPage++;
  }
}
```

**价值**：这是 Lute v3 / LingQ 的经典学习流程——阅读一页后，假设未标记的词都已认识。这个"清扫"操作能快速建立初始词库，降低后续页面的生词密度。

**B. 阅读内笔记功能**

借鉴 ob-ll-d7 的底部笔记抽屉，在阅读界面增加"随手笔记"能力：

```typescript
// 在阅读 Tab 中增加抽屉组件
interface ReadingNotes {
  show: boolean;
  content: string;          // 纯文本或 Markdown
  associatedBookId?: number; // 关联的书籍 ID
  associatedPageNumber?: number; // 关联的页码
}
```

**适用场景**：阅读过程中记录语法要点、文化背景、个人理解，不中断阅读心流。笔记内容可存入思源文档的子块。

**C. 划词搜索的修饰键配置**

借鉴 ob-ll-d7 的 `function_key` 配置（Ctrl/Alt/Meta/禁用），在思源编辑器中实现：

```typescript
interface SearchTriggerConfig {
  mode: 'selection' | 'click' | 'hover';
  modifierKey: 'ctrlKey' | 'altKey' | 'metaKey' | 'none';
  delay: number;  // hover 模式延迟（ms）
}
```

**价值**：避免与思源笔记自身的 Ctrl+选中（链接创建等）快捷键冲突，让用户自选触发方式。

#### 3.2.6 视频/字幕学习集成（影响阶段 7、12）

ob-ll-d7 通过 frontmatter `langr-video` 字段集成 Media Extended 插件实现视频学习，这提示了一个重要的学习场景。

**建议在思源中实现**：

**A. 文档属性驱动的媒体关联**

```markdown
custom-ll-audio: assets/lesson1.mp3
custom-ll-video: https://www.youtube.com/watch?v=xxxxx
custom-ll-subtitle: assets/lesson1.srt
```

**B. 字幕文件解析与分页**

支持 SRT/VTT 字幕文件导入：
- 字幕行自动成为阅读页面的段落
- 时间戳信息保留，支持点击段落跳转到对应音频/视频位置
- 字幕中的生词可正常高亮和查词

```typescript
interface SubtitleEntry {
  index: number;
  startTime: number;  // 毫秒
  endTime: number;
  text: string;
  translation?: string;  // 双语字幕
}

class SubtitleParser {
  parseSRT(content: string): SubtitleEntry[];
  parseVTT(content: string): SubtitleEntry[];
}
```

**适用场景**：看美剧/日剧/TED 学语言时，字幕文本导入思源，配合音频逐句精学。

#### 3.2.7 错误处理与用户体验（影响所有阶段）

ob-ll-d7 在错误处理方面有几个值得借鉴的细节：

**A. AI 错误友好提示**

当前计划的 AI 引擎错误处理较为粗糙。建议借鉴 ob-ll-d7 的分状态码中文提示：

```typescript
const AI_ERROR_MESSAGES: Record<number, string> = {
  401: 'API Key 无效或未设置',
  403: 'API Key 没有权限或账户受限',
  404: 'API 端点不存在，请检查 URL',
  408: '请求超时，请检查网络',
  429: '请求过于频繁，请稍后重试',
  500: '服务端错误，请稍后重试',
};
```

**B. 数据库就绪等待机制**

ob-ll-d7 的 `countWords()` 方法包含 5 秒超时等待数据库就绪：

```typescript
const timeout = new Promise<boolean>(resolve => setTimeout(() => resolve(false), 5000));
const ready = new Promise<boolean>(resolve => db.waitForReady().then(() => resolve(true)));
const isReady = await Promise.race([ready, timeout]);
if (!isReady) {
  console.warn("Database not ready, returning default values");
  return [0, 0, 0];
}
```

**建议**：在阶段 3 的 `TermRepository` 中实现类似的 `waitForReady()` + 超时机制，确保插件启动早期的查询操作不会报错。

---

### 3.3 更新后的分期优先级建议汇总

综合 LinguaCafe、LingKuma、ob-language-learner（asa-world）和 ob-ll-d7（dashell7）四个参考产品的分析，更新优先级建议：

**P0（建议纳入 M1～M2）**
1. **章节/文档难度统计前置** — LinguaCafe
2. **词典优先级与分组策略明确** — ob-ll-d7、LingKuma
3. **阅读统计提前落地** — ob-ll-d7 CountBar 实时统计
4. **高亮引擎性能优化前置** — LingKuma ScopeObserver
5. **Dexie 多值索引（`*aliases`、`*tags`）** — ob-ll-d7（新增）
6. **数据库就绪等待 + 超时机制** — ob-ll-d7（新增）

**P1（建议纳入 M2～M3）**
1. **多来源导入 → 统一落为思源文档** — LinguaCafe
2. **分页与重分页策略 + "结束阅读"工作流** — ob-ll-d7（新增）
3. **AI 流式传输 + 句子爆破** — LingKuma
4. **AI 查询持久化缓存** — ob-ll-d7（新增）
5. **AI 错误友好提示 + 重试机制** — ob-ll-d7（新增）
6. **状态变更历史** — LingKuma
7. **解析管道后处理插件 + 缩写词例外处理** — ob-ll-d7 NLCST 启发（新增）
8. **划词搜索修饰键配置** — ob-ll-d7（新增）

**P2（建议纳入 M3～M4）**
1. **分层同步策略（JSON → WebDAV → 双写）** — LingKuma
2. **双重持久化（IndexedDB + 思源文档实时双写）** — ob-ll-d7（新增）
3. **移动端交互适配** — LingKuma
4. **TTS 多提供商 + 同步高亮** — LingKuma
5. **阅读辅助功能（Bionic Reading / Reading Ruler）** — LingKuma
6. **视频/字幕学习集成** — ob-ll-d7（新增）
7. **阅读内笔记抽屉** — ob-ll-d7（新增）

---

### 3.4 建议写入位置（更新）

- **3.2.2 Dexie 多值索引** → 回溯到阶段 3 的 Dexie schema 设计
- **3.2.3 AI 持久化缓存** + **3.2.7A 错误提示** → 合并到阶段 6 的 AI 词典引擎
- **3.2.4 解析管道后处理** → 补充到阶段 2 的 ParserRegistry 设计
- **3.2.5A "结束阅读"工作流** + **3.2.5B 笔记抽屉** → 合并到阶段 5/7 的 ReadingTab
- **3.2.5C 划词搜索配置** → 补充到阶段 5 的 HotkeySettings
- **3.2.1 双重持久化** → 可选增强，补充到阶段 10 的 doc-sync-service
- **3.2.6 视频/字幕** → 作为阶段 12 后的扩展路线图
