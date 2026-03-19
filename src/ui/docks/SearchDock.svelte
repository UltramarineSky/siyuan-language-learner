<script lang="ts">
    import { onDestroy, onMount } from "svelte";
    import type { TextItem } from "@/core/models/text-item";
    import type { Language } from "@/core/models/language";
    import { languageRepository } from "@/adapters/repositories/language-repository";
    import DictionaryPanel from "@/ui/components/DictionaryPanel.svelte";
    import {
        panelContextStore,
        type PanelContext,
        formatPanelMetaValue,
        publishPanelContext,
    } from "@/ui/store/panel-context";

    let context: PanelContext | null = null;
    let selectedItem: TextItem | null = null;
    let language: Language | null = null;
    let languages: Language[] = [];
    let unsubscribe: () => void;
    let searchText = "";

    const MAX_PREVIEW_LENGTH = 50;

    onMount(async () => {
        languages = await languageRepository.getAll();
        unsubscribe = panelContextStore.subscribe((value) => {
            context = value;
            syncLanguage();
            syncSearchText();
            syncSelectedItem();
        });
    });

    onDestroy(() => {
        unsubscribe?.();
    });

    function syncLanguage() {
        if (context?.languageId && languages.length > 0) {
            language = languages.find((item) => item.id === context?.languageId) || null;
            return;
        }
        if (!language && languages.length > 0) {
            language = languages[0];
        }
    }

    function syncSearchText() {
        const incomingText = context?.text?.trim() || "";
        if (!incomingText) return;
        if (incomingText === searchText.trim()) return;
        searchText = incomingText;
    }

    function syncSelectedItem() {
        const normalized = searchText.trim();
        if (!normalized) {
            selectedItem = null;
            return;
        }

        selectedItem = {
            text: normalized,
            textLc: normalized.toLowerCase(),
            start: 0,
            end: normalized.length,
            paragraphIndex: 0,
            sentenceIndex: 0,
            tokenIndex: 0,
            term: null,
        } as TextItem;
    }

    function buildSourceLabel(source: string | undefined) {
        switch (source) {
            case "selection":
                return "划词";
            case "context-menu":
                return "右键";
            case "token-click":
                return "点击";
            case "manual-input":
                return "手动";
            default:
                return "未知";
        }
    }

    function handleSearch() {
        const normalized = searchText.trim();
        if (!normalized) {
            selectedItem = null;
            return;
        }

        publishPanelContext({
            text: normalized,
            normalizedText: normalized.toLowerCase(),
            source: "manual-input",
            languageId: language?.id ?? context?.languageId ?? null,
            blockId: null,
            docId: null,
        });
    }

    function handleSearchKeydown(event: KeyboardEvent) {
        if (event.key !== "Enter") return;
        event.preventDefault();
        handleSearch();
    }

    $: sourceLabel = buildSourceLabel(context?.source);
    $: previewText = context?.text
        ? context.text.length > MAX_PREVIEW_LENGTH
            ? `${context.text.slice(0, MAX_PREVIEW_LENGTH)}…`
            : context.text
        : "";
</script>

<div class="ll-dock ll-dock--search">
    <div class="ll-dock__searchbar ll-dock__surface">
        <button
            class="ll-dock__nav-btn"
            type="button"
            aria-label="后退（暂未启用）"
            disabled
        >
            ←
        </button>
        <button
            class="ll-dock__nav-btn"
            type="button"
            aria-label="前进（暂未启用）"
            disabled
        >
            →
        </button>
        <input
            class="ll-dock__search-input"
            type="text"
            placeholder="输入单词或短语"
            bind:value={searchText}
            on:keydown={handleSearchKeydown}
        />
        <button
            class="b3-button ll-dock__search-btn"
            type="button"
            on:click={handleSearch}
        >
            Search
        </button>
    </div>

    <div class="ll-dock__header">
        <div class="ll-dock__title">查词面板</div>
        <div class="ll-dock__meta">
            来源：{sourceLabel} · 语言：{formatPanelMetaValue(language?.name || context?.languageId)} · 文档：{formatPanelMetaValue(context?.docId)} · 块：{formatPanelMetaValue(context?.blockId)}
        </div>
    </div>

    {#if previewText}
        <div class="ll-dock__preview" title={context?.text || ""}>{previewText}</div>
    {/if}

    <div class="ll-dock__body ll-dock__dictionary-shell">
        <DictionaryPanel {selectedItem} {language} />
    </div>
</div>
