<script lang="ts">
    import type LanguageLearnerPlugin from "@/index";
    import { showMessage } from "siyuan";
    import {
        setHighlightExcludeConfig,
        setHighlightColorConfig,
        DEFAULT_HIGHLIGHT_EXCLUDE_CONFIG,
        DEFAULT_HIGHLIGHT_COLOR_CONFIG,
        type HighlightColorConfig,
    } from "@/adapters/protyle-highlight";

    export let plugin: LanguageLearnerPlugin;
    export let mode: "exclude" | "colors" = "exclude";

    const STORAGE_NAME = "ll-config";

    type HighlightExcludeConfig = typeof DEFAULT_HIGHLIGHT_EXCLUDE_CONFIG;

    let config: HighlightExcludeConfig = { ...DEFAULT_HIGHLIGHT_EXCLUDE_CONFIG };
    let colors: HighlightColorConfig = { ...DEFAULT_HIGHLIGHT_COLOR_CONFIG };

    const colorItems: { key: keyof HighlightColorConfig; label: string }[] = [
        { key: "unknown", label: "未知" },
        { key: "learning1", label: "学习 1" },
        { key: "learning2", label: "学习 2" },
        { key: "learning3", label: "学习 3" },
        { key: "learning4", label: "学习 4" },
        { key: "learning5", label: "学习 5" },
        { key: "wellKnown", label: "已掌握" },
        { key: "ignored", label: "忽略" },
    ];

    function loadConfig(): void {
        const saved = plugin.data[STORAGE_NAME]?.highlightExclude;
        const savedColors = plugin.data[STORAGE_NAME]?.highlightColors;
        config = {
            ...DEFAULT_HIGHLIGHT_EXCLUDE_CONFIG,
            ...(saved || {}),
        };
        colors = {
            ...DEFAULT_HIGHLIGHT_COLOR_CONFIG,
            ...(savedColors || {}),
        };
        setHighlightExcludeConfig(config);
        setHighlightColorConfig(colors);
    }

    loadConfig();

    async function saveConfig(): Promise<void> {
        if (!plugin.data[STORAGE_NAME]) {
            plugin.data[STORAGE_NAME] = {};
        }
        plugin.data[STORAGE_NAME].highlightExclude = config;
        await plugin.saveData(STORAGE_NAME, plugin.data[STORAGE_NAME]);
        setHighlightExcludeConfig(config);
        showMessage("已保存高亮排除设置", 2000);
    }

    async function saveColors(): Promise<void> {
        if (!plugin.data[STORAGE_NAME]) {
            plugin.data[STORAGE_NAME] = {};
        }
        plugin.data[STORAGE_NAME].highlightColors = colors;
        await plugin.saveData(STORAGE_NAME, plugin.data[STORAGE_NAME]);
        setHighlightColorConfig(colors);
        showMessage("已保存高亮颜色设置", 2000);
    }

    function normalizeColorInput(value: string): string {
        return value.trim();
    }
</script>

<div class="ll-highlight-settings">
    {#if mode === "exclude"}
        <div class="ll-highlight-settings__field">
            <label class="ll-highlight-settings__label">
                <input type="checkbox" bind:checked={config.excludeCodeBlocks} on:change={saveConfig} />
                代码块（含 Mermaid/PlantUML 等图表代码块）
            </label>
        </div>

        <div class="ll-highlight-settings__field">
            <label class="ll-highlight-settings__label">
                <input type="checkbox" bind:checked={config.excludeInlineCode} on:change={saveConfig} />
                行内代码
            </label>
        </div>

        <div class="ll-highlight-settings__field">
            <label class="ll-highlight-settings__label">
                <input type="checkbox" bind:checked={config.excludeMath} on:change={saveConfig} />
                数学公式（行内 + 块级）
            </label>
        </div>

        <div class="ll-highlight-settings__field">
            <label class="ll-highlight-settings__label">
                <input type="checkbox" bind:checked={config.excludeMermaidRender} on:change={saveConfig} />
                图表渲染结果（SVG/渲染容器）
            </label>
        </div>

        <div class="ll-highlight-settings__field">
            <label class="ll-highlight-settings__label">
                <input type="checkbox" bind:checked={config.excludeTitle} on:change={saveConfig} />
                文档标题区域
            </label>
        </div>

        <div class="ll-highlight-settings__field">
            <label class="ll-highlight-settings__label">
                <input type="checkbox" bind:checked={config.excludeAttributes} on:change={saveConfig} />
                文档/块属性区域
            </label>
        </div>

        <div class="ll-highlight-settings__field">
            <label class="ll-highlight-settings__label">
                <input type="checkbox" bind:checked={config.excludeBreadcrumb} on:change={saveConfig} />
                面包屑区域
            </label>
        </div>

        <div class="ll-highlight-settings__hint">
            默认仅勾选“代码块/行内代码/数学公式/图表渲染结果”。其余可按需开启。
        </div>
    {:else}
        <div class="ll-highlight-settings__color-group">
            {#each colorItems as item}
                <div class="ll-highlight-settings__color-row">
                    <span class="ll-highlight-settings__color-label">{item.label}</span>
                    <input
                        type="color"
                        value={colors[item.key]}
                        on:change={(e) => {
                            const target = e.target;
                            if (target instanceof HTMLInputElement) {
                                const value = target.value;
                                if (value.startsWith("#")) {
                                    colors[item.key] = value;
                                    saveColors();
                                }
                            }
                        }}
                    />
                    <input
                        class="b3-text-field ll-highlight-settings__color-text"
                        type="text"
                        value={colors[item.key]}
                        on:change={(e) => {
                            const target = e.target;
                            if (target instanceof HTMLInputElement) {
                                colors[item.key] = normalizeColorInput(target.value);
                                saveColors();
                            }
                        }}
                    />
                </div>
            {/each}
        </div>

        <div class="ll-highlight-settings__hint">
            颜色文本支持 hex 或 rgba，例如：#AABBCC / rgba(173,216,230,0.45)。
        </div>
    {/if}
</div>

<style lang="scss">
    .ll-highlight-settings {
        &__field {
            margin-bottom: 12px;
        }

        &__label {
            display: flex;
            gap: 8px;
            align-items: center;
            font-size: 14px;
            color: var(--b3-theme-on-surface);
        }

        &__hint {
            margin-top: 12px;
            font-size: 12px;
            color: var(--b3-theme-on-surface);
            opacity: 0.6;
        }

        &__color-group {
            display: flex;
            flex-direction: column;
            gap: 10px;
            margin: 4px 0 12px;
        }

        &__color-row {
            display: grid;
            grid-template-columns: 80px 44px 1fr;
            gap: 12px;
            align-items: center;
        }

        &__color-label {
            font-size: 13px;
            color: var(--b3-theme-on-surface);
        }

        &__color-text {
            width: 100%;
        }
    }
</style>
