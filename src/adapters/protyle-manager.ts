/**
 * ProtyleManager — 基于 custom-ling 的编辑器高亮管理器
 */

import type { IProtyle } from "siyuan";
import type { Plugin } from "siyuan";
import { getBlockAttrs, setBlockAttrs } from "@/adapters/kernel-gateway";
import { languageRepository } from "@/adapters/repositories/language-repository";
import { protyleHighlighter } from "@/adapters/protyle-highlight";

export class ProtyleManager {
    private enabledCache = new Map<string, boolean>();
    private activeRootId: string | null = null;

    constructor(private plugin: Plugin) {}

    onProtyleReady = async ({ detail }: { detail: { protyle: IProtyle } }) => {
        const { protyle } = detail;
        const rootID = protyle.block?.rootID;
        if (!rootID) return;

        this.activeRootId = rootID;

        let enabled = this.enabledCache.get(rootID);
        if (enabled === undefined) {
            const attrs = await getBlockAttrs(rootID);
            enabled = attrs?.["custom-ling"] === "true";
            this.enabledCache.set(rootID, enabled);
        }

        if (!enabled) {
            protyleHighlighter.dispose();
            return;
        }

        const languages = await languageRepository.getAll();
        protyleHighlighter.setLanguages(languages);
        await protyleHighlighter.highlightProtyle(protyle, languages);
    };

    onProtyleDestroy = ({ detail }: { detail: { protyle: IProtyle } }) => {
        const rootID = detail.protyle.block?.rootID;
        if (rootID) {
            this.enabledCache.delete(rootID);
        }
        if (this.activeRootId === rootID) {
            this.activeRootId = null;
            protyleHighlighter.dispose();
        }
    };

    async toggleLing(rootID: string, protyle: IProtyle) {
        const current = this.enabledCache.get(rootID) ?? false;
        const next = !current;

        this.enabledCache.set(rootID, next);
        await setBlockAttrs(rootID, { "custom-ling": next ? "true" : "" });

        if (next) {
            const languages = await languageRepository.getAll();
            protyleHighlighter.setLanguages(languages);
            await protyleHighlighter.highlightProtyle(protyle, languages);
            this.activeRootId = rootID;
        } else if (this.activeRootId === rootID) {
            protyleHighlighter.dispose();
            this.activeRootId = null;
        }
    }

    destroyAll() {
        this.enabledCache.clear();
        this.activeRootId = null;
        protyleHighlighter.dispose();
    }
}
