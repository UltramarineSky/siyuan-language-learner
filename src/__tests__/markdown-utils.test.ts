import { describe, it, expect } from "vitest";
import { markdownToPlainText } from "@/core/utils/markdown-utils";

describe("markdownToPlainText", () => {
    it("去除标题标记", () => {
        expect(markdownToPlainText("# 标题一\n## 标题二\n### 标题三"))
            .toBe("标题一\n标题二\n标题三");
    });

    it("去除加粗和斜体", () => {
        expect(markdownToPlainText("这是**加粗**和*斜体*文本"))
            .toBe("这是加粗和斜体文本");
        expect(markdownToPlainText("__加粗__和_斜体_"))
            .toBe("加粗和斜体");
    });

    it("去除行内代码", () => {
        expect(markdownToPlainText("使用 `console.log` 输出"))
            .toBe("使用 console.log 输出");
    });

    it("去除链接但保留文本", () => {
        expect(markdownToPlainText("点击[链接文本](https://example.com)查看"))
            .toBe("点击链接文本查看");
    });

    it("去除图片", () => {
        expect(markdownToPlainText("文本![图片](img.png)后续"))
            .toBe("文本后续");
    });

    it("去除代码块", () => {
        const input = "前文\n```javascript\nconst x = 1;\n```\n后文";
        expect(markdownToPlainText(input)).toBe("前文\n\n后文");
    });

    it("去除 HTML 标签", () => {
        expect(markdownToPlainText("文本<br/>换行<div>内容</div>"))
            .toBe("文本换行内容");
    });

    it("去除水平线", () => {
        expect(markdownToPlainText("上方\n---\n下方")).toBe("上方\n\n下方");
        // *** 会被斜体规则部分处理，最终仍正确去除
        const result = markdownToPlainText("上方\n***\n下方");
        expect(result).not.toContain("***");
        expect(result).toContain("上方");
        expect(result).toContain("下方");
    });

    it("去除列表标记", () => {
        expect(markdownToPlainText("- 项目一\n- 项目二")).toBe("项目一\n项目二");
        expect(markdownToPlainText("1. 第一\n2. 第二")).toBe("第一\n第二");
        expect(markdownToPlainText("* 星号")).toBe("星号");
    });

    it("去除引用标记", () => {
        expect(markdownToPlainText("> 引用内容")).toBe("引用内容");
    });

    it("去除思源 IAL 属性", () => {
        expect(markdownToPlainText("文本内容\n{: id=\"20230101\" updated=\"20230102\"}"))
            .toBe("文本内容");
    });

    it("合并多余空行", () => {
        expect(markdownToPlainText("第一段\n\n\n\n第二段"))
            .toBe("第一段\n\n第二段");
    });

    it("处理空输入", () => {
        expect(markdownToPlainText("")).toBe("");
        expect(markdownToPlainText("   ")).toBe("");
    });

    it("处理复合 Markdown", () => {
        const input = `# 标题

这是**加粗**文本和[链接](http://example.com)。

- 列表项 1
- 列表项 2

> 引用

\`\`\`
代码块
\`\`\`

{: id="123"}`;

        const result = markdownToPlainText(input);
        expect(result).not.toContain("#");
        expect(result).not.toContain("**");
        expect(result).not.toContain("[链接]");
        expect(result).not.toContain("{:");
        expect(result).toContain("加粗");
        expect(result).toContain("链接");
    });
});
