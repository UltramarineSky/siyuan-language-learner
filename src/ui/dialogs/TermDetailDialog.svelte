<script lang="ts">
    /**
     * TermDetailDialog — 词条详情编辑组件
     * 用于 svelteDialog 内，编辑词条的翻译、注音、笔记、标签、变形词、例句等。
     */
    import { onMount } from "svelte";
    import type { Term, SampleSentence } from "@/core/models/term";
    import { TermStatus } from "@/core/models/term";
    import { learnerService } from "@/core/services/learner-service";
    import { termRepository } from "@/adapters/repositories/term-repository";

    /** 要编辑的词条 ID */
    export let termId: number;
    /** 保存完成回调 */
    export let onSaved: (() => void) | undefined = undefined;

    let term: Term | null = null;
    let isLoading = true;
    let isSaving = false;

    /** 表单字段 */
    let translation = "";
    let romanization = "";
    let notes = "";
    let tagsStr = "";
    let aliasesStr = "";
    let image = "";

    /** 例句列表 */
    let sentences: SampleSentence[] = [];
    let newSentenceText = "";
    let newSentenceTranslation = "";

    /** 状态按钮 */
    const statusOptions = [
        { status: TermStatus.UNKNOWN, label: "未知" },
        { status: TermStatus.LEARNING_1, label: "1" },
        { status: TermStatus.LEARNING_2, label: "2" },
        { status: TermStatus.LEARNING_3, label: "3" },
        { status: TermStatus.LEARNING_4, label: "4" },
        { status: TermStatus.LEARNING_5, label: "5" },
        { status: TermStatus.WELL_KNOWN, label: "已掌握" },
        { status: TermStatus.IGNORED, label: "忽略" },
    ];

    /** 格式化状态名称 */
    function getStatusLabel(status: TermStatus): string {
        const opt = statusOptions.find(o => o.status === status);
        return opt ? opt.label : `状态${status}`;
    }

    /** 格式化时间戳 */
    function formatTimestamp(ts: number): string {
        const date = new Date(ts);
        const now = Date.now();
        const diff = now - ts;

        /* 1 小时内显示相对时间 */
        if (diff < 3600000) {
            const minutes = Math.floor(diff / 60000);
            return minutes < 1 ? "刚刚" : `${minutes} 分钟前`;
        }

        /* 24 小时内显示小时 */
        if (diff < 86400000) {
            const hours = Math.floor(diff / 3600000);
            return `${hours} 小时前`;
        }

        /* 7 天内显示天数 */
        if (diff < 604800000) {
            const days = Math.floor(diff / 86400000);
            return `${days} 天前`;
        }

        /* 否则显示完整日期 */
        return date.toLocaleDateString("zh-CN", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    onMount(async () => {
        await loadTerm();
    });

    async function loadTerm() {
        isLoading = true;
        term = (await termRepository.getTerm(termId)) ?? null;
        if (term) {
            translation = term.translation;
            romanization = term.romanization;
            notes = term.notes;
            tagsStr = term.tags.join(", ");
            aliasesStr = term.aliases.join(", ");
            image = term.image;
            sentences = [...term.sentences];
        }
        isLoading = false;
    }

    /** 保存词条 */
    async function handleSave() {
        if (!term) return;
        isSaving = true;
        try {
            term.translation = translation.trim();
            term.romanization = romanization.trim();
            term.notes = notes.trim();
            term.tags = tagsStr.split(",").map(s => s.trim()).filter(Boolean);
            term.aliases = aliasesStr.split(",").map(s => s.trim()).filter(Boolean);
            term.image = image.trim();
            term.sentences = sentences;

            await learnerService.saveTerm(term);
            onSaved?.();
        } finally {
            isSaving = false;
        }
    }

    /** 设置状态 */
    async function handleSetStatus(status: TermStatus) {
        if (!term?.id) return;
        await learnerService.updateTermStatus(term.id, status);
        term.status = status;
        term = term; /* 触发响应式 */
    }

    /** 添加例句 */
    function handleAddSentence() {
        if (!newSentenceText.trim()) return;
        sentences = [...sentences, {
            text: newSentenceText.trim(),
            translation: newSentenceTranslation.trim() || undefined,
        }];
        newSentenceText = "";
        newSentenceTranslation = "";
    }

    /** 删除例句 */
    function handleRemoveSentence(index: number) {
        sentences = sentences.filter((_, i) => i !== index);
    }
</script>

<div class="ll-term-detail">
    {#if isLoading}
        <div class="ll-term-detail__loading">加载中...</div>
    {:else if !term}
        <div class="ll-term-detail__error">未找到词条</div>
    {:else}
        <!-- 词条标题 -->
        <div class="ll-term-detail__title-row">
            <span class="ll-term-detail__text">{term.text}</span>
            <span class="ll-term-detail__text-lc">({term.textLc})</span>
            {#if term.tokenCount > 1}
                <span class="ll-term-detail__badge">多词</span>
            {/if}
        </div>

        <!-- 状态选择 -->
        <div class="ll-term-detail__section">
            <span id="td-status-label" class="ll-term-detail__label">学习状态</span>
            <div class="ll-term-detail__status-row" aria-labelledby="td-status-label">
                {#each statusOptions as opt}
                    <button
                        class="ll-term-detail__status-btn"
                        class:ll-term-detail__status-btn--active={term.status === opt.status}
                        on:click={() => handleSetStatus(opt.status)}
                    >{opt.label}</button>
                {/each}
            </div>
        </div>

        <!-- 翻译 -->
        <div class="ll-term-detail__section">
            <label class="ll-term-detail__label" for="td-translation">翻译 / 释义</label>
            <textarea
                id="td-translation"
                class="b3-text-field fn__block"
                bind:value={translation}
                rows="3"
                placeholder="输入翻译..."
            ></textarea>
        </div>

        <!-- 注音 -->
        <div class="ll-term-detail__section">
            <label class="ll-term-detail__label" for="td-romanization">注音 / 罗马字</label>
            <input
                id="td-romanization"
                class="b3-text-field fn__block"
                bind:value={romanization}
                placeholder="输入注音..."
            />
        </div>

        <!-- 标签 -->
        <div class="ll-term-detail__section">
            <label class="ll-term-detail__label" for="td-tags">标签（逗号分隔）</label>
            <input
                id="td-tags"
                class="b3-text-field fn__block"
                bind:value={tagsStr}
                placeholder="动词, 常用, ..."
            />
        </div>

        <!-- 变形词 -->
        <div class="ll-term-detail__section">
            <label class="ll-term-detail__label" for="td-aliases">变形词（逗号分隔）</label>
            <input
                id="td-aliases"
                class="b3-text-field fn__block"
                bind:value={aliasesStr}
                placeholder="ran, running, ..."
            />
        </div>

        <!-- 图片 URL -->
        <div class="ll-term-detail__section">
            <label class="ll-term-detail__label" for="td-image">图片 URL</label>
            <input
                id="td-image"
                class="b3-text-field fn__block"
                bind:value={image}
                placeholder="https://..."
            />
            {#if image}
                <img class="ll-term-detail__image-preview" src={image} alt={term.text} />
            {/if}
        </div>

        <!-- 笔记 -->
        <div class="ll-term-detail__section">
            <label class="ll-term-detail__label" for="td-notes">笔记</label>
            <textarea
                id="td-notes"
                class="b3-text-field fn__block"
                bind:value={notes}
                rows="3"
                placeholder="输入笔记..."
            ></textarea>
        </div>

        <!-- 例句 -->
        <div class="ll-term-detail__section">
            <span id="td-sentences-label" class="ll-term-detail__label">例句</span>
            {#each sentences as s, i}
                <div class="ll-term-detail__sentence">
                    <div class="ll-term-detail__sentence-text">{s.text}</div>
                    {#if s.translation}
                        <div class="ll-term-detail__sentence-trans">{s.translation}</div>
                    {/if}
                    <button
                        class="ll-term-detail__sentence-remove"
                        on:click={() => handleRemoveSentence(i)}
                        title="删除例句"
                    >×</button>
                </div>
            {/each}
            <div class="ll-term-detail__add-sentence" aria-labelledby="td-sentences-label">
                <input
                    class="b3-text-field fn__block"
                    bind:value={newSentenceText}
                    placeholder="例句原文..."
                />
                <input
                    class="b3-text-field fn__block"
                    bind:value={newSentenceTranslation}
                    placeholder="例句翻译（可选）..."
                />
                <button
                    class="b3-button b3-button--outline"
                    on:click={handleAddSentence}
                    disabled={!newSentenceText.trim()}
                >添加</button>
            </div>
        </div>

        <!-- 状态变更历史 -->
        {#if term.statusHistory && term.statusHistory.length > 0}
            <div class="ll-term-detail__section">
                <span id="td-history-label" class="ll-term-detail__label">状态变更历史</span>
                <div class="ll-term-detail__history" aria-labelledby="td-history-label">
                    {#each term.statusHistory.slice(0, 10) as change}
                        <div class="ll-term-detail__history-item">
                            <span class="ll-term-detail__history-change">
                                {getStatusLabel(change.fromStatus)} → {getStatusLabel(change.toStatus)}
                            </span>
                            <span class="ll-term-detail__history-time">
                                {formatTimestamp(change.timestamp)}
                            </span>
                            {#if change.reason}
                                <span class="ll-term-detail__history-reason">{change.reason}</span>
                            {/if}
                        </div>
                    {/each}
                </div>
            </div>
        {/if}

        <!-- 保存按钮 -->
        <div class="ll-term-detail__actions">
            <button
                class="b3-button b3-button--text"
                on:click={handleSave}
                disabled={isSaving}
            >
                {isSaving ? "保存中..." : "保存"}
            </button>
        </div>
    {/if}
</div>

<style lang="scss">
    .ll-term-detail {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 16px;
        overflow-y: auto;
        height: 100%;
        box-sizing: border-box;

        &__loading, &__error {
            text-align: center;
            padding: 40px 0;
            color: var(--b3-theme-on-surface);
            opacity: 0.5;
        }

        &__title-row {
            display: flex;
            align-items: baseline;
            gap: 8px;
            padding-bottom: 8px;
            border-bottom: 1px solid var(--b3-border-color);
        }

        &__text {
            font-size: 20px;
            font-weight: 700;
            color: var(--b3-theme-on-background);
        }

        &__text-lc {
            font-size: 14px;
            color: var(--b3-theme-on-surface);
            opacity: 0.6;
        }

        &__badge {
            font-size: 11px;
            background: var(--b3-theme-primary);
            color: var(--b3-theme-on-primary, #fff);
            padding: 1px 6px;
            border-radius: 3px;
        }

        &__section {
            display: flex;
            flex-direction: column;
            gap: 4px;
        }

        &__label {
            font-size: 12px;
            font-weight: 600;
            color: var(--b3-theme-on-surface);
            opacity: 0.8;
        }

        &__status-row {
            display: flex;
            gap: 4px;
            flex-wrap: wrap;
        }

        &__status-btn {
            padding: 3px 10px;
            font-size: 12px;
            border: 1px solid var(--b3-border-color);
            border-radius: 4px;
            background: var(--b3-theme-surface);
            cursor: pointer;
            color: var(--b3-theme-on-surface);
            transition: all 0.15s;

            &:hover {
                border-color: var(--b3-theme-primary);
            }

            &--active {
                background: var(--b3-theme-primary);
                color: var(--b3-theme-on-primary, #fff);
                border-color: var(--b3-theme-primary);
            }
        }

        &__image-preview {
            max-width: 200px;
            max-height: 120px;
            object-fit: contain;
            border-radius: 4px;
            border: 1px solid var(--b3-border-color);
            margin-top: 4px;
        }

        &__sentence {
            display: flex;
            flex-direction: column;
            gap: 2px;
            padding: 6px 8px;
            background: var(--b3-theme-surface);
            border-radius: 4px;
            position: relative;
            margin-bottom: 4px;
        }

        &__sentence-text {
            font-size: 13px;
            color: var(--b3-theme-on-surface);
            line-height: 1.5;
        }

        &__sentence-trans {
            font-size: 12px;
            color: var(--b3-theme-on-surface);
            opacity: 0.7;
            line-height: 1.4;
        }

        &__sentence-remove {
            position: absolute;
            top: 4px;
            right: 4px;
            background: none;
            border: none;
            font-size: 16px;
            cursor: pointer;
            color: var(--b3-theme-on-surface);
            opacity: 0.4;
            padding: 0 4px;

            &:hover {
                opacity: 1;
                color: var(--b3-theme-error);
            }
        }

        &__add-sentence {
            display: flex;
            flex-direction: column;
            gap: 4px;
        }

        &__history {
            display: flex;
            flex-direction: column;
            gap: 6px;
        }

        &__history-item {
            display: flex;
            flex-direction: column;
            gap: 2px;
            padding: 6px 8px;
            background: var(--b3-theme-surface);
            border-radius: 4px;
            border-left: 2px solid var(--b3-theme-primary);
        }

        &__history-change {
            font-size: 13px;
            color: var(--b3-theme-on-surface);
            font-weight: 500;
        }

        &__history-time {
            font-size: 11px;
            color: var(--b3-theme-on-surface);
            opacity: 0.5;
        }

        &__history-reason {
            font-size: 12px;
            color: var(--b3-theme-on-surface);
            opacity: 0.7;
            font-style: italic;
        }

        &__actions {
            display: flex;
            justify-content: flex-end;
            padding-top: 8px;
            border-top: 1px solid var(--b3-border-color);
        }
    }
</style>
