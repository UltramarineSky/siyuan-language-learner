# Obsidian Language Learner Dev 单词熟练程度高亮实现机制

## 概述

整个高亮系统是一条四层管道：

```
IndexedDB 存储 → parser.ts 渲染 → SCSS 样式 → 事件驱动即时更新
```

---

## 一、数据层：5 级状态模型

### 1.1 状态定义

词条在 IndexedDB 的 `expressions` 表中存储 `status` 字段（0-4）：

| status | 名称     | 含义       |
|--------|----------|------------|
| 0      | ignore   | 忽略/已知  |
| 1      | learning | 学习中     |
| 2      | familiar | 熟悉       |
| 3      | known    | 认识       |
| 4      | learned  | 已学会     |

不在数据库中的词标记为 `"new"`（新词）。

### 1.2 数据模型

**文件**: `src/db/interface.ts`

```typescript
interface Word {
    text: string;
    status: number;   // 0-4
}

interface Phrase {
    text: string;
    status: number;   // 0-4
    offset: number;   // 短语在文本中的偏移位置
}

interface WordsPhrase {
    words: Word[];
    phrases: Phrase[];
}

interface ExpressionInfo {
    expression: string;
    meaning: string;
    status: number;   // 0-4
    t: string;        // "WORD" 或 "PHRASE"
    tags: string[];
    notes: string[];
    sentences: Sentence[];
    aliases: string[];
    date: number;
}
```

### 1.3 IndexedDB Schema

**文件**: `src/db/idb.ts`

```typescript
export class WordDB extends Dexie {
    expressions: Dexie.Table<Expression, number>;
    sentences: Dexie.Table<Sentence, number>;

    constructor(plugin: Plugin) {
        super(plugin.settings.db_name);
        this.version(2).stores({
            expressions: "++id, &expression, status, t, date, *tags, *aliases",
            sentences: "++id, &text"
        });
    }
}
```

索引设计要点：
- `++id`：自增主键
- `&expression`：唯一索引（单词/词组文本）
- `status`、`t`、`date`：普通索引
- `*tags`、`*aliases`：多值索引（MultiEntry Index，支持按变形词查询）

### 1.4 数据查询

**文件**: `src/db/local_db.ts`

核心查询方法 `getStoredWords(payload: ArticleWords): Promise<WordsPhrase>`：

- 输入 `article`（文章全文）：用 **Aho-Corasick 自动机**（`ac-auto` 库）在全文中高效匹配已知短语
- 输入 `words`（去重单词列表）：在 IndexedDB 查询每个词的 status
- 同时返回单词状态和短语状态

短语匹配使用带 TTL 缓存的 AC 自动机：

```typescript
// 短语缓存 + AC自动机（5分钟 TTL）
private phraseCache: Map<string, number> | null = null;
private phraseAutomaton: Automaton | null = null;
private phraseCacheTime = 0;
private readonly PHRASE_CACHE_TTL = 300000;
```

---

## 二、渲染层：status → CSS class 的核心映射

### 2.1 核心映射表

**文件**: `src/views/parser.ts`

```typescript
// 数组索引即为 status 值
const STATUS_MAP = ["ignore", "learning", "familiar", "known", "learned"];
```

### 2.2 解析管道构造

```typescript
this.processor = unified()
    .use(retextEnglish)         // 1. 用 retext-english 将文本解析为 NLP AST（NLCST）
    .use(this.addPhrases())     // 2. 在 AST 中标记短语节点 (PhraseNode)
    .use(this.addMarkdown())    // 3. 处理 Markdown 格式 (粗体/斜体)
    .use(this.stringfy2HTML()); // 4. 将 AST 编译为 HTML 字符串
```

### 2.3 text2HTML 方法 —— 查询数据库并标记 AST

```typescript
async text2HTML(text: string) {
    // 1. 查询短语（用于 AST 中的 PhraseNode 构建）
    this.phrases = (
        await this.plugin.db.getStoredWords({
            article: text.toLowerCase(),
            words: [],
        })
    ).phrases;

    // 2. 解析文本为 AST
    const ast = this.processor.parse(text);

    // 3. 收集文章中所有去重单词
    let wordSet: Set<string> = new Set();
    visit(ast, "WordNode", (word) => {
        wordSet.add(toString(word).toLowerCase());
    });

    // 4. 查询这些单词的 status
    let stored = await this.plugin.db.getStoredWords({
        article: "",
        words: [...wordSet],
    });

    // 5. 将查询结果存入 Map（key: 小写单词, value: Word 对象含 status）
    stored.words.forEach((w) => this.words.set(w.text, w));

    // 6. 调用 stringify 将 AST 转为 HTML
    let HTML = this.processor.stringify(ast) as any as string;
    return HTML;
}
```

### 2.4 toHTMLString 方法 —— AST 节点到带状态 HTML 的转换（核心）

```typescript
toHTMLString(node: AnyNode): string {
    switch (n.type) {
        case "WordNode": {
            let text = toString(n.children);
            let textLower = text.toLowerCase();

            // 核心映射：有记录 → STATUS_MAP[status]，无记录 → "new"
            let status = this.words.has(textLower)
                ? STATUS_MAP[this.words.get(textLower).status]
                : "new";

            // 数字和中文字符不当作"单词"
            return /[0-9\u4e00-\u9fa5]/.test(text)
                ? `<span class="other">${text}</span>`
                : `<span class="word ${status}">${text}</span>`;
            //      输出示例: <span class="word learning">hello</span>
        }

        case "PhraseNode": {
            let childText = toString(n.children);
            let text = this.toHTMLString(n.children);
            let phrase = this.phrases.find(
                (p) => p.text === childText.toLowerCase()
            );
            let status = STATUS_MAP[phrase.status];

            return `<span class="phrase ${status}">${text}</span>`;
            //      输出示例: <span class="phrase known">look up</span>
        }

        case "SentenceNode": {
            return `<span class="stns">${this.toHTMLString(n.children)}</span>`;
        }

        case "ParagraphNode": {
            return `<p>${this.toHTMLString(n.children)}</p>`;
        }
    }
}
```

### 2.5 生成的 HTML 结构示例

```html
<div class="article">
  <p>
    <span class="stns">
      <span class="word new">Hello</span>
      <span class="other"> </span>
      <span class="word learning">world</span>
      <span class="other">, </span>
      <span class="phrase known">look up</span>
      <span class="other"> </span>
      <span class="word familiar">the</span>
      <span class="other"> </span>
      <span class="word learned">book</span>
    </span>
  </p>
</div>
```

### 2.6 HTML 渲染到 DOM

**文件**: `src/views/ReadingArea.vue`

```typescript
// 响应式变量
let renderedText = ref("");

// 监听页码变化，触发重新渲染
watch([page, psChange, refreshHandle], async () => {
    const html = await plugin.parser.parse(
        article.slice(start, end).join("\n")
    );
    renderedText.value = html;
});
```

```html
<!-- 通过 v-html 将解析后的 HTML 渲染到 DOM -->
<div ref="textAreaRef" class="text-area" v-html="renderedText" />
```

---

## 三、样式层：CSS class → 视觉颜色

### 3.1 亮色模式

**文件**: `src/views/ReadingArea.vue`（SCSS 部分）

```scss
#langr-reading .text-area {
    // 单词基础样式
    span.word {
        user-select: contain;
        border: 1px solid transparent;
        cursor: pointer;
        border-radius: 3px;
        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
        padding: 1px 0;
        &:hover {
            background-color: rgba(0, 150, 200, 0.08);
            border-color: rgba(0, 150, 200, 0.2);
        }
    }

    // 短语基础样式
    span.phrase {
        background-color: transparent;
        padding: 2px 0;
        cursor: pointer;
        border: 1px solid transparent;
        border-radius: 3px;
        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
        &:hover {
            background-color: rgba(0, 150, 200, 0.08);
            border-color: rgba(0, 150, 200, 0.2);
        }
    }

    // 五种状态的颜色 —— 越熟练透明度越低（越淡）
    span {
        &.new      { background-color: rgba(173, 216, 230, 0.10); }  // 浅蓝 — 新词
        &.learning { background-color: rgba(255, 152, 0,   0.06); }  // 橙色 — 学习中
        &.familiar { background-color: rgba(255, 235, 60,  0.05); }  // 黄色 — 熟悉
        &.known    { background-color: rgba(158, 218, 88,  0.04); }  // 浅绿 — 认识
        &.learned  { background-color: rgba(76,  176, 81,  0.03); }  // 深绿 — 已学会

        // hover 时加强显示
        &.new:hover      { background-color: rgba(173, 216, 230, 0.18); }
        &.learning:hover { background-color: rgba(255, 152, 0,   0.12); }
        &.familiar:hover { background-color: rgba(255, 235, 60,  0.12); }
        &.known:hover    { background-color: rgba(158, 218, 88,  0.10); }
        &.learned:hover  { background-color: rgba(76,  176, 81,  0.08); }
    }
}
```

### 3.2 暗色模式

```scss
.theme-dark #langr-reading .text-area {
    span {
        &.new {
            background-color: rgba(173, 216, 230, 0.05);
            border-bottom: 1px solid rgba(173, 216, 230, 0.08);  // 新词加下划线
        }
        &.learning {
            background-color: rgba(255, 152, 0, 0.06);
            border-bottom: 1px solid rgba(255, 152, 0, 0.04);   // 学习中加下划线
        }
        &.familiar {
            background-color: rgba(255, 235, 60, 0.05);
            border-bottom: 1px solid rgba(255, 235, 60, 0.04);  // 熟悉加下划线
        }
        &.known {
            background-color: rgba(158, 218, 88, 0.04);
            border-bottom: none;    // 认识 — 不加下划线
        }
        &.learned {
            background-color: rgba(76, 176, 81, 0.03);
            border-bottom: none;    // 已学会 — 不加下划线
        }
    }
}
```

### 3.3 选中状态

```scss
#langr-reading .text-area .select {
    background-color: rgba(144, 238, 144, 0.20);  // 浅绿选中
    border: 1px solid rgba(0, 200, 0, 0.3);
    &:hover {
        background-color: rgba(144, 238, 144, 0.30);
        border-color: rgba(0, 200, 0, 0.5);
    }
}
```

### 3.4 颜色速查表

| 状态       | CSS 类名     | 色相              | 亮色透明度 | 暗色透明度 | 暗色下划线 |
|-----------|------------|-------------------|-----------|-----------|-----------|
| 新词       | `.new`     | 浅蓝 (173,216,230) | 0.10      | 0.05      | 有         |
| 学习中     | `.learning`| 橙色 (255,152,0)   | 0.06      | 0.06      | 有         |
| 熟悉       | `.familiar`| 黄色 (255,235,60)  | 0.05      | 0.05      | 有         |
| 认识       | `.known`   | 浅绿 (158,218,88)  | 0.04      | 0.04      | 无         |
| 已学会     | `.learned` | 深绿 (76,176,81)   | 0.03      | 0.03      | 无         |

### 3.5 LearnPanel 中的状态颜色

**文件**: `src/views/LearnPanel.vue`

```typescript
const status = [
    { text: t("Ignore"),   style: "" },                              // 0 — 无背景
    { text: t("Learning"), style: "background-Color: #ff980055" },   // 1 — 橙色半透明
    { text: t("Familiar"), style: "background-Color: #ffeb3c55" },   // 2 — 黄色半透明
    { text: t("Known"),    style: "background-Color: #9eda5855" },   // 3 — 浅绿半透明
    { text: t("Learned"),  style: "background-Color: #4cb05155" },   // 4 — 深绿半透明
];
```

### 3.6 CountBar 统计条颜色

**文件**: `src/views/CountBar.vue`

```scss
.count-bar {
    .b1 { background-color: rgba(173, 216, 230, 0.734); }  // 新词 — 浅蓝
    .b2 { background-color: rgba(255, 166, 0, 0.705); }    // 学习中 — 橙色
    .b3 { background-color: rgba(211, 211, 211, 0.747); }  // 忽略 — 灰色
}
```

---

## 四、交互层：状态修改与即时更新

### 4.1 用户选词

**文件**: `src/views/ReadingArea.vue`

**桌面端** (pointerdown + pointerup):

```
1. 用户在 span.word 上按下鼠标 (pointerdown) → 记录起始元素 prevEl
2. 用户松开鼠标 (pointerup) → 获取结束元素 target
3. view.wrapSelect(prevEl, target) → 将选中区域包裹在 <span class="select"> 中
4. plugin.queryWord(selectSpan.textContent, selectSpan, {x, y})
```

**移动端** (click):

```
1. 第一次点击 → 记录 prevEl
2. 第二次点击 → view.wrapSelect(prevEl, target) + plugin.queryWord(...)
```

### 4.2 queryWord —— 触发查词面板

**文件**: `src/plugin.ts`

```typescript
async queryWord(word: string, target?: HTMLElement, evtPosition?: Position) {
    if (!word) return;
    // 1. 激活搜索面板（词典结果）
    if (!this.settings.popup_search) {
        await this.activateView(SEARCH_PANEL_VIEW, "left");
    }
    // 2. 激活学习面板（编辑表单）
    if (target && Platform.isDesktopApp) {
        await this.activateView(LEARN_PANEL_VIEW, "right");
    }
    // 3. 派发搜索事件
    dispatchEvent(new CustomEvent('obsidian-langr-search', {
        detail: { selection: word, target, evtPosition }
    }));
    // 4. 自动发音
    if (this.settings.auto_pron) { playAudio(wordUrl); }
}
```

### 4.3 LearnPanel 接收事件并填充表单

**文件**: `src/views/LearnPanel.vue`

```typescript
useEvent(window, "obsidian-langr-search", async (evt: CustomEvent) => {
    const selection = evt.detail.selection.trim();
    // 1. 快速填充表单
    model.value = { expression: selection, meaning: "", status: 1, ... };
    // 2. 异步从数据库查询已有记录
    const expr = await plugin.db.getExpression(selection);
    if (expr) { model.value = expr; }  // 用已有数据覆盖
    // 3. 异步查询词典获取变形词等信息
});
```

### 4.4 用户提交修改 → 写入数据库 → 派发刷新事件

```typescript
async function submit() {
    // 1. 写入 IndexedDB
    await plugin.db.postExpression(data);

    // 2. 派发刷新事件，携带新的状态信息
    dispatchEvent(new CustomEvent("obsidian-langr-refresh", {
        detail: {
            expression: model.value.expression,
            type: model.value.t,           // "WORD" 或 "PHRASE"
            status: model.value.status,    // 新的 status 值 (0-4)
            meaning: model.value.meaning,
            aliases: model.value.aliases,
        }
    }));

    // 3. 刷新统计条
    dispatchEvent(new CustomEvent("obsidian-langr-refresh-stat"));
}
```

### 4.5 ReadingView 接收刷新事件 → 直接操作 DOM（不重渲染！）

**文件**: `src/views/ReadingView.ts`

```typescript
const statusMap = ["ignore", "learning", "familiar", "known", "learned"];

refresh = (evt: CustomEvent) => {
    let expression = evt.detail.expression.toLowerCase().trim();
    let status = evt.detail.status;
    let aliases = evt.detail.aliases;

    if (type === "WORD") {
        // 直接修改 DOM 上所有匹配单词的 className
        let wordEls = this.contentEl.querySelectorAll(".word");
        wordEls.forEach((el) => {
            if (el.textContent.toLowerCase() === expression) {
                el.className = `word ${statusMap[status]}`;
                // 例如: "word new" → "word known"，CSS 立即生效
            }
        });

        // 同时更新所有变形词的 className
        wordEls.forEach((el) => {
            if (aliases.includes(el.textContent.trim().toLowerCase())) {
                el.className = `word ${statusMap[status]}`;
            }
        });
    } else if (type === "PHRASE") {
        // 更新已有短语的 className
        let phraseEls = this.contentEl.querySelectorAll(".phrase");
        phraseEls.forEach((el) => {
            if (el.textContent.toLowerCase() === expression ||
                aliases.includes(el.textContent.toLowerCase())) {
                el.className = `phrase ${statusMap[status]}`;
            }
        });
    }
};
```

**关键设计**: 状态更新时不需要重新调用 `parser.parse()` 重新渲染整页，而是直接通过 `querySelectorAll` + `className` 赋值实现即时视觉反馈。

### 4.6 悬停翻译

**文件**: `src/views/ReadingArea.vue`

当 `plugin.settings.hover_definition_enabled` 为 `true` 时：
- `pointerover` 检测是否悬停在 `span.word` 或 `span.phrase` 上
- 延迟 180ms 后调用 `showHoverTooltip(wordEl)`
- 先查数据库的 `meaning` 字段，若无则调用 Google 翻译
- 显示一个 `div.ll-hover-tooltip` 浮层

---

## 五、自定义事件系统

**文件**: `src/constant.ts`

```typescript
interface EventMap extends GlobalEventHandlersEventMap {
    "obsidian-langr-search": CustomEvent<{
        selection: string,       // 选中的单词/短语文本
        target?: HTMLElement,    // 被选中的 DOM 元素
        evtPosition?: Position,  // 鼠标位置
    }>;
    "obsidian-langr-refresh": CustomEvent<{
        expression: string,      // 单词/短语
        type: string,            // "WORD" 或 "PHRASE"
        status: number,          // 新的 status 值 (0-4)
        meaning: string,         // 释义
        aliases: string[],       // 变形列表
    }>;
    "obsidian-langr-refresh-stat": CustomEvent<{}>; // 统计刷新
}
```

---

## 六、完整数据流总结

```
[用户打开阅读视图]
    │
    ▼
ReadingView.setViewData() → 挂载 Vue 组件 ReadingArea.vue
    │
    ▼
ReadingArea.vue watch([page]) 触发
    │
    ▼
plugin.parser.parse(articleText)
    │
    ▼
TextParser.text2HTML():
    1. db.getStoredWords({article}) → 获取短语及其 status
    2. processor.parse(text)       → 生成 NLP AST (NLCST)
    3. db.getStoredWords({words})   → 获取单词及其 status
    4. processor.stringify(ast)     → 调用 toHTMLString()
       │
       ▼
    toHTMLString() 遍历 AST:
       WordNode   → <span class="word {STATUS_MAP[status] || 'new'}">
       PhraseNode → <span class="phrase {STATUS_MAP[status]}">
       │
       ▼
    返回 HTML 字符串
    │
    ▼
renderedText.value = html → v-html 渲染到 DOM
    │
    ▼
SCSS 样式生效：
    .new      → rgba(173,216,230, 0.10) 浅蓝
    .learning → rgba(255,152,0,   0.06) 橙色
    .familiar → rgba(255,235,60,  0.05) 黄色
    .known    → rgba(158,218,88,  0.04) 浅绿
    .learned  → rgba(76,176,81,   0.03) 深绿

[用户点击单词]
    │
    ▼
pointerdown/pointerup → view.wrapSelect() → plugin.queryWord()
    │
    ▼
dispatch("obsidian-langr-search") → LearnPanel.vue 填充表单
    │
    ▼
[用户修改状态并提交]
    │
    ▼
db.postExpression(data) → 写入 IndexedDB
    │
    ▼
dispatch("obsidian-langr-refresh") → ReadingView.refresh()
    │
    ▼
ReadingView.refresh():
    直接修改 DOM: el.className = `word ${statusMap[newStatus]}`
    │
    ▼
CSS 样式即时更新 → 用户看到颜色变化
```

---

## 七、设计要点总结

### 7.1 关键设计决策

| 决策 | 方案 | 理由 |
|------|------|------|
| 文本解析 | unified + retext-english AST | 结构化解析，支持句子/段落/短语嵌套 |
| 状态映射 | 数组索引映射 `STATUS_MAP[status]` | 简洁高效，O(1) 查找 |
| HTML 生成 | AST → 带 class 的 `<span>` 字符串 | 渲染与样式完全解耦 |
| 样式实现 | SCSS rgba 背景色 + 透明度梯度 | 越熟练越淡，视觉直觉 |
| 状态更新 | 直接操作 DOM className，不重渲染 | 性能优异，即时反馈 |
| 组件通信 | CustomEvent 事件总线 | 松耦合，跨组件通信 |
| 短语匹配 | Aho-Corasick 自动机 + 缓存 | 高效多模式匹配 |
| 颜色配置 | 硬编码 SCSS | 简单直接，未暴露用户配置 |

### 7.2 对 siyuan-language-learner 的启示

1. **状态映射方案可直接复用**: `STATUS_MAP` 数组索引映射方案简洁且高效
2. **即时 DOM 更新优于重渲染**: 状态变更时直接改 `className` 比重新走解析管道快得多
3. **颜色应改为 CSS 变量**: OB 版硬编码颜色不够灵活，思源版应使用 CSS 变量 + 设置面板配置
4. **事件总线模式适合**: CustomEvent 松耦合通信在思源插件中同样适用
5. **AC 自动机短语匹配可复用**: `ac-auto` 库已验证可行，与 Lute 的方案一致
6. **retext-english 可替换**: 思源版采用 Lute 风格的自实现解析器（SpaceDelimitedParser），不依赖 unified 生态

---

## 八、涉及的全部文件

| 层级 | 文件路径 | 关键内容 |
|------|---------|---------|
| 数据模型 | `src/db/interface.ts` | Word/Phrase/ExpressionInfo 接口定义 |
| 数据存储 | `src/db/idb.ts` | IndexedDB schema (expressions 表) |
| 数据查询 | `src/db/local_db.ts` | getStoredWords(), postExpression() |
| 数据抽象 | `src/db/base.ts` | DbProvider 抽象基类 |
| **渲染核心** | `src/views/parser.ts` | **STATUS_MAP 映射表, toHTMLString()** |
| **样式定义** | `src/views/ReadingArea.vue` | **SCSS: .new/.learning/.familiar/.known/.learned** |
| **交互刷新** | `src/views/ReadingView.ts` | **refresh() 直接修改 DOM className** |
| 学习面板 | `src/views/LearnPanel.vue` | 表单提交, 状态颜色, 事件派发 |
| 统计条 | `src/views/CountBar.vue` | 三色统计条 |
| 插件入口 | `src/plugin.ts` | queryWord() 方法 |
| 事件类型 | `src/constant.ts` | EventMap 自定义事件类型 |
| 设置 | `src/settings.ts` | hover_definition_enabled 等 |



# 补充

不会修改原始文件。 高亮完全发生在插件自己的渲染层，原始 Markdown 文件不受影响。

具体机制：

### 阅读视图是独立的渲染空间
插件注册了自定义的 ReadingView，用户在这个独立视图中阅读文章。原始 .md 文件的内容被只读提取后，经过 TextParser.text2HTML() 生成全新的 HTML：
```
原始文件内容（只读取，不写入）
    ↓
parser.parse(text)  →  <span class="word learning">hello</span>
    ↓
v-html 渲染到插件自己的 DOM 容器中
```
原文件始终保持原样，所有 `<span class="word ...">` 标记只存在于插件的 Vue 组件内存中。

### 状态数据存储在 IndexedDB，不在文件中
单词的熟练度（status 0-4）存储在浏览器的 IndexedDB 数据库（`expressions` 表），与原始 Markdown 文件完全隔离：

|数据	|存储位置|	是否改动原文件|
| ---- | ---- | ---- |
|单词状态 (status)|	IndexedDB	|否|
|翻译/笔记/例句	|IndexedDB	|否|
|高亮颜色	|CSS 样式（内存）	|否|
|文章原文	|.md 文件（只读）	|否|

### 状态更新也不碰文件
用户改变单词状态时，refresh() 方法只操作内存中的 DOM：
```
// 只改 DOM className，不写文件
el.className = `word ${statusMap[newStatus]}`;
```
### FileDb 的特殊情况
FileDb 实现（混合存储模式）确实会创建 Markdown 文件，但这些是新建的词条文件（存放在用户指定的 word_folder 目录下，如 词库/hello.md），用来存储词条的翻译、笔记等学习数据。这与原始文章文件无关，不会修改用户的任何已有文档。