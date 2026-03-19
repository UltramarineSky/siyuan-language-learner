<script lang="ts">
    import type LanguageLearnerPlugin from "@/index";
    import {
        DEFAULT_IMMERSIVE_READING_CONFIG,
        setImmersiveReadingConfig,
        type ImmersiveReadingConfig,
    } from "@/adapters/immersive-reader";
    import { showMessage } from "siyuan";

    export let plugin: LanguageLearnerPlugin;

    const STORAGE_NAME = "ll-config";

    let config: ImmersiveReadingConfig = { ...DEFAULT_IMMERSIVE_READING_CONFIG };

    function loadConfig(): void {
        const saved = plugin.data[STORAGE_NAME]?.immersiveReading;
        config = {
            ...DEFAULT_IMMERSIVE_READING_CONFIG,
            ...(saved || {}),
        };
        setImmersiveReadingConfig(config);
    }

    loadConfig();

    async function saveConfig(): Promise<void> {
        if (!plugin.data[STORAGE_NAME]) {
            plugin.data[STORAGE_NAME] = {};
        }
        plugin.data[STORAGE_NAME].immersiveReading = {
            ...config,
        };
        await plugin.saveData(STORAGE_NAME, plugin.data[STORAGE_NAME]);
        setImmersiveReadingConfig(config);
        showMessage("已保存沉浸式阅读设置", 2000);
    }
</script>

<div class="ll-immersive-settings">
    <h3>沉浸式阅读</h3>

    <div class="ll-immersive-settings__field">
        <label class="ll-immersive-settings__label" for="ll-immersive-enabled-by-default">
            默认进入沉浸式阅读
            <span class="ll-immersive-settings__hint-inline">文档加载后自动开启沉浸式阅读</span>
        </label>
        <label class="ll-immersive-settings__switch">
            <input
                id="ll-immersive-enabled-by-default"
                type="checkbox"
                bind:checked={config.enabledByDefault}
                on:change={saveConfig}
            />
            <span class="ll-immersive-settings__switch-slider"></span>
        </label>
    </div>

    <div class="ll-immersive-settings__field">
        <label class="ll-immersive-settings__label" for="ll-immersive-focus-block-count">
            默认聚焦块数
            <span class="ll-immersive-settings__hint-inline">建议使用奇数，范围 1 ~ 9</span>
        </label>
        <input
            id="ll-immersive-focus-block-count"
            class="b3-text-field"
            type="number"
            min="1"
            max="9"
            step="2"
            bind:value={config.focusBlockCount}
            on:change={saveConfig}
        />
    </div>

    <div class="ll-immersive-settings__field">
        <label class="ll-immersive-settings__label" for="ll-immersive-near-opacity">
            邻近块透明度
            <span class="ll-immersive-settings__hint-inline">越高越清晰</span>
        </label>
        <input
            id="ll-immersive-near-opacity"
            class="b3-text-field"
            type="number"
            min="0.2"
            max="1"
            step="0.05"
            bind:value={config.nearOpacity}
            on:change={saveConfig}
        />
    </div>

    <div class="ll-immersive-settings__field">
        <label class="ll-immersive-settings__label" for="ll-immersive-far-opacity">
            远端块透明度
            <span class="ll-immersive-settings__hint-inline">越低越淡化</span>
        </label>
        <input
            id="ll-immersive-far-opacity"
            class="b3-text-field"
            type="number"
            min="0.05"
            max="0.8"
            step="0.05"
            bind:value={config.farOpacity}
            on:change={saveConfig}
        />
    </div>

    <div class="ll-immersive-settings__field">
        <label class="ll-immersive-settings__label" for="ll-immersive-auto-center">
            自动居中焦点块
            <span class="ll-immersive-settings__hint-inline">滚轮切换时将焦点块滚动到视图中心</span>
        </label>
        <label class="ll-immersive-settings__switch">
            <input
                id="ll-immersive-auto-center"
                type="checkbox"
                bind:checked={config.autoCenter}
                on:change={saveConfig}
            />
            <span class="ll-immersive-settings__switch-slider"></span>
        </label>
    </div>

    <div class="ll-immersive-settings__field">
        <label class="ll-immersive-settings__label" for="ll-immersive-wheel-throttle">
            滚轮切换节流（毫秒）
            <span class="ll-immersive-settings__hint-inline">防止滚轮过快切过多个块</span>
        </label>
        <input
            id="ll-immersive-wheel-throttle"
            class="b3-text-field"
            type="number"
            min="40"
            max="1000"
            step="10"
            bind:value={config.wheelThrottleMs}
            on:change={saveConfig}
        />
    </div>

    <div class="ll-immersive-settings__hint">
        代码块和数学块在沉浸式阅读中会保留显示，不会被过滤。
    </div>
</div>

<style lang="scss">
    .ll-immersive-settings {
        h3 {
            margin: 0 0 12px;
            font-size: 16px;
        }

        &__field {
            margin-bottom: 16px;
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

        &__hint {
            font-size: 12px;
            color: var(--b3-theme-on-surface);
            opacity: 0.6;
            margin-top: 8px;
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
    }
</style>
