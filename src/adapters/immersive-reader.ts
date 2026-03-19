import type { IProtyle } from "siyuan";
import { scopeHighlighter } from "@/adapters/protyle-highlight";

export interface ImmersiveReadingConfig {
    enabledByDefault: boolean;
    focusBlockCount: number;
    nearOpacity: number;
    farOpacity: number;
    autoCenter: boolean;
    wheelThrottleMs: number;
}

export const DEFAULT_IMMERSIVE_READING_CONFIG: ImmersiveReadingConfig = {
    enabledByDefault: false,
    focusBlockCount: 5,
    nearOpacity: 0.55,
    farOpacity: 0.18,
    autoCenter: true,
    wheelThrottleMs: 120,
};

const IMMERSIVE_BUTTON_TYPE = "ll-immersive-reading";
const IMMERSIVE_BUTTON_CLASS = "block__icon fn__flex-center ariaLabel";
const IMMERSIVE_CONTAINER_CLASS = "ll-immersive-container";
const IMMERSIVE_BLOCK_CLASS = "ll-immersive-block";
const IMMERSIVE_FOCUS_CLASS = "ll-immersive-block--focus";
const IMMERSIVE_NEAR_CLASS = "ll-immersive-block--near";
const IMMERSIVE_FAR_CLASS = "ll-immersive-block--far";
const IMMERSIVE_HIDDEN_CLASS = "ll-immersive-block--hidden";
const IMMERSIVE_ACTIVE_BUTTON_CLASS = "ll-immersive-button--active";
const DEFAULT_BUTTON_LABEL = "沉浸式阅读";
const EXIT_BUTTON_LABEL = "退出沉浸式阅读";
const MIN_LOOKUP_TEXT_LENGTH = 1;
const MAX_LOOKUP_TEXT_LENGTH = 100;
const INLINE_LOOKUP_SELECTOR = "span[data-type='text'], span[data-type='code'], span[data-type='a']";

const SELECTORS = {
    content: ".protyle-content",
    wysiwyg: ".protyle-wysiwyg",
    breadcrumb: ".protyle-breadcrumb",
    block: "[data-node-id]",
};

type ImmersiveLookupHandler = (options: {
    text: string;
    protyle: IProtyle;
    blockId: string | null;
}) => void;

type ImmersiveState = {
    rootId: string;
    protyle: IProtyle;
    contentElement: HTMLElement;
    wysiwygElement: HTMLElement;
    breadcrumb: HTMLElement;
    button: HTMLButtonElement;
    blocks: HTMLElement[];
    focusIndex: number;
    appliedWindow: Map<HTMLElement, string>;
    pendingWheelDirection: number;
    wheelRafId: number | null;
    clickHandler: (event: MouseEvent) => void;
    selectionHandler: () => void;
    wheelHandler: (event: WheelEvent) => void;
    active: boolean;
};

let immersiveReadingConfig: ImmersiveReadingConfig = {
    ...DEFAULT_IMMERSIVE_READING_CONFIG,
};

export function setImmersiveReadingConfig(config: ImmersiveReadingConfig): void {
    immersiveReadingConfig = normalizeConfig(config);
    applyImmersiveCssVariables(immersiveReadingConfig);
}

function normalizeConfig(config: ImmersiveReadingConfig): ImmersiveReadingConfig {
    return {
        enabledByDefault: Boolean(config.enabledByDefault),
        focusBlockCount: clampInteger(config.focusBlockCount, 1, 9),
        nearOpacity: clampNumber(config.nearOpacity, 0.2, 1),
        farOpacity: clampNumber(config.farOpacity, 0.05, 0.8),
        autoCenter: Boolean(config.autoCenter),
        wheelThrottleMs: clampInteger(config.wheelThrottleMs, 40, 1000),
    };
}

function clampNumber(value: number, min: number, max: number): number {
    if (Number.isNaN(value)) return min;
    return Math.min(max, Math.max(min, value));
}

function clampInteger(value: number, min: number, max: number): number {
    return Math.round(clampNumber(value, min, max));
}

function applyImmersiveCssVariables(config: ImmersiveReadingConfig): void {
    const root = document.documentElement;
    root.style.setProperty("--ll-immersive-near-opacity", String(config.nearOpacity));
    root.style.setProperty("--ll-immersive-far-opacity", String(config.farOpacity));
}

export class ImmersiveReaderManager {
    private states = new Map<string, ImmersiveState>();
    private lookupHandler: ImmersiveLookupHandler | null = null;

    init(config?: Partial<ImmersiveReadingConfig>): void {
        setImmersiveReadingConfig({
            ...DEFAULT_IMMERSIVE_READING_CONFIG,
            ...(config || {}),
        });
    }

    setLookupHandler(handler: ImmersiveLookupHandler | null): void {
        this.lookupHandler = handler;
    }

    syncProtyle(protyle: IProtyle): void {
        const rootId = protyle.block?.rootID;
        if (!rootId) return;

        const contentElement = this.getContentElement(protyle);
        const wysiwygElement = this.getWysiwygElement(protyle);
        const breadcrumb = this.getBreadcrumb(protyle);
        if (!contentElement || !wysiwygElement || !breadcrumb) return;

        const blocks = this.collectBlocks(wysiwygElement);
        const existing = this.states.get(rootId);
        if (existing) {
            existing.protyle = protyle;
            existing.contentElement = contentElement;
            existing.wysiwygElement = wysiwygElement;
            existing.breadcrumb = breadcrumb;
            existing.blocks = blocks;
            this.ensureButton(existing);
            if (existing.active) {
                this.applyFocusState(existing);
            }
            return;
        }

        const state = this.createState(rootId, protyle, contentElement, wysiwygElement, breadcrumb, blocks);
        this.states.set(rootId, state);
        this.ensureButton(state);
        this.attachStateListeners(state);

        if (immersiveReadingConfig.enabledByDefault) {
            this.enter(rootId);
        }
    }

    destroyProtyle(protyle: IProtyle): void {
        const rootId = protyle.block?.rootID;
        if (!rootId) return;
        const state = this.states.get(rootId);
        if (!state) return;
        this.teardownState(state);
        this.states.delete(rootId);
    }

    destroyAll(): void {
        for (const state of this.states.values()) {
            this.teardownState(state);
        }
        this.states.clear();
    }

    toggle(protyle: IProtyle): void {
        const rootId = protyle.block?.rootID;
        if (!rootId) return;
        this.syncProtyle(protyle);
        const state = this.states.get(rootId);
        if (!state) return;
        if (state.active) {
            this.exit(rootId);
            return;
        }
        this.enter(rootId);
    }

    updateConfig(config: ImmersiveReadingConfig): void {
        setImmersiveReadingConfig(config);
        for (const state of this.states.values()) {
            state.blocks = this.collectBlocks(state.wysiwygElement);
            if (state.active) {
                this.applyFocusState(state);
            }
        }
    }

    private createState(
        rootId: string,
        protyle: IProtyle,
        contentElement: HTMLElement,
        wysiwygElement: HTMLElement,
        breadcrumb: HTMLElement,
        blocks: HTMLElement[]
    ): ImmersiveState {
        const state: ImmersiveState = {
            rootId,
            protyle,
            contentElement,
            wysiwygElement,
            breadcrumb,
            button: this.createButton(),
            blocks,
            focusIndex: 0,
            appliedWindow: new Map<HTMLElement, string>(),
            pendingWheelDirection: 0,
            wheelRafId: null,
            clickHandler: (event: MouseEvent) => this.handlePointerUpdate(rootId, event),
            selectionHandler: () => this.handleSelectionChange(rootId),
            wheelHandler: (event: WheelEvent) => this.handleWheel(rootId, event),
            active: false,
        };
        return state;
    }

    private ensureButton(state: ImmersiveState): void {
        const existingButton = state.breadcrumb.querySelector<HTMLButtonElement>(`[data-type="${IMMERSIVE_BUTTON_TYPE}"]`);
        if (existingButton) {
            state.button = existingButton;
            this.updateButtonState(state);
            return;
        }

        const button = this.createButton();
        button.addEventListener("click", (event) => {
            event.preventDefault();
            event.stopPropagation();
            this.toggle(state.protyle);
        });
        state.button = button;

        const anchor = state.breadcrumb.querySelector('[data-type="exit-focus"]')
            || state.breadcrumb.querySelector('[data-type="readonly"]')
            || state.breadcrumb.lastElementChild;
        if (!anchor) return;
        anchor.insertAdjacentElement("afterend", button);
        this.updateButtonState(state);
    }

    private createButton(): HTMLButtonElement {
        const button = document.createElement("button");
        button.className = IMMERSIVE_BUTTON_CLASS;
        button.setAttribute("data-type", IMMERSIVE_BUTTON_TYPE);
        button.setAttribute("aria-label", DEFAULT_BUTTON_LABEL);
        button.innerHTML = `<svg><use xlink:href="#iconLanguageLearnerImmersive"></use></svg>`;
        return button;
    }

    private attachStateListeners(state: ImmersiveState): void {
        state.wysiwygElement.addEventListener("click", state.clickHandler);
        document.addEventListener("selectionchange", state.selectionHandler);
    }

    private detachStateListeners(state: ImmersiveState): void {
        state.contentElement.removeEventListener("wheel", state.wheelHandler);
        state.wysiwygElement.removeEventListener("click", state.clickHandler);
        document.removeEventListener("selectionchange", state.selectionHandler);
    }

    private enter(rootId: string): void {
        const state = this.states.get(rootId);
        if (!state) return;
        state.blocks = this.collectBlocks(state.wysiwygElement);
        if (state.blocks.length === 0) return;
        state.focusIndex = this.getClosestBlockIndex(state);
        state.active = true;
        state.contentElement.classList.add(IMMERSIVE_CONTAINER_CLASS);
        state.contentElement.addEventListener("wheel", state.wheelHandler, { passive: false });
        this.applyFocusState(state);
        this.updateButtonState(state);
    }

    private exit(rootId: string): void {
        const state = this.states.get(rootId);
        if (!state) return;
        state.active = false;
        state.contentElement.classList.remove(IMMERSIVE_CONTAINER_CLASS);
        state.contentElement.removeEventListener("wheel", state.wheelHandler);
        if (state.wheelRafId !== null) {
            clearTimeout(state.wheelRafId);
            state.wheelRafId = null;
        }
        state.pendingWheelDirection = 0;
        this.resetBlocks(state.blocks);
        state.appliedWindow.clear();
        scopeHighlighter.setActiveBlocks(null);
        this.updateButtonState(state);
    }

    private teardownState(state: ImmersiveState): void {
        this.exit(state.rootId);
        this.detachStateListeners(state);
        state.button.remove();
    }

    private updateButtonState(state: ImmersiveState): void {
        state.button.setAttribute("aria-label", state.active ? EXIT_BUTTON_LABEL : DEFAULT_BUTTON_LABEL);
        state.button.classList.toggle(IMMERSIVE_ACTIVE_BUTTON_CLASS, state.active);
        state.button.innerHTML = state.active
            ? `<svg><use xlink:href="#iconLanguageLearnerImmersiveExit"></use></svg>`
            : `<svg><use xlink:href="#iconLanguageLearnerImmersive"></use></svg>`;
    }

    private handleWheel(rootId: string, event: WheelEvent): void {
        const state = this.states.get(rootId);
        if (!state || !state.active) return;
        if (Math.abs(event.deltaY) < 4) return;

        event.preventDefault();
        state.pendingWheelDirection = event.deltaY > 0 ? 1 : -1;
        if (state.wheelRafId !== null) {
            return;
        }

        state.wheelRafId = window.setTimeout(() => {
            state.wheelRafId = null;
            const nextIndex = clampInteger(
                state.focusIndex + state.pendingWheelDirection,
                0,
                Math.max(state.blocks.length - 1, 0)
            );
            state.pendingWheelDirection = 0;
            if (nextIndex === state.focusIndex) return;
            state.focusIndex = nextIndex;
            this.applyFocusState(state);
        }, immersiveReadingConfig.wheelThrottleMs);
    }

    private handlePointerUpdate(rootId: string, event: MouseEvent): void {
        const state = this.states.get(rootId);
        if (!state || !state.active) return;
        this.syncFocusByTarget(state, event.target);
        this.lookupByClick(state, event);
    }

    private handleSelectionChange(rootId: string): void {
        const state = this.states.get(rootId);
        if (!state || !state.active) return;
        const selection = window.getSelection();
        if (!selection || selection.rangeCount === 0) return;
        const range = selection.getRangeAt(0);
        const block = this.findCurrentBlock(range.startContainer);
        if (!block) return;
        if (!state.wysiwygElement.contains(block)) return;
        const index = state.blocks.indexOf(block);
        if (index < 0 || index === state.focusIndex) return;
        state.focusIndex = index;
        this.applyFocusState(state);
    }

    private syncFocusByTarget(state: ImmersiveState, target: EventTarget | null): void {
        const block = this.findCurrentBlock(target);
        if (!block) return;
        const index = state.blocks.indexOf(block);
        if (index < 0) return;
        state.focusIndex = index;
        this.applyFocusState(state);
    }

    private lookupByClick(state: ImmersiveState, event: MouseEvent): void {
        if (!this.lookupHandler) return;
        const text = this.extractLookupText(event.target);
        if (!text) return;
        const block = this.findCurrentBlock(event.target);
        this.lookupHandler({
            text,
            protyle: state.protyle,
            blockId: block?.dataset.nodeId ?? null,
        });
    }

    private extractLookupText(target: EventTarget | null): string | null {
        const selection = window.getSelection();
        const selectedText = selection?.toString().trim() || "";
        if (this.isLookupTextValid(selectedText)) {
            return selectedText;
        }

        const tokenText = this.extractInlineTokenText(target);
        if (this.isLookupTextValid(tokenText)) {
            return tokenText;
        }

        const leafText = this.extractLeafText(target);
        if (!this.isLookupTextValid(leafText)) {
            return null;
        }
        return leafText;
    }

    private extractInlineTokenText(target: EventTarget | null): string {
        if (!(target instanceof Node)) return "";
        const element = target.nodeType === Node.TEXT_NODE ? target.parentElement : target as HTMLElement;
        if (!element) return "";
        const tokenElement = element.closest<HTMLElement>(INLINE_LOOKUP_SELECTOR);
        if (!tokenElement) return "";
        return (tokenElement.textContent || "").trim();
    }

    private extractLeafText(target: EventTarget | null): string {
        if (!(target instanceof Node)) return "";
        if (target.nodeType === Node.TEXT_NODE) {
            return (target.textContent || "").trim();
        }
        if (!(target instanceof HTMLElement)) return "";
        const childTextNodes = Array.from(target.childNodes).filter((node) => node.nodeType === Node.TEXT_NODE);
        if (childTextNodes.length !== 1) return "";
        return (childTextNodes[0].textContent || "").trim();
    }

    private isLookupTextValid(text: string): boolean {
        if (!text) return false;
        return text.length >= MIN_LOOKUP_TEXT_LENGTH && text.length <= MAX_LOOKUP_TEXT_LENGTH;
    }

    private applyFocusState(state: ImmersiveState): void {
        const blocks = state.blocks;
        const focusCount = immersiveReadingConfig.focusBlockCount;
        const focusDistance = Math.floor(focusCount / 2);
        const nearDistance = focusDistance + 2;
        const nextWindow = new Map<HTMLElement, string>();
        const activeHighlightBlocks = new Set<HTMLElement>();

        blocks.forEach((block, index) => {
            const distance = Math.abs(index - state.focusIndex);
            let nextRole = `${IMMERSIVE_FAR_CLASS} ${IMMERSIVE_HIDDEN_CLASS}`;
            if (distance <= focusDistance) {
                nextRole = IMMERSIVE_FOCUS_CLASS;
                activeHighlightBlocks.add(block);
            } else if (distance <= nearDistance) {
                nextRole = IMMERSIVE_NEAR_CLASS;
                activeHighlightBlocks.add(block);
            }
            nextWindow.set(block, nextRole);
        });

        for (const [block, prevRole] of state.appliedWindow) {
            const nextRole = nextWindow.get(block);
            if (nextRole === prevRole) {
                continue;
            }
            this.applyBlockRole(block, nextRole ?? "");
        }

        for (const [block, nextRole] of nextWindow) {
            if (!state.appliedWindow.has(block)) {
                this.applyBlockRole(block, nextRole);
            }
        }

        state.appliedWindow = nextWindow;
        scopeHighlighter.setActiveBlocks(activeHighlightBlocks);

        if (immersiveReadingConfig.autoCenter) {
            this.centerFocusedBlock(state);
        }
    }

    private centerFocusedBlock(state: ImmersiveState): void {
        const target = state.blocks[state.focusIndex];
        if (!target) return;
        target.scrollIntoView({
            behavior: "smooth",
            block: "center",
            inline: "nearest",
        });
    }

    private applyBlockRole(block: HTMLElement, nextRole: string): void {
        block.classList.add(IMMERSIVE_BLOCK_CLASS);
        block.classList.remove(
            IMMERSIVE_FOCUS_CLASS,
            IMMERSIVE_NEAR_CLASS,
            IMMERSIVE_FAR_CLASS,
            IMMERSIVE_HIDDEN_CLASS,
        );

        if (!nextRole) {
            return;
        }

        nextRole.split(" ").filter(Boolean).forEach((className) => {
            block.classList.add(className);
        });
    }

    private getClosestBlockIndex(state: ImmersiveState): number {
        const selection = window.getSelection();
        if (selection && selection.rangeCount > 0) {
            const current = this.findCurrentBlock(selection.getRangeAt(0).startContainer);
            if (current) {
                const selectedIndex = state.blocks.indexOf(current);
                if (selectedIndex >= 0) {
                    return selectedIndex;
                }
            }
        }

        const contentRect = state.contentElement.getBoundingClientRect();
        const centerY = contentRect.top + contentRect.height / 2;
        let bestIndex = 0;
        let bestDistance = Number.POSITIVE_INFINITY;

        state.blocks.forEach((block, index) => {
            const rect = block.getBoundingClientRect();
            const blockCenter = rect.top + rect.height / 2;
            const distance = Math.abs(blockCenter - centerY);
            if (distance < bestDistance) {
                bestDistance = distance;
                bestIndex = index;
            }
        });

        return bestIndex;
    }

    private collectBlocks(wysiwygElement: HTMLElement): HTMLElement[] {
        const directBlocks = Array.from(wysiwygElement.querySelectorAll<HTMLElement>(":scope > [data-node-id]"));
        if (directBlocks.length > 0) {
            return directBlocks.filter((block) => this.isReadableBlock(block));
        }
        return Array.from(wysiwygElement.querySelectorAll<HTMLElement>(SELECTORS.block))
            .filter((block) => this.isReadableBlock(block));
    }

    private isReadableBlock(block: HTMLElement): boolean {
        if (!block.dataset.nodeId) return false;
        if (block.classList.contains("protyle-attr")) return false;
        const text = block.textContent?.replace(/\u200B/g, "").trim() || "";
        if (text.length > 0) return true;
        const type = block.getAttribute("data-type") || "";
        return type === "NodeCodeBlock" || type === "NodeMathBlock";
    }

    private resetBlocks(blocks: HTMLElement[]): void {
        for (const block of blocks) {
            block.classList.remove(
                IMMERSIVE_BLOCK_CLASS,
                IMMERSIVE_FOCUS_CLASS,
                IMMERSIVE_NEAR_CLASS,
                IMMERSIVE_FAR_CLASS,
                IMMERSIVE_HIDDEN_CLASS,
            );
        }
    }

    private findCurrentBlock(target: EventTarget | Node | null): HTMLElement | null {
        if (!target) return null;
        let element: Node | null = target instanceof Node ? target : null;
        if (element?.nodeType === Node.TEXT_NODE) {
            element = element.parentElement;
        }
        const candidate = element instanceof HTMLElement ? element.closest<HTMLElement>(SELECTORS.block) : null;
        return candidate?.dataset.nodeId ? candidate : null;
    }

    private getContentElement(protyle: IProtyle): HTMLElement | null {
        return (protyle.contentElement as HTMLElement | null)
            ?? protyle.element?.querySelector<HTMLElement>(SELECTORS.content)
            ?? null;
    }

    private getWysiwygElement(protyle: IProtyle): HTMLElement | null {
        return protyle.wysiwyg?.element as HTMLElement | undefined
            ?? protyle.element?.querySelector<HTMLElement>(SELECTORS.wysiwyg)
            ?? null;
    }

    private getBreadcrumb(protyle: IProtyle): HTMLElement | null {
        return protyle.element?.querySelector<HTMLElement>(SELECTORS.breadcrumb) ?? null;
    }
}

export const immersiveReaderManager = new ImmersiveReaderManager();
