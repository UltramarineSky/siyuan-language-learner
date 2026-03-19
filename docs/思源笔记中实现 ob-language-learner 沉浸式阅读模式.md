## 在思源笔记中实现 ob-language-learner 沉浸式阅读模式

我已经完整分析了 [obsidian-language-learner 的 Reading Mode 架构](https://github.com/dashell7/obsidian-language-learner)，并与你的 siyuan-language-learner 现有代码对比。以下是实现方案。

------

## 核心架构差异

| 方面     | ob-language-learner                                         | siyuan-language-learner（现状）                        |
| :------- | :---------------------------------------------------------- | :----------------------------------------------------- |
| 视图载体 | Obsidian `TextFileView`，替换编辑器 Tab                     | 思源 Custom Tab（`ReadingTab.svelte`）                 |
| 渲染框架 | Vue 3 + `v-html`                                            | Svelte 4 + `ReadingArea.svelte`                        |
| 文本解析 | `unified` + `retext-english` (NLCST AST → HTML)             | 自有 `AbstractParser` → `ParsedToken[]` → `TextItem[]` |
| 词典弹窗 | 全局挂载 `Global.vue` → `PopupSearch.vue`（fixed 浮动面板） | `TermPopup.svelte`（已存在）                           |
| 分页     | 按段落切分（1/2/4/8/16/All）                                | `PageNavigator.svelte`（已存在）                       |
| 数据库   | IndexedDB（手写 wrapper）                                   | Dexie v4（IndexedDB）                                  |

**好消息**：你的项目已经具备了 70% 的基础设施。主要缺少的是「沉浸式」交互层。

------

## 需要实现的 4 个核心模块

## 1. 沉浸式阅读视图（Reading View）

ob-language-learner 的做法是用 `TextFileView` 完全替换编辑器 Tab。在思源中有两种路线：

**方案 A：复用现有 Custom Tab（推荐）**

- 你已有 `ReadingTab.svelte`，在此基础上增加一个「沉浸模式」开关
- 从当前 Protyle 提取纯文本（通过思源 API `/api/export/exportMdContent` 或直接读取 `protyle.contentElement` 的 `textContent`）
- 切换后隐藏编辑器工具栏、面包屑等，只保留渲染后的阅读区域

**方案 B：Protyle 内覆盖层（Overlay）**

- 在 `protyle.contentElement` 上叠加一个 `position: absolute` 的 `<div class="reading-overlay">`
- 隐藏底层 Protyle 的 `pointer-events`
- 优点是不离开当前文档 Tab；缺点是要处理滚动同步

推荐 **方案 A**，因为你已有 Tab 基础设施，且 ob-language-learner 也是用独立 Tab。

## 2. 文本解析 → 可点击单词 HTML

ob-language-learner 用 `unified + retext-english` 将文本拆解成 NLCST 语法树，再编译成带 CSS class 的 `<span>` HTML。你的项目已有更好的解析管线：

```
texttext → Parser.parse() → ParsedToken[]
     → calculateTextItems() → TextItem[]
     → ReadingArea.svelte 渲染成 <span> 元素
```

你的 `TextItem` 已经包含 `text`、`isWord`、`termStatus` 等字段。`ReadingArea.svelte` 也已经在渲染可点击的 `<span>`。这部分基本已经完成。

**需要补充的**：

- 确保 `TextItem` 支持多词短语（`PhraseNode` 等价物）—— 你的 `MultiwordIndexer` 已经在做这个
- 批量预查询词条状态，ob-language-learner 在解析前一次性查询所有词条状态到 `Map<string, Word>`，你的 `RenderService` 也有类似的 `scanText` 批量查找

## 3. 单词交互层（点击/悬浮）

这是沉浸模式的核心体验，ob-language-learner 的实现：

**点击查词**：

```
typescript// 在 reading-area 上监听 pointerdown/pointerup
// 支持单词点击 + 拖选多词短语
pointerdown → 记录起始元素
pointerup → wrapSelect(startEl, endEl) → queryWord(text, el, {x,y})
```

**悬浮翻译**（180ms 防抖）：

```
typescript// hover 时显示轻量 tooltip，从 DB 取已存释义或调用翻译 API
<div class="ll-hover-tooltip" style="position:fixed; z-index:9999">
```

**在你的项目中实现**：

- `ReadingArea.svelte` 已有点击事件，需要增加：
  - `on:pointerdown` / `on:pointerup` 支持拖选多词
  - 180ms 防抖 `on:mouseenter` 悬浮翻译 tooltip
  - 移动端双击选词

**弹窗词典面板**：

- ob-language-learner 用 `PopupSearch.vue`：`position: fixed; z-index: 5000`，可拖拽，可 pin
- 你已有 `TermPopup.svelte`，需要增加：
  - `useDraggable` 等价的拖拽功能（Svelte 可用 `svelte-dnd-action` 或手写 `mousedown/mousemove`）
  - Pin 固定按钮（点击其他词时更新内容而不关闭）
  - 视口感知定位（`optimizedPos` — 确保弹窗不超出屏幕边界）

## 4. 状态着色系统

ob-language-learner 的颜色方案（极低透明度背景色）：

```
text.word.new      { background: rgba(173, 216, 230, 0.10); } // 浅蓝 — 未知词
.word.learning { background: rgba(255, 152, 0, 0.06); }   // 橙色 — 学习中
.word.familiar { background: rgba(255, 235, 60, 0.05); }  // 黄色 — 较熟悉
.word.known    { background: rgba(158, 218, 88, 0.04); }  // 绿色 — 已知
.word.learned  { background: rgba(76, 176, 81, 0.03); }   // 深绿 — 已掌握
.word.ignore   { background: transparent; }                // 忽略
// hover 时加深透明度
```

**在你的项目中**：

- 阅读模式中不走 CSS Custom Highlight API（那是 Protyle 编辑模式用的）
- 直接在 `ReadingArea.svelte` 的 `<span>` 上通过 `class=` 应用状态 CSS
- 你的状态映射：`0=UNKNOWN → new`，`1-5=LEARNING → learning/familiar/known/learned`，`98=IGNORED → ignore`，`99=WELL_KNOWN → ignore`

**即时状态更新**（不重新解析）：

```
typescript// ob-language-learner 的做法：直接改 DOM class
document.querySelectorAll(`.word`).forEach(el => {
  if (el.textContent.toLowerCase() === word) {
    el.className = `word ${statusMap[newStatus]}`;
  }
});
```

在 Svelte 中更优雅 —— 更新 store 中的状态 Map，Svelte 会自动重渲染对应的 `<span>`。

------

## 实现路线图

| 阶段        | 内容                                             | 预估工时 |
| :---------- | :----------------------------------------------- | :------- |
| **Phase 1** | 沉浸阅读 Tab 模式切换 + 纯文本提取               | 4h       |
| **Phase 2** | 点击查词 + 拖选多词 + TermPopup 增强（拖拽/pin） | 6h       |
| **Phase 3** | 悬浮翻译 tooltip（180ms 防抖 + 5min 缓存）       | 3h       |
| **Phase 4** | 状态着色 CSS + 即时更新（无需重解析）            | 2h       |
| **Phase 5** | 分页持久化（记住阅读位置）+ 统计栏               | 2h       |

**总计约 17h**

------

## 与 Protyle 高亮模式的关系

你现在的 `ScopeHighlighter`（CSS Custom Highlight API）是在 Protyle 编辑器中做原地高亮，不修改 DOM。沉浸阅读模式是一个**完全独立的视图**，两者互不冲突：

- **编辑模式**：用户正常编辑思源文档，`ScopeHighlighter` 提供背景高亮
- **阅读模式**：用户切换到 ReadingTab，看到解析后的纯净阅读界面，支持点击查词

这和 ob-language-learner 的设计思路完全一致 —— 编辑归编辑，阅读归阅读。