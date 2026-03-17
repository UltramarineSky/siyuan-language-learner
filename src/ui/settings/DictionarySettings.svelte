<script lang="ts">
    /**
     * DictionarySettings — 词典管理设置面板
     * 嵌入到 SettingsPanel 中，管理各语言的词典配置（添加/编辑/删除/排序）。
     * 配置持久化到 Language 记录的 dictionaryConfigs 字段。
     */
    import type { DictionaryConfig, DictionaryEngineType, DictionaryDisplayMode } from "@/core/dictionary/dictionary-engine";
    import { getDictionaryConfigs, getPresetDictionaries } from "@/core/dictionary/engine-configs";
    import type { Language } from "@/core/models/language";
    import { languageRepository } from "@/adapters/repositories/language-repository";
    import { onMount } from "svelte";

    /** 语言列表 */
    let languages: Language[] = [];
    let selectedLangId: number | null = null;
    let selectedLanguage: Language | null = null;

    /** 当前语言的词典配置列表（本地编辑态） */
    let configs: DictionaryConfig[] = [];

    /** 编辑中的词典 */
    let editingConfig: DictionaryConfig | null = null;
    let isEditing = false;

    /** 是否有未保存的修改 */
    let isDirty = false;
    let saveMessage: string | null = null;

    onMount(async () => {
        languages = await languageRepository.getAll();
        if (languages.length > 0) {
            selectedLangId = languages[0].id!;
            selectedLanguage = languages[0];
            loadConfigs(languages[0]);
        }
    });

    function loadConfigs(lang: Language) {
        configs = sortByPriority(getDictionaryConfigs(lang));
        isDirty = false;
        saveMessage = null;
    }

    function sortByPriority(list: DictionaryConfig[]): DictionaryConfig[] {
        return [...list].sort((a, b) => a.sortOrder - b.sortOrder);
    }

    function handleLangChange() {
        const lang = languages.find(l => l.id === selectedLangId);
        if (lang) {
            selectedLanguage = lang;
            loadConfigs(lang);
        }
    }

    /** 保存当前配置到 Language 记录 */
    async function handleSaveConfigs() {
        if (!selectedLanguage) return;
        selectedLanguage.dictionaryConfigs = [...configs];
        await languageRepository.save(selectedLanguage);
        isDirty = false;
        saveMessage = "已保存";
        setTimeout(() => { saveMessage = null; }, 2000);
    }

    /** 恢复为预置词典 */
    async function handleResetToPreset() {
        if (!selectedLanguage) return;
        configs = sortByPriority(getPresetDictionaries(selectedLanguage.name));
        selectedLanguage.dictionaryConfigs = undefined;
        await languageRepository.save(selectedLanguage);
        isDirty = false;
        saveMessage = "已恢复为预置词典";
        setTimeout(() => { saveMessage = null; }, 2000);
    }

    function markDirty() {
        isDirty = true;
        saveMessage = null;
    }

    /** 开始编辑 */
    function handleEdit(config: DictionaryConfig) {
        editingConfig = { ...config };
        isEditing = true;
    }

    /** 创建新词典 */
    function handleAdd() {
        editingConfig = {
            id: `custom-${Date.now()}`,
            name: "",
            type: "term",
            engineType: "iframe",
            displayMode: "embedded",
            urlTemplate: "",
            sortOrder: configs.length * 10 + 10,
            enabled: true,
        };
        isEditing = true;
    }

    /** 保存编辑 */
    function handleSaveEdit() {
        if (!editingConfig || !editingConfig.name.trim()) return;

        const idx = configs.findIndex(c => c.id === editingConfig!.id);
        if (idx >= 0) {
            configs[idx] = { ...editingConfig };
        } else {
            configs = [...configs, { ...editingConfig }];
        }
        configs = sortByPriority(configs); /* 触发响应式 */
        isEditing = false;
        editingConfig = null;
        markDirty();
    }

    /** 取消编辑 */
    function handleCancelEdit() {
        isEditing = false;
        editingConfig = null;
    }

    /** 从事件目标获取值（避免 Svelte 模板中使用 TS 类型断言） */
    function getInputValue(e: Event): string {
        return (e.target as HTMLInputElement)?.value ?? "";
    }

    /** 删除词典 */
    function handleDelete(config: DictionaryConfig) {
        configs = configs.filter(c => c.id !== config.id);
        markDirty();
    }

    /** 切换启用/禁用 */
    function handleToggle(config: DictionaryConfig) {
        config.enabled = !config.enabled;
        configs = configs;
        markDirty();
    }

    /** 修改优先级 */
    function handlePriorityChange(config: DictionaryConfig, value: string) {
        const next = Number(value);
        if (Number.isNaN(next)) return;
        config.sortOrder = next;
        configs = sortByPriority(configs);
        markDirty();
    }
</script>

<div class="ll-dict-settings">
    <div class="ll-dict-settings__header">
        <select
            class="b3-select"
            bind:value={selectedLangId}
            on:change={handleLangChange}
        >
            {#each languages as lang}
                <option value={lang.id}>{lang.name}</option>
            {/each}
        </select>
        <button class="b3-button b3-button--outline" on:click={handleAdd}>
            添加词典
        </button>
        <div class="ll-dict-settings__header-right">
            {#if saveMessage}
                <span class="ll-dict-settings__save-msg">{saveMessage}</span>
            {/if}
            <button
                class="b3-button b3-button--cancel"
                on:click={handleResetToPreset}
                title="恢复为预置词典配置"
                style="font-size: 12px; padding: 2px 8px;"
            >
                恢复预置
            </button>
            <button
                class="b3-button b3-button--text"
                on:click={handleSaveConfigs}
                disabled={!isDirty}
                style="font-size: 12px; padding: 2px 10px;"
            >
                保存
            </button>
        </div>
    </div>

    {#if !isEditing}
        <div class="ll-dict-settings__list">
            {#each configs as config, i}
                <div class="ll-dict-settings__item" class:ll-dict-settings__item--disabled={!config.enabled}>
                    <div class="ll-dict-settings__item-info">
                        <span class="ll-dict-settings__item-name">{config.name}</span>
                        <span class="ll-dict-settings__item-type">
                            {config.engineType === "iframe" ? "网页嵌入" : config.engineType === "ai" ? "AI 翻译" : "API"}
                            · {config.type === "term" ? "词级" : "句子"}
                        </span>
                    </div>
                    <div class="ll-dict-settings__item-actions">
                        <div class="ll-dict-settings__priority" title="优先级（数字越小越靠前）">
                            <span class="ll-dict-settings__priority-label">优先级</span>
                            <select
                                class="b3-select ll-dict-settings__priority-select"
                                bind:value={config.sortOrder}
                                on:change={(e) => handlePriorityChange(config, getInputValue(e))}
                            >
                                {#each [1,2,3,4,5,6,7,8,9,10] as n}
                                    <option value={n}>{n}</option>
                                {/each}
                            </select>
                        </div>
                        <button
                            class="ll-dict-settings__switch"
                            role="switch"
                            aria-checked={config.enabled}
                            on:click={() => handleToggle(config)}
                            title={config.enabled ? "已启用，点击禁用" : "已禁用，点击启用"}
                        >
                            <span class="ll-dict-settings__switch-track">
                                <span class="ll-dict-settings__switch-thumb"></span>
                            </span>
                        </button>
                        <button class="ll-dict-settings__action-btn" on:click={() => handleEdit(config)}>编辑</button>
                        <button class="ll-dict-settings__action-btn ll-dict-settings__action-btn--danger" on:click={() => handleDelete(config)}>删除</button>
                    </div>
                </div>
            {/each}
            {#if configs.length === 0}
                <div class="ll-dict-settings__empty">暂无词典配置</div>
            {/if}
        </div>
    {:else if editingConfig}
        <div class="ll-dict-settings__edit">
            <div class="ll-dict-settings__field">
                <label for="ds-name">名称</label>
                <input id="ds-name" class="b3-text-field fn__block" bind:value={editingConfig.name} placeholder="词典名称" />
            </div>
            <div class="ll-dict-settings__field">
                <label for="ds-type">查询类型</label>
                <select id="ds-type" class="b3-select fn__block" bind:value={editingConfig.type}>
                    <option value="term">词级查词</option>
                    <option value="sentence">句子翻译</option>
                </select>
            </div>
            <div class="ll-dict-settings__field">
                <label for="ds-engine">引擎类型</label>
                <select id="ds-engine" class="b3-select fn__block" bind:value={editingConfig.engineType}>
                    <option value="iframe">网页嵌入 (iframe)</option>
                    <option value="ai">AI 翻译</option>
                </select>
            </div>

            {#if editingConfig.engineType === "iframe"}
                <div class="ll-dict-settings__field">
                    <label for="ds-url">URL 模板</label>
                    <input
                        id="ds-url"
                        class="b3-text-field fn__block"
                        bind:value={editingConfig.urlTemplate}
                        placeholder="https://dict.example.com/search?q=[LUTE]"
                    />
                    <span class="ll-dict-settings__hint">[LUTE] 将被替换为查询词</span>
                </div>
            {:else if editingConfig.engineType === "ai"}
                <div class="ll-dict-settings__field">
                    <label for="ds-provider">AI 供应商</label>
                    <select id="ds-provider" class="b3-select fn__block"
                        value={editingConfig.apiConfig ? editingConfig.apiConfig.provider : "openai"}
                        on:change={(e) => {
                            if (!editingConfig) return;
                            if (!editingConfig.apiConfig) editingConfig.apiConfig = { provider: "", apiKey: "" };
                            editingConfig.apiConfig.provider = getInputValue(e);
                        }}
                    >
                        <option value="openai">OpenAI</option>
                        <option value="deepseek">DeepSeek</option>
                        <option value="siliconflow">SiliconFlow</option>
                    </select>
                </div>
                <div class="ll-dict-settings__field">
                    <label for="ds-apikey">API Key</label>
                    <input
                        id="ds-apikey"
                        class="b3-text-field fn__block"
                        type="password"
                        value={editingConfig.apiConfig?.apiKey || ""}
                        on:input={(e) => {
                            if (!editingConfig) return;
                            if (!editingConfig.apiConfig) editingConfig.apiConfig = { provider: "openai", apiKey: "" };
                            editingConfig.apiConfig.apiKey = getInputValue(e);
                        }}
                        placeholder="sk-..."
                    />
                </div>
                <div class="ll-dict-settings__field">
                    <label for="ds-model">模型（可选）</label>
                    <input
                        id="ds-model"
                        class="b3-text-field fn__block"
                        value={editingConfig.apiConfig?.model || ""}
                        on:input={(e) => {
                            if (!editingConfig) return;
                            if (!editingConfig.apiConfig) editingConfig.apiConfig = { provider: "openai", apiKey: "" };
                            editingConfig.apiConfig.model = getInputValue(e);
                        }}
                        placeholder="留空使用默认模型"
                    />
                </div>
                <div class="ll-dict-settings__field">
                    <label for="ds-prompt">自定义 Prompt（可选）</label>
                    <textarea
                        id="ds-prompt"
                        class="b3-text-field fn__block"
                        rows="4"
                        value={editingConfig.apiConfig?.prompt || ""}
                        on:input={(e) => {
                            if (!editingConfig) return;
                            if (!editingConfig.apiConfig) editingConfig.apiConfig = { provider: "openai", apiKey: "" };
                            editingConfig.apiConfig.prompt = getInputValue(e);
                        }}
                        placeholder={"使用 {language} 和 {query} 占位符"}
                    ></textarea>
                </div>
            {/if}

            <div class="ll-dict-settings__edit-actions">
                <button class="b3-button b3-button--cancel" on:click={handleCancelEdit}>取消</button>
                <button class="b3-button b3-button--text" on:click={handleSaveEdit} disabled={!editingConfig.name.trim()}>保存</button>
            </div>
        </div>
    {/if}
</div>

<style lang="scss">
    .ll-dict-settings {
        display: flex;
        flex-direction: column;
        gap: 12px;

        &__header {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
        }

        &__header-right {
            display: flex;
            align-items: center;
            gap: 6px;
            margin-left: auto;
        }

        &__save-msg {
            font-size: 12px;
            color: #4caf50;
        }

        &__list {
            display: flex;
            flex-direction: column;
            gap: 4px;
        }

        &__item {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 8px 10px;
            background: var(--b3-theme-surface);
            border-radius: 4px;
            border: 1px solid var(--b3-border-color);

            &--disabled {
                opacity: 0.5;
            }
        }

        &__item-info {
            display: flex;
            flex-direction: column;
            gap: 2px;
        }

        &__item-name {
            font-size: 13px;
            font-weight: 600;
        }

        &__item-type {
            font-size: 11px;
            color: var(--b3-theme-on-surface);
            opacity: 0.6;
        }

        &__item-actions {
            display: flex;
            align-items: center;
            gap: 6px;
        }

        &__priority {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            font-size: 11px;
            color: var(--b3-theme-on-surface);
        }

        &__priority-label {
            opacity: 0.6;
        }

        &__priority-select {
            min-width: 56px;
            height: 22px;
            padding: 0 6px;
            font-size: 11px;
        }

        &__switch {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            border: 1px solid var(--b3-border-color);
            background: var(--b3-theme-background);
            border-radius: 999px;
            padding: 2px 6px 2px 2px;
            cursor: pointer;
            font-size: 11px;
            color: var(--b3-theme-on-surface);

            &:hover {
                border-color: var(--b3-theme-primary);
            }

            &[aria-checked="true"] {
                border-color: var(--b3-theme-primary);
                background: var(--b3-theme-primary-lightest);
            }
        }

        &__switch-track {
            position: relative;
            width: 28px;
            height: 16px;
            border-radius: 999px;
            background: var(--b3-border-color);
            transition: background 0.2s ease;
        }

        &__switch-thumb {
            position: absolute;
            top: 2px;
            left: 2px;
            width: 12px;
            height: 12px;
            border-radius: 999px;
            background: var(--b3-theme-background);
            transition: transform 0.2s ease;
            box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
        }

        &__switch[aria-checked="true"] &__switch-track {
            background: var(--b3-theme-primary);
        }

        &__switch[aria-checked="true"] &__switch-thumb {
            transform: translateX(12px);
        }


        &__action-btn {
            padding: 2px 8px;
            font-size: 11px;
            border: 1px solid var(--b3-border-color);
            border-radius: 3px;
            background: var(--b3-theme-background);
            cursor: pointer;
            color: var(--b3-theme-on-surface);

            &:hover {
                border-color: var(--b3-theme-primary);
            }

            &--danger:hover {
                border-color: var(--b3-theme-error);
                color: var(--b3-theme-error);
            }
        }

        &__empty {
            text-align: center;
            padding: 20px;
            color: var(--b3-theme-on-surface);
            opacity: 0.4;
        }

        &__edit {
            display: flex;
            flex-direction: column;
            gap: 10px;
            padding: 12px;
            border: 1px solid var(--b3-border-color);
            border-radius: 6px;
            background: var(--b3-theme-surface);
        }

        &__field {
            display: flex;
            flex-direction: column;
            gap: 3px;

            label {
                font-size: 12px;
                font-weight: 600;
                color: var(--b3-theme-on-surface);
                opacity: 0.8;
            }
        }

        &__hint {
            font-size: 11px;
            color: var(--b3-theme-on-surface);
            opacity: 0.5;
        }

        &__edit-actions {
            display: flex;
            justify-content: flex-end;
            gap: 8px;
            padding-top: 8px;
        }
    }
</style>
