# Protyle 编辑器内高亮方案（custom-ling 触发）

> 适用于 siyuan-language-learner 插件，基于 `custom-ling=true` 文档属性触发，  
> 采用 Lute v3 / LingKuma 的"全量蓝色 → 逐步消蓝"学习模型。

---

## 1. 学习模型：默认未知，逐步标记

**核心原则**：词库中没有记录的词 ＝ 未知 ＝ 高亮（蓝色）。

```
┌─────────────────────────────────────────────────────┐
│  分词结果 token                                       │
│    ├─ 词库未命中 → Unknown（蓝色高亮）                   │
│    ├─ 词库命中 status=1~5 → 按状态着色                  │
│    └─ 词库命中 status=Known/Ignored → 不高亮            │
└─────────────────────────────────────────────────────┘
```

- 扫描是**纯读操作**，不自动写入词库
- 只有用户主动交互（点击词语 → 标记状态）时才创建 Term 记录
- 词库只存用户操作过的词，数据干净
- 学习进度 = 蓝色比例的减少，天然可量化

---

## 2. 触发机制：三事件 + API 查属性

### 2.1 事件监听

```typescript
// src/index.ts
export default class LanguageLearnerPlugin extends Plugin {
  private protyleManager = new ProtyleManager(this);

  async onload() {
    // 文档首次加载完成
    this.eventBus.on("loaded-protyle-static", this.protyleManager.onProtyleReady);
    // 切换到已打开的文档标签
    this.eventBus.on("switch-protyle", this.protyleManager.onProtyleReady);
    // Protyle 销毁时清理
    this.eventBus.on("destroy-protyle", this.protyleManager.onProtyleDestroy);
  }

  onunload() {
    this.eventBus.off("loaded-protyle-static", this.protyleManager.onProtyleReady);
    this.eventBus.off("switch-protyle", this.protyleManager.onProtyleReady);
    this.eventBus.off("destroy-protyle", this.protyleManager.onProtyleDestroy);
    this.protyleManager.destroyAll();
  }
}
```

### 2.2 属性检测（仅用 API，不读 DOM）

```typescript
// src/api/siyuan-api.ts
export async function getBlockAttrs(id: string): Promise<Record<string, string>> {
  const resp = await fetch("/api/attr/getBlockAttrs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id })
  });
  const json = await resp.json();
  return json.code === 0 ? json.data : {};
}

export async function setBlockAttrs(id: string, attrs: Record<string, string>) {
  await fetch("/api/attr/setBlockAttrs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, attrs })
  });
}
```

### 2.3 为什么不监听 ws-main

`ws-main` 是思源所有 WebSocket 消息的总线，每次编辑、光标移动、同步都会触发。即使做 `cmd` 过滤，消息量仍然很大。更好的方式：

- 属性切换**只通过插件菜单操作**（下文 §6），插件调用 `setBlockAttrs` 后直接更新本地缓存
- `loaded-protyle-static` + `switch-protyle` 已覆盖所有文档打开/切换场景
- 不需要额外监听 ws-main

---

## 3. ProtyleManager：生命周期管理

```typescript
// src/adapters/protyle-manager.ts
import type { IProtyle } from "siyuan";
import { getBlockAttrs } from "../api/siyuan-api";
import { ProtyleHighlighter } from "./protyle-highlighter";

export class ProtyleManager {
  // rootID → 是否启用（缓存）
  private enabledCache = new Map<string, boolean>();
  // rootID → 高亮器实例
  private highlighters = new Map<string, ProtyleHighlighter>();

  constructor(private plugin: any) {}

  // ---- 绑定为事件回调 ----
  onProtyleReady = async ({ detail }: { detail: { protyle: IProtyle } }) => {
    const { protyle } = detail;
    const rootID = protyle.block?.rootID;
    if (!rootID) return;

    // 1. 查缓存 → 未命中则查 API
    let enabled = this.enabledCache.get(rootID);
    if (enabled === undefined) {
      const attrs = await getBlockAttrs(rootID);
      enabled = attrs["custom-ling"] === "true";
      this.enabledCache.set(rootID, enabled);
    }

    // 2. 未启用 → 确保无残留高亮
    if (!enabled) {
      this.removeHighlighter(rootID);
      return;
    }

    // 3. 启用 → 创建或复用高亮器
    let hl = this.highlighters.get(rootID);
    if (!hl) {
      hl = new ProtyleHighlighter(protyle, this.plugin);
      this.highlighters.set(rootID, hl);
    } else {
      hl.updateProtyle(protyle); // protyle 实例可能重建
    }

    await hl.scan();
  };

  onProtyleDestroy = ({ detail }: { detail: { protyle: IProtyle } }) => {
    const rootID = detail.protyle.block?.rootID;
    if (rootID) this.removeHighlighter(rootID);
  };

  // ---- 菜单切换 custom-ling 后手动调用 ----
  async toggleLing(rootID: string, protyle: IProtyle) {
    const current = this.enabledCache.get(rootID) ?? false;
    const next = !current;

    // 更新缓存 + 写入思源
    this.enabledCache.set(rootID, next);
    await setBlockAttrs(rootID, { "custom-ling": next ? "true" : "" });

    if (next) {
      const hl = new ProtyleHighlighter(protyle, this.plugin);
      this.highlighters.set(rootID, hl);
      await hl.scan();
    } else {
      this.removeHighlighter(rootID);
    }
  }

  // ---- 清理 ----
  private removeHighlighter(rootID: string) {
    this.highlighters.get(rootID)?.destroy();
    this.highlighters.delete(rootID);
  }

  destroyAll() {
    for (const hl of this.highlighters.values()) hl.destroy();
    this.highlighters.clear();
    this.enabledCache.clear();
  }
}
```

---

## 4. ProtyleHighlighter：高亮引擎核心

### 4.1 整体架构

```typescript
// src/adapters/protyle-highlighter.ts
import type { IProtyle } from "siyuan";

export class ProtyleHighlighter {
  // ---- CSS Custom Highlight 组 ----
  private hlUnknown: Highlight;        // 未知词（蓝色）
  private hlGroups: Map<number, Highlight>; // status 1~5 对应的高亮组

  // ---- 性能优化 ----
  private intersectionOb: IntersectionObserver;  // 视口检测
  private mutationOb: MutationObserver;           // 编辑变化
  private mutationTimer: number | null = null;    // mutation 节流
  private textCache: Map<string, TokenResult[]>;  // LRU 分词缓存
  private statusMap: Map<string, number>;         // 词 → 状态的全量快照

  // ---- 配置 ----
  private CHUNK_SIZE = 50;      // 每批处理节点数
  private CHUNK_DELAY = 16;     // 批间延迟 (ms)
  private MUTATION_DEBOUNCE = 120; // mutation 节流 (ms)

  constructor(
    private protyle: IProtyle,
    private plugin: any
  ) {
    this.hlUnknown = new Highlight();
    this.hlGroups = new Map();
    for (let i = 1; i <= 5; i++) {
      this.hlGroups.set(i, new Highlight());
    }
    this.textCache = new Map();
    this.statusMap = new Map();
  }
}
```

### 4.2 扫描流程

```typescript
async scan() {
  const container = this.getWysiwyg();
  if (!container) return;

  // 1. 注册 CSS 高亮组到全局
  this.registerHighlights();

  // 2. 一次性加载当前语言的词库状态快照
  //    仅取 { textLc, status } 两个字段，内存开销小
  this.statusMap = await this.plugin.termRepo.getWordStatusMap(
    this.plugin.currentLanguageId
  );

  // 3. 收集所有文本节点
  const allTextNodes = this.collectTextNodes(container);

  // 4. 分离可见 vs 不可见
  const { visible, offscreen } = this.partitionByVisibility(allTextNodes);

  // 5. 同步处理可见节点（首屏高亮 < 200ms）
  this.processNodes(visible);

  // 6. 异步分块处理不可见节点
  this.processChunked(offscreen);

  // 7. 启动 MutationObserver 监听后续编辑
  this.startMutationObserver(container);
}
```

### 4.3 节点处理（核心逻辑）

```typescript
private processNodes(textNodes: Text[]) {
  for (const textNode of textNodes) {
    const text = textNode.textContent ?? "";
    if (!text.trim()) continue;

    // 查缓存 → 未命中则分词
    let tokens = this.textCache.get(text);
    if (!tokens) {
      tokens = this.tokenize(text);
      this.textCache.set(text, tokens);
      // LRU: 超过 1000 条时淘汰最早的
      if (this.textCache.size > 1000) {
        const firstKey = this.textCache.keys().next().value;
        this.textCache.delete(firstKey);
      }
    }

    for (const token of tokens) {
      if (token.isPunctuation || token.isWhitespace) continue;

      const status = this.statusMap.get(token.surfaceLc);
      // status 含义：
      //   undefined → 词库无记录 → Unknown → 蓝色
      //   6 (Known) / 7 (Ignored) → 不高亮
      //   1~5 → 按状态着色

      if (status === 6 || status === 7) continue; // Known/Ignored 跳过

      const range = new Range();
      range.setStart(textNode, token.offset);
      range.setEnd(textNode, token.offset + token.length);

      if (status === undefined) {
        // ★ 核心：词库未命中 = Unknown = 蓝色
        this.hlUnknown.add(range);
      } else {
        // 词库命中 status 1~5
        this.hlGroups.get(status)?.add(range);
      }
    }
  }
}
```

### 4.4 视口优先 + 分块处理

```typescript
private partitionByVisibility(nodes: Text[]): { visible: Text[]; offscreen: Text[] } {
  const container = this.getWysiwyg();
  if (!container) return { visible: nodes, offscreen: [] };

  const rect = container.getBoundingClientRect();
  const visible: Text[] = [];
  const offscreen: Text[] = [];

  for (const node of nodes) {
    const parent = node.parentElement;
    if (!parent) { offscreen.push(node); continue; }
    const r = parent.getBoundingClientRect();
    // 可见判定：元素与容器视口有交集
    if (r.bottom >= rect.top && r.top <= rect.bottom) {
      visible.push(node);
    } else {
      offscreen.push(node);
    }
  }
  return { visible, offscreen };
}

private processChunked(nodes: Text[]) {
  let i = 0;
  const step = () => {
    const chunk = nodes.slice(i, i + this.CHUNK_SIZE);
    if (chunk.length === 0) return;
    this.processNodes(chunk);
    i += this.CHUNK_SIZE;
    if (i < nodes.length) {
      requestIdleCallback(step, { timeout: this.CHUNK_DELAY });
    }
  };
  requestIdleCallback(step, { timeout: this.CHUNK_DELAY });
}
```

### 4.5 MutationObserver（编辑后增量更新）

```typescript
private startMutationObserver(container: HTMLElement) {
  this.mutationOb = new MutationObserver((mutations) => {
    // 节流：收集 120ms 内的所有变更，批量处理
    if (this.mutationTimer !== null) clearTimeout(this.mutationTimer);
    this.mutationTimer = window.setTimeout(() => {
      this.handleMutations(mutations);
      this.mutationTimer = null;
    }, this.MUTATION_DEBOUNCE);
  });

  this.mutationOb.observe(container, {
    childList: true,
    subtree: true,
    characterData: true,
  });
}

private handleMutations(mutations: MutationRecord[]) {
  // 收集受影响的段落级元素
  const affectedParagraphs = new Set<HTMLElement>();

  for (const m of mutations) {
    const target = m.type === "characterData"
      ? (m.target as Text).parentElement
      : (m.target as HTMLElement);
    
    // 向上找到最近的 data-node-id 块（段落/标题/列表项等）
    const block = target?.closest("[data-node-id]") as HTMLElement;
    if (block) affectedParagraphs.add(block);
  }

  // 对受影响的块做增量重扫描
  for (const para of affectedParagraphs) {
    // 清除该块内的旧 Range
    this.clearRangesInElement(para);
    // 重新处理
    const textNodes = this.collectTextNodes(para);
    this.processNodes(textNodes);
  }
}

private clearRangesInElement(element: HTMLElement) {
  // 遍历所有高亮组，移除 startContainer 在 element 内的 Range
  const allGroups = [this.hlUnknown, ...this.hlGroups.values()];
  for (const group of allGroups) {
    const toRemove: Range[] = [];
    group.forEach((range: Range) => {
      if (element.contains(range.startContainer)) {
        toRemove.push(range);
      }
    });
    for (const r of toRemove) group.delete(r);
  }
}
```

### 4.6 CSS 注册 + 暗色模式

```typescript
private registerHighlights() {
  CSS.highlights.set("ll-unknown", this.hlUnknown);
  for (const [status, hl] of this.hlGroups) {
    CSS.highlights.set(`ll-state${status}`, hl);
  }
}

// 注入一次到 <head>（插件 onload 时）
static injectStyles() {
  const style = document.createElement("style");
  style.id = "language-learner-highlight-styles";
  style.textContent = `
    /* ---- 亮色模式 ---- */
    ::highlight(ll-unknown) { background-color: var(--ll-hl-unknown, #B4D8FDCC); }
    ::highlight(ll-state1)  { background-color: var(--ll-hl-state1, #F5B7B1CC); }
    ::highlight(ll-state2)  { background-color: var(--ll-hl-state2, #F9E79FCC); }
    ::highlight(ll-state3)  { background-color: var(--ll-hl-state3, #ABEBC6CC); }
    ::highlight(ll-state4)  { background-color: var(--ll-hl-state4, #AED6F1CC); }
    ::highlight(ll-state5)  { background-color: var(--ll-hl-state5, #D2B4DECC); }

    /* ---- 暗色模式 ---- */
    .protyle.protyle--dark ::highlight(ll-unknown),
    html[data-theme-mode="dark"] ::highlight(ll-unknown) {
      background-color: var(--ll-hl-unknown-dark, #1E5A9EAA);
    }
    html[data-theme-mode="dark"] ::highlight(ll-state1) {
      background-color: var(--ll-hl-state1-dark, #922B21AA);
    }
    html[data-theme-mode="dark"] ::highlight(ll-state2) {
      background-color: var(--ll-hl-state2-dark, #7D6608AA);
    }
    html[data-theme-mode="dark"] ::highlight(ll-state3) {
      background-color: var(--ll-hl-state3-dark, #1E8449AA);
    }
    html[data-theme-mode="dark"] ::highlight(ll-state4) {
      background-color: var(--ll-hl-state4-dark, #21618CAA);
    }
    html[data-theme-mode="dark"] ::highlight(ll-state5) {
      background-color: var(--ll-hl-state5-dark, #6C3483AA);
    }

    /* ---- 通用交互 ---- */
    ::highlight(ll-unknown)::selection,
    ::highlight(ll-state1)::selection,
    ::highlight(ll-state2)::selection,
    ::highlight(ll-state3)::selection,
    ::highlight(ll-state4)::selection,
    ::highlight(ll-state5)::selection {
      background-color: var(--b3-protyle-inline-code-color, #6c757d);
    }
  `;
  document.head.appendChild(style);
}
```

---

## 5. 用户交互：Protyle 内点击词语

在 Protyle 编辑器内点击高亮词时，弹出状态面板：

```typescript
// 注册 click-editorcontent 事件
this.eventBus.on("click-editorcontent", ({ detail }: any) => {
  const { protyle, event } = detail;
  const rootID = protyle.block?.rootID;
  if (!rootID || !this.protyleManager.isEnabled(rootID)) return;

  // 获取点击位置的词
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return;

  // 用 caretPositionFromPoint 精确定位
  const range = document.caretRangeFromPoint(event.clientX, event.clientY);
  if (!range || !range.startContainer.textContent) return;

  const textNode = range.startContainer as Text;
  const offset = range.startOffset;

  // 在分词结果中找到该 offset 对应的 token
  const token = this.findTokenAtOffset(textNode, offset);
  if (!token) return;

  // 弹出 TermPopup（复用阶段 5 的组件）
  this.showTermPopup(event, token, rootID);
});
```

TermPopup 中用户标记状态后的回调：

```typescript
async onStatusChanged(surface: string, newStatus: number) {
  // 1. 写入词库（首次标记时自动创建 Term）
  await this.termRepo.upsertByText(surface, this.currentLanguageId, {
    status: newStatus
  });

  // 2. 更新内存 statusMap
  this.statusMap.set(surface.toLowerCase(), newStatus);

  // 3. 全量刷新该词的高亮（可能出现在文档多处）
  this.refreshWordHighlight(surface);
}

private refreshWordHighlight(surface: string) {
  const surfaceLc = surface.toLowerCase();
  const newStatus = this.statusMap.get(surfaceLc);

  // 遍历所有高亮组，找到该词的 Range 并迁移
  const allGroups = [
    { status: undefined, hl: this.hlUnknown },
    ...[...this.hlGroups.entries()].map(([s, hl]) => ({ status: s, hl }))
  ];

  const ranges: Range[] = [];
  for (const { hl } of allGroups) {
    hl.forEach((range: Range) => {
      if (range.toString().toLowerCase() === surfaceLc) {
        ranges.push(range);
        hl.delete(range);
      }
    });
  }

  // 按新状态放入对应组
  if (newStatus === 6 || newStatus === 7) return; // Known/Ignored → 不高亮
  const targetGroup = newStatus === undefined ? this.hlUnknown : this.hlGroups.get(newStatus);
  for (const r of ranges) targetGroup?.add(r);
}
```

---

## 6. 用户入口：文档标题菜单开关

```typescript
// src/index.ts — onload() 中注册
this.eventBus.on("click-editortitleicon", ({ detail }: any) => {
  const { menu, protyle } = detail;
  const rootID = protyle.block?.rootID;
  if (!rootID) return;

  const isEnabled = this.protyleManager.isEnabled(rootID);

  menu.addItem({
    icon: "iconLanguage", // 自定义 SVG symbol
    label: isEnabled ? "关闭语言学习模式" : "开启语言学习模式",
    click: async () => {
      await this.protyleManager.toggleLing(rootID, protyle);
      // toggleLing 内部已更新缓存 + 调用 setBlockAttrs + 扫描/清理
    }
  });
});

// 块菜单集成（click-blockicon）
this.eventBus.on("click-blockicon", ({ detail }: any) => {
  const { menu, protyle, blockElements } = detail;
  const rootID = protyle.block?.rootID;
  if (!rootID || !this.protyleManager.isEnabled(rootID)) return;

  menu.addItem({
    icon: "iconLanguage",
    label: "标记选中文本为已知",
    click: () => {
      for (const el of blockElements) {
        const text = el.textContent?.trim();
        if (text) this.protyleManager.markAsKnown(rootID, text);
      }
    }
  });
});
```

---

## 7. 性能特征总结

| 指标 | 目标 | 实现方式 |
|------|------|----------|
| 首屏高亮延迟 | < 200ms | IntersectionObserver 视口优先 |
| 全文扫描（10000 词文档）| < 2s | requestIdleCallback 分块，不阻塞编辑 |
| 编辑后增量更新 | < 50ms | MutationObserver + 段落级重扫描 |
| 内存占用 | < 5MB | LRU 分词缓存 1000 条 + statusMap 仅存 textLc→status |
| DOM 污染 | 零 | CSS Custom Highlight API，不修改文档数据 |
| ws-main 监听 | 不监听 | 属性变更由插件菜单直接驱动 |

---

## 8. 文件清单与阶段对齐

| 文件 | 职责 | 对应实施计划阶段 |
|------|------|-----------------|
| `src/adapters/protyle-manager.ts` | 生命周期 + 属性缓存 + 开关切换 | 阶段 10 |
| `src/adapters/protyle-highlighter.ts` | 高亮引擎核心（扫描/分块/增量） | 阶段 5 + 10 |
| `src/api/siyuan-api.ts` | getBlockAttrs / setBlockAttrs 封装 | 阶段 2 |
| `src/assets/highlight.css` | 高亮颜色变量（亮/暗双套） | 阶段 5 |
| 阶段 5 ReadingArea.svelte | 复用 TermPopup、状态快捷键 | 阶段 5 |

---

## 9. 与实施计划的差异点（需更新）

1. **阶段 5（§5.5 第 779 行）**：原文"打开文档时自动标记已知/学习中的词"→ 应改为"默认所有词为未知（蓝色），仅已标记的词按状态着色或不高亮"
2. **阶段 10（§10.5 第 778-780 行）**：原文"自动标记已知/学习中"→ 应改为"Lute 模式：全量蓝色 → 用户逐步消蓝"
3. **§9.3.1 高亮引擎**：原 ProtyleHighlightObserver 中的 `unknownRanges` 设计方向正确，但处理逻辑应反转——unknown 不是词库已记录的状态，而是词库**未命中**的默认状态
4. **新增**：ws-main 不再监听，属性变更由 `ProtyleManager.toggleLing()` 闭环处理
