<script lang="ts">
    /**
     * AnkiSettings — Anki 导出配置面板
     * AnkiConnect URL / 牌组 / 模板 / 字段映射 / 连接测试
     */
    import { ankiExportService, type AnkiConfig } from "@/core/services/anki-export-service";

    let config = ankiExportService.getConfig();
    let connectionStatus: "idle" | "testing" | "connected" | "failed" = "idle";

    /** 动态加载的数据 */
    let decks: string[] = [];
    let models: string[] = [];
    let modelFields: string[] = [];

    /** 字段映射编辑 */
    let mappingEntries: { ankiField: string; termField: string }[] = [];

    initMappingEntries();

    function initMappingEntries() {
        mappingEntries = Object.entries(config.fieldMapping).map(([k, v]) => ({
            ankiField: k,
            termField: v,
        }));
        if (mappingEntries.length === 0) {
            mappingEntries = [{ ankiField: "Front", termField: "text" }, { ankiField: "Back", termField: "translation" }];
        }
    }

    /** 可映射的词条字段 */
    const termFields = [
        { value: "text", label: "词条文本" },
        { value: "translation", label: "翻译" },
        { value: "romanization", label: "注音" },
        { value: "notes", label: "笔记" },
        { value: "tags", label: "标签" },
        { value: "aliases", label: "别名" },
        { value: "image", label: "图片 (HTML)" },
        { value: "sentences", label: "例句" },
        { value: "cloze", label: "完形填空" },
    ];

    async function handleTestConnection() {
        connectionStatus = "testing";
        try {
            const ok = await ankiExportService.testConnection();
            if (ok) {
                connectionStatus = "connected";
                /* 加载牌组和模板列表 */
                decks = await ankiExportService.getDecks();
                models = await ankiExportService.getModels();
                /* 加载当前模板的字段 */
                if (config.modelName && models.includes(config.modelName)) {
                    modelFields = await ankiExportService.getModelFields(config.modelName);
                }
            } else {
                connectionStatus = "failed";
            }
        } catch {
            connectionStatus = "failed";
        }
    }

    async function handleModelChange() {
        saveConfig();
        if (connectionStatus === "connected" && config.modelName) {
            modelFields = await ankiExportService.getModelFields(config.modelName);
            /* 重置映射为模板字段 */
            mappingEntries = modelFields.map(f => ({
                ankiField: f,
                termField: config.fieldMapping[f] || "",
            }));
        }
    }

    function addMappingEntry() {
        mappingEntries = [...mappingEntries, { ankiField: "", termField: "" }];
    }

    function removeMappingEntry(index: number) {
        mappingEntries = mappingEntries.filter((_, i) => i !== index);
        saveConfig();
    }

    function saveConfig() {
        /* 从映射条目构建 fieldMapping */
        const fieldMapping: Record<string, string> = {};
        for (const entry of mappingEntries) {
            if (entry.ankiField && entry.termField) {
                fieldMapping[entry.ankiField] = entry.termField;
            }
        }
        config.fieldMapping = fieldMapping;
        ankiExportService.setConfig(config);
    }

    function handleUrlChange() { saveConfig(); }
    function handleDeckChange() { saveConfig(); }
    function handleTagsChange(e: Event) {
        const value = (e.target as HTMLInputElement).value;
        config.tags = value.split(",").map(t => t.trim()).filter(Boolean);
        saveConfig();
    }
    function handleMappingChange() { saveConfig(); }
</script>

<div class="ll-anki">
    <h3>Anki 导出设置</h3>

    <!-- AnkiConnect URL -->
    <div class="ll-anki__row">
        <label class="ll-anki__label" for="ll-anki-url">AnkiConnect 地址</label>
        <div class="ll-anki__input-group">
            <input
                id="ll-anki-url"
                class="b3-text-field"
                type="text"
                bind:value={config.url}
                on:change={handleUrlChange}
                placeholder="http://localhost:8765"
            />
            <button class="b3-button b3-button--outline" on:click={handleTestConnection}>
                {connectionStatus === "testing" ? "测试中..." : "测试连接"}
            </button>
        </div>
        {#if connectionStatus === "connected"}
            <span class="ll-anki__status ll-anki__status--ok">已连接</span>
        {:else if connectionStatus === "failed"}
            <span class="ll-anki__status ll-anki__status--fail">连接失败，请确认 Anki 已打开且 AnkiConnect 已安装</span>
        {/if}
    </div>

    <!-- 牌组 -->
    <div class="ll-anki__row">
        <label class="ll-anki__label" for="ll-anki-deck">目标牌组</label>
        {#if decks.length > 0}
            <select id="ll-anki-deck" class="b3-select" bind:value={config.deckName} on:change={handleDeckChange}>
                {#each decks as deck}
                    <option value={deck}>{deck}</option>
                {/each}
            </select>
        {:else}
            <input
                id="ll-anki-deck"
                class="b3-text-field"
                type="text"
                bind:value={config.deckName}
                on:change={handleDeckChange}
                placeholder="Language Learner"
            />
        {/if}
    </div>

    <!-- 模板 -->
    <div class="ll-anki__row">
        <label class="ll-anki__label" for="ll-anki-model">卡片模板</label>
        {#if models.length > 0}
            <select id="ll-anki-model" class="b3-select" bind:value={config.modelName} on:change={handleModelChange}>
                {#each models as model}
                    <option value={model}>{model}</option>
                {/each}
            </select>
        {:else}
            <input
                id="ll-anki-model"
                class="b3-text-field"
                type="text"
                bind:value={config.modelName}
                on:change={handleModelChange}
                placeholder="Basic"
            />
        {/if}
    </div>

    <!-- 标签 -->
    <div class="ll-anki__row">
        <label class="ll-anki__label" for="ll-anki-tags">标签（逗号分隔）</label>
        <input
            id="ll-anki-tags"
            class="b3-text-field"
            type="text"
            value={config.tags.join(", ")}
            on:change={handleTagsChange}
            placeholder="language-learner"
        />
    </div>

    <!-- 字段映射 -->
    <div class="ll-anki__row">
        <label class="ll-anki__label" for="ll-anki-mapping-0">字段映射</label>
        <div class="ll-anki__mapping">
            {#each mappingEntries as entry, i}
                <div class="ll-anki__mapping-row">
                    {#if modelFields.length > 0}
                        <select
                            id={i === 0 ? "ll-anki-mapping-0" : undefined}
                            class="b3-select"
                            bind:value={entry.ankiField}
                            on:change={handleMappingChange}
                        >
                            <option value="">选择 Anki 字段</option>
                            {#each modelFields as f}
                                <option value={f}>{f}</option>
                            {/each}
                        </select>
                    {:else}
                        <input
                            id={i === 0 ? "ll-anki-mapping-0" : undefined}
                            class="b3-text-field"
                            type="text"
                            bind:value={entry.ankiField}
                            on:change={handleMappingChange}
                            placeholder="Anki 字段"
                        />
                    {/if}
                    <span class="ll-anki__mapping-arrow">→</span>
                    <select class="b3-select" bind:value={entry.termField} on:change={handleMappingChange}>
                        <option value="">选择词条字段</option>
                        {#each termFields as f}
                            <option value={f.value}>{f.label}</option>
                        {/each}
                    </select>
                    <button class="ll-anki__mapping-del" on:click={() => removeMappingEntry(i)} title="删除">×</button>
                </div>
            {/each}
            <button class="b3-button b3-button--cancel" on:click={addMappingEntry} style="font-size: 12px; padding: 2px 10px; align-self: flex-start;">
                + 添加映射
            </button>
        </div>
    </div>
</div>

<style lang="scss">
    .ll-anki {
        display: flex;
        flex-direction: column;
        gap: 16px;

        h3 { margin: 0 0 4px; font-size: 16px; }

        &__row {
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        &__label {
            font-size: 13px;
            font-weight: 600;
            color: var(--b3-theme-on-surface);
        }
        &__input-group {
            display: flex;
            gap: 8px;
            input { flex: 1; }
        }
        &__status {
            font-size: 12px;
            &--ok { color: #4caf50; }
            &--fail { color: var(--b3-theme-error, #e74c3c); }
        }

        &__mapping {
            display: flex;
            flex-direction: column;
            gap: 6px;
        }
        &__mapping-row {
            display: flex;
            align-items: center;
            gap: 6px;

            select, input { flex: 1; font-size: 12px; }
        }
        &__mapping-arrow {
            font-size: 14px;
            color: var(--b3-theme-on-surface);
            opacity: 0.5;
            flex-shrink: 0;
        }
        &__mapping-del {
            width: 24px;
            height: 24px;
            border: 1px solid var(--b3-border-color);
            border-radius: 4px;
            background: var(--b3-theme-surface);
            cursor: pointer;
            font-size: 14px;
            color: var(--b3-theme-error, #e74c3c);
            flex-shrink: 0;
            display: flex;
            align-items: center;
            justify-content: center;

            &:hover { background: rgba(231, 76, 60, 0.1); }
        }
    }
</style>
