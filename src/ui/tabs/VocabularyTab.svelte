<script lang="ts">
    /**
     * VocabularyTab — 词库总览页
     * 筛选/搜索/排序/分页浏览词条，支持多选批量操作。
     */
    export let onBack: (() => void) | undefined = undefined;

    import { onMount } from "svelte";
    import { TermStatus, ALL_STATUSES } from "@/core/models/term";
    import type { Term } from "@/core/models/term";
    import type { Language } from "@/core/models/language";
    import { termRepository } from "@/adapters/repositories/term-repository";
    import type { SearchOptions } from "@/adapters/repositories/term-repository";
    import { languageRepository } from "@/adapters/repositories/language-repository";
    import { learnerService } from "@/core/services/learner-service";
    import { importExportService } from "@/core/services/import-export-service";
    import { ankiExportService } from "@/core/services/anki-export-service";
    import { svelteDialog } from "@/libs/dialog";
    import TermDetailDialog from "@/ui/dialogs/TermDetailDialog.svelte";
    import BulkActionBar from "@/ui/components/BulkActionBar.svelte";

    /** 语言列表 */
    let languages: Language[] = [];
    let selectedLanguageId: number | null = null;

    /** 搜索与筛选 */
    let searchQuery = "";
    let filterStatus: TermStatus | null = null;
    let sortBy: SearchOptions["sortBy"] = "updatedAt";
    let sortDirection: SearchOptions["sortDirection"] = "desc";

    /** 分页 */
    let terms: Term[] = [];
    let totalCount = 0;
    let currentPage = 1;
    const PAGE_SIZE = 50;
    let isLoading = false;

    /** 多选 */
    let selectedIds: number[] = [];
    let selectAll = false;

    /** 统计 */
    let stats: Record<number, number> = {};

    onMount(async () => {
        languages = await languageRepository.getAll();
        if (languages.length > 0) {
            selectedLanguageId = languages[0].id!;
        }
        await loadTerms();
    });

    async function loadTerms() {
        isLoading = true;
        selectedIds = [];
        selectAll = false;

        const options: SearchOptions = {
            languageId: selectedLanguageId ?? undefined,
            status: filterStatus ?? undefined,
            sortBy,
            sortDirection,
            offset: (currentPage - 1) * PAGE_SIZE,
            limit: PAGE_SIZE,
        };

        terms = await termRepository.searchTerms(searchQuery, options);
        totalCount = await termRepository.count(selectedLanguageId ?? undefined);
        const termStats = await termRepository.getTermStats(selectedLanguageId ?? undefined);
        stats = termStats.byStatus;
        isLoading = false;
    }

    /** 搜索防抖 */
    let searchTimer: ReturnType<typeof setTimeout>;
    function handleSearchInput() {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
            currentPage = 1;
            loadTerms();
        }, 300);
    }

    function handleLanguageChange() {
        currentPage = 1;
        loadTerms();
    }

    function handleFilterStatus(status: TermStatus | null) {
        filterStatus = filterStatus === status ? null : status;
        currentPage = 1;
        loadTerms();
    }

    function handleSort(field: SearchOptions["sortBy"]) {
        if (sortBy === field) {
            sortDirection = sortDirection === "asc" ? "desc" : "asc";
        } else {
            sortBy = field;
            sortDirection = "desc";
        }
        currentPage = 1;
        loadTerms();
    }

    function handlePageChange(page: number) {
        currentPage = page;
        loadTerms();
    }

    $: totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

    /** 选择 */
    function toggleSelect(id: number) {
        if (selectedIds.includes(id)) {
            selectedIds = selectedIds.filter(i => i !== id);
        } else {
            selectedIds = [...selectedIds, id];
        }
        selectAll = selectedIds.length === terms.length;
    }

    function toggleSelectAll() {
        if (selectAll) {
            selectedIds = [];
            selectAll = false;
        } else {
            selectedIds = terms.filter(t => t.id).map(t => t.id as number);
            selectAll = true;
        }
    }

    /** 打开词条编辑 */
    function handleOpenTerm(term: Term) {
        if (!term.id) return;
        const termId = term.id;
        svelteDialog({
            title: `编辑词条 - ${term.text}`,
            constructor: (container: HTMLElement) => {
                return new TermDetailDialog({
                    target: container,
                    props: {
                        termId,
                        onSaved: async () => { await loadTerms(); },
                    },
                });
            },
            width: "560px",
            height: "600px",
        });
    }

    /** 批量操作 */
    async function handleBulkSetStatus(event: CustomEvent<{ status: TermStatus }>) {
        await learnerService.bulkUpdateStatus(selectedIds, event.detail.status);
        selectedIds = [];
        selectAll = false;
        await loadTerms();
    }

    async function handleBulkAddTag(event: CustomEvent<{ tag: string }>) {
        const { tag } = event.detail;
        for (const id of selectedIds) {
            const term = await termRepository.getTerm(id);
            if (term && !term.tags.includes(tag)) {
                term.tags.push(tag);
                await termRepository.saveTerm(term);
            }
        }
        selectedIds = [];
        selectAll = false;
        await loadTerms();
    }

    async function handleBulkDelete() {
        for (const id of selectedIds) {
            await termRepository.deleteTerm(id);
        }
        selectedIds = [];
        selectAll = false;
        await loadTerms();
    }

    async function handleBulkExport(event: CustomEvent<{ format: "csv" | "anki" }>) {
        if (!selectedLanguageId) return;

        if (event.detail.format === "csv") {
            const csv = await importExportService.exportToCSV(
                selectedLanguageId,
                undefined,
                selectedIds,
            );
            const lang = languages.find(l => l.id === selectedLanguageId);
            importExportService.downloadCSV(csv, `${lang?.name || "vocabulary"}-export-${Date.now()}.csv`);
        } else if (event.detail.format === "anki") {
            const exportTerms: Term[] = [];
            for (const id of selectedIds) {
                const term = await termRepository.getTerm(id);
                if (term) exportTerms.push(term);
            }
            const result = await ankiExportService.exportTerms(exportTerms);
            console.log("Anki 导出结果:", result);
        }
    }

    function handleClearSelection() {
        selectedIds = [];
        selectAll = false;
    }

    /** 状态标签 */
    function termId(term: Term): number {
        return term.id ?? 0;
    }

    function statusLabel(s: TermStatus): string {
        const map: Record<number, string> = {
            0: "未知", 1: "1级", 2: "2级", 3: "3级", 4: "4级", 5: "5级",
            98: "忽略", 99: "已掌握",
        };
        return map[s] ?? String(s);
    }

    function formatDate(ts: number): string {
        return new Date(ts).toLocaleDateString("zh-CN", {
            month: "2-digit", day: "2-digit",
        });
    }
</script>

<div class="ll-vocab">
    <!-- 工具栏 -->
    <div class="ll-vocab__toolbar">
        {#if onBack}
            <button class="b3-button b3-button--cancel ll-vocab__back" on:click={onBack}>
                ← 返回
            </button>
        {/if}
        <span class="ll-vocab__title">词库管理</span>
        {#if languages.length > 0}
            <select
                class="b3-select ll-vocab__lang-select"
                bind:value={selectedLanguageId}
                on:change={handleLanguageChange}
            >
                {#each languages as lang}
                    <option value={lang.id}>{lang.name}</option>
                {/each}
            </select>
        {/if}
        <input
            class="b3-text-field ll-vocab__search"
            type="text"
            bind:value={searchQuery}
            on:input={handleSearchInput}
            placeholder="搜索词条..."
        />
        <span class="ll-vocab__total">共 {totalCount} 条</span>
    </div>

    <!-- 状态筛选条 -->
    <div class="ll-vocab__filters">
        {#each ALL_STATUSES as s}
            <button
                class="ll-vocab__filter-btn"
                class:ll-vocab__filter-btn--active={filterStatus === s}
                on:click={() => handleFilterStatus(s)}
            >
                <span class="ll-vocab__filter-dot ll-vocab__filter-dot--s{s}"></span>
                {statusLabel(s)}
                <span class="ll-vocab__filter-count">{stats[s] || 0}</span>
            </button>
        {/each}
    </div>

    <!-- 批量操作栏 -->
    <BulkActionBar
        {selectedIds}
        on:bulk-set-status={handleBulkSetStatus}
        on:bulk-add-tag={handleBulkAddTag}
        on:bulk-delete={handleBulkDelete}
        on:bulk-export={handleBulkExport}
        on:clear-selection={handleClearSelection}
    />

    <!-- 排序头 -->
    <div class="ll-vocab__header">
        <div class="ll-vocab__col ll-vocab__col--check">
            <input type="checkbox" checked={selectAll} on:change={toggleSelectAll} />
        </div>
        <button class="ll-vocab__col ll-vocab__col--text ll-vocab__sort-btn" on:click={() => handleSort("textLc")}>
            词条 {sortBy === "textLc" ? (sortDirection === "asc" ? "▲" : "▼") : ""}
        </button>
        <div class="ll-vocab__col ll-vocab__col--translation">翻译</div>
        <button class="ll-vocab__col ll-vocab__col--status ll-vocab__sort-btn" on:click={() => handleSort("status")}>
            状态 {sortBy === "status" ? (sortDirection === "asc" ? "▲" : "▼") : ""}
        </button>
        <div class="ll-vocab__col ll-vocab__col--tags">标签</div>
        <button class="ll-vocab__col ll-vocab__col--date ll-vocab__sort-btn" on:click={() => handleSort("updatedAt")}>
            更新 {sortBy === "updatedAt" ? (sortDirection === "asc" ? "▲" : "▼") : ""}
        </button>
    </div>

    <!-- 词条列表 -->
    <div class="ll-vocab__list">
        {#if isLoading}
            <div class="ll-vocab__empty">加载中...</div>
        {:else if terms.length === 0}
            <div class="ll-vocab__empty">暂无词条</div>
        {:else}
            {#each terms as term}
                <!-- svelte-ignore a11y-click-events-have-key-events -->
                <div
                    class="ll-vocab__row"
                    class:ll-vocab__row--selected={selectedIds.includes(termId(term))}
                    on:click={() => handleOpenTerm(term)}
                    role="row"
                    tabindex="0"
                >
                    <!-- svelte-ignore a11y-click-events-have-key-events -->
                    <div
                        class="ll-vocab__col ll-vocab__col--check"
                        on:click|stopPropagation
                        role="cell"
                        tabindex="0"
                    >
                        <input
                            type="checkbox"
                            checked={selectedIds.includes(termId(term))}
                            on:change={() => toggleSelect(termId(term))}
                        />
                    </div>
                    <div class="ll-vocab__col ll-vocab__col--text">
                        <span class="ll-vocab__term-text">{term.text}</span>
                        {#if term.romanization}
                            <span class="ll-vocab__romanization">{term.romanization}</span>
                        {/if}
                    </div>
                    <div class="ll-vocab__col ll-vocab__col--translation">
                        {term.translation || "-"}
                    </div>
                    <div class="ll-vocab__col ll-vocab__col--status">
                        <span class="ll-vocab__status-badge ll-vocab__status-badge--s{term.status}">
                            {statusLabel(term.status)}
                        </span>
                    </div>
                    <div class="ll-vocab__col ll-vocab__col--tags">
                        {#each term.tags.slice(0, 3) as tag}
                            <span class="ll-vocab__tag">{tag}</span>
                        {/each}
                        {#if term.tags.length > 3}
                            <span class="ll-vocab__tag">+{term.tags.length - 3}</span>
                        {/if}
                    </div>
                    <div class="ll-vocab__col ll-vocab__col--date">
                        {formatDate(term.updatedAt)}
                    </div>
                </div>
            {/each}
        {/if}
    </div>

    <!-- 分页 -->
    {#if totalPages > 1}
        <div class="ll-vocab__pagination">
            <button
                class="ll-vocab__page-btn"
                disabled={currentPage <= 1}
                on:click={() => handlePageChange(currentPage - 1)}
            >◀</button>
            <span class="ll-vocab__page-info">{currentPage} / {totalPages}</span>
            <button
                class="ll-vocab__page-btn"
                disabled={currentPage >= totalPages}
                on:click={() => handlePageChange(currentPage + 1)}
            >▶</button>
        </div>
    {/if}
</div>

<style lang="scss">
    .ll-vocab {
        display: flex;
        flex-direction: column;
        height: 100%;
        padding: 16px;
        box-sizing: border-box;
        gap: 8px;

        &__toolbar {
            display: flex;
            align-items: center;
            gap: 12px;
            padding-bottom: 8px;
            border-bottom: 1px solid var(--b3-border-color);
            flex-shrink: 0;
        }

        &__back {
            font-size: 12px;
            padding: 2px 10px;
        }

        &__title {
            font-size: 16px;
            font-weight: 600;
        }

        &__lang-select {
            font-size: 13px;
            padding: 2px 8px;
        }

        &__search {
            flex: 1;
            max-width: 300px;
            font-size: 13px;
            padding: 4px 8px;
        }

        &__total {
            font-size: 12px;
            color: var(--b3-theme-on-surface);
            opacity: 0.6;
            white-space: nowrap;
        }

        &__filters {
            display: flex;
            gap: 4px;
            flex-wrap: wrap;
            flex-shrink: 0;
        }

        &__filter-btn {
            display: flex;
            align-items: center;
            gap: 4px;
            padding: 3px 8px;
            font-size: 11px;
            border: 1px solid var(--b3-border-color);
            border-radius: 4px;
            background: var(--b3-theme-surface);
            cursor: pointer;
            color: var(--b3-theme-on-surface);
            transition: all 0.15s;

            &:hover { border-color: var(--b3-theme-primary); }

            &--active {
                background: var(--b3-theme-primary);
                color: var(--b3-theme-on-primary, #fff);
                border-color: var(--b3-theme-primary);
            }
        }

        &__filter-dot {
            width: 8px;
            height: 8px;
            border-radius: 50%;

            &--s0 { background: var(--ll-status-0-bg, #add8e6); }
            &--s1 { background: var(--ll-status-1-bg, #ffcccc); }
            &--s2 { background: var(--ll-status-2-bg, #ffddaa); }
            &--s3 { background: var(--ll-status-3-bg, #ffeeaa); }
            &--s4 { background: var(--ll-status-4-bg, #ccffcc); }
            &--s5 { background: var(--ll-status-5-bg, #ccddff); }
            &--s98 { background: var(--ll-status-98-bg, #f0f0f0); }
            &--s99 { background: var(--ll-status-99-bg, #e0e0e0); }
        }

        &__filter-count {
            font-size: 10px;
            opacity: 0.7;
        }

        &__header {
            display: flex;
            align-items: center;
            gap: 0;
            padding: 6px 0;
            border-bottom: 1px solid var(--b3-border-color);
            font-size: 12px;
            font-weight: 600;
            color: var(--b3-theme-on-surface);
            opacity: 0.7;
            flex-shrink: 0;
        }

        &__sort-btn {
            background: none;
            border: none;
            cursor: pointer;
            font-weight: 600;
            font-size: 12px;
            color: inherit;
            opacity: inherit;
            text-align: left;
            padding: 0;

            &:hover { opacity: 1; }
        }

        &__col {
            padding: 0 8px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;

            &--check { width: 32px; flex-shrink: 0; }
            &--text { flex: 2; min-width: 0; }
            &--translation { flex: 2; min-width: 0; }
            &--status { width: 70px; flex-shrink: 0; }
            &--tags { flex: 1; min-width: 0; }
            &--date { width: 60px; flex-shrink: 0; text-align: right; }
        }

        &__list {
            flex: 1;
            overflow-y: auto;
        }

        &__row {
            display: flex;
            align-items: center;
            padding: 8px 0;
            border-bottom: 1px solid var(--b3-border-color);
            cursor: pointer;
            transition: background 0.1s;
            font-size: 13px;

            &:hover { background: var(--b3-theme-surface); }
            &--selected { background: var(--b3-theme-primary-lightest, rgba(52, 152, 219, 0.06)); }
        }

        &__term-text {
            font-weight: 600;
        }

        &__romanization {
            font-size: 11px;
            color: var(--b3-theme-on-surface);
            opacity: 0.5;
            margin-left: 4px;
        }

        &__status-badge {
            display: inline-block;
            padding: 1px 6px;
            font-size: 11px;
            border-radius: 3px;
            white-space: nowrap;

            &--s0 { background: var(--ll-status-0-bg, #add8e6); color: #333; }
            &--s1 { background: var(--ll-status-1-bg, #ffcccc); color: #333; }
            &--s2 { background: var(--ll-status-2-bg, #ffddaa); color: #333; }
            &--s3 { background: var(--ll-status-3-bg, #ffeeaa); color: #333; }
            &--s4 { background: var(--ll-status-4-bg, #ccffcc); color: #333; }
            &--s5 { background: var(--ll-status-5-bg, #ccddff); color: #333; }
            &--s98 { background: var(--ll-status-98-bg, #f0f0f0); color: #999; }
            &--s99 { background: var(--ll-status-99-bg, #e0e0e0); color: #666; }
        }

        &__tag {
            display: inline-block;
            padding: 0 4px;
            font-size: 10px;
            background: var(--b3-theme-surface);
            border: 1px solid var(--b3-border-color);
            border-radius: 2px;
            margin-right: 2px;
        }

        &__empty {
            text-align: center;
            padding: 60px 0;
            color: var(--b3-theme-on-surface);
            opacity: 0.4;
            font-size: 14px;
        }

        &__pagination {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 12px;
            padding-top: 8px;
            border-top: 1px solid var(--b3-border-color);
            flex-shrink: 0;
        }

        &__page-btn {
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

            &:hover:not(:disabled) { border-color: var(--b3-theme-primary); }
            &:disabled { opacity: 0.3; cursor: default; }
        }

        &__page-info {
            font-size: 13px;
            font-weight: 600;
        }
    }
</style>
