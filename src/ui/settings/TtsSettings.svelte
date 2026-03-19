<script lang="ts">
    import type LanguageLearnerPlugin from "@/index";
    import { ttsService, DEFAULT_TTS_CONFIG, type TTSConfig, type TTSProvider } from "@/core/services/tts-service";
    import { showMessage } from "siyuan";

    export let plugin: LanguageLearnerPlugin;

    const STORAGE_NAME = "ll-config";

    let config: TTSConfig = { ...DEFAULT_TTS_CONFIG };

    function loadConfig(): void {
        const saved = plugin.data[STORAGE_NAME]?.tts;
        config = {
            ...DEFAULT_TTS_CONFIG,
            ...(saved || {}),
            edge: {
                ...DEFAULT_TTS_CONFIG.edge,
                ...(saved?.edge || {}),
            },
        };
        ttsService.setConfig(config);
    }

    loadConfig();

    async function saveConfig(): Promise<void> {
        if (!plugin.data[STORAGE_NAME]) {
            plugin.data[STORAGE_NAME] = {};
        }
        plugin.data[STORAGE_NAME].tts = config;
        await plugin.saveData(STORAGE_NAME, plugin.data[STORAGE_NAME]);
        ttsService.setConfig(config);
        showMessage("已保存 TTS 设置", 2000);
    }

    function handleProviderChange(e: Event) {
        const target = e.target as HTMLSelectElement;
        config.provider = target.value as TTSProvider;
        void saveConfig();
    }
</script>

<div class="ll-tts-settings">
    <h3>TTS 设置</h3>

    <div class="ll-tts-settings__field">
        <label class="ll-tts-settings__label" for="ll-tts-provider">朗读引擎</label>
        <select id="ll-tts-provider" class="b3-select" bind:value={config.provider} on:change={handleProviderChange}>
            <option value="webspeech">Web Speech（浏览器）</option>
            <option value="edge">Edge TTS（高质量）</option>
        </select>
    </div>

    {#if config.provider === "webspeech"}
        <div class="ll-tts-settings__field">
            <label class="ll-tts-settings__label" for="ll-tts-rate">语速</label>
            <input
                id="ll-tts-rate"
                class="b3-text-field"
                type="number"
                min="0.1"
                max="10"
                step="0.1"
                bind:value={config.rate}
                on:change={saveConfig}
            />
        </div>

        <div class="ll-tts-settings__field">
            <label class="ll-tts-settings__label" for="ll-tts-pitch">音调</label>
            <input
                id="ll-tts-pitch"
                class="b3-text-field"
                type="number"
                min="0"
                max="2"
                step="0.1"
                bind:value={config.pitch}
                on:change={saveConfig}
            />
        </div>

        <div class="ll-tts-settings__field">
            <label class="ll-tts-settings__label" for="ll-tts-volume">音量</label>
            <input
                id="ll-tts-volume"
                class="b3-text-field"
                type="number"
                min="0"
                max="1"
                step="0.05"
                bind:value={config.volume}
                on:change={saveConfig}
            />
        </div>

        <div class="ll-tts-settings__field">
            <label class="ll-tts-settings__label" for="ll-tts-voice">指定语音名称（可选）</label>
            <input
                id="ll-tts-voice"
                class="b3-text-field fn__block"
                type="text"
                placeholder="如：Microsoft Xiaoxiao - Chinese (Simplified)"
                bind:value={config.voiceName}
                on:change={saveConfig}
            />
        </div>
    {:else}
        <div class="ll-tts-settings__field">
            <label class="ll-tts-settings__label" for="ll-edge-endpoint">Edge 端点</label>
            <input
                id="ll-edge-endpoint"
                class="b3-text-field fn__block"
                type="text"
                placeholder="https://speech.platform.bing.com/.../edge/v1?TrustedClientToken=YOUR_TOKEN"
                bind:value={config.edge.endpoint}
                on:change={saveConfig}
            />
            <span class="ll-tts-settings__hint">如需使用 token，请将 token 直接拼到 URL 或填写下方 Token 字段。</span>
        </div>

        <div class="ll-tts-settings__field">
            <label class="ll-tts-settings__label" for="ll-edge-token">Trusted Client Token</label>
            <input
                id="ll-edge-token"
                class="b3-text-field fn__block"
                type="text"
                placeholder="留空表示端点已包含 token"
                bind:value={config.edge.token}
                on:change={saveConfig}
            />
        </div>

        <div class="ll-tts-settings__field">
            <label class="ll-tts-settings__label" for="ll-edge-voice">语音名称</label>
            <input
                id="ll-edge-voice"
                class="b3-text-field fn__block"
                type="text"
                placeholder="zh-CN-XiaoxiaoNeural"
                bind:value={config.edge.voice}
                on:change={saveConfig}
            />
        </div>

        <div class="ll-tts-settings__field">
            <label class="ll-tts-settings__label" for="ll-edge-format">输出格式</label>
            <input
                id="ll-edge-format"
                class="b3-text-field fn__block"
                type="text"
                placeholder="audio-24khz-48kbitrate-mono-mp3"
                bind:value={config.edge.outputFormat}
                on:change={saveConfig}
            />
        </div>

        <div class="ll-tts-settings__field">
            <label class="ll-tts-settings__label" for="ll-edge-rate">Edge 语速（百分比）</label>
            <input
                id="ll-edge-rate"
                class="b3-text-field"
                type="text"
                placeholder="0%"
                bind:value={config.edge.rate}
                on:change={saveConfig}
            />
        </div>

        <div class="ll-tts-settings__field">
            <label class="ll-tts-settings__label" for="ll-edge-pitch">Edge 音调（百分比）</label>
            <input
                id="ll-edge-pitch"
                class="b3-text-field"
                type="text"
                placeholder="0%"
                bind:value={config.edge.pitch}
                on:change={saveConfig}
            />
        </div>
    {/if}
</div>

<style lang="scss">
    .ll-tts-settings {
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

        &__hint {
            display: block;
            margin-top: 6px;
            font-size: 12px;
            color: var(--b3-theme-on-surface);
            opacity: 0.6;
        }
    }
</style>
