<script lang="ts">
    /** 调试设置组件 */
    import { debugService, LogLevel } from "@/core/services/debug-service";
    import { showMessage } from "siyuan";
    import { onMount, onDestroy } from "svelte";

    // 调试配置
    let debugEnabled = false;
    let logLevel = LogLevel.INFO;
    let enableFileLogging = false;
    let enablePerformanceTracking = false;

    // 日志统计
    let stats = {
        totalLogs: 0,
        byLevel: {} as Record<string, number>,
        byCategory: {} as Record<string, number>,
    };

    // 日志查看器
    let showLogViewer = false;
    let logs: any[] = [];
    let filterLevel: LogLevel | null = null;
    let filterCategory = "";

    // 定时刷新统计
    let refreshInterval: number | null = null;

    onMount(() => {
        // 加载配置
        const config = debugService["config"];
        debugEnabled = config.enabled;
        logLevel = config.logLevel;
        enableFileLogging = config.enableFileLogging;
        enablePerformanceTracking = config.enablePerformanceTracking;

        // 定时刷新统计（每秒）
        refreshInterval = window.setInterval(() => {
            if (debugEnabled) {
                stats = debugService.getStats();
            }
        }, 1000);
    });

    onDestroy(() => {
        if (refreshInterval !== null) {
            clearInterval(refreshInterval);
        }
    });

    async function toggleDebug() {
        debugEnabled = !debugEnabled;
        debugService.updateConfig({ enabled: debugEnabled });

        if (debugEnabled) {
            showMessage("调试模式已启用", 2000);
            stats = debugService.getStats();
        } else {
            showMessage("调试模式已禁用", 2000);
        }
    }

    async function updateLogLevel(e: Event) {
        const target = e.target as HTMLSelectElement;
        logLevel = parseInt(target.value) as LogLevel;
        debugService.updateConfig({ logLevel });
        showMessage("日志级别已更新", 2000);
    }

    async function toggleFileLogging() {
        enableFileLogging = !enableFileLogging;
        debugService.updateConfig({ enableFileLogging });
        showMessage(enableFileLogging ? "文件日志已启用" : "文件日志已禁用", 2000);
    }

    async function togglePerformanceTracking() {
        enablePerformanceTracking = !enablePerformanceTracking;
        debugService.updateConfig({ enablePerformanceTracking });
        showMessage(enablePerformanceTracking ? "性能追踪已启用" : "性能追踪已禁用", 2000);
    }

    function openLogViewer() {
        showLogViewer = true;
        refreshLogs();
    }

    function closeLogViewer() {
        showLogViewer = false;
    }

    function refreshLogs() {
        const filter: any = {};
        if (filterLevel !== null) {
            filter.level = filterLevel;
        }
        if (filterCategory) {
            filter.category = filterCategory;
        }
        logs = debugService.getLogs(filter);
    }

    function clearLogs() {
        if (confirm("确定要清空所有日志吗？")) {
            debugService.clearLogs();
            stats = debugService.getStats();
            refreshLogs();
            showMessage("日志已清空", 2000);
        }
    }

    function exportLogsAsJSON() {
        const json = debugService.exportLogsAsJSON();
        downloadFile("debug-logs.json", json, "application/json");
        showMessage("日志已导出为 JSON", 2000);
    }

    function exportLogsAsText() {
        const text = debugService.exportLogsAsText();
        downloadFile("debug-logs.txt", text, "text/plain");
        showMessage("日志已导出为文本", 2000);
    }

    function downloadFile(filename: string, content: string, mimeType: string) {
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
    }

    function formatTimestamp(timestamp: number): string {
        return new Date(timestamp).toLocaleString("zh-CN");
    }

    function getLevelName(level: LogLevel): string {
        return LogLevel[level];
    }

    function getLevelColor(level: LogLevel): string {
        switch (level) {
            case LogLevel.DEBUG: return "#888";
            case LogLevel.INFO: return "#4285f4";
            case LogLevel.WARN: return "#fbbc04";
            case LogLevel.ERROR: return "#ea4335";
            default: return "#000";
        }
    }
</script>

<div class="ll-debug-settings">
    <h3>调试设置</h3>

    <!-- 调试模式开关 -->
    <div class="ll-debug-settings__field">
        <label class="ll-debug-settings__label">
            <input type="checkbox" checked={debugEnabled} on:change={toggleDebug} />
            启用调试模式
            <span class="ll-debug-settings__hint-inline">
                开启后将收集详细的运行日志和性能数据
            </span>
        </label>
    </div>

    {#if debugEnabled}
        <!-- 日志级别 -->
        <div class="ll-debug-settings__field">
            <label class="ll-debug-settings__label" for="ll-debug-log-level">
                日志级别
            </label>
            <select id="ll-debug-log-level" class="b3-select" value={logLevel} on:change={updateLogLevel}>
                <option value={LogLevel.DEBUG}>DEBUG（调试）</option>
                <option value={LogLevel.INFO}>INFO（信息）</option>
                <option value={LogLevel.WARN}>WARN（警告）</option>
                <option value={LogLevel.ERROR}>ERROR（错误）</option>
            </select>
        </div>

        <!-- 文件日志 -->
        <div class="ll-debug-settings__field">
            <label class="ll-debug-settings__label">
                <input type="checkbox" checked={enableFileLogging} on:change={toggleFileLogging} />
                启用文件日志
                <span class="ll-debug-settings__hint-inline">
                    在 Electron 环境下将日志写入文件（~/.siyuan-language-learner/debug.log）
                </span>
            </label>
        </div>

        <!-- 性能追踪 -->
        <div class="ll-debug-settings__field">
            <label class="ll-debug-settings__label">
                <input type="checkbox" checked={enablePerformanceTracking} on:change={togglePerformanceTracking} />
                启用性能追踪
                <span class="ll-debug-settings__hint-inline">
                    记录关键操作的执行时间
                </span>
            </label>
        </div>

        <!-- 统计信息 -->
        <div class="ll-debug-settings__stats">
            <h4>日志统计</h4>
            <div class="ll-debug-settings__stats-grid">
                <div class="ll-debug-settings__stat-item">
                    <span class="ll-debug-settings__stat-label">总日志数</span>
                    <span class="ll-debug-settings__stat-value">{stats.totalLogs}</span>
                </div>
                {#each Object.entries(stats.byLevel) as [level, count]}
                    <div class="ll-debug-settings__stat-item">
                        <span class="ll-debug-settings__stat-label">{level}</span>
                        <span class="ll-debug-settings__stat-value">{count}</span>
                    </div>
                {/each}
            </div>
        </div>

        <!-- 操作按钮 -->
        <div class="ll-debug-settings__actions">
            <button class="b3-button b3-button--outline" on:click={openLogViewer}>
                查看日志
            </button>
            <button class="b3-button b3-button--outline" on:click={exportLogsAsJSON}>
                导出 JSON
            </button>
            <button class="b3-button b3-button--outline" on:click={exportLogsAsText}>
                导出文本
            </button>
            <button class="b3-button b3-button--outline" on:click={clearLogs}>
                清空日志
            </button>
        </div>
    {/if}
</div>

<!-- 日志查看器弹窗 -->
{#if showLogViewer}
    <div class="ll-debug-log-viewer">
        <div class="ll-debug-log-viewer__overlay" on:click={closeLogViewer}></div>
        <div class="ll-debug-log-viewer__dialog">
            <div class="ll-debug-log-viewer__header">
                <h3>调试日志查看器</h3>
                <button class="b3-button b3-button--text" on:click={closeLogViewer}>✕</button>
            </div>

            <div class="ll-debug-log-viewer__filters">
                <select class="b3-select" bind:value={filterLevel} on:change={refreshLogs}>
                    <option value={null}>所有级别</option>
                    <option value={LogLevel.DEBUG}>DEBUG</option>
                    <option value={LogLevel.INFO}>INFO</option>
                    <option value={LogLevel.WARN}>WARN</option>
                    <option value={LogLevel.ERROR}>ERROR</option>
                </select>
                <input
                    type="text"
                    class="b3-text-field"
                    placeholder="筛选分类..."
                    bind:value={filterCategory}
                    on:input={refreshLogs}
                />
                <button class="b3-button b3-button--outline" on:click={refreshLogs}>刷新</button>
            </div>

            <div class="ll-debug-log-viewer__content">
                {#if logs.length === 0}
                    <div class="ll-debug-log-viewer__empty">暂无日志</div>
                {:else}
                    {#each logs as log}
                        <div class="ll-debug-log-viewer__entry" style="border-left-color: {getLevelColor(log.level)}">
                            <div class="ll-debug-log-viewer__entry-header">
                                <span class="ll-debug-log-viewer__entry-level" style="color: {getLevelColor(log.level)}">
                                    {getLevelName(log.level)}
                                </span>
                                <span class="ll-debug-log-viewer__entry-category">{log.category}</span>
                                <span class="ll-debug-log-viewer__entry-time">{formatTimestamp(log.timestamp)}</span>
                            </div>
                            <div class="ll-debug-log-viewer__entry-message">{log.message}</div>
                            {#if log.data}
                                <pre class="ll-debug-log-viewer__entry-data">{JSON.stringify(log.data, null, 2)}</pre>
                            {/if}
                            {#if log.stack}
                                <pre class="ll-debug-log-viewer__entry-stack">{log.stack}</pre>
                            {/if}
                        </div>
                    {/each}
                {/if}
            </div>
        </div>
    </div>
{/if}

<style lang="scss">
    .ll-debug-settings {
        h3 {
            margin: 0 0 16px;
            font-size: 16px;
        }

        h4 {
            margin: 0 0 8px;
            font-size: 14px;
        }

        &__field {
            margin-bottom: 16px;
        }

        &__label {
            display: block;
            font-size: 14px;
            color: var(--b3-theme-on-surface);

            input[type="checkbox"] {
                margin-right: 8px;
            }
        }

        &__hint-inline {
            display: block;
            font-size: 12px;
            color: var(--b3-theme-on-surface);
            opacity: 0.6;
            margin-top: 4px;
            margin-left: 24px;
        }

        &__stats {
            margin: 24px 0;
            padding: 16px;
            background: var(--b3-theme-surface);
            border-radius: 4px;
        }

        &__stats-grid {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
            gap: 12px;
        }

        &__stat-item {
            display: flex;
            flex-direction: column;
            gap: 4px;
        }

        &__stat-label {
            font-size: 12px;
            color: var(--b3-theme-on-surface);
            opacity: 0.7;
        }

        &__stat-value {
            font-size: 20px;
            font-weight: 600;
            color: var(--b3-theme-primary);
        }

        &__actions {
            display: flex;
            gap: 8px;
            flex-wrap: wrap;
        }
    }

    .ll-debug-log-viewer {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 1000;
        display: flex;
        align-items: center;
        justify-content: center;

        &__overlay {
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0, 0, 0, 0.5);
        }

        &__dialog {
            position: relative;
            width: 90%;
            max-width: 1000px;
            height: 80%;
            background: var(--b3-theme-background);
            border-radius: 8px;
            display: flex;
            flex-direction: column;
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
        }

        &__header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 16px 20px;
            border-bottom: 1px solid var(--b3-border-color);

            h3 {
                margin: 0;
                font-size: 16px;
            }
        }

        &__filters {
            display: flex;
            gap: 8px;
            padding: 12px 20px;
            border-bottom: 1px solid var(--b3-border-color);

            .b3-select, .b3-text-field {
                flex: 1;
            }
        }

        &__content {
            flex: 1;
            overflow-y: auto;
            padding: 16px 20px;
        }

        &__empty {
            text-align: center;
            padding: 40px;
            color: var(--b3-theme-on-surface);
            opacity: 0.5;
        }

        &__entry {
            margin-bottom: 12px;
            padding: 12px;
            background: var(--b3-theme-surface);
            border-radius: 4px;
            border-left: 3px solid;
        }

        &__entry-header {
            display: flex;
            gap: 12px;
            align-items: center;
            margin-bottom: 8px;
            font-size: 12px;
        }

        &__entry-level {
            font-weight: 600;
            text-transform: uppercase;
        }

        &__entry-category {
            padding: 2px 8px;
            background: var(--b3-theme-background);
            border-radius: 3px;
            font-family: monospace;
        }

        &__entry-time {
            margin-left: auto;
            opacity: 0.6;
        }

        &__entry-message {
            font-size: 14px;
            line-height: 1.5;
            margin-bottom: 8px;
        }

        &__entry-data, &__entry-stack {
            font-size: 12px;
            font-family: monospace;
            background: var(--b3-theme-background);
            padding: 8px;
            border-radius: 3px;
            overflow-x: auto;
            margin: 8px 0 0;
        }

        &__entry-stack {
            color: var(--b3-theme-error);
        }
    }
</style>
