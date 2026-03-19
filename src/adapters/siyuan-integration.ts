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
import { showMessage } from "siyuan";
import { getBlockAttrs } from "@/adapters/kernel-gateway";
import { languageRepository } from "@/adapters/repositories/language-repository";
import { protyleHighlighter } from "@/adapters/protyle-highlight";
import { ProtyleManager } from "@/adapters/protyle-manager";
import { immersiveReaderManager } from "@/adapters/immersive-reader";
import { publishPanelContext } from "@/ui/store/panel-context";

const ATTR_PREFIX = "custom-ll-";
const ATTR_LANGUAGE = `${ATTR_PREFIX}language`;
const MAX_LOOKUP_TEXT_LENGTH = 100;

type LookupSource = "selection" | "context-menu" | "token-click" | "manual-input";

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
        immersiveReaderManager.setLookupHandler(({ text, protyle, blockId }) => {
            void this.lookupWord(text, {
                source: "token-click",
                protyle,
                blockId,
            });
        });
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
        this.plugin.eventBus.off("loaded-protyle-static", this.handleImmersiveProtyleReady as any);
        this.plugin.eventBus.off("loaded-protyle-dynamic", this.handleImmersiveProtyleReady as any);
        this.plugin.eventBus.off("switch-protyle", this.protyleManager.onProtyleReady as any);
        this.plugin.eventBus.off("switch-protyle", this.handleImmersiveProtyleReady as any);
        this.plugin.eventBus.off("destroy-protyle", this.protyleManager.onProtyleDestroy as any);
        this.plugin.eventBus.off("destroy-protyle", this.handleImmersiveProtyleDestroy as any);
        this.protyleManager.destroyAll();
        immersiveReaderManager.setLookupHandler(null);
        immersiveReaderManager.destroyAll();

        if (this.mouseupHandler) {
            document.removeEventListener("mouseup", this.mouseupHandler);
            this.mouseupHandler = null;
        }
    }

    // ======================== 块菜单集成 ========================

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
                    showMessage("当前版本保留原学习中心入口，沉浸式阅读请使用面包屑按钮", 2500);
                },
            });
        };

        this.plugin.eventBus.on("click-blockicon", handler as any);
        this.boundHandlers.set("click-blockicon", handler as any);
    }

    // ======================== 文档标题菜单集成 ========================

    private registerTitleIconMenu(): void {
        const handler = (e: CustomEvent<{
            menu: { addItem: (option: IMenu) => void; addSeparator: () => void };
            protyle: IProtyle;
            data: { id: string; name: string; rootID: string };
        }>) => {
            const { menu, protyle } = e.detail;

            menu.addSeparator();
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
            menu.addItem({
                icon: "iconLanguageLearnerImmersive",
                label: "切换沉浸式阅读",
                click: () => {
                    immersiveReaderManager.toggle(protyle);
                },
            });
        };

        this.plugin.eventBus.on("click-editortitleicon", handler as any);
        this.boundHandlers.set("click-editortitleicon", handler as any);
    }

    // ======================== 右键内容菜单集成 ========================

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
                    void this.lookupWord(selectedText, {
                        source: "context-menu",
                        protyle: e.detail.protyle,
                    });
                },
            });
        };

        this.plugin.eventBus.on("open-menu-content", handler as any);
        this.boundHandlers.set("open-menu-content", handler as any);
    }

    // ======================== Protyle 加载监听 ========================

    private registerProtyleLoad(): void {
        const handler = (e: CustomEvent<{ protyle: IProtyle }>) => {
            const { protyle } = e.detail;
            this.tryHighlightProtyle(protyle);
        };

        this.plugin.eventBus.on("loaded-protyle-static", handler as any);
        this.boundHandlers.set("loaded-protyle-static", handler as any);
    }

    private handleImmersiveProtyleReady = ({ detail }: { detail: { protyle: IProtyle } }) => {
        immersiveReaderManager.syncProtyle(detail.protyle);
    };

    private handleImmersiveProtyleDestroy = ({ detail }: { detail: { protyle: IProtyle } }) => {
        immersiveReaderManager.destroyProtyle(detail.protyle);
    };

    private registerProtyleLifecycle(): void {
        this.plugin.eventBus.on("loaded-protyle-static", this.protyleManager.onProtyleReady as any);
        this.plugin.eventBus.on("switch-protyle", this.protyleManager.onProtyleReady as any);
        this.plugin.eventBus.on("destroy-protyle", this.protyleManager.onProtyleDestroy as any);

        this.plugin.eventBus.on("loaded-protyle-static", this.handleImmersiveProtyleReady as any);
        this.plugin.eventBus.on("loaded-protyle-dynamic", this.handleImmersiveProtyleReady as any);
        this.plugin.eventBus.on("switch-protyle", this.handleImmersiveProtyleReady as any);
        this.plugin.eventBus.on("destroy-protyle", this.handleImmersiveProtyleDestroy as any);
    }

    // ======================== 命令注册 ========================

    private registerCommands(): void {
        this.plugin.addCommand({
            langKey: "scanDocument",
            langText: "扫描当前文档生词",
            hotkey: "⇧⌘S",
            editorCallback: (protyle: IProtyle) => {
                const rootId = protyle.block?.rootID;
                if (!rootId) return;
                this.highlightDocument(protyle);
            },
        });

        this.plugin.addCommand({
            langKey: "toggleImmersiveReading",
            langText: "切换沉浸式阅读",
            hotkey: "⇧⌥⌘I",
            editorCallback: (protyle: IProtyle) => {
                immersiveReaderManager.toggle(protyle);
            },
        });
    }

    // ======================== 划词查询 ========================

    private registerWordSelectionLookup(): void {
        this.mouseupHandler = (e: MouseEvent) => {
            const modifierKey = this.plugin.data["ll-config"]?.wordLookupModifier || "none";
            if (modifierKey === "none") return;

            const isModifierPressed =
                (modifierKey === "ctrl" && e.ctrlKey) ||
                (modifierKey === "alt" && e.altKey) ||
                (modifierKey === "meta" && e.metaKey);

            if (!isModifierPressed) return;

            const selection = window.getSelection();
            if (!selection || selection.isCollapsed) return;

            const selectedText = selection.toString().trim();
            if (!this.isLookupTextValid(selectedText)) return;

            e.preventDefault();
            const target = e.target instanceof HTMLElement ? e.target.closest("[data-node-id]") as HTMLElement | null : null;
            const blockId = target?.getAttribute("data-node-id") ?? null;
            const activeProtyle = (window as any).siyuan?.mobile?.editor?.protyle ?? null;
            void this.lookupWord(selectedText, {
                source: "selection",
                protyle: activeProtyle,
                blockId,
            });
        };

        document.addEventListener("mouseup", this.mouseupHandler);
    }

    // ======================== 业务逻辑 ========================

    private async highlightDocument(protyle: IProtyle): Promise<void> {
        try {
            const languages = await languageRepository.getAll();
            protyleHighlighter.setLanguages(languages);
            await protyleHighlighter.highlightProtyle(protyle, languages);
            showMessage("已高亮文档生词", 2000);
        } catch (err) {
            console.error("高亮文档失败:", err);
            showMessage("高亮文档失败", 3000, "error");
        }
    }

    private async tryHighlightProtyle(protyle: IProtyle): Promise<void> {
        try {
            const rootId = protyle.block?.rootID;
            if (!rootId) return;
            const attrs = await getBlockAttrs(rootId);
            if (attrs?.["custom-ling"] !== "true") return;
            const languages = await languageRepository.getAll();
            protyleHighlighter.setLanguages(languages);
            await protyleHighlighter.highlightProtyle(protyle, languages);
        } catch (err) {
            console.warn("自动高亮失败:", err);
        }
    }

    private async lookupWord(
        text: string,
        meta?: {
            source?: LookupSource;
            protyle?: IProtyle;
            blockId?: string | null;
        }
    ): Promise<void> {
        const normalized = text.trim();
        if (!normalized) return;

        const docId = meta?.protyle?.block?.rootID ?? null;
        const blockId = meta?.blockId ?? null;
        const languageId = await this.resolveLanguageId(meta?.protyle, docId);

        publishPanelContext({
            text: normalized,
            normalizedText: normalized.toLowerCase(),
            source: meta?.source ?? "context-menu",
            languageId,
            blockId,
            docId,
        });
    }

    private isLookupTextValid(text: string): boolean {
        if (!text) return false;
        return text.length <= MAX_LOOKUP_TEXT_LENGTH;
    }

    private async resolveLanguageId(protyle?: IProtyle, docId?: string | null): Promise<number | null> {
        const targetId = docId ?? protyle?.block?.rootID;
        if (!targetId) return null;
        try {
            const attrs = await getBlockAttrs(targetId);
            const rawLanguageId = attrs?.[ATTR_LANGUAGE];
            if (!rawLanguageId) return null;
            const languageId = Number(rawLanguageId);
            return Number.isFinite(languageId) ? languageId : null;
        } catch (err) {
            console.warn("解析上下文语言失败:", err);
            return null;
        }
    }
}
