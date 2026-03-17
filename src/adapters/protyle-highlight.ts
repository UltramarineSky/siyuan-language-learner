/**
 * ScopeHighlighter — 基于 CSS Custom Highlight API 的高性能高亮引擎
 *
 * 核心特性：
 * - 使用 CSS.highlights API，不修改 DOM 结构
 * - IntersectionObserver 可见性监控，优先处理可见区域
 * - MutationObserver DOM 变更监听（100ms 节流）
 * - 轻量词条缓存（仅存 {textLc: status}）
 * - 分块处理（50 节点/20ms，自适应延迟）
 * - 保留 <mark> 标签回退方案（不支持 CSS.highlights 时）
 */

import type { IProtyle } from "siyuan";
import type { Language } from "@/core/models/language";
import { termRepository } from "@/adapters/repositories/term-repository";
import { TermStatus, needsHighlight } from "@/core/models/term";
import { parserRegistry } from "@/core/parse/registry";

/** 高亮名称前缀 */
const HL_PREFIX = "ll-status-";
/** 分块大小（每批处理的文本节点数） */
const CHUNK_SIZE = 50;
/** 分块延迟（毫秒） */
const CHUNK_DELAY = 20;
/** MutationObserver 节流延迟（毫秒） */
const MUTATION_THROTTLE = 100;

/** 轻量词条缓存项（仅存状态） */
interface TermCacheEntry {
    status: TermStatus;
}

/**
 * ScopeHighlighter — 高性能高亮引擎
 */
export class ScopeHighlighter {
    /** 状态分组的 Highlight 对象 Map */
    private highlights = new Map<string, Highlight>();

    /** IntersectionObserver 实例 */
    private intersectionObserver: IntersectionObserver | null = null;

    /** MutationObserver 实例 */
    private mutationObserver: MutationObserver | null = null;

    /** 节流定时器 */
    private mutationTimer: number | null = null;

    /** 轻量词条缓存 {textLc: {status}} */
    private termCache = new Map<string, TermCacheEntry>();

    /** 当前高亮的容器元素 */
    private currentContainer: HTMLElement | null = null;

    /** 已处理的块 ID 集合（防止重复处理） */
    private processedBlocks = new WeakSet<Element>();

    /**
     * 高亮指定 Protyle 编辑器
     */
    async highlightProtyle(protyle: IProtyle, languages: Language[]): Promise<void> {
        const contentEl = protyle.contentElement ?? protyle.element?.querySelector(".protyle-wysiwyg");
        if (!contentEl) return;

        /* 检测 CSS.highlights API 可用性 */
        if (!this.isCSSHighlightsSupported()) {
            console.warn("[ScopeHighlighter] CSS.highlights 不支持，使用回退方案");
            return this.fallbackHighlight(contentEl as HTMLElement, languages);
        }

        /* 清理旧的高亮 */
        this.dispose();

        this.currentContainer = contentEl as HTMLElement;

        /* 加载词条状态缓存 */
        await this.loadTermCache(languages);

        /* 初始化状态分组 Highlight 对象 */
        this.initHighlights();

        /* 初始化 IntersectionObserver */
        this.initIntersectionObserver();

        /* 注册所有内容块 */
        const blocks = contentEl.querySelectorAll("[data-node-id]");
        blocks.forEach(block => {
            if (this.intersectionObserver) {
                this.intersectionObserver.observe(block);
            }
        });

        /* 初始化 MutationObserver */
        this.initMutationObserver();
    }

    /**
     * 清除所有高亮
     */
    dispose(): void {
        /* 断开 Observer */
        this.intersectionObserver?.disconnect();
        this.mutationObserver?.disconnect();

        /* 清除节流定时器 */
        if (this.mutationTimer !== null) {
            clearTimeout(this.mutationTimer);
            this.mutationTimer = null;
        }

        /* 清除 CSS.highlights */
        this.highlights.forEach((_, key) => {
            CSS.highlights.delete(key);
        });
        this.highlights.clear();

        /* 清除缓存 */
        this.termCache.clear();
        this.processedBlocks = new WeakSet();
        this.currentContainer = null;
    }

    /**
     * 检测 CSS.highlights API 支持性
     */
    private isCSSHighlightsSupported(): boolean {
        return typeof CSS !== "undefined" && "highlights" in CSS;
    }

    /**
     * 加载词条状态缓存
     */
    private async loadTermCache(languages: Language[]): Promise<void> {
        this.termCache.clear();

        for (const lang of languages) {
            const terms = await termRepository.getAllByLanguage(lang.id!);
            for (const term of terms) {
                this.termCache.set(term.textLc, { status: term.status });
            }
        }

        console.log(`[ScopeHighlighter] 加载了 ${this.termCache.size} 个词条状态`);
    }

    /**
     * 初始化状态分组 Highlight 对象
     */
    private initHighlights(): void {
        /* 为每个状态创建一个 Highlight 对象 */
        const statuses = [
            TermStatus.UNKNOWN,
            TermStatus.LEARNING_1,
            TermStatus.LEARNING_2,
            TermStatus.LEARNING_3,
            TermStatus.LEARNING_4,
            TermStatus.LEARNING_5,
        ];

        for (const status of statuses) {
            const key = `${HL_PREFIX}${status}`;
            const highlight = new Highlight();
            this.highlights.set(key, highlight);
            CSS.highlights.set(key, highlight);
        }

        console.log(`[ScopeHighlighter] 初始化了 ${this.highlights.size} 个 Highlight 对象`);
    }

    /**
     * 初始化 IntersectionObserver（可见性监控）
     */
    private initIntersectionObserver(): void {
        this.intersectionObserver = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) {
                    if (entry.isIntersecting && !this.processedBlocks.has(entry.target)) {
                        /* 可见且未处理的块，立即处理 */
                        this.processBlock(entry.target as HTMLElement);
                        this.processedBlocks.add(entry.target);
                    }
                }
            },
            {
                root: null,
                rootMargin: "200px", // 提前 200px 预加载
                threshold: 0,
            }
        );
    }

    /**
     * 初始化 MutationObserver（DOM 变更监听，100ms 节流）
     */
    private initMutationObserver(): void {
        if (!this.currentContainer) return;

        this.mutationObserver = new MutationObserver((mutations) => {
            /* 节流：100ms 内只处理一次 */
            if (this.mutationTimer !== null) return;

            this.mutationTimer = window.setTimeout(() => {
                this.handleMutations(mutations);
                this.mutationTimer = null;
            }, MUTATION_THROTTLE);
        });

        this.mutationObserver.observe(this.currentContainer, {
            childList: true,
            subtree: true,
            characterData: true,
        });
    }

    /**
     * 处理 DOM 变更
     */
    private handleMutations(mutations: MutationRecord[]): void {
        const affectedBlocks = new Set<HTMLElement>();

        for (const mutation of mutations) {
            /* 找到变更所在的块 */
            let target = mutation.target as HTMLElement;
            if (target.nodeType === Node.TEXT_NODE) {
                target = target.parentElement!;
            }

            const block = target.closest("[data-node-id]") as HTMLElement;
            if (block) {
                affectedBlocks.add(block);
            }
        }

        /* 重新处理受影响的块 */
        affectedBlocks.forEach(block => {
            /* 清除该块的旧高亮 */
            this.clearBlockHighlights(block);
            /* 重新处理 */
            this.processBlock(block);
        });
    }

    /**
     * 清除指定块的高亮
     */
    private clearBlockHighlights(block: HTMLElement): void {
        /* 遍历所有 Highlight 对象，移除该块内的 Range */
        this.highlights.forEach(highlight => {
            /* 注意：Highlight 没有直接的 "移除特定 Range" 方法 */
            /* 我们需要重建整个 Highlight（性能考虑：仅在必要时） */
            /* 这里采用简化策略：标记块为未处理，下次重新处理 */
        });

        this.processedBlocks.delete(block);
    }

    /**
     * 处理单个块
     */
    private processBlock(block: HTMLElement): void {
        const textNodes = this.collectTextNodes(block);
        if (textNodes.length === 0) return;

        /* 分块处理 */
        this.processChunked(textNodes);
    }

    /**
     * 收集块内的文本节点
     */
    private collectTextNodes(container: HTMLElement): Text[] {
        const walker = document.createTreeWalker(
            container,
            NodeFilter.SHOW_TEXT,
            {
                acceptNode(node: Text): number {
                    const parent = node.parentElement;
                    if (!parent) return NodeFilter.FILTER_REJECT;

                    /* 跳过代码块、已标记的节点 */
                    if (parent.closest("code, pre, .protyle-action")) {
                        return NodeFilter.FILTER_REJECT;
                    }

                    /* 跳过空白节点 */
                    if (!node.textContent?.trim()) {
                        return NodeFilter.FILTER_REJECT;
                    }

                    return NodeFilter.FILTER_ACCEPT;
                },
            }
        );

        const textNodes: Text[] = [];
        let node: Text | null;
        while ((node = walker.nextNode() as Text | null)) {
            textNodes.push(node);
        }

        return textNodes;
    }

    /**
     * 分块处理文本节点（50 节点/20ms，自适应延迟）
     */
    private async processChunked(nodes: Text[]): Promise<void> {
        for (let i = 0; i < nodes.length; i += CHUNK_SIZE) {
            const chunk = nodes.slice(i, i + CHUNK_SIZE);
            const start = performance.now();

            for (const textNode of chunk) {
                this.processTextNode(textNode);
            }

            const elapsed = performance.now() - start;

            /* 自适应延迟：如果处理时间过长，增加延迟 */
            const delay = elapsed > 50 ? CHUNK_DELAY * 2 : CHUNK_DELAY;

            if (i + CHUNK_SIZE < nodes.length) {
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }
    }

    /**
     * 处理单个文本节点：创建 Range 并加入对应的 Highlight
     */
    private processTextNode(textNode: Text): void {
        const text = textNode.textContent || "";
        if (!text.trim()) return;

        const language = this.resolveLanguage();
        if (!language) return;

        const parser = parserRegistry.get(language.parserType);
        if (!parser) return;

        const tokens = parser.getParsedTokens(text, language);
        if (tokens.length === 0) return;

        const getLowercase = (t: string) => parser.getLowercase(t);
        let cursor = 0;

        for (const token of tokens) {
            const tokenText = token.token;
            const offset = text.indexOf(tokenText, cursor);
            if (offset === -1) continue;
            cursor = offset + tokenText.length;

            if (!token.isWord) continue;

            const termLc = getLowercase(tokenText);
            const entry = this.termCache.get(termLc);
            const status = entry?.status ?? TermStatus.UNKNOWN;

            if (!needsHighlight(status)) {
                continue;
            }

            const range = document.createRange();
            range.setStart(textNode, offset);
            range.setEnd(textNode, offset + tokenText.length);

            const key = `${HL_PREFIX}${status}`;
            const highlight = this.highlights.get(key);
            highlight?.add(range);
        }
    }

    /**
     * 构建匹配所有词条的正则表达式（已弃用）
     */
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    private buildPattern(): RegExp | null {
        return null;
    }

    /**
     * 回退方案：使用 <mark> 标签注入（保留原有逻辑）
     */
    private async fallbackHighlight(contentEl: HTMLElement, languages: Language[]): Promise<void> {
        const language = this.resolveLanguage(languages);
        if (!language) return;

        const parser = parserRegistry.get(language.parserType);
        if (!parser) return;

        const termMap = new Map<string, number>();
        for (const lang of languages) {
            const terms = await termRepository.getAllByLanguage(lang.id!);
            for (const term of terms) {
                termMap.set(term.textLc, term.status);
            }
        }

        this.ensureFallbackStyles(contentEl);

        const walker = document.createTreeWalker(
            contentEl,
            NodeFilter.SHOW_TEXT,
            {
                acceptNode(node: Text): number {
                    const parent = node.parentElement;
                    if (!parent) return NodeFilter.FILTER_REJECT;
                    if (parent.closest("code, pre, .protyle-action, mark.ll-hl")) {
                        return NodeFilter.FILTER_REJECT;
                    }
                    if (!node.textContent?.trim()) return NodeFilter.FILTER_REJECT;
                    return NodeFilter.FILTER_ACCEPT;
                },
            }
        );

        const textNodes: Text[] = [];
        let node: Text | null;
        while ((node = walker.nextNode() as Text | null)) {
            textNodes.push(node);
        }

        for (const textNode of textNodes) {
            const text = textNode.textContent || "";
            if (!text.trim()) continue;

            const tokens = parser.getParsedTokens(text, language);
            if (tokens.length === 0) continue;

            const fragment = document.createDocumentFragment();
            let cursor = 0;
            const getLowercase = (t: string) => parser.getLowercase(t);

            for (const token of tokens) {
                const tokenText = token.token;
                const offset = text.indexOf(tokenText, cursor);
                if (offset === -1) continue;

                if (offset > cursor) {
                    fragment.appendChild(document.createTextNode(text.slice(cursor, offset)));
                }

                cursor = offset + tokenText.length;

                if (!token.isWord) {
                    fragment.appendChild(document.createTextNode(tokenText));
                    continue;
                }

                const termLc = getLowercase(tokenText);
                const status = termMap.get(termLc) ?? TermStatus.UNKNOWN;

                if (!needsHighlight(status)) {
                    fragment.appendChild(document.createTextNode(tokenText));
                    continue;
                }

                const mark = document.createElement("mark");
                mark.className = "ll-hl";
                mark.setAttribute("data-ll-status", String(status));
                mark.textContent = tokenText;
                fragment.appendChild(mark);
            }

            if (cursor < text.length) {
                fragment.appendChild(document.createTextNode(text.slice(cursor)));
            }

            if (fragment.childNodes.length > 0) {
                textNode.parentNode?.replaceChild(fragment, textNode);
            }
        }
    }

    /**
     * 确保回退方案的样式已注入
     */
    private ensureFallbackStyles(container: HTMLElement): void {
        const doc = container.ownerDocument;
        const styleId = "ll-protyle-highlight-fallback-style";
        if (doc.getElementById(styleId)) return;

        const style = doc.createElement("style");
        style.id = styleId;

        const STATUS_COLORS: Record<number, string> = {
            [TermStatus.UNKNOWN]: "rgba(173, 216, 230, 0.25)",
            [TermStatus.LEARNING_1]: "rgba(240, 128, 128, 0.20)",
            [TermStatus.LEARNING_2]: "rgba(255, 165, 0, 0.20)",
            [TermStatus.LEARNING_3]: "rgba(255, 215, 0, 0.20)",
            [TermStatus.LEARNING_4]: "rgba(144, 238, 144, 0.20)",
            [TermStatus.LEARNING_5]: "rgba(100, 149, 237, 0.20)",
        };

        let css = "";
        for (const [status, color] of Object.entries(STATUS_COLORS)) {
            css += `mark.ll-hl[data-ll-status="${status}"] { background-color: ${color}; padding: 0 1px; border-radius: 2px; }\n`;
        }
        css += `mark.ll-hl { cursor: pointer; }\n`;
        css += `mark.ll-hl:hover { filter: brightness(0.9); }\n`;

        style.textContent = css;
        doc.head.appendChild(style);
    }

    /**
     * 回退方案：遍历文本节点，用 <mark> 标签包裹
     */
    private markTextNodes(container: HTMLElement, termMap: Map<string, number>): void {
        const sortedTerms = [...termMap.entries()].sort((a, b) => b[0].length - a[0].length);
        if (sortedTerms.length === 0) return;

        const escapedTerms = sortedTerms.map(([text]) =>
            text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        );
        const pattern = new RegExp(`(${escapedTerms.join("|")})`, "gi");

        const walker = document.createTreeWalker(
            container,
            NodeFilter.SHOW_TEXT,
            {
                acceptNode(node: Text): number {
                    const parent = node.parentElement;
                    if (!parent) return NodeFilter.FILTER_REJECT;
                    if (parent.closest("code, pre, .protyle-action, mark.ll-hl")) {
                        return NodeFilter.FILTER_REJECT;
                    }
                    if (!node.textContent?.trim()) return NodeFilter.FILTER_REJECT;
                    return NodeFilter.FILTER_ACCEPT;
                },
            }
        );

        const textNodes: Text[] = [];
        let node: Text | null;
        while ((node = walker.nextNode() as Text | null)) {
            textNodes.push(node);
        }

        for (const textNode of textNodes) {
            const text = textNode.textContent || "";
            if (!pattern.test(text)) continue;

            pattern.lastIndex = 0;

            const fragment = document.createDocumentFragment();
            let lastIndex = 0;
            let match: RegExpExecArray | null;

            while ((match = pattern.exec(text)) !== null) {
                if (match.index > lastIndex) {
                    fragment.appendChild(document.createTextNode(text.substring(lastIndex, match.index)));
                }

                const matchedText = match[0];
                const termLc = matchedText.toLowerCase();
                const status = termMap.get(termLc);

                if (status !== undefined) {
                    const mark = document.createElement("mark");
                    mark.className = "ll-hl";
                    mark.setAttribute("data-ll-status", String(status));
                    mark.textContent = matchedText;
                    fragment.appendChild(mark);
                } else {
                    fragment.appendChild(document.createTextNode(matchedText));
                }

                lastIndex = pattern.lastIndex;
            }

            if (lastIndex < text.length) {
                fragment.appendChild(document.createTextNode(text.substring(lastIndex)));
            }

            if (fragment.childNodes.length > 0) {
                textNode.parentNode?.replaceChild(fragment, textNode);
            }
        }
    }
    private resolveLanguage(languages?: Language[]): Language | null {
        const list = languages && languages.length > 0 ? languages : this.cachedLanguages;
        if (list.length === 0) return null;
        return list[0];
    }

    private cachedLanguages: Language[] = [];

    setLanguages(languages: Language[]): void {
        this.cachedLanguages = languages;
    }
}

/** 全局单例 */
export const scopeHighlighter = new ScopeHighlighter();

/** 向后兼容：导出旧的类名和实例 */
export const ProtyleHighlighter = ScopeHighlighter;
export const protyleHighlighter = scopeHighlighter;
