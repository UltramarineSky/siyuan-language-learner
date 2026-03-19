现在我清楚了现有代码和需要排除的完整列表。根据截图中的三个场景和思源 Protyle 的 DOM 结构，我来给出完整方案。

根据你的三张截图和现有代码，当前 `collectTextNodes()` 的过滤条件只有：

```
typescript
if (parent.closest("code, pre, .protyle-action")) return NodeFilter.FILTER_REJECT;
```

这远远不够。以下是完整的排除方案：

## 思源 Protyle DOM 结构与排除策略

## 需要排除的元素

| 场景                                    | DOM 特征                                                     | 选择器                                                     |
| :-------------------------------------- | :----------------------------------------------------------- | :--------------------------------------------------------- |
| 文档标题（图一）                        | `.protyle-title` 容器                                        | `.protyle-title`                                           |
| 文档属性面板（图一 ling/块ID/更新日期） | `.protyle-attr` 容器，`contenteditable=false`                | `.protyle-attr`                                            |
| 行内代码（图二红框）                    | `<span data-type="code">` 包裹                               | `[data-type="code"]`                                       |
| 代码块                                  | `data-type="NodeCodeBlock"` 的块                             | `[data-type="NodeCodeBlock"]`                              |
| Mermaid / PlantUML / 图表（图三）       | `data-type="NodeCodeBlock"` + `data-subtype="mermaid/plantuml/mindmap/flowchart/graphviz"` | 已被上一条覆盖，但渲染后的 SVG 需额外排除                  |
| 图表渲染结果                            | `.protyle-action__render` / `svg` / `foreignObject`          | 渲染容器                                                   |
| 面包屑                                  | `.protyle-breadcrumb`                                        | `.protyle-breadcrumb`                                      |
| 块图标按钮                              | `.protyle-action`                                            | 已有                                                       |
| 数学公式                                | `data-type="NodeMathBlock"` 或 `[data-type="inline-math"]`   | `[data-type="NodeMathBlock"]`, `[data-type="inline-math"]` |

## 修改后的 filter

```
typescriptprivate collectTextNodes(container: HTMLElement): Text[] {
    const walker = document.createTreeWalker(
        container, NodeFilter.SHOW_TEXT,
        {
            acceptNode: (node: Text): number => {
                const parent = node.parentElement;
                if (!parent) return NodeFilter.FILTER_REJECT;
                if (!node.textContent?.trim()) return NodeFilter.FILTER_REJECT;

                // ① 原有：代码元素、块操作栏
                // ② 新增：文档标题、文档属性、面包屑
                // ③ 新增：行内代码 [data-type="code"]
                // ④ 新增：数学公式（行内+块级）
                if (parent.closest(
                    'code, pre, .protyle-action, ' +              // 原有
                    '.protyle-title, .protyle-attr, .protyle-breadcrumb, ' +  // 文档标题/属性/面包屑
                    '[data-type="NodeCodeBlock"], ' +             // 代码块（含 mermaid/plantuml 等）
                    '[data-type="NodeMathBlock"], ' +             // 数学公式块
                    '[data-type="code"], ' +                      // 行内代码
                    '[data-type="inline-math"], ' +               // 行内公式
                    'svg, .protyle-action__render'                // 图表渲染结果
                )) {
                    return NodeFilter.FILTER_REJECT;
                }

                return NodeFilter.FILTER_ACCEPT;
            },
        }
    );
    // ... 收集逻辑不变
}
```

## 关键说明

**为什么用 `[data-type="NodeCodeBlock"]` 而不只是 `code, pre`：**
思源的代码块和 Mermaid/PlantUML 等图表共享同一个块类型 `NodeCodeBlock`，区别仅在 `data-subtype`。用 `NodeCodeBlock` 一次性排除所有代码块和图表块，比逐个排 subtype 更稳健——即使将来思源新增图表类型也不会遗漏。

**文档标题 `.protyle-title`：**
标题区域在 `.protyle-wysiwyg` 外部，但如果你的 `contentEl` 取的是更上层的 `.protyle-content`，就需要排除它。保险起见加上。

**行内代码 `[data-type="code"]`：**
图二红框中的 Extension ID 列就是行内代码。思源中行内代码的 DOM 是 `<span data-type="code"><code>...</code></span>`，虽然 `code` 标签已被原有规则排除，但加上 `[data-type="code"]` 是双重保险。

这三处修改同时适用于 `collectTextNodes()` 在代码中出现的**所有位置**（主扫描 + fallback 回退方案 + 增量处理），建议抽成一个公共的 `shouldExclude(parent)` 方法复用。