<script lang="ts">
    /**
     * TermPopup — 词条悬浮弹窗
     * 点击选中词条后显示，展示翻译/注音/状态，快捷操作按钮。
     */
    import { createEventDispatcher } from "svelte";
    import type { TextItem } from "@/core/models/text-item";
    import { TermStatus } from "@/core/models/term";

    /** 当前显示的 TextItem */
    export let item: TextItem | null = null;
    /** 弹窗位置 */
    export let x: number = 0;
    export let y: number = 0;
    /** 是否可见 */
    export let visible: boolean = false;

    const dispatch = createEventDispatcher<{
        "set-status": { status: TermStatus };
        close: void;
    }>();

    /** 状态按钮列表 */
    const statusButtons = [
        { status: TermStatus.LEARNING_1, label: "1", title: "学习中 1" },
        { status: TermStatus.LEARNING_2, label: "2", title: "学习中 2" },
        { status: TermStatus.LEARNING_3, label: "3", title: "学习中 3" },
        { status: TermStatus.LEARNING_4, label: "4", title: "学习中 4" },
        { status: TermStatus.LEARNING_5, label: "5", title: "学习中 5" },
        { status: TermStatus.WELL_KNOWN, label: "W", title: "已掌握" },
        { status: TermStatus.IGNORED, label: "I", title: "忽略" },
    ];

    function handleSetStatus(status: TermStatus) {
        dispatch("set-status", { status });
    }

    function handleClose() {
        dispatch("close");
    }

    /** 获取状态颜色类 */
    function getStatusColorClass(status: TermStatus): string {
        return `ll-popup__btn--status-${status}`;
    }
</script>

{#if visible && item}
    <!-- svelte-ignore a11y-click-events-have-key-events -->
    <div
        class="ll-popup"
        style="left: {x}px; top: {y}px;"
        on:click|stopPropagation
        role="dialog"
    >
        <div class="ll-popup__header">
            <span class="ll-popup__word">{item.text}</span>
            {#if item.term?.romanization}
                <span class="ll-popup__reading">{item.term.romanization}</span>
            {/if}
            <button class="ll-popup__close" on:click={handleClose} title="关闭">×</button>
        </div>

        {#if item.term?.translation}
            <div class="ll-popup__translation">{item.term.translation}</div>
        {/if}

        <div class="ll-popup__status-bar">
            {#each statusButtons as btn}
                <button
                    class="ll-popup__btn {getStatusColorClass(btn.status)}"
                    class:ll-popup__btn--active={item.status === btn.status}
                    title={btn.title}
                    on:click={() => handleSetStatus(btn.status)}
                >{btn.label}</button>
            {/each}
        </div>
    </div>
{/if}

<style lang="scss">
    .ll-popup {
        position: fixed;
        z-index: 200;
        background: var(--b3-theme-background);
        border: 1px solid var(--b3-border-color);
        border-radius: 6px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        padding: 8px 12px;
        min-width: 200px;
        max-width: 360px;

        &__header {
            display: flex;
            align-items: center;
            gap: 8px;
            margin-bottom: 4px;
        }

        &__word {
            font-size: 16px;
            font-weight: 600;
            color: var(--b3-theme-on-background);
        }

        &__reading {
            font-size: 13px;
            color: var(--b3-theme-on-surface);
            opacity: 0.7;
        }

        &__close {
            margin-left: auto;
            background: none;
            border: none;
            font-size: 18px;
            cursor: pointer;
            color: var(--b3-theme-on-surface);
            opacity: 0.5;
            padding: 0 4px;
            line-height: 1;

            &:hover {
                opacity: 1;
            }
        }

        &__translation {
            font-size: 14px;
            color: var(--b3-theme-on-surface);
            margin-bottom: 8px;
            line-height: 1.5;
        }

        &__status-bar {
            display: flex;
            gap: 4px;
        }

        &__btn {
            width: 28px;
            height: 28px;
            border: 1px solid var(--b3-border-color);
            border-radius: 4px;
            background: var(--b3-theme-surface);
            cursor: pointer;
            font-size: 12px;
            font-weight: 600;
            color: var(--b3-theme-on-surface);
            display: flex;
            align-items: center;
            justify-content: center;
            transition: all 0.15s;

            &:hover {
                border-color: var(--b3-theme-primary);
            }

            &--active {
                border-color: var(--b3-theme-primary);
                background: var(--b3-theme-primary-light);
                color: var(--b3-theme-primary);
            }

            &--status-1 { &:hover, &.ll-popup__btn--active { background: rgba(245, 183, 177, 0.5); } }
            &--status-2 { &:hover, &.ll-popup__btn--active { background: rgba(249, 231, 159, 0.5); } }
            &--status-3 { &:hover, &.ll-popup__btn--active { background: rgba(171, 235, 198, 0.5); } }
            &--status-4 { &:hover, &.ll-popup__btn--active { background: rgba(174, 214, 241, 0.5); } }
            &--status-5 { &:hover, &.ll-popup__btn--active { background: rgba(210, 180, 222, 0.5); } }
            &--status-99 { &:hover, &.ll-popup__btn--active { background: rgba(200, 200, 200, 0.3); } }
            &--status-98 { &:hover, &.ll-popup__btn--active { background: rgba(200, 200, 200, 0.2); } }
        }
    }
</style>
