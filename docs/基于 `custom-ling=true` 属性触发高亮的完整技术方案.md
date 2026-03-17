## 基于 `custom-ling=true` 属性触发高亮的完整技术方案

## 核心设计思路

用户在思源笔记中为文档块设置自定义属性 `custom-ling="true"` 后，插件自动检测并对该文档中的词语进行高亮。整个流程分 3 层：**事件检测 → 属性判断 → 高亮执行**。

------

## 第一层：事件监听——何时触发

利用思源插件的 `eventBus` 监听三个关键事件（[petal 类型定义](https://github.com/siyuan-note/petal)）：

```
typescript// src/index.ts — 插件入口
import { Plugin } from "siyuan";

export default class LanguageLearnerPlugin extends Plugin {
  private onProtyleLoaded = this.handleProtyle.bind(this);
  private onProtyleSwitched = this.handleProtyle.bind(this);

  async onload() {
    // 1. 文档首次加载完成（静态渲染结束）
    this.eventBus.on("loaded-protyle-static", this.onProtyleLoaded);
    // 2. 用户切换到已打开的文档标签
    this.eventBus.on("switch-protyle", this.onProtyleSwitched);
    // 3. 可选：监听 ws-main 捕获属性变更的实时推送
    this.eventBus.on("ws-main", this.handleWsMain.bind(this));
  }

  onunload() {
    this.eventBus.off("loaded-protyle-static", this.onProtyleLoaded);
    this.eventBus.off("switch-protyle", this.onProtyleSwitched);
  }
}
```

这两个事件的 `detail` 结构相同：`{ protyle: IProtyle }`，其中：

- `protyle.block.rootID` — 文档块 ID
- `protyle.element` — 编辑器的根 DOM 元素
- `protyle.contentElement` — 内容区域 DOM

------

## 第二层：属性检测——判断是否启用

有两种方式判断当前文档是否设置了 `custom-ling="true"`：

**方式 A：通过 Kernel API 查询（推荐）**

```
typescript// src/api/siyuan-api.ts
export async function getBlockAttrs(id: string): Promise<Record<string, string>> {
  const resp = await fetch("/api/attr/getBlockAttrs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id })
  });
  const json = await resp.json();
  return json.code === 0 ? json.data : {};
}

// 也可以用 SQL 批量查询哪些文档启用了学习模式
export async function getLingEnabledDocs(): Promise<string[]> {
  const resp = await fetch("/api/query/sql", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      stmt: `SELECT block_id FROM attributes 
             WHERE name = 'custom-ling' AND value = 'true'`
    })
  });
  const json = await resp.json();
  return json.code === 0 ? json.data.map((r: any) => r.block_id) : [];
}
```

**方式 B：直接读取 DOM 属性（更快，无网络开销）**

思源会将自定义属性渲染到文档块的 DOM 上（IAL → `data-node-id` 元素的 `custom-ling` 属性）：

```
typescriptfunction checkLingEnabled(protyle: IProtyle): boolean {
  // protyle.element 根容器下有 .protyle-wysiwyg 节点
  const wysiwyg = protyle.element?.querySelector(".protyle-wysiwyg");
  if (!wysiwyg) return false;
  
  // 文档块 = wysiwyg 下第一个 data-node-id 匹配 rootID 的元素
  // 或直接查 protyle.contentElement 的属性
  const docBlock = wysiwyg.querySelector(
    `[data-node-id="${protyle.block.rootID}"]`
  );
  return docBlock?.getAttribute("custom-ling") === "true";
}
```

> DOM 方式更快但不稳定（思源可能不会把所有自定义属性都渲染到 DOM）。**推荐用 API 查询 + 内存缓存**。

------

## 第三层：核心处理流程

```
typescript// src/adapters/protyle-adapter.ts
import { ProtyleHighlightObserver } from "./highlight-observer";

class ProtyleManager {
  // 缓存：rootID → 是否启用
  private lingEnabledCache = new Map<string, boolean>();
  // 活跃的高亮观察者：rootID → Observer
  private observers = new Map<string, ProtyleHighlightObserver>();

  async handleProtyle({ detail }: { detail: { protyle: IProtyle } }) {
    const { protyle } = detail;
    const rootID = protyle.block?.rootID;
    if (!rootID) return;

    // 1. 查缓存，未命中则查 API
    let enabled = this.lingEnabledCache.get(rootID);
    if (enabled === undefined) {
      const attrs = await getBlockAttrs(rootID);
      enabled = attrs["custom-ling"] === "true";
      this.lingEnabledCache.set(rootID, enabled);
    }

    // 2. 未启用 → 清理已有高亮（如果有的话）后退出
    if (!enabled) {
      this.observers.get(rootID)?.destroy();
      this.observers.delete(rootID);
      return;
    }

    // 3. 启用 → 创建或复用高亮观察者
    let observer = this.observers.get(rootID);
    if (!observer) {
      observer = new ProtyleHighlightObserver(protyle, this.wordDatabase);
      this.observers.set(rootID, observer);
    }
    
    // 4. 执行扫描高亮
    await observer.initScan(protyle.contentElement ?? protyle.element);
  }

  // 监听 ws-main 实时感知属性变更
  handleWsMain({ detail }: { detail: any }) {
    const data = detail;
    // 思源在属性变更时会推送 setBlockAttrs 类型的 websocket 消息
    if (data.cmd === "setBlockAttrs") {
      const { id, attrs } = data.data;
      if ("custom-ling" in attrs) {
        const enabled = attrs["custom-ling"] === "true";
        this.lingEnabledCache.set(id, enabled);
        
        // 实时响应：用户刚设置属性，立即高亮/取消高亮
        if (enabled) {
          this.scanDocumentById(id);
        } else {
          this.observers.get(id)?.destroy();
          this.observers.delete(id);
        }
      }
    }
  }
}
```

------

## 第四层：CSS Custom Highlight API 高亮实现

利用 [CSS Custom Highlight API](https://developer.mozilla.org/en-US/docs/Web/API/CSS_Custom_Highlight_API) 做纯视觉高亮，不修改文档 DOM/数据：

```
typescript// src/adapters/highlight-observer.ts
class ProtyleHighlightObserver {
  private highlights = new Map<string, Highlight>(); // status → Highlight 组
  private intersectionOb: IntersectionObserver;
  private mutationOb: MutationObserver;

  constructor(
    private protyle: IProtyle,
    private wordDB: WordDatabase
  ) {}

  async initScan(container: HTMLElement) {
    // 1. 注册 CSS 高亮样式（只需一次）
    this.registerHighlightStyles();

    // 2. 收集所有文本节点
    const textNodes = this.collectTextNodes(container);

    // 3. 视口优先：先处理可见区域
    const visible = this.filterVisible(textNodes);
    await this.processNodes(visible);

    // 4. 后台处理剩余节点（requestIdleCallback 分块）
    const rest = textNodes.filter(n => !visible.includes(n));
    this.processChunked(rest);

    // 5. 启动 MutationObserver 监听编辑变化
    this.startMutationObserver(container);
  }

  private registerHighlightStyles() {
    // 熟练度状态 1-5 + unknown
    const states = ["unknown", "state1", "state2", "state3", "state4", "state5"];
    for (const state of states) {
      if (!CSS.highlights.has(state)) {
        const hl = new Highlight();
        CSS.highlights.set(state, hl);
        this.highlights.set(state, hl);
      }
    }
  }

  private async processNodes(textNodes: Text[]) {
    for (const textNode of textNodes) {
      const text = textNode.textContent ?? "";
      // 用分词引擎（如 Intl.Segmenter / kuromoji）切分
      const tokens = await this.tokenize(text);
      
      for (const token of tokens) {
        const word = await this.wordDB.lookup(token.surface);
        if (word) {
          const range = new Range();
          range.setStart(textNode, token.offset);
          range.setEnd(textNode, token.offset + token.surface.length);
          
          const hlGroup = this.highlights.get(`state${word.status}`)
                       ?? this.highlights.get("unknown");
          hlGroup?.add(range);
        }
      }
    }
  }

  destroy() {
    this.mutationOb?.disconnect();
    this.intersectionOb?.disconnect();
    // 清除所有高亮 Range
    for (const [name, hl] of this.highlights) {
      hl.clear();
    }
  }
}
```

对应的 CSS（注入到思源的 `<head>` 中）：

```
css/* src/assets/highlight.css */
::highlight(unknown)  { background-color: rgba(255, 100, 100, 0.25); }
::highlight(state1)   { background-color: rgba(255, 200, 50, 0.3); }
::highlight(state2)   { background-color: rgba(100, 200, 255, 0.25); }
::highlight(state3)   { background-color: rgba(100, 255, 150, 0.2); }
::highlight(state4)   { background-color: rgba(200, 200, 200, 0.15); }
::highlight(state5)   { background-color: transparent; } /* 已掌握，不高亮 */

/* 暗色模式适配 */
.protyle[data-theme-mode="dark"] ::highlight(unknown) {
  background-color: rgba(255, 80, 80, 0.35);
}
```

------

## 完整流程图

```
text用户设置 custom-ling=true (通过块菜单/属性面板)
       │
       ▼
┌─ ws-main 事件推送 ─┐    ┌─ loaded-protyle-static ─┐    ┌─ switch-protyle ─┐
│  实时感知属性变更    │    │  文档首次打开时触发       │    │  切换标签时触发    │
└────────┬───────────┘    └──────────┬──────────────┘    └────────┬─────────┘
         │                           │                            │
         └───────────────┬───────────┘────────────────────────────┘
                         ▼
              getBlockAttrs(rootID) — 查询 custom-ling
                         │
                    ┌────┴────┐
                    │ "true"? │
                    └────┬────┘
                  yes    │    no
                    ▼         ▼
          创建/复用 Observer    清理高亮、退出
                    │
                    ▼
          收集 .protyle-wysiwyg 下所有 Text 节点
                    │
                    ▼
          ┌─ IntersectionObserver ─┐
          │  过滤出视口内可见节点    │
          └──────────┬────────────┘
                     ▼
          分词 → 查词库 → 创建 Range → 加入 Highlight 组
                     │
                     ▼
          requestIdleCallback 分块处理剩余节点
                     │
                     ▼
          MutationObserver 持续监听编辑变化 → 增量更新
```

------

## 用户设置 `custom-ling` 的交互入口

在块菜单中添加快捷入口，让用户一键开关：

```
typescript// 注册文档标题菜单
this.eventBus.on("click-editortitleicon", ({ detail }: any) => {
  const { menu, protyle } = detail;
  const rootID = protyle.block?.rootID;
  if (!rootID) return;

  menu.addItem({
    icon: "iconLanguage",
    label: "语言学习模式",
    click: async () => {
      const attrs = await getBlockAttrs(rootID);
      const current = attrs["custom-ling"] === "true";
      // 切换状态
      await fetch("/api/attr/setBlockAttrs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: rootID,
          attrs: { "custom-ling": current ? "" : "true" }
        })
      });
    }
  });
});
```

------

## 关键注意事项

1. **不修改文档数据** — CSS Custom Highlight API 是纯视觉层，Range 附着在 DOM 上但不修改内容，思源的数据文件完全不受影响
2. **性能** — `custom-ling` 属性存储在思源的 `attributes` 表中，可以用 SQL 一次性查出所有启用的文档 ID 做预加载缓存
3. **缓存失效** — 通过 `ws-main` 事件监听 `setBlockAttrs` 命令，属性变更时实时更新缓存
4. **文档级粒度** — `custom-ling` 设在文档块（root block）上；如果需要段落级粒度，也可以设在子块上，但文档级更符合使用习惯
5. **Protyle 销毁** — 监听 `destroy-protyle` 事件，及时清理对应的 Observer 和 Highlight，避免内存泄漏

这个方案与实施计划中阶段 10 的「文档自动扫描」功能完全对齐，是其核心实现路径。