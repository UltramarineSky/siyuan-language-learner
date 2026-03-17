<script lang="ts">
    /**
     * PageNavigator — 分页导航组件
     * 翻页、页码跳转、进度条显示。
     */
    import { createEventDispatcher } from "svelte";

    /** 当前页码 */
    export let currentPage: number = 1;
    /** 总页数 */
    export let totalPages: number = 1;
    /** 已读页数 */
    export let readPages: number = 0;

    const dispatch = createEventDispatcher<{
        "page-change": { page: number };
        "mark-read": { page: number };
    }>();

    /** 进度百分比 */
    $: percent = totalPages > 0 ? Math.round((readPages / totalPages) * 100) : 0;

    /** 页码跳转输入 */
    let jumpInput = "";

    function goPrev() {
        if (currentPage > 1) {
            dispatch("page-change", { page: currentPage - 1 });
        }
    }

    function goNext() {
        if (currentPage < totalPages) {
            dispatch("page-change", { page: currentPage + 1 });
        }
    }

    function goFirst() {
        dispatch("page-change", { page: 1 });
    }

    function goLast() {
        dispatch("page-change", { page: totalPages });
    }

    function handleJump() {
        const page = parseInt(jumpInput, 10);
        if (!isNaN(page) && page >= 1 && page <= totalPages) {
            dispatch("page-change", { page });
            jumpInput = "";
        }
    }

    function handleMarkRead() {
        dispatch("mark-read", { page: currentPage });
    }

    function handleKeydown(e: KeyboardEvent) {
        if (e.key === "Enter") {
            handleJump();
        }
    }
</script>

<div class="ll-page-nav">
    <!-- 进度条 -->
    <div class="ll-page-nav__progress">
        <div class="ll-page-nav__progress-bar" style="width: {percent}%"></div>
    </div>

    <div class="ll-page-nav__controls">
        <!-- 左侧：翻页按钮 -->
        <div class="ll-page-nav__buttons">
            <button class="ll-page-nav__btn" on:click={goFirst} disabled={currentPage <= 1} title="第一页">⏮</button>
            <button class="ll-page-nav__btn" on:click={goPrev} disabled={currentPage <= 1} title="上一页">◀</button>

            <span class="ll-page-nav__info">
                {currentPage} / {totalPages}
            </span>

            <button class="ll-page-nav__btn" on:click={goNext} disabled={currentPage >= totalPages} title="下一页">▶</button>
            <button class="ll-page-nav__btn" on:click={goLast} disabled={currentPage >= totalPages} title="最后一页">⏭</button>
        </div>

        <!-- 中间：跳转 -->
        <div class="ll-page-nav__jump">
            <input
                class="b3-text-field ll-page-nav__jump-input"
                type="number"
                min="1"
                max={totalPages}
                bind:value={jumpInput}
                on:keydown={handleKeydown}
                placeholder="跳转"
            />
            <button class="b3-button b3-button--outline ll-page-nav__jump-btn" on:click={handleJump}>Go</button>
        </div>

        <!-- 右侧：进度信息 + 标记已读 -->
        <div class="ll-page-nav__status">
            <span class="ll-page-nav__percent">{percent}% 已读 ({readPages}/{totalPages})</span>
            <button class="b3-button b3-button--outline ll-page-nav__mark-btn" on:click={handleMarkRead} title="标记当前页为已读">
                ✓ 已读
            </button>
        </div>
    </div>
</div>

<style lang="scss">
    .ll-page-nav {
        display: flex;
        flex-direction: column;
        gap: 6px;
        flex-shrink: 0;

        &__progress {
            height: 4px;
            background: var(--b3-border-color);
            border-radius: 2px;
            overflow: hidden;
        }

        &__progress-bar {
            height: 100%;
            background: var(--b3-theme-primary);
            border-radius: 2px;
            transition: width 0.3s ease;
            min-width: 0;
        }

        &__controls {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            flex-wrap: wrap;
        }

        &__buttons {
            display: flex;
            align-items: center;
            gap: 4px;
        }

        &__btn {
            width: 30px;
            height: 28px;
            border: 1px solid var(--b3-border-color);
            border-radius: 4px;
            background: var(--b3-theme-surface);
            cursor: pointer;
            font-size: 12px;
            display: flex;
            align-items: center;
            justify-content: center;
            color: var(--b3-theme-on-surface);
            transition: all 0.15s;

            &:hover:not(:disabled) {
                border-color: var(--b3-theme-primary);
            }

            &:disabled {
                opacity: 0.3;
                cursor: default;
            }
        }

        &__info {
            font-size: 13px;
            font-weight: 600;
            color: var(--b3-theme-on-background);
            padding: 0 8px;
            white-space: nowrap;
        }

        &__jump {
            display: flex;
            align-items: center;
            gap: 4px;
        }

        &__jump-input {
            width: 60px;
            font-size: 12px;
            padding: 2px 6px;
            text-align: center;
        }

        &__jump-btn {
            font-size: 11px;
            padding: 2px 8px;
        }

        &__status {
            display: flex;
            align-items: center;
            gap: 8px;
        }

        &__percent {
            font-size: 12px;
            color: var(--b3-theme-on-surface);
            opacity: 0.7;
            white-space: nowrap;
        }

        &__mark-btn {
            font-size: 11px;
            padding: 2px 8px;
        }
    }
</style>
