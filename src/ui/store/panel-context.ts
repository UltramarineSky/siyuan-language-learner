import { writable } from "svelte/store";

export type PanelContextSource =
    | "selection"
    | "context-menu"
    | "token-click"
    | "manual-input";

export interface PanelContext {
    text: string;
    normalizedText: string;
    source: PanelContextSource;
    languageId: number | null;
    blockId: string | null;
    docId: string | null;
    timestamp: number;
}

export interface PanelContextPayload {
    text: string;
    normalizedText: string;
    source: PanelContextSource;
    languageId: number | null;
    blockId: string | null;
    docId: string | null;
}

export function formatPanelMetaValue(value: string | number | null | undefined): string {
    return value == null || value === "" ? "-" : String(value);
}

const emptyContext: PanelContext = {
    text: "",
    normalizedText: "",
    source: "manual-input",
    languageId: null,
    blockId: null,
    docId: null,
    timestamp: 0,
};

const panelContextStore = writable<PanelContext>(emptyContext);

export function publishPanelContext(payload: PanelContextPayload): void {
    panelContextStore.set({
        ...payload,
        timestamp: Date.now(),
    });
}

export function clearPanelContext(): void {
    panelContextStore.set({ ...emptyContext, timestamp: Date.now() });
}

export { panelContextStore };
