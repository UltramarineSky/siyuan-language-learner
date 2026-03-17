<script lang="ts">
    /**
     * StatsTab — 统计仪表盘
     * 展示学习数据：总览、每日曲线、语言分布、复习预测、连续天数
     * 使用纯 CSS 柱状图和进度环，无外部图表依赖
     */
    import { onMount } from "svelte";
    import { statsService, type StatsData, type DailyPoint } from "@/core/services/stats-service";

    let data: StatsData | null = null;
    let isLoading = true;
    let curveRange: 7 | 14 | 30 = 30;

    onMount(async () => {
        await loadStats();
    });

    async function loadStats() {
        isLoading = true;
        data = await statsService.getFullStats(curveRange);
        isLoading = false;
    }

    async function handleRangeChange(range: 7 | 14 | 30) {
        curveRange = range;
        await loadStats();
    }

    /** 状态名称映射 */
    function statusName(s: number): string {
        const map: Record<number, string> = {
            0: "未知", 1: "1级", 2: "2级", 3: "3级", 4: "4级", 5: "5级",
            98: "忽略", 99: "已掌握",
        };
        return map[s] ?? String(s);
    }

    /** 状态颜色映射 */
    function statusColor(s: number): string {
        const map: Record<number, string> = {
            0: "var(--ll-status-0-bg, #add8e6)",
            1: "var(--ll-status-1-bg, #ffcccc)",
            2: "var(--ll-status-2-bg, #ffddaa)",
            3: "var(--ll-status-3-bg, #ffeeaa)",
            4: "var(--ll-status-4-bg, #ccffcc)",
            5: "var(--ll-status-5-bg, #ccddff)",
            98: "var(--ll-status-98-bg, #f0f0f0)",
            99: "var(--ll-status-99-bg, #e0e0e0)",
        };
        return map[s] ?? "#ccc";
    }

    /** 曲线最大值（用于缩放柱状图高度） */
    $: curveMax = data ? Math.max(1, ...data.dailyCurve.map(p => Math.max(p.newTerms, p.reviewed))) : 1;

    /** 预测最大值 */
    $: forecastMax = data ? Math.max(1, ...data.reviewForecast.map(f => f.dueCount)) : 1;

    /** 状态分布条目（排除数量为 0 的） */
    $: statusEntries = data
        ? Object.entries(data.overview.byStatus)
            .map(([s, count]) => ({ status: Number(s), count }))
            .filter(e => e.count > 0)
            .sort((a, b) => a.status - b.status)
        : [];

    /** 掌握率百分比 */
    $: masteryPercent = data && data.overview.totalTerms > 0
        ? Math.round((data.overview.wellKnownCount / data.overview.totalTerms) * 100)
        : 0;

    /** 格式化毫秒为可读时间 */
    function formatDuration(ms: number): string {
        if (ms < 60_000) return "< 1 分钟";
        const totalMinutes = Math.floor(ms / 60_000);
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        if (hours === 0) return `${minutes} 分钟`;
        return `${hours} 小时 ${minutes} 分钟`;
    }
</script>

<div class="ll-stats">
    {#if isLoading}
        <div class="ll-stats__loading">加载统计数据...</div>
    {:else if data}
        <!-- 总览卡片 -->
        <div class="ll-stats__cards">
            <div class="ll-stats__card">
                <div class="ll-stats__card-value">{data.overview.totalTerms}</div>
                <div class="ll-stats__card-label">总词条数</div>
            </div>
            <div class="ll-stats__card">
                <div class="ll-stats__card-value">{data.overview.learningCount}</div>
                <div class="ll-stats__card-label">学习中</div>
            </div>
            <div class="ll-stats__card">
                <div class="ll-stats__card-value">{data.overview.wellKnownCount}</div>
                <div class="ll-stats__card-label">已掌握</div>
            </div>
            <div class="ll-stats__card">
                <div class="ll-stats__card-value ll-stats__card-value--streak">{data.streak}</div>
                <div class="ll-stats__card-label">连续天数</div>
            </div>
        </div>

        <!-- 阅读统计 -->
        {#if data.readingSession.totalSessions > 0}
            <div class="ll-stats__section">
                <h4>阅读统计</h4>
                <div class="ll-stats__reading-grid">
                    <div class="ll-stats__reading-item">
                        <span class="ll-stats__reading-value">{formatDuration(data.readingSession.todayReadingTime)}</span>
                        <span class="ll-stats__reading-label">今日阅读</span>
                    </div>
                    <div class="ll-stats__reading-item">
                        <span class="ll-stats__reading-value">{formatDuration(data.readingSession.weekReadingTime)}</span>
                        <span class="ll-stats__reading-label">本周阅读</span>
                    </div>
                    <div class="ll-stats__reading-item">
                        <span class="ll-stats__reading-value">{formatDuration(data.readingSession.totalReadingTime)}</span>
                        <span class="ll-stats__reading-label">累计阅读</span>
                    </div>
                    <div class="ll-stats__reading-item">
                        <span class="ll-stats__reading-value">{data.readingSession.totalSessions}</span>
                        <span class="ll-stats__reading-label">阅读次数</span>
                    </div>
                    <div class="ll-stats__reading-item">
                        <span class="ll-stats__reading-value">{data.readingSession.totalPagesRead}</span>
                        <span class="ll-stats__reading-label">阅读页数</span>
                    </div>
                    <div class="ll-stats__reading-item">
                        <span class="ll-stats__reading-value">{data.readingSession.totalNewTerms}</span>
                        <span class="ll-stats__reading-label">新学词条</span>
                    </div>
                </div>
            </div>
        {/if}

        <!-- 掌握率进度环 + 状态分布 -->
        <div class="ll-stats__row">
            <div class="ll-stats__section ll-stats__section--ring">
                <h4>掌握率</h4>
                <div class="ll-stats__ring-container">
                    <svg class="ll-stats__ring" viewBox="0 0 120 120">
                        <circle cx="60" cy="60" r="50" fill="none" stroke="var(--b3-border-color)" stroke-width="10" />
                        <circle
                            cx="60" cy="60" r="50" fill="none"
                            stroke="var(--b3-theme-primary, #3498db)"
                            stroke-width="10"
                            stroke-linecap="round"
                            stroke-dasharray="{314.16 * masteryPercent / 100} {314.16 * (1 - masteryPercent / 100)}"
                            stroke-dashoffset="78.54"
                        />
                        <text x="60" y="60" text-anchor="middle" dominant-baseline="central"
                            class="ll-stats__ring-text">{masteryPercent}%</text>
                    </svg>
                </div>
            </div>

            <div class="ll-stats__section ll-stats__section--distribution">
                <h4>状态分布</h4>
                <div class="ll-stats__distribution">
                    {#each statusEntries as entry}
                        <div class="ll-stats__dist-row">
                            <span class="ll-stats__dist-dot" style="background: {statusColor(entry.status)}"></span>
                            <span class="ll-stats__dist-name">{statusName(entry.status)}</span>
                            <span class="ll-stats__dist-count">{entry.count}</span>
                            <div class="ll-stats__dist-bar">
                                <div
                                    class="ll-stats__dist-fill"
                                    style="width: {data.overview.totalTerms > 0 ? (entry.count / data.overview.totalTerms * 100) : 0}%; background: {statusColor(entry.status)}"
                                ></div>
                            </div>
                        </div>
                    {/each}
                </div>
            </div>
        </div>

        <!-- 每日学习曲线 -->
        <div class="ll-stats__section">
            <div class="ll-stats__section-header">
                <h4>每日学习曲线</h4>
                <div class="ll-stats__range-btns">
                    {#each [7, 14, 30] as range}
                        <button
                            class="ll-stats__range-btn"
                            class:ll-stats__range-btn--active={curveRange === range}
                            on:click={() => handleRangeChange(range)}
                        >
                            {range}天
                        </button>
                    {/each}
                </div>
            </div>
            <div class="ll-stats__chart">
                <div class="ll-stats__chart-bars">
                    {#each data.dailyCurve as point, i}
                        <div class="ll-stats__bar-group" title="{point.label}: 新增 {point.newTerms}, 复习 {point.reviewed}">
                            <div class="ll-stats__bar ll-stats__bar--new"
                                style="height: {curveMax > 0 ? (point.newTerms / curveMax * 100) : 0}%"
                            ></div>
                            <div class="ll-stats__bar ll-stats__bar--review"
                                style="height: {curveMax > 0 ? (point.reviewed / curveMax * 100) : 0}%"
                            ></div>
                            {#if curveRange <= 14 || i % 3 === 0}
                                <span class="ll-stats__bar-label">{point.label.slice(3)}</span>
                            {/if}
                        </div>
                    {/each}
                </div>
                <div class="ll-stats__chart-legend">
                    <span class="ll-stats__legend-item">
                        <span class="ll-stats__legend-dot ll-stats__legend-dot--new"></span> 新增
                    </span>
                    <span class="ll-stats__legend-item">
                        <span class="ll-stats__legend-dot ll-stats__legend-dot--review"></span> 复习
                    </span>
                </div>
            </div>
        </div>

        <!-- 语言分布 + 复习预测 -->
        <div class="ll-stats__row">
            <!-- 语言分布 -->
            <div class="ll-stats__section">
                <h4>语言分布</h4>
                {#if data.languageDistribution.length === 0}
                    <div class="ll-stats__empty">暂无语言数据</div>
                {:else}
                    <div class="ll-stats__lang-list">
                        {#each data.languageDistribution as lang}
                            <div class="ll-stats__lang-row">
                                <span class="ll-stats__lang-name">{lang.name}</span>
                                <span class="ll-stats__lang-count">{lang.count} 词</span>
                                <div class="ll-stats__lang-bar">
                                    <div class="ll-stats__lang-fill ll-stats__lang-fill--known"
                                        style="width: {lang.count > 0 ? (lang.wellKnownCount / lang.count * 100) : 0}%"
                                    ></div>
                                    <div class="ll-stats__lang-fill ll-stats__lang-fill--learning"
                                        style="width: {lang.count > 0 ? (lang.learningCount / lang.count * 100) : 0}%"
                                    ></div>
                                </div>
                            </div>
                        {/each}
                    </div>
                {/if}
            </div>

            <!-- 复习预测 -->
            <div class="ll-stats__section">
                <h4>复习预测（7天）</h4>
                <div class="ll-stats__forecast">
                    {#each data.reviewForecast as forecast}
                        <div class="ll-stats__forecast-row">
                            <span class="ll-stats__forecast-label">{forecast.label}</span>
                            <div class="ll-stats__forecast-bar">
                                <div class="ll-stats__forecast-fill"
                                    style="width: {forecastMax > 0 ? (forecast.dueCount / forecastMax * 100) : 0}%"
                                ></div>
                            </div>
                            <span class="ll-stats__forecast-count">{forecast.dueCount}</span>
                        </div>
                    {/each}
                </div>
            </div>
        </div>
    {/if}
</div>

<style lang="scss">
    .ll-stats {
        display: flex;
        flex-direction: column;
        gap: 20px;
        padding: 16px;
        height: 100%;
        overflow-y: auto;
        box-sizing: border-box;

        &__loading {
            text-align: center;
            padding: 60px 0;
            color: var(--b3-theme-on-surface);
            opacity: 0.4;
            font-size: 14px;
        }

        &__empty {
            text-align: center;
            padding: 20px 0;
            color: var(--b3-theme-on-surface);
            opacity: 0.4;
            font-size: 13px;
        }

        /* 总览卡片 */
        &__cards {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 12px;
        }

        &__card {
            text-align: center;
            padding: 16px 12px;
            background: var(--b3-theme-surface);
            border: 1px solid var(--b3-border-color);
            border-radius: 8px;

            &-value {
                font-size: 28px;
                font-weight: 700;
                color: var(--b3-theme-on-background);

                &--streak { color: var(--b3-theme-primary, #3498db); }
            }

            &-label {
                font-size: 12px;
                color: var(--b3-theme-on-surface);
                opacity: 0.6;
                margin-top: 4px;
            }
        }

        /* 分区 */
        &__section {
            background: var(--b3-theme-surface);
            border: 1px solid var(--b3-border-color);
            border-radius: 8px;
            padding: 16px;
            flex: 1;

            h4 {
                margin: 0 0 12px;
                font-size: 14px;
                font-weight: 600;
                color: var(--b3-theme-on-background);
            }

            &--ring { flex: 0 0 180px; text-align: center; }
            &--distribution { flex: 1; }
        }

        &__section-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 12px;

            h4 { margin: 0; }
        }

        &__row {
            display: flex;
            gap: 16px;
        }

        /* 进度环 */
        &__ring-container {
            display: flex;
            justify-content: center;
        }

        &__ring {
            width: 100px;
            height: 100px;
        }

        &__ring-text {
            font-size: 18px;
            font-weight: 700;
            fill: var(--b3-theme-on-background);
        }

        /* 状态分布 */
        &__distribution {
            display: flex;
            flex-direction: column;
            gap: 6px;
        }

        &__dist-row {
            display: flex;
            align-items: center;
            gap: 8px;
            font-size: 12px;
        }

        &__dist-dot {
            width: 10px;
            height: 10px;
            border-radius: 2px;
            flex-shrink: 0;
        }

        &__dist-name {
            width: 40px;
            flex-shrink: 0;
        }

        &__dist-count {
            width: 36px;
            text-align: right;
            font-weight: 600;
            flex-shrink: 0;
        }

        &__dist-bar {
            flex: 1;
            height: 8px;
            background: var(--b3-theme-background);
            border-radius: 4px;
            overflow: hidden;
        }

        &__dist-fill {
            height: 100%;
            border-radius: 4px;
            transition: width 0.3s;
        }

        /* 范围切换按钮 */
        &__range-btns {
            display: flex;
            gap: 4px;
        }

        &__range-btn {
            padding: 2px 8px;
            font-size: 11px;
            border: 1px solid var(--b3-border-color);
            border-radius: 4px;
            background: var(--b3-theme-surface);
            cursor: pointer;
            color: var(--b3-theme-on-surface);

            &:hover { border-color: var(--b3-theme-primary); }

            &--active {
                background: var(--b3-theme-primary);
                color: var(--b3-theme-on-primary, #fff);
                border-color: var(--b3-theme-primary);
            }
        }

        /* 柱状图 */
        &__chart {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }

        &__chart-bars {
            display: flex;
            align-items: flex-end;
            gap: 2px;
            height: 120px;
            padding-bottom: 20px;
            position: relative;
        }

        &__bar-group {
            flex: 1;
            display: flex;
            gap: 1px;
            align-items: flex-end;
            height: 100%;
            position: relative;
            cursor: default;
        }

        &__bar {
            flex: 1;
            border-radius: 2px 2px 0 0;
            min-height: 1px;
            transition: height 0.3s;

            &--new { background: var(--b3-theme-primary, #3498db); }
            &--review { background: #4caf50; }
        }

        &__bar-label {
            position: absolute;
            bottom: -18px;
            left: 50%;
            transform: translateX(-50%);
            font-size: 9px;
            color: var(--b3-theme-on-surface);
            opacity: 0.5;
            white-space: nowrap;
        }

        &__chart-legend {
            display: flex;
            gap: 16px;
            justify-content: center;
            font-size: 11px;
            color: var(--b3-theme-on-surface);
            opacity: 0.7;
        }

        &__legend-item {
            display: flex;
            align-items: center;
            gap: 4px;
        }

        &__legend-dot {
            width: 8px;
            height: 8px;
            border-radius: 2px;

            &--new { background: var(--b3-theme-primary, #3498db); }
            &--review { background: #4caf50; }
        }

        /* 语言分布 */
        &__lang-list {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }

        &__lang-row {
            display: flex;
            align-items: center;
            gap: 8px;
            font-size: 13px;
        }

        &__lang-name {
            width: 80px;
            font-weight: 600;
            flex-shrink: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        &__lang-count {
            width: 50px;
            text-align: right;
            font-size: 12px;
            color: var(--b3-theme-on-surface);
            opacity: 0.6;
            flex-shrink: 0;
        }

        &__lang-bar {
            flex: 1;
            height: 10px;
            background: var(--b3-theme-background);
            border-radius: 5px;
            overflow: hidden;
            display: flex;
        }

        &__lang-fill {
            height: 100%;
            transition: width 0.3s;

            &--known { background: var(--ll-status-99-bg, #e0e0e0); }
            &--learning { background: var(--b3-theme-primary, #3498db); }
        }

        /* 复习预测 */
        &__forecast {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }

        /* 阅读统计网格 */
        &__reading-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 12px;
        }

        &__reading-item {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 4px;
            padding: 8px;
            background: var(--b3-theme-background);
            border-radius: 6px;
        }

        &__reading-value {
            font-size: 16px;
            font-weight: 700;
            color: var(--b3-theme-on-background);
        }

        &__reading-label {
            font-size: 11px;
            color: var(--b3-theme-on-surface);
            opacity: 0.6;
        }

        &__forecast-row {
            display: flex;
            align-items: center;
            gap: 8px;
            font-size: 13px;
        }

        &__forecast-label {
            width: 50px;
            flex-shrink: 0;
            font-size: 12px;
        }

        &__forecast-bar {
            flex: 1;
            height: 10px;
            background: var(--b3-theme-background);
            border-radius: 5px;
            overflow: hidden;
        }

        &__forecast-fill {
            height: 100%;
            background: var(--b3-theme-primary, #3498db);
            border-radius: 5px;
            transition: width 0.3s;
        }

        &__forecast-count {
            width: 30px;
            text-align: right;
            font-weight: 600;
            font-size: 12px;
            flex-shrink: 0;
        }
    }
</style>
