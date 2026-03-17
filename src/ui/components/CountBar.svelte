<script lang="ts">
    /**
     * CountBar — 统计条
     * 显示各状态词条数量和百分比，直观反映学习进度。
     */
    import type { TextItem } from "@/core/models/text-item";
    import { TermStatus } from "@/core/models/term";

    /** TextItem 列表 */
    export let items: TextItem[] = [];

    /** 统计结果 */
    interface StatusCount {
        status: number;
        label: string;
        count: number;
        color: string;
    }

    $: wordItems = items.filter(i => i.isWord);
    $: totalWords = wordItems.length;

    $: stats = computeStats(wordItems);

    function computeStats(words: TextItem[]): StatusCount[] {
        const countMap = new Map<number, number>();
        for (const w of words) {
            countMap.set(w.status, (countMap.get(w.status) || 0) + 1);
        }

        return [
            { status: 0, label: "未知", count: countMap.get(TermStatus.UNKNOWN) || 0, color: "var(--ll-status-unknown)" },
            { status: 1, label: "1", count: countMap.get(TermStatus.LEARNING_1) || 0, color: "var(--ll-status-1)" },
            { status: 2, label: "2", count: countMap.get(TermStatus.LEARNING_2) || 0, color: "var(--ll-status-2)" },
            { status: 3, label: "3", count: countMap.get(TermStatus.LEARNING_3) || 0, color: "var(--ll-status-3)" },
            { status: 4, label: "4", count: countMap.get(TermStatus.LEARNING_4) || 0, color: "var(--ll-status-4)" },
            { status: 5, label: "5", count: countMap.get(TermStatus.LEARNING_5) || 0, color: "var(--ll-status-5)" },
            { status: 99, label: "已掌握", count: countMap.get(TermStatus.WELL_KNOWN) || 0, color: "var(--ll-status-wellknown)" },
            { status: 98, label: "忽略", count: countMap.get(TermStatus.IGNORED) || 0, color: "var(--ll-status-ignored)" },
        ];
    }

    function getPercent(count: number): string {
        if (totalWords === 0) return "0";
        return ((count / totalWords) * 100).toFixed(1);
    }
</script>

<div class="ll-count-bar">
    <span class="ll-count-bar__total">共 {totalWords} 词</span>
    <div class="ll-count-bar__segments">
        {#each stats as s}
            {#if s.count > 0}
                <div
                    class="ll-count-bar__segment"
                    style="flex: {s.count}; background: {s.color};"
                    title="{s.label}: {s.count} ({getPercent(s.count)}%)"
                ></div>
            {/if}
        {/each}
    </div>
    <div class="ll-count-bar__details">
        {#each stats as s}
            {#if s.count > 0}
                <span class="ll-count-bar__item">
                    <span class="ll-count-bar__dot" style="background: {s.color};"></span>
                    {s.label}: {s.count}
                </span>
            {/if}
        {/each}
    </div>
</div>

<style lang="scss">
    .ll-count-bar {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 8px 0;

        &__total {
            font-size: 13px;
            font-weight: 600;
            color: var(--b3-theme-on-surface);
        }

        &__segments {
            display: flex;
            height: 6px;
            border-radius: 3px;
            overflow: hidden;
            background: var(--b3-theme-surface);
        }

        &__segment {
            min-width: 2px;
            transition: flex 0.3s ease;
        }

        &__details {
            display: flex;
            flex-wrap: wrap;
            gap: 8px;
            font-size: 12px;
            color: var(--b3-theme-on-surface);
            opacity: 0.8;
        }

        &__item {
            display: flex;
            align-items: center;
            gap: 3px;
        }

        &__dot {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            border: 1px solid rgba(0, 0, 0, 0.1);
        }
    }
</style>
