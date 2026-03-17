<script lang="ts">
    /**
     * BulkActionBar — 批量操作工具栏
     * 在词库列表中选中多个词条后显示，支持批量设置状态、添加标签、删除。
     */
    import { createEventDispatcher } from "svelte";
    import { TermStatus } from "@/core/models/term";

    /** 选中的词条 ID 列表 */
    export let selectedIds: number[] = [];

    const dispatch = createEventDispatcher<{
        "bulk-set-status": { status: TermStatus };
        "bulk-add-tag": { tag: string };
        "bulk-remove-tag": { tag: string };
        "bulk-delete": void;
        "bulk-export": { format: "csv" | "anki" };
        "clear-selection": void;
    }>();

    let tagInput = "";
    let showTagInput = false;

    /** 状态选项 */
    const statusOptions: { label: string; value: TermStatus }[] = [
        { label: "1", value: TermStatus.LEARNING_1 },
        { label: "2", value: TermStatus.LEARNING_2 },
        { label: "3", value: TermStatus.LEARNING_3 },
        { label: "4", value: TermStatus.LEARNING_4 },
        { label: "5", value: TermStatus.LEARNING_5 },
        { label: "已掌握", value: TermStatus.WELL_KNOWN },
        { label: "忽略", value: TermStatus.IGNORED },
    ];

    function handleSetStatus(status: TermStatus) {
        dispatch("bulk-set-status", { status });
    }

    function handleAddTag() {
        const tag = tagInput.trim();
        if (!tag) return;
        dispatch("bulk-add-tag", { tag });
        tagInput = "";
        showTagInput = false;
    }

    function handleTagKeydown(e: KeyboardEvent) {
        if (e.key === "Enter") handleAddTag();
        if (e.key === "Escape") { showTagInput = false; tagInput = ""; }
    }

    function handleDelete() {
        if (!confirm(`确定删除选中的 ${selectedIds.length} 个词条？此操作不可撤销。`)) return;
        dispatch("bulk-delete");
    }

    function handleExport(format: "csv" | "anki") {
        dispatch("bulk-export", { format });
    }
</script>

{#if selectedIds.length > 0}
    <div class="ll-bulk-bar">
        <span class="ll-bulk-bar__count">已选 {selectedIds.length} 项</span>

        <div class="ll-bulk-bar__actions">
            <!-- 批量设置状态 -->
            <div class="ll-bulk-bar__group">
                <span class="ll-bulk-bar__label">设置状态：</span>
                {#each statusOptions as opt}
                    <button
                        class="ll-bulk-bar__status-btn ll-bulk-bar__status-btn--s{opt.value}"
                        on:click={() => handleSetStatus(opt.value)}
                        title="设置为 {opt.label}"
                    >{opt.label}</button>
                {/each}
            </div>

            <!-- 批量添加标签 -->
            <div class="ll-bulk-bar__group">
                {#if showTagInput}
                    <input
                        class="b3-text-field ll-bulk-bar__tag-input"
                        bind:value={tagInput}
                        on:keydown={handleTagKeydown}
                        placeholder="输入标签..."
                    />
                    <button class="b3-button b3-button--outline ll-bulk-bar__small-btn" on:click={handleAddTag}>添加</button>
                    <button class="b3-button b3-button--cancel ll-bulk-bar__small-btn" on:click={() => { showTagInput = false; tagInput = ""; }}>取消</button>
                {:else}
                    <button class="b3-button b3-button--outline ll-bulk-bar__small-btn" on:click={() => showTagInput = true}>+ 标签</button>
                {/if}
            </div>

            <!-- 导出 -->
            <div class="ll-bulk-bar__group">
                <button class="b3-button b3-button--outline ll-bulk-bar__small-btn" on:click={() => handleExport("csv")}>导出 CSV</button>
            </div>

            <!-- 删除 -->
            <button class="b3-button b3-button--cancel ll-bulk-bar__small-btn ll-bulk-bar__delete-btn" on:click={handleDelete}>删除</button>
        </div>

        <button class="ll-bulk-bar__close" on:click={() => dispatch("clear-selection")} title="取消选择">✕</button>
    </div>
{/if}

<style lang="scss">
    .ll-bulk-bar {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 8px 16px;
        background: var(--b3-theme-primary-lightest, rgba(52, 152, 219, 0.08));
        border: 1px solid var(--b3-theme-primary);
        border-radius: 6px;
        flex-shrink: 0;
        flex-wrap: wrap;

        &__count {
            font-size: 13px;
            font-weight: 600;
            color: var(--b3-theme-primary);
            white-space: nowrap;
        }

        &__actions {
            display: flex;
            align-items: center;
            gap: 12px;
            flex: 1;
            flex-wrap: wrap;
        }

        &__group {
            display: flex;
            align-items: center;
            gap: 4px;
        }

        &__label {
            font-size: 12px;
            color: var(--b3-theme-on-surface);
            opacity: 0.7;
            white-space: nowrap;
        }

        &__status-btn {
            width: 28px;
            height: 24px;
            border: 1px solid var(--b3-border-color);
            border-radius: 3px;
            background: var(--b3-theme-surface);
            cursor: pointer;
            font-size: 11px;
            color: var(--b3-theme-on-surface);
            transition: all 0.15s;

            &:hover {
                border-color: var(--b3-theme-primary);
            }

            &--s1 { background: var(--ll-status-1-bg, #ffcccc); }
            &--s2 { background: var(--ll-status-2-bg, #ffddaa); }
            &--s3 { background: var(--ll-status-3-bg, #ffeeaa); }
            &--s4 { background: var(--ll-status-4-bg, #ccffcc); }
            &--s5 { background: var(--ll-status-5-bg, #ccddff); }
            &--s99 { background: var(--ll-status-99-bg, #e0e0e0); }
            &--s98 { background: var(--ll-status-98-bg, #f0f0f0); }
        }

        &__tag-input {
            width: 100px;
            font-size: 12px;
            padding: 2px 6px;
        }

        &__small-btn {
            font-size: 11px;
            padding: 2px 8px;
        }

        &__delete-btn {
            color: var(--b3-theme-error);
            border-color: var(--b3-theme-error);

            &:hover {
                background: var(--b3-theme-error);
                color: #fff;
            }
        }

        &__close {
            width: 24px;
            height: 24px;
            border: none;
            background: transparent;
            cursor: pointer;
            font-size: 14px;
            color: var(--b3-theme-on-surface);
            opacity: 0.5;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 3px;

            &:hover {
                opacity: 1;
                background: var(--b3-theme-surface);
            }
        }
    }
</style>
