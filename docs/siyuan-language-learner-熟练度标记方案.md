# siyuan-language-learner 熟练度标记方案

## 一、需求概述

在思源笔记的 Protyle 编辑器中，根据插件词汇库中单词的**熟练等级**，对文档中出现的词汇进行**不同颜色的高亮标记**，帮助用户在阅读中直观感知已学/未学词汇。

### 熟练等级定义

| 等级 | 含义 | 建议配色（背景色） |
|:---:|------|------|
| 1 | 新词（未学习） | 红色 `rgba(255, 100, 100, 0.35)` |
| 2 | 初识（见过1-2次） | 橙色 `rgba(255, 160, 80, 0.35)` |
| 3 | 认识（基本理解） | 黄色 `rgba(255, 220, 80, 0.30)` |
| 4 | 熟悉（能主动回忆） | 浅绿 `rgba(100, 220, 100, 0.25)` |
| 5 | 已掌握 | 不高亮（或极淡灰 `rgba(180,180,180,0.1)`） |

> 颜色可在插件设置中自定义，也可映射到思源内置变量 `--b3-font-background1` ~ `--b3-font-background13`。

---

## 二、可选方案对比

### 方案 A — 通过 updateBlock API 修改 kramdown

**原理：** 获取块的 kramdown 源码 → 匹配词汇 → 用 kramdown 行内样式包裹 → 调用 `updateBlock` 写回。

**关键 API：**

```
GET  /api/block/getBlockKramdown   { id }        → { kramdown }
POST /api/block/updateBlock        { id, dataType:"markdown", data }
POST /api/block/getBlockKramdowns  { ids[] }     → 批量获取
```

**kramdown 行内样式示例：**

```markdown
I eat an **apple**{: style="background-color: var(--b3-font-background7);"}  every day.
```

渲染后 DOM：

```html
<strong style="background-color: var(--b3-font-background7);">apple</strong>
```

**优点：**
- 利用思源原生样式，跟随主题切换
- 样式持久化到文档，关闭后重开仍保留
- 导出 PDF/HTML 时颜色保留

**缺点：**
- ❌ **破坏性修改** — 直接改变用户文档原始内容
- ❌ kramdown 解析复杂 — 需跳过代码块、链接、公式等区域
- ❌ 难以回退 — 需额外存储原文或逆向解析
- ❌ 熟练度变化后需全文重新替换，频繁 API 调用影响性能
- ❌ 可能与思源同步/版本管理冲突

**结论：** 不适合作为默认实时高亮方案，但可作为"导出/烘焙"的可选功能。

---

### 方案 B — CSS Custom Highlight API（推荐核心方案）

**原理：** 纯前端，通过 JavaScript 创建 `Range` 对象标记文本位置，注册到 `CSS.highlights`，用 `::highlight()` 伪元素渲染样式。**零 DOM 修改。**

**浏览器兼容性：** Chromium 105+（思源基于 Electron，完全支持）

**核心代码结构：**

```typescript
// ===== 1. 注册 CSS 样式（插件加载时执行一次）=====
const style = document.createElement('style');
style.textContent = `
  ::highlight(lang-level-1) { background-color: rgba(255, 100, 100, 0.35); }
  ::highlight(lang-level-2) { background-color: rgba(255, 160, 80, 0.35); }
  ::highlight(lang-level-3) { background-color: rgba(255, 220, 80, 0.30); }
  ::highlight(lang-level-4) { background-color: rgba(100, 220, 100, 0.25); }
`;
document.head.appendChild(style);

// ===== 2. 为各等级创建 Highlight 实例（全局复用）=====
const highlights = new Map<number, Highlight>();
for (let level = 1; level <= 4; level++) {
  const hl = new Highlight();
  highlights.set(level, hl);
  CSS.highlights.set(`lang-level-${level}`, hl);
}

// ===== 3. 对单个块进行高亮 =====
function highlightBlock(blockEl: HTMLElement, termMap: Map<string, number>) {
  const contentEl = blockEl.querySelector('[contenteditable="true"]');
  if (!contentEl) return;

  const walker = document.createTreeWalker(contentEl, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode as Text);

  for (const textNode of textNodes) {
    const text = textNode.textContent || '';
    // 使用 Aho-Corasick 或逐词匹配
    for (const [term, level] of termMap) {
      if (level >= 5) continue; // 已掌握不高亮
      let pos = 0;
      while ((pos = text.indexOf(term, pos)) !== -1) {
        const range = new Range();
        range.setStart(textNode, pos);
        range.setEnd(textNode, pos + term.length);
        highlights.get(level)?.add(range);
        pos += term.length;
      }
    }
  }
}

// ===== 4. 清除单个块的高亮 =====
function unhighlightBlock(blockEl: HTMLElement) {
  // 需要追踪每个块对应的 Range，方可精确清除
  const ranges = blockRangeMap.get(blockEl.dataset.nodeId);
  if (ranges) {
    for (const { level, range } of ranges) {
      highlights.get(level)?.delete(range);
    }
    blockRangeMap.delete(blockEl.dataset.nodeId);
  }
}
```

**优点：**
- ✅ 零 DOM 修改，不影响用户文档内容
- ✅ 完全可逆，随时开关
- ✅ 浏览器原生渲染，性能好
- ✅ 支持 `background-color`、`color`、`text-decoration`、`text-shadow`

**缺点：**
- 不持久化到文档，每次打开需重新计算
- 导出时不保留颜色
- 大量 Range（>10000）时有已知性能问题

**结论：** 最适合作为默认实时高亮方案。

---

### 方案 C — 混合方案（最终推荐）

**日常阅读用方案 B，导出时可选用方案 A 烘焙。**

| 场景 | 使用方案 | 说明 |
|------|---------|------|
| 编辑器内阅读 | B（CSS Highlight） | 零侵入、实时、可逆 |
| 导出 PDF/HTML | A（kramdown 烘焙） | 用户主动触发，写入样式后导出 |
| 分享给他人 | A（kramdown 烘焙） | 写入后对方无需安装插件即可看到颜色 |
| 烘焙后清除 | 辅助功能 | 提供"清除所有高亮标记"恢复原文 |

---

## 三、性能优化架构（方案 B 的核心）

### 核心原则：**用户看到哪里，才高亮哪里**

由于思源 Protyle 编辑器自身采用**分块加载 + 虚拟滚动**（支持百万字大文档），屏幕上实际渲染的 DOM 块有限（通常几十个），这为视口感知高亮提供了天然条件。

### 架构图

```
┌─────────────────────────────────────────────────┐
│              词汇库 (Dexie / IndexedDB)           │
│                                                   │
│   存储：term, reading, meaning, level, lang ...   │
│   内存缓存：Map<string, number>  (term → level)  │
│   规模：10,000 词 ≈ 0.5~2MB 内存                  │
└────────────────────┬────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────┐
│           多模式匹配引擎 (Aho-Corasick)            │
│                                                   │
│   构建自动机：所有词汇 → AC 自动机（一次构建）      │
│   单次扫描：O(n + m)，n=文本长度，m=匹配数         │
│   日语支持：需配合分词器（TinySegmenter / kuromoji）│
│   英语支持：按空格分词后查表即可                    │
└────────────────────┬────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────┐
│           视口感知调度器 (核心优化)                  │
│                                                   │
│   IntersectionObserver — 监听块进入/离开视口       │
│   MutationObserver — 监听 Protyle DOM 变化         │
│   requestIdleCallback — 空闲时处理，不阻塞编辑     │
│   滚动防抖 — 快速滚动时跳过中间块                   │
└────────────────────┬────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────┐
│              Range 池管理器                        │
│                                                   │
│   blockRangeMap: Map<blockId, RangeEntry[]>       │
│   活跃 Range 上限：~2000                           │
│   淘汰策略：块离开视口 → 立即清除该块 Range        │
│   总量监控：超出上限 → 淘汰最早离开视口的块        │
└────────────────────┬────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────┐
│         CSS.highlights（固定 4~5 个实例）           │
│                                                   │
│   lang-level-1  ←→  Highlight 实例 1               │
│   lang-level-2  ←→  Highlight 实例 2               │
│   lang-level-3  ←→  Highlight 实例 3               │
│   lang-level-4  ←→  Highlight 实例 4               │
│   （level-5 不注册，不渲染）                        │
└─────────────────────────────────────────────────┘
```

### 性能预估

| 指标 | 无优化（全文） | 视口优化后 |
|------|:---:|:---:|
| 词汇库大小 | 10,000 词 | 10,000 词 |
| 活跃 Range 数 | 10,000+ | 200~500 |
| 首屏渲染 | 慢（全文扫描） | 快（<50ms） |
| 滚动流畅度 | 明显卡顿 | 60fps |
| 内存占用 | 高且不可回收 | 低，动态控制 |
| 编辑响应 | 延迟 | 正常 |

---

## 四、关键实现细节

### 4.1 视口感知生命周期

```typescript
interface HighlightManager {
  // 插件启动时调用
  init(protyleEl: HTMLElement): void;

  // 词汇库更新后调用（重建 AC 自动机 + 刷新当前可见块）
  onVocabularyChanged(): void;

  // 文档切换时调用（清除旧文档高亮，对新文档可见块高亮）
  onDocumentChanged(protyleEl: HTMLElement): void;

  // 插件关闭时调用
  destroy(): void;
}

class HighlightManagerImpl implements HighlightManager {
  private observer: IntersectionObserver;
  private mutationObs: MutationObserver;
  private blockRangeMap = new Map<string, { level: number; range: Range }[]>();
  private highlights = new Map<number, Highlight>();
  private acAutomaton: AhoCorasick; // 多模式匹配引擎

  init(protyleEl: HTMLElement) {
    // 1. 初始化 CSS Highlight 实例
    for (let level = 1; level <= 4; level++) {
      const hl = new Highlight();
      this.highlights.set(level, hl);
      CSS.highlights.set(`lang-level-${level}`, hl);
    }

    // 2. IntersectionObserver 监听块可见性
    this.observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const blockEl = entry.target as HTMLElement;
        const blockId = blockEl.dataset.nodeId;
        if (!blockId) continue;

        if (entry.isIntersecting) {
          // 进入视口 → 异步高亮
          this.scheduleHighlight(blockEl, blockId);
        } else {
          // 离开视口 → 立即清除
          this.clearBlockHighlight(blockId);
        }
      }
    }, {
      root: protyleEl,
      rootMargin: '200px 0px', // 上下各预加载 200px 缓冲区
    });

    // 3. 对 protyle 中所有块级元素观察
    this.observeBlocks(protyleEl);

    // 4. MutationObserver 监听新增/移除的块
    this.mutationObs = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (node instanceof HTMLElement && node.dataset.nodeId) {
            this.observer.observe(node);
          }
        }
        for (const node of m.removedNodes) {
          if (node instanceof HTMLElement && node.dataset.nodeId) {
            this.observer.unobserve(node);
            this.clearBlockHighlight(node.dataset.nodeId);
          }
        }
      }
    });
    this.mutationObs.observe(protyleEl, { childList: true, subtree: true });
  }

  private scheduleHighlight(blockEl: HTMLElement, blockId: string) {
    requestIdleCallback(() => {
      if (!blockEl.isConnected) return; // 块已被移除
      this.highlightBlock(blockEl, blockId);
    }, { timeout: 100 });
  }

  private highlightBlock(blockEl: HTMLElement, blockId: string) {
    // 先清除旧的
    this.clearBlockHighlight(blockId);

    const contentEl = blockEl.querySelector('[contenteditable="true"]');
    if (!contentEl) return;

    const text = contentEl.textContent || '';
    if (!text.trim()) return;

    // 用 AC 自动机扫描文本，获取所有匹配
    const matches = this.acAutomaton.search(text);
    const rangeEntries: { level: number; range: Range }[] = [];

    // 构建 TextNode 位置索引
    const textNodes = this.getTextNodes(contentEl);
    const nodeOffsets = this.buildNodeOffsetMap(textNodes);

    for (const match of matches) {
      const level = match.level;
      if (level >= 5) continue;

      // 将全文偏移映射到具体 TextNode + 局部偏移
      const start = this.resolveOffset(nodeOffsets, match.start);
      const end = this.resolveOffset(nodeOffsets, match.end);
      if (!start || !end) continue;

      const range = new Range();
      range.setStart(start.node, start.offset);
      range.setEnd(end.node, end.offset);

      this.highlights.get(level)?.add(range);
      rangeEntries.push({ level, range });
    }

    this.blockRangeMap.set(blockId, rangeEntries);
  }

  private clearBlockHighlight(blockId: string) {
    const entries = this.blockRangeMap.get(blockId);
    if (!entries) return;
    for (const { level, range } of entries) {
      this.highlights.get(level)?.delete(range);
    }
    this.blockRangeMap.delete(blockId);
  }

  destroy() {
    this.observer?.disconnect();
    this.mutationObs?.disconnect();
    // 清除所有高亮
    for (let level = 1; level <= 4; level++) {
      CSS.highlights.delete(`lang-level-${level}`);
    }
    this.blockRangeMap.clear();
  }
}
```

### 4.2 日语分词特殊处理

日语没有空格分词，需要额外处理：

```typescript
// 方案 1：使用 TinySegmenter（纯 JS，<50KB，无需后端）
import TinySegmenter from 'tiny-segmenter';
const segmenter = new TinySegmenter();
const tokens = segmenter.segment('今日は天気がいいです');
// → ['今日', 'は', '天気', 'が', 'いい', 'です']

// 方案 2：使用 Intl.Segmenter（浏览器内置，Chromium 87+）
const segmenter = new Intl.Segmenter('ja', { granularity: 'word' });
const segments = [...segmenter.segment('今日は天気がいいです')];

// 方案 3：对于日语，直接用 AC 自动机做字典匹配
// （跳过分词，直接在文本中搜索词汇库中的所有日语词条）
// 优点：不依赖分词准确性，只要词在库里就能匹配
// 缺点：无法处理动词变形（食べる→食べた→食べない）
```

**推荐：** 日语用 AC 自动机直接匹配 + 词形变化表（将常见变形作为词条同义词存入词汇库）。英语用空格分词后查 Map。

### 4.3 与思源 API 协作

```typescript
// ===== 辅助 API =====

// 通过 SQL 查询当前文档的所有段落块 ID
async function getDocParagraphBlocks(docId: string): Promise<string[]> {
  const res = await fetch('/api/query/sql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      stmt: `SELECT id FROM blocks WHERE root_id='${docId}' AND type='p'`
    })
  });
  const json = await res.json();
  return json.data.map((b: any) => b.id);
}

// 给块打上自定义属性标记（记录该块已被处理、所属语言等）
async function markBlockProcessed(blockId: string, lang: string) {
  await fetch('/api/attr/setBlockAttrs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: blockId,
      attrs: {
        'custom-lang-learner-lang': lang,
        'custom-lang-learner-ts': Date.now().toString()
      }
    })
  });
}

// 批量设置块属性（高效）
async function batchMarkBlocks(blocks: { id: string; lang: string }[]) {
  await fetch('/api/attr/batchSetBlockAttrs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      attrs: blocks.map(b => ({
        id: b.id,
        attrs: {
          'custom-lang-learner-lang': b.lang,
          'custom-lang-learner-ts': Date.now().toString()
        }
      }))
    })
  });
}
```

### 4.4 烘焙功能（方案 A，可选）

用户主动触发"烘焙高亮到文档"时执行：

```typescript
async function bakeHighlightsToDoc(docId: string, termMap: Map<string, number>) {
  // 1. 获取文档所有段落块的 kramdown
  const blockIds = await getDocParagraphBlocks(docId);
  const res = await fetch('/api/block/getBlockKramdowns', {
    method: 'POST',
    body: JSON.stringify({ ids: blockIds })
  });
  const kramdowns: Record<string, string> = (await res.json()).data;

  // 2. 对每个块的 kramdown 进行词汇标记替换
  for (const [blockId, kramdown] of Object.entries(kramdowns)) {
    const modified = injectKramdownStyles(kramdown, termMap);
    if (modified !== kramdown) {
      await fetch('/api/block/updateBlock', {
        method: 'POST',
        body: JSON.stringify({
          dataType: 'markdown',
          data: modified,
          id: blockId
        })
      });
    }
  }
}

function injectKramdownStyles(kramdown: string, termMap: Map<string, number>): string {
  // 匹配词汇并注入 kramdown 行内样式
  // 注意：需跳过已有 IAL、代码块、链接、公式等区域
  const levelStyleMap: Record<number, string> = {
    1: 'background-color: var(--b3-font-background7);',  // 红
    2: 'background-color: var(--b3-font-background11);', // 橙
    3: 'background-color: var(--b3-font-background10);', // 黄
    4: 'background-color: var(--b3-font-background5);',  // 绿
  };

  let result = kramdown;
  for (const [term, level] of termMap) {
    if (level >= 5) continue;
    const style = levelStyleMap[level];
    if (!style) continue;
    // 简化示例：实际需要更精细的替换逻辑
    result = result.replace(
      new RegExp(`(?<!\\*\\*)${escapeRegex(term)}(?!\\*\\*)`, 'g'),
      `**${term}**{: style="${style}"}`
    );
  }
  return result;
}
```

### 4.5 清除烘焙

```typescript
async function clearBakedHighlights(docId: string) {
  const blockIds = await getDocParagraphBlocks(docId);
  const res = await fetch('/api/block/getBlockKramdowns', {
    method: 'POST',
    body: JSON.stringify({ ids: blockIds })
  });
  const kramdowns: Record<string, string> = (await res.json()).data;

  for (const [blockId, kramdown] of Object.entries(kramdowns)) {
    // 移除插件注入的 kramdown 行内样式
    // **word**{: style="background-color: var(--b3-font-background...);"} → word
    const cleaned = kramdown.replace(
      /\*\*(.+?)\*\*\{: style="background-color: var\(--b3-font-background\d+\);"\}/g,
      '$1'
    );
    if (cleaned !== kramdown) {
      await fetch('/api/block/updateBlock', {
        method: 'POST',
        body: JSON.stringify({ dataType: 'markdown', data: cleaned, id: blockId })
      });
    }
  }
}
```

---

## 五、插件设置项

| 设置项 | 类型 | 默认值 | 说明 |
|--------|------|--------|------|
| `highlightEnabled` | boolean | `true` | 是否启用实时高亮 |
| `highlightMode` | enum | `"css-highlight"` | `css-highlight` / `baked` / `off` |
| `levelColors` | object | 见上文 | 各等级对应颜色 |
| `skipCodeBlocks` | boolean | `true` | 是否跳过代码块内的词汇 |
| `skipMathBlocks` | boolean | `true` | 是否跳过公式块 |
| `bufferMargin` | number | `200` | IntersectionObserver 预加载缓冲区（px） |
| `maxActiveRanges` | number | `2000` | 活跃 Range 上限 |
| `debounceMs` | number | `100` | requestIdleCallback 最大延迟 |
| `language` | enum | `"ja"` | 当前学习语言（影响分词策略） |

---

## 六、数据流总览

```
用户打开文档
    │
    ▼
① Protyle 加载文档块（分块加载，仅视口+缓冲区）
    │
    ▼
② IntersectionObserver 检测到块进入视口
    │
    ▼
③ requestIdleCallback 调度高亮任务
    │
    ▼
④ 获取块内 TextNode → AC 自动机扫描匹配词汇
    │
    ▼
⑤ 为每个匹配创建 Range → 按等级加入对应 Highlight
    │
    ▼
⑥ 浏览器原生渲染 ::highlight() 样式
    │
    ▼
用户滚动 → 新块进入视口（回到②）
           旧块离开视口 → 清除其 Range

用户编辑块内容
    │
    ▼
MutationObserver 检测变化
    │
    ▼
清除该块旧 Range → 重新扫描匹配 → 重建 Range

词汇库更新（学习/复习后等级变化）
    │
    ▼
重建 AC 自动机 → 清除所有高亮 → 对当前可见块重新高亮
```

---

## 七、依赖库建议

| 库 | 用途 | 大小 | 备注 |
|----|------|------|------|
| `aho-corasick-search` / 自实现 | 多模式字符串匹配 | <10KB | 核心匹配引擎 |
| `tiny-segmenter` | 日语分词 | ~50KB | 备选：`Intl.Segmenter` |
| Dexie.js | IndexedDB 封装 | ~30KB | 已在技术栈中 |

---

## 八、实施阶段

| 阶段 | 内容 | 预计工作量 |
|------|------|-----------|
| **P1** | CSS Highlight 基础框架 + 英语空格分词 + 视口感知 | 2-3天 |
| **P2** | AC 自动机 + 日语匹配 + Range 池管理 | 2-3天 |
| **P3** | 插件设置面板（颜色自定义、开关等） | 1-2天 |
| **P4** | 烘焙/清除功能 + 导出支持 | 2-3天 |
| **P5** | 性能调优 + Web Worker 预计算（可选） | 1-2天 |

---

## 九、已知风险与注意事项

1. **CSS Highlight API 的 Range 泄漏**：Range 对象的 `detach()` 方法已无效，需通过从 Highlight 实例中 `delete(range)` 来管理。必须在块离开视口时及时清除。

2. **编辑冲突**：用户正在编辑的块，其 TextNode 结构会频繁变化，导致已有 Range 失效。需要在 MutationObserver 回调中重建。

3. **日语动词变形**：「食べる」的变形（食べた、食べない、食べます...）需要在词汇库层面维护变形表，或在匹配时做词形还原。

4. **kramdown 烘焙的边界情况**：加粗、斜体、链接内的词汇替换需要特殊处理，避免破坏 kramdown 结构。

5. **多文档并行**：思源支持多标签页同时打开文档，需要为每个 Protyle 实例维护独立的 Observer 和 Range 集合。
