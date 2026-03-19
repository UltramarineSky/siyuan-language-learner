<script lang="ts">
    /** 设置面板 */
    import type LanguageLearnerPlugin from "@/index";
    import LanguageSettings from "@/ui/settings/LanguageSettings.svelte";
    import DictionarySettings from "@/ui/settings/DictionarySettings.svelte";
    import AnkiSettings from "@/ui/settings/AnkiSettings.svelte";
    import ImportDialog from "@/ui/dialogs/ImportDialog.svelte";
    import ExportDialog from "@/ui/dialogs/ExportDialog.svelte";
    import BackupDialog from "@/ui/dialogs/BackupDialog.svelte";
    import DebugSettings from "@/ui/settings/DebugSettings.svelte";
    import TtsSettings from "@/ui/settings/TtsSettings.svelte";
    import HighlightSettings from "@/ui/settings/HighlightSettings.svelte";
    import ImmersiveReadingSettings from "@/ui/settings/ImmersiveReadingSettings.svelte";
    import { showMessage } from "siyuan";
    import { bionicService, DEFAULT_BIONIC_CONFIG } from "@/core/render/bionic-service";

    export let plugin: LanguageLearnerPlugin;

    type SettingsSection = "general" | "language" | "dictionary" | "data" | "anki" | "tts" | "highlight" | "theme" | "reading" | "debug";
    type DataTabKey = "import" | "export" | "backup";
    type HighlightTabKey = "exclude" | "colors";
    type ReadingTabKey = "immersive" | "bionic";

    let activeSection: SettingsSection = "general";
    let activeDataTab: DataTabKey = "import";
    let activeHighlightTab: HighlightTabKey = "exclude";
    let activeReadingTab: ReadingTabKey = "immersive";

    const sections: { key: SettingsSection; label: string }[] = [
        { key: "general", label: "常规" },
        { key: "language", label: "语言" },
        { key: "dictionary", label: "词典" },
        { key: "data", label: "数据管理" },
        { key: "anki", label: "Anki" },
        { key: "tts", label: "TTS" },
        { key: "highlight", label: "高亮" },
        { key: "theme", label: "主题" },
        { key: "reading", label: "阅读增强" },
        { key: "debug", label: "调试" },
    ];

    const dataTabs: { key: DataTabKey; label: string }[] = [
        { key: "import", label: "导入" },
        { key: "export", label: "导出" },
        { key: "backup", label: "备份/恢复" },
    ];

    const highlightTabs: { key: HighlightTabKey; label: string }[] = [
        { key: "exclude", label: "排除设置" },
        { key: "colors", label: "颜色设置" },
    ];

    const readingTabs: { key: ReadingTabKey; label: string }[] = [
        { key: "immersive", label: "沉浸式阅读" },
        { key: "bionic", label: "仿生阅读" },
    ];

    let wordLookupModifier = plugin.data["ll-config"]?.wordLookupModifier || "none";
    let parentDocId = plugin.data["ll-config"]?.parentDocId || "";

    const initialBionic = plugin.data["ll-config"]?.bionic || {};
    bionicService.setConfig({ ...DEFAULT_BIONIC_CONFIG, ...initialBionic });
    let bionicConfig = bionicService.getConfig();

    async function handleModifierChange(e: Event) {
        const target = e.target as HTMLSelectElement;
        wordLookupModifier = target.value;

        if (!plugin.data["ll-config"]) {
            plugin.data["ll-config"] = {};
        }
        plugin.data["ll-config"].wordLookupModifier = wordLookupModifier;

        await plugin.saveData("ll-config", plugin.data["ll-config"]);
        showMessage("已保存划词查询设置", 2000);
    }

    const PARENT_DOC_ID_EVENT = "ll-parent-doc-id-updated";
    const BIONIC_CONFIG_EVENT = "ll-bionic-config-updated";

    async function handleParentDocIdChange(e: Event) {
        const target = e.target as HTMLInputElement;
        parentDocId = target.value.trim();

        if (!plugin.data["ll-config"]) {
            plugin.data["ll-config"] = {};
        }
        plugin.data["ll-config"].parentDocId = parentDocId;

        await plugin.saveData("ll-config", plugin.data["ll-config"]);
        window.dispatchEvent(new CustomEvent(PARENT_DOC_ID_EVENT, { detail: { parentDocId } }));
        showMessage("已保存父文档 ID", 2000);
    }

    async function saveBionicConfig(nextConfig: typeof bionicConfig) {
        if (!plugin.data["ll-config"]) {
            plugin.data["ll-config"] = {};
        }
        plugin.data["ll-config"].bionic = nextConfig;
        await plugin.saveData("ll-config", plugin.data["ll-config"]);
        bionicService.setConfig(nextConfig);
        bionicConfig = bionicService.getConfig();
        window.dispatchEvent(new CustomEvent(BIONIC_CONFIG_EVENT, { detail: { bionic: bionicConfig } }));
        showMessage("已保存仿生阅读设置", 2000);
    }
</script>

<div class="ll-settings">
    <div class="ll-settings__nav">
        {#each sections as section}
            <button
                class="ll-settings__nav-item"
                class:ll-settings__nav-item--active={activeSection === section.key}
                on:click={() => activeSection = section.key}
            >
                {section.label}
            </button>
        {/each}
    </div>

    <div class="ll-settings__content">
        {#if activeSection === "general"}
            <div class="ll-settings__section">
                <h3>常规设置</h3>

                <div class="ll-settings__field">
                    <label class="ll-settings__label" for="ll-word-lookup-modifier">
                        划词查询修饰键
                        <span class="ll-settings__hint-inline">选中文本后按住修饰键触发查词</span>
                    </label>
                    <select
                        id="ll-word-lookup-modifier"
                        class="b3-select"
                        bind:value={wordLookupModifier}
                        on:change={handleModifierChange}
                    >
                        <option value="none">禁用</option>
                        <option value="ctrl">Ctrl</option>
                        <option value="alt">Alt</option>
                        <option value="meta">Meta (⌘/Win)</option>
                    </select>
                </div>

                <div class="ll-settings__field">
                    <label class="ll-settings__label" for="ll-parent-doc-id">
                        父文档 ID（用于创建学习文档）
                        <span class="ll-settings__hint-inline">请输入文档块 ID，插件会在该文档下创建子文档</span>
                    </label>
                    <input
                        id="ll-parent-doc-id"
                        class="b3-text-field fn__block"
                        type="text"
                        placeholder="例如：20240316123456-abcdefg"
                        bind:value={parentDocId}
                        on:change={handleParentDocIdChange}
                    />
                </div>
            </div>
        {:else if activeSection === "language"}
            <div class="ll-settings__section">
                <LanguageSettings />
            </div>
        {:else if activeSection === "dictionary"}
            <div class="ll-settings__section">
                <DictionarySettings />
            </div>
        {:else if activeSection === "data"}
            <div class="ll-settings__section">
                <div class="ll-settings__subtabs">
                    {#each dataTabs as tab}
                        <button
                            class="ll-settings__subtab"
                            class:ll-settings__subtab--active={activeDataTab === tab.key}
                            on:click={() => activeDataTab = tab.key}
                        >
                            {tab.label}
                        </button>
                    {/each}
                </div>
                {#if activeDataTab === "import"}
                    <div class="ll-settings__data-group">
                        <h4>导入词条</h4>
                        <ImportDialog />
                    </div>
                {:else if activeDataTab === "export"}
                    <div class="ll-settings__data-group">
                        <h4>导出词条</h4>
                        <ExportDialog />
                    </div>
                {:else if activeDataTab === "backup"}
                    <div class="ll-settings__data-group">
                        <h4>备份与恢复</h4>
                        <BackupDialog />
                    </div>
                {/if}
            </div>
        {:else if activeSection === "anki"}
            <div class="ll-settings__section">
                <AnkiSettings />
            </div>
        {:else if activeSection === "tts"}
            <div class="ll-settings__section">
                <TtsSettings {plugin} />
            </div>
        {:else if activeSection === "highlight"}
            <div class="ll-settings__section">
                <div class="ll-settings__subtabs">
                    {#each highlightTabs as tab}
                        <button
                            class="ll-settings__subtab"
                            class:ll-settings__subtab--active={activeHighlightTab === tab.key}
                            on:click={() => activeHighlightTab = tab.key}
                        >
                            {tab.label}
                        </button>
                    {/each}
                </div>

                <HighlightSettings {plugin} mode={activeHighlightTab} />
            </div>
        {:else if activeSection === "theme"}
            <div class="ll-settings__section">
                <p class="ll-settings__hint">主题切换功能将在此显示。</p>
            </div>
        {:else if activeSection === "reading"}
            <div class="ll-settings__section">
                <div class="ll-settings__subtabs">
                    {#each readingTabs as tab}
                        <button
                            class="ll-settings__subtab"
                            class:ll-settings__subtab--active={activeReadingTab === tab.key}
                            on:click={() => activeReadingTab = tab.key}
                        >
                            {tab.label}
                        </button>
                    {/each}
                </div>

                {#if activeReadingTab === "immersive"}
                    <ImmersiveReadingSettings {plugin} />
                {:else}
                    <div class="ll-settings__section-block">
                        <div class="ll-settings__field">
                            <label class="ll-settings__label" for="ll-bionic-enabled">
                                仿生阅读（Bionic Reading）
                                <span class="ll-settings__hint-inline">加粗词首以提升阅读聚焦</span>
                            </label>
                            <label class="ll-settings__switch">
                                <input
                                    id="ll-bionic-enabled"
                                    type="checkbox"
                                    bind:checked={bionicConfig.enabled}
                                    on:change={() => saveBionicConfig({ ...bionicConfig })}
                                />
                                <span class="ll-settings__switch-slider"></span>
                            </label>
                        </div>

                        <div class="ll-settings__field">
                            <label class="ll-settings__label" for="ll-bionic-font-family">
                                字体
                                <span class="ll-settings__hint-inline">auto 表示不覆盖</span>
                            </label>
                            <input
                                id="ll-bionic-font-family"
                                class="b3-text-field fn__block"
                                type="text"
                                placeholder="auto"
                                bind:value={bionicConfig.fontFamily}
                                on:change={() => saveBionicConfig({ ...bionicConfig })}
                            />
                        </div>

                        <div class="ll-settings__field">
                            <label class="ll-settings__label" for="ll-bionic-font-size">
                                字号
                            </label>
                            <input
                                id="ll-bionic-font-size"
                                class="b3-text-field"
                                type="number"
                                min="12"
                                max="32"
                                step="1"
                                bind:value={bionicConfig.fontSize}
                                on:change={() => saveBionicConfig({ ...bionicConfig })}
                            />
                        </div>

                        <div class="ll-settings__field">
                            <label class="ll-settings__label" for="ll-bionic-bold-ratio">
                                词首加粗比例
                                <span class="ll-settings__hint-inline">建议 0.3 ~ 0.5</span>
                            </label>
                            <input
                                id="ll-bionic-bold-ratio"
                                class="b3-text-field"
                                type="number"
                                min="0.1"
                                max="0.9"
                                step="0.05"
                                bind:value={bionicConfig.boldRatio}
                                on:change={() => saveBionicConfig({ ...bionicConfig })}
                            />
                        </div>
                    </div>
                {/if}
            </div>
        {:else if activeSection === "debug"}
            <div class="ll-settings__section">
                <DebugSettings />
            </div>
        {/if}
    </div>
</div>

<style lang="scss">
    .ll-settings {
        display: flex;
        height: 100%;

        &__nav {
            width: 160px;
            border-right: 1px solid var(--b3-border-color);
            padding: 8px 0;
            flex-shrink: 0;
        }

        &__nav-item {
            display: block;
            width: 100%;
            padding: 8px 16px;
            text-align: left;
            border: none;
            background: transparent;
            cursor: pointer;
            font-size: 14px;
            color: var(--b3-theme-on-background);

            &:hover {
                background: var(--b3-theme-background-light);
            }

            &--active {
                background: var(--b3-theme-primary-lightest);
                color: var(--b3-theme-primary);
                font-weight: 600;
            }
        }

        &__content {
            flex: 1;
            padding: 16px 24px;
            overflow-y: auto;
            height: 480px;
        }

        &__section {
            h3 {
                margin: 0 0 12px;
                font-size: 16px;
            }
        }

        &__section-block {
            padding-top: 4px;
        }

        &__hint {
            color: var(--b3-theme-on-surface);
            opacity: 0.5;
            font-size: 13px;
        }

        &__field {
            margin-bottom: 16px;
        }

        &__switch {
            position: relative;
            display: inline-block;
            width: 44px;
            height: 22px;
        }

        &__switch input {
            opacity: 0;
            width: 0;
            height: 0;
        }

        &__switch-slider {
            position: absolute;
            cursor: pointer;
            inset: 0;
            background: var(--b3-border-color);
            transition: 0.2s;
            border-radius: 22px;
        }

        &__switch-slider:before {
            position: absolute;
            content: "";
            height: 18px;
            width: 18px;
            left: 2px;
            top: 2px;
            background: var(--b3-theme-background);
            transition: 0.2s;
            border-radius: 50%;
        }

        &__switch input:checked + &__switch-slider {
            background: var(--b3-theme-primary);
        }

        &__switch input:checked + &__switch-slider:before {
            transform: translateX(22px);
        }

        &__label {
            display: block;
            margin-bottom: 6px;
            font-size: 14px;
            color: var(--b3-theme-on-surface);
        }

        &__hint-inline {
            display: block;
            font-size: 12px;
            color: var(--b3-theme-on-surface);
            opacity: 0.6;
            margin-top: 2px;
        }

        &__subtabs {
            display: flex;
            gap: 8px;
            margin-bottom: 16px;
        }

        &__subtab {
            padding: 6px 12px;
            border-radius: 6px;
            border: 1px solid var(--b3-border-color);
            background: var(--b3-theme-background);
            font-size: 13px;
            cursor: pointer;
            color: var(--b3-theme-on-background);

            &:hover {
                background: var(--b3-theme-background-light);
            }

            &--active {
                background: var(--b3-theme-primary-lightest);
                border-color: var(--b3-theme-primary);
                color: var(--b3-theme-primary);
                font-weight: 600;
            }
        }

        &__data-group {
            margin-bottom: 24px;
            padding-bottom: 24px;
            border-bottom: 1px solid var(--b3-border-color);

            h4 {
                margin: 0 0 8px;
                font-size: 14px;
                color: var(--b3-theme-on-surface);
            }

            &:last-child {
                border-bottom: none;
                margin-bottom: 0;
                padding-bottom: 0;
            }
        }
    }
</style>
