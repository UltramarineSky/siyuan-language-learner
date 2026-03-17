/**
 * SiyuanIntegration — 思源笔记深度集成服务
 *
 * 负责：
 * - 块菜单注入（click-blockicon）
 * - 文档标题菜单注入（click-editortitleicon）
 * - 右键内容菜单注入（open-menu-content）
 * - 文档加载后自动高亮（loaded-protyle-static）
 * - 命令注册（扫描文档、查词）
 */

import type { Plugin, IProtyle, IMenu } from "siyuan";
import { openTab, showMessage } from "siyuan";
import { exportMdContent, getBlockAttrs, getBlockKramdown, setBlockAttrs, sql } from "@/adapters/kernel-gateway";
import { languageRepository } from "@/adapters/repositories/language-repository";
import { bookService } from "@/core/services/book-service";
import { learnerService } from "@/core/services/learner-service";
import { renderService } from "@/core/render/render-service";
import { termRepository } from "@/adapters/repositories/term-repository";
import { parserRegistry } from "@/core/parse/registry";
import { protyleHighlighter } from "@/adapters/protyle-highlight";
import type { Language } from "@/core/models/language";
import { markdownToPlainText } from "@/core/utils/markdown-utils";
import { ProtyleManager } from "@/adapters/protyle-manager";

const TAB_TYPE = "ll-reading-tab";

export class SiyuanIntegration {
    private plugin: Plugin;
    private boundHandlers: Map<string, (e: CustomEvent) => void> = new Map();
    private mouseupHandler: ((e: MouseEvent) => void) | null = null;
    private protyleManager: ProtyleManager;

    constructor(plugin: Plugin) {
        this.plugin = plugin;
        this.protyleManager = new ProtyleManager(plugin);
    }

    /** 注册所有深度集成事件和命令 */
    init(): void {
        this.registerBlockIconMenu();
        this.registerTitleIconMenu();
        this.registerContentMenu();
        this.registerProtyleLoad();
        this.registerCommands();
        this.registerWordSelectionLookup();
        this.registerProtyleLifecycle();
    }

    /** 清理所有事件监听 */
    destroy(): void {
        for (const [event, handler] of this.boundHandlers) {
            this.plugin.eventBus.off(event as any, handler);
        }
        this.boundHandlers.clear();

        this.plugin.eventBus.off("loaded-protyle-static", this.protyleManager.onProtyleReady as any);
        this.plugin.eventBus.off("switch-protyle", this.protyleManager.onProtyleReady as any);
        this.plugin.eventBus.off("destroy-protyle", this.protyleManager.onProtyleDestroy as any);
        this.protyleManager.destroyAll();

        if (this.mouseupHandler) {
            document.removeEventListener("mouseup", this.mouseupHandler);
            this.mouseupHandler = null;
        }
    }

    // ======================== 块菜单集成 ========================

    /**
     * 右键块图标菜单
     * 添加"用语言学习器分析此块"菜单项
     */
    private registerBlockIconMenu(): void {
        const handler = (e: CustomEvent<{
            menu: { addItem: (option: IMenu) => void; addSeparator: () => void };
            protyle: IProtyle;
            blockElements: HTMLElement[];
        }>) => {
            const { menu, blockElements } = e.detail;

            if (blockElements.length === 0) return;

            menu.addSeparator();
            menu.addItem({
                icon: "iconLanguageLearner",
                label: "用语言学习器阅读",
                click: () => {
                    this.analyzeBlocks(blockElements);
                },
            });
        };

        this.plugin.eventBus.on("click-blockicon", handler as any);
        this.boundHandlers.set("click-blockicon", handler as any);
    }

    // ======================== 文档标题菜单集成 ========================

    /**
     * 文档标题图标菜单
     * 添加"扫描整篇文档"和"导入为学习书籍"菜单项
     */
    private registerTitleIconMenu(): void {
        const handler = (e: CustomEvent<{
            menu: { addItem: (option: IMenu) => void; addSeparator: () => void };
            protyle: IProtyle;
            data: { id: string; name: string; rootID: string };
        }>) => {
            const { menu, data, protyle } = e.detail;
            const docId = data.rootID || data.id;

            menu.addSeparator();
            menu.addItem({
                icon: "iconLanguageLearner",
                label: "用语言学习器阅读此文档",
                click: () => {
                    this.analyzeDocument(docId);
                },
            });
            menu.addItem({
                icon: "iconLanguageLearner",
                label: "导入为学习书籍",
                click: () => {
                    this.importDocumentAsBook(docId);
                },
            });
            menu.addItem({
                icon: "iconLanguageLearner",
                label: "高亮文档生词",
                click: () => {
                    this.highlightDocument(protyle);
                },
            });
            menu.addItem({
                icon: "iconLanguageLearner",
                label: "切换学习高亮",
                click: () => {
                    const rootId = protyle.block?.rootID;
                    if (!rootId) return;
                    this.protyleManager.toggleLing(rootId, protyle);
                },
            });
        };

        this.plugin.eventBus.on("click-editortitleicon", handler as any);
        this.boundHandlers.set("click-editortitleicon", handler as any);
    }

    // ======================== 右键内容菜单集成 ========================

    /**
     * 编辑器内容右键菜单
     * 选中文本后添加"查词"菜单项
     */
    private registerContentMenu(): void {
        const handler = (e: CustomEvent<{
            menu: { addItem: (option: IMenu) => void; addSeparator: () => void };
            protyle: IProtyle;
            element: HTMLElement;
            range: Range;
        }>) => {
            const { menu, range } = e.detail;
            const selectedText = range.toString().trim();
            if (!selectedText) return;

            menu.addSeparator();
            menu.addItem({
                icon: "iconLanguageLearner",
                label: `查词: ${selectedText.length > 20 ? selectedText.substring(0, 20) + "..." : selectedText}`,
                click: () => {
                    this.lookupWord(selectedText);
                },
            });
        };

        this.plugin.eventBus.on("open-menu-content", handler as any);
        this.boundHandlers.set("open-menu-content", handler as any);
    }

    // ======================== Protyle 加载监听 ========================

    /**
     * 文档加载完成后自动高亮已知词条
     * 使用 CSS 注入方式，不修改文档内容
     */
    private registerProtyleLoad(): void {
        const handler = (e: CustomEvent<{ protyle: IProtyle }>) => {
            const { protyle } = e.detail;
            /* 异步执行，不阻塞文档渲染 */
            this.tryHighlightProtyle(protyle);
        };

        this.plugin.eventBus.on("loaded-protyle-static", handler as any);
        this.boundHandlers.set("loaded-protyle-static", handler as any);
    }

    private registerProtyleLifecycle(): void {
        this.plugin.eventBus.on("loaded-protyle-static", this.protyleManager.onProtyleReady as any);
        this.plugin.eventBus.on("switch-protyle", this.protyleManager.onProtyleReady as any);
        this.plugin.eventBus.on("destroy-protyle", this.protyleManager.onProtyleDestroy as any);
    }

    // ======================== 命令注册 ========================

    /** 注册额外的快捷键命令 */
    private registerCommands(): void {
        /* 扫描当前文档 */
        this.plugin.addCommand({
            langKey: "scanDocument",
            langText: "扫描当前文档生词",
            hotkey: "⇧⌘S",
            editorCallback: (protyle: IProtyle) => {
                const docId = protyle.block?.rootID;
                if (docId) {
                    this.analyzeDocument(docId);
                }
            },
        });
    }

    // ======================== 划词查询 ========================

    /**
     * 注册划词查询功能（通过修饰键触发）
     * 支持 Ctrl/Alt/Meta 修饰键或禁用
     */
    private registerWordSelectionLookup(): void {
        this.mouseupHandler = (e: MouseEvent) => {
            /* 从设置中读取修饰键配置 */
            const modifierKey = this.plugin.data["ll-config"]?.wordLookupModifier || "none";

            /* 禁用状态，不处理 */
            if (modifierKey === "none") return;

            /* 检查修饰键是否按下 */
            const isModifierPressed =
                (modifierKey === "ctrl" && e.ctrlKey) ||
                (modifierKey === "alt" && e.altKey) ||
                (modifierKey === "meta" && e.metaKey);

            if (!isModifierPressed) return;

            /* 获取选中文本 */
            const selection = window.getSelection();
            if (!selection || selection.isCollapsed) return;

            const selectedText = selection.toString().trim();
            if (!selectedText || selectedText.length === 0) return;

            /* 忽略过长的选中内容（超过 100 字符） */
            if (selectedText.length > 100) return;

            /* 触发查词 */
            e.preventDefault();
            this.lookupWord(selectedText);
        };

        document.addEventListener("mouseup", this.mouseupHandler);
    }

    // ======================== 业务逻辑 ========================

    /** 分析选中的块内容，提取文本并在学习器中打开 */
    private async analyzeBlocks(blockElements: HTMLElement[]): Promise<void> {
        const texts: string[] = [];
        for (const el of blockElements) {
            const blockId = el.getAttribute("data-node-id");
            if (!blockId) continue;

            const result = await getBlockKramdown(blockId);
            if (result?.kramdown) {
                /* 简化 Markdown：去除 IAL 属性行 */
                const cleanText = result.kramdown
                    .replace(/\{:.*?\}\s*$/gm, "")
                    .trim();
                texts.push(cleanText);
            }
        }

        if (texts.length === 0) {
            showMessage("未能提取块内容", 3000, "error");
            return;
        }

        this.openLearnerWithText(texts.join("\n\n"));
    }

    /** 分析整篇文档，导出文本并在学习器中打开 */
    private async analyzeDocument(docId: string): Promise<void> {
        try {
            const result = await exportMdContent(docId);
            const markdown = (result as any)?.content || "";
            if (!markdown.trim()) {
                showMessage("文档内容为空", 3000, "error");
                return;
            }
            /* 简化处理：去除 Markdown 标记 */
            const plainText = markdownToPlainText(markdown);
            this.openLearnerWithText(plainText);
        } catch (err) {
            showMessage("导出文档失败", 3000, "error");
            console.error("分析文档失败:", err);
        }
    }

    /** 将文档导入为学习书籍 */
    private async importDocumentAsBook(docId: string): Promise<void> {
        try {
            const languages = await languageRepository.getAll();
            if (languages.length === 0) {
                showMessage("请先在设置中配置语言", 3000, "error");
                return;
            }
            /* 使用第一个语言作为默认（后续在书籍管理中可修改） */
            const book = await bookService.createFromDocument(docId, languages[0].id!);
            showMessage(`已导入书籍「${book.title ?? "未命名"}」，共 ${book.totalPages} 页`, 5000);
            /* 打开书籍阅读器 */
            this.openLearnerWithBook(book.id!);
        } catch (err: any) {
            showMessage(`导入失败: ${err.message || err}`, 5000, "error");
            console.error("导入文档为书籍失败:", err);
        }
    }

    /** 高亮文档中的词条 */
    private async highlightDocument(protyle: IProtyle): Promise<void> {
        const languages = await languageRepository.getAll();
        if (languages.length === 0) {
            showMessage("请先在设置中配置语言", 3000, "error");
            return;
        }

        const docId = protyle.block?.rootID;
        if (docId) {
            try {
                await setBlockAttrs(docId, { "custom-ling": "true" });
            } catch (err) {
                console.warn("写入 custom-ling 失败:", err);
            }
        }

        protyleHighlighter.setLanguages(languages);
        await protyleHighlighter.highlightProtyle(protyle, languages);
        showMessage("已高亮文档生词（并标记 custom-ling=true）", 3000);
    }

    /** 尝试自动高亮 Protyle（静默执行，不打扰用户） */
    private async tryHighlightProtyle(protyle: IProtyle): Promise<void> {
        try {
            const docId = protyle.block?.rootID;
            if (!docId) return;

            /* 检查文档是否标记为学习文档 */
            const attrs = await getBlockAttrs(docId);
            if (attrs?.["custom-ling"] !== "true") return;

            /* 有标记才自动高亮 */
            const languages = await languageRepository.getAll();
            if (languages.length > 0) {
                protyleHighlighter.setLanguages(languages);
                await protyleHighlighter.highlightProtyle(protyle, languages);
            }
        } catch {
            /* 静默失败，不影响正常使用 */
        }
    }

    /** 查词：提取选中文本，在学习器中打开并定位 */
    private lookupWord(text: string): void {
        this.openLearnerWithText(text);
    }

    // ======================== 导航辅助 ========================

    /** 打开学习器 Tab 并传入初始文本 */
    private openLearnerWithText(text: string): void {
        openTab({
            app: this.plugin.app,
            custom: {
                icon: "iconLanguageLearner",
                title: this.plugin.i18n.pluginName || "语言学习",
                data: {
                    initialText: text,
                },
                id: this.plugin.name + TAB_TYPE,
            },
        });
    }

    /** 打开学习器 Tab 并直接进入书籍阅读 */
    private openLearnerWithBook(bookId: number): void {
        openTab({
            app: this.plugin.app,
            custom: {
                icon: "iconLanguageLearner",
                title: this.plugin.i18n.pluginName || "语言学习",
                data: {
                    initialBookId: bookId,
                },
                id: this.plugin.name + TAB_TYPE,
            },
        });
    }

}
