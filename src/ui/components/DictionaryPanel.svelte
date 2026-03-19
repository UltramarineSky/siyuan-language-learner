<script lang="ts">
    /**
     * DictionaryPanel — 词典面板
     * 阅读页右侧侧栏，Tab 切换多个词典，支持 iframe 嵌入和 AI 翻译。
     */
    import { createEventDispatcher } from "svelte";
    import type { TextItem } from "@/core/models/text-item";
    import type { Language } from "@/core/models/language";
    import type { DictionaryConfig, DictionaryResult } from "@/core/dictionary/dictionary-engine";
    import { dictionaryRegistry } from "@/core/dictionary/dictionary-registry";
    import { getDictionaryConfigs } from "@/core/dictionary/engine-configs";
    import { ttsService } from "@/core/services/tts-service";

    /** 当前选中的词条 */
    export let selectedItem: TextItem | null = null;
    /** 当前语言 */
    export let language: Language | null = null;

    const dispatch = createEventDispatcher<{
        "open-term-editor": { item: TextItem };
        "save-translation": { termId: number; translation: string };
    }>();

    /** 词典配置列表 */
    let dictConfigs: DictionaryConfig[] = [];
    /** 当前选中的词典 Tab 索引 */
    let activeTabIndex = 0;
    /** AI 查询结果缓存 */
    let aiResults = new Map<string, DictionaryResult>();
    /** 是否正在加载 AI 结果 */
    let isAiLoading = false;
    /** 流式传输中的临时文本 */
    let streamingText = "";

    /** 响应语言变化，加载词典配置（优先使用用户自定义，回退到预置） */
    $: if (language) {
        dictConfigs = getDictionaryConfigs(language).filter(d => d.enabled);
        activeTabIndex = 0;
        aiResults.clear();
    }

    /** 词典按类型分组 */
    $: termDicts = dictConfigs.filter(d => d.type === "term");
    $: sentenceDicts = dictConfigs.filter(d => d.type === "sentence");

    /** 响应选中词条变化 */
    $: activeConfig = dictConfigs[activeTabIndex] || null;
    $: queryWord = selectedItem?.textLc || "";

    /** 获取 iframe URL */
    $: iframeUrl = getIframeUrl(activeConfig, queryWord);

    function getIframeUrl(config: DictionaryConfig | null, word: string): string {
        if (!config || !word || config.engineType !== "iframe" || !config.urlTemplate) return "";
        const encoded = encodeURIComponent(word);
        return config.urlTemplate
            .replace(/\[LUTE\]/g, encoded)
            .replace(/\{term\}/g, encoded)
            .replace(/\{query\}/g, encoded);
    }

    /** 切换 Tab */
    function selectTab(index: number) {
        activeTabIndex = index;
    }

    /** 手动触发 AI 查询（使用流式传输） */
    async function triggerAiLookup() {
        if (!activeConfig || !queryWord || !language) return;

        const cacheKey = `${activeConfig.id}:${queryWord}`;
        if (aiResults.has(cacheKey)) return;

        isAiLoading = true;
        streamingText = "";
        try {
            const result = await dictionaryRegistry.lookupStream(
                queryWord,
                language,
                activeConfig,
                (accumulated: string) => {
                    streamingText = accumulated;
                },
            );
            aiResults.set(cacheKey, result);
            aiResults = aiResults;
            streamingText = "";
        } finally {
            isAiLoading = false;
        }
    }

    /** 获取 AI 缓存结果 */
    function getAiResult(config: DictionaryConfig | null, word: string): DictionaryResult | null {
        if (!config || !word) return null;
        return aiResults.get(`${config.id}:${word}`) || null;
    }

    $: currentAiResult = getAiResult(activeConfig, queryWord);

    /** 保存翻译到词条 */
    function handleSaveTranslation(translation: string) {
        if (!selectedItem?.term?.id || !translation) return;
        dispatch("save-translation", { termId: selectedItem.term.id, translation });
    }

    /** 打开词条编辑器 */
    function handleOpenEditor() {
        if (!selectedItem) return;
        dispatch("open-term-editor", { item: selectedItem });
    }

    /** 朗读选中词条 */
    function handleSpeak() {
        if (!selectedItem) return;
        ttsService.speak(selectedItem.text, language?.name);
    }
</script>

<div class="ll-dict-panel">
    {#if !selectedItem}
        <div class="ll-dict-panel__empty">
            输入或点击文本中的词条查看释义
        </div>
    {:else}
        <div class="ll-dict-panel__header-card">
            <div class="ll-dict-panel__header">
                <div class="ll-dict-panel__header-main">
                    <span class="ll-dict-panel__word">{selectedItem.text}</span>
                    {#if selectedItem.term?.romanization}
                        <span class="ll-dict-panel__reading">{selectedItem.term.romanization}</span>
                    {/if}
                </div>
                <div class="ll-dict-panel__header-actions">
                    {#if ttsService.isAvailable()}
                        <button
                            class="ll-dict-panel__tts-btn"
                            on:click={handleSpeak}
                            title="朗读"
                        >🔊</button>
                    {/if}
                    <button
                        class="b3-button b3-button--outline ll-dict-panel__edit-btn"
                        on:click={handleOpenEditor}
                        title="编辑词条详情"
                    >
                        编辑
                    </button>
                </div>
            </div>

            {#if selectedItem.term?.translation}
                <div class="ll-dict-panel__translation">
                    {selectedItem.term.translation}
                </div>
            {/if}
        </div>

        {#if dictConfigs.length > 0}
            <div class="ll-dict-panel__tabs-wrap">
                <div class="ll-dict-panel__tabs">
                    {#if termDicts.length > 0 && sentenceDicts.length > 0}
                        <span class="ll-dict-panel__tab-group">词</span>
                    {/if}
                    {#each termDicts as config}
                        {@const globalIdx = dictConfigs.indexOf(config)}
                        <button
                            class="ll-dict-panel__tab"
                            class:ll-dict-panel__tab--active={activeTabIndex === globalIdx}
                            on:click={() => selectTab(globalIdx)}
                        >
                            {config.name}
                        </button>
                    {/each}
                    {#if sentenceDicts.length > 0}
                        {#if termDicts.length > 0}
                            <span class="ll-dict-panel__tab-sep"></span>
                        {/if}
                        <span class="ll-dict-panel__tab-group">句</span>
                        {#each sentenceDicts as config}
                            {@const globalIdx = dictConfigs.indexOf(config)}
                            <button
                                class="ll-dict-panel__tab"
                                class:ll-dict-panel__tab--active={activeTabIndex === globalIdx}
                                on:click={() => selectTab(globalIdx)}
                            >
                                {config.name}
                            </button>
                        {/each}
                    {/if}
                </div>
            </div>

            <div class="ll-dict-panel__content-card">
                <div class="ll-dict-panel__content">
                    {#if activeConfig}
                        {#if activeConfig.engineType === "iframe" && iframeUrl}
                            <iframe
                                class="ll-dict-panel__iframe"
                                src={iframeUrl}
                                title={activeConfig.name}
                                sandbox="allow-same-origin allow-scripts allow-popups"
                            ></iframe>
                        {:else if activeConfig.engineType === "ai"}
                            <div class="ll-dict-panel__ai">
                                {#if currentAiResult}
                                    {#if currentAiResult.error}
                                        <div class="ll-dict-panel__error">{currentAiResult.error}</div>
                                    {:else}
                                        <div class="ll-dict-panel__ai-result">
                                            {currentAiResult.text || "无结果"}
                                        </div>
                                        {#if currentAiResult.translation}
                                            <button
                                                class="b3-button b3-button--outline ll-dict-panel__save-btn"
                                                on:click={() => handleSaveTranslation(currentAiResult?.translation || "")}
                                            >
                                                保存翻译到词条
                                            </button>
                                        {/if}
                                    {/if}
                                {:else if isAiLoading && streamingText}
                                    <div class="ll-dict-panel__ai-result ll-dict-panel__ai-result--streaming">
                                        {streamingText}<span class="ll-dict-panel__cursor"></span>
                                    </div>
                                {:else}
                                    <button
                                        class="b3-button b3-button--text"
                                        on:click={triggerAiLookup}
                                        disabled={isAiLoading}
                                    >
                                        {isAiLoading ? "查询中..." : "查询 AI 翻译"}
                                    </button>
                                {/if}
                            </div>
                        {/if}
                    {/if}
                </div>
            </div>
        {:else}
            <div class="ll-dict-panel__empty">
                暂无可用词典配置
            </div>
        {/if}
    {/if}
</div>

<style lang="scss">
    .ll-dict-panel {
        display: flex;
        flex-direction: column;
        height: 100%;
        gap: 10px;

        &__empty {
            color: var(--b3-theme-on-surface);
            opacity: 0.5;
            text-align: center;
            padding: 40px 16px 0;
            font-size: 14px;
        }

        &__header-card,
        &__tabs-wrap,
        &__content-card {
            border: 1px solid color-mix(in srgb, var(--b3-border-color) 88%, transparent);
            border-radius: 12px;
            background: var(--b3-theme-background);
            overflow: hidden;
        }

        &__header {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 10px;
            padding: 14px 14px 10px;
        }

        &__header-main {
            display: flex;
            flex-direction: column;
            gap: 6px;
            min-width: 0;
        }

        &__header-actions {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-shrink: 0;
        }

        &__word {
            font-size: 30px;
            font-weight: 700;
            line-height: 1.1;
            word-break: break-word;
        }

        &__reading {
            color: var(--b3-theme-on-surface-light);
            font-size: 14px;
            word-break: break-word;
        }

        &__translation {
            padding: 0 14px 14px;
            color: var(--b3-theme-on-surface);
            line-height: 1.6;
            font-size: 14px;
            word-break: break-word;
        }

        &__tts-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 34px;
            height: 34px;
            border-radius: 10px;
            border: 1px solid var(--b3-border-color);
            background: var(--b3-theme-background);
            cursor: pointer;
        }

        &__edit-btn {
            min-height: 34px;
            border-radius: 10px;
        }

        &__tabs {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
            padding: 10px;
        }

        &__tab-group {
            color: var(--b3-theme-on-surface-light);
            font-size: 12px;
            font-weight: 600;
        }

        &__tab-sep {
            width: 1px;
            height: 18px;
            background: var(--b3-border-color);
        }

        &__tab {
            border: 1px solid transparent;
            border-radius: 999px;
            background: var(--b3-theme-surface-lighter);
            color: var(--b3-theme-on-surface);
            padding: 6px 12px;
            font-size: 13px;
            cursor: pointer;
        }

        &__tab--active {
            background: color-mix(in srgb, var(--b3-theme-primary) 12%, var(--b3-theme-background));
            border-color: color-mix(in srgb, var(--b3-theme-primary) 28%, var(--b3-border-color));
            color: var(--b3-theme-primary);
        }

        &__content-card {
            flex: 1;
            min-height: 0;
        }

        &__content {
            height: 100%;
            min-height: 420px;
        }

        &__iframe {
            width: 100%;
            height: 100%;
            min-height: 420px;
            border: none;
            background: var(--b3-theme-background);
        }

        &__ai {
            padding: 16px;
        }

        &__ai-result,
        &__error {
            white-space: pre-wrap;
            line-height: 1.6;
            font-size: 14px;
        }

        &__save-btn {
            margin-top: 12px;
        }

        &__cursor {
            display: inline-block;
            width: 1ch;
            animation: blink 1s steps(1) infinite;
        }
    }

    @keyframes blink {
        50% {
            opacity: 0;
        }
    }
</style>
