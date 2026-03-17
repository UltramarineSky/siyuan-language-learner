<script lang="ts">
    /**
     * ExportDialog — CSV 导出对话框
     * 语言选择 → 状态筛选 → 导出预览 → 下载
     */
    import { createEventDispatcher } from "svelte";
    import { importExportService } from "@/core/services/import-export-service";
    import { languageRepository } from "@/adapters/repositories/language-repository";
    import { termRepository } from "@/adapters/repositories/term-repository";
    import { TermStatus } from "@/core/models/term";
    import type { Language } from "@/core/models/language";

    const dispatch = createEventDispatcher();

    let languages: Language[] = [];
    let selectedLanguageId: number | null = null;
    let filterStatus: TermStatus | null = null;
    let isExporting = false;
    let termCount = 0;
    let exported = false;

    /** 状态选项 */
    const statusOptions: { value: TermStatus | null; label: string }[] = [
        { value: null, label: "全部状态" },
        { value: TermStatus.LEARNING_1, label: "学习中 1" },
        { value: TermStatus.LEARNING_2, label: "学习中 2" },
        { value: TermStatus.LEARNING_3, label: "学习中 3" },
        { value: TermStatus.LEARNING_4, label: "学习中 4" },
        { value: TermStatus.LEARNING_5, label: "学习中 5" },
        { value: TermStatus.WELL_KNOWN, label: "已掌握" },
        { value: TermStatus.IGNORED, label: "忽略" },
    ];

    async function init() {
        languages = await languageRepository.getAll();
        if (languages.length > 0) {
            selectedLanguageId = languages[0].id!;
            await updateCount();
        }
    }
    init();

    async function updateCount() {
        if (!selectedLanguageId) { termCount = 0; return; }
        if (filterStatus !== null) {
            const terms = await termRepository.getTermsByStatus(selectedLanguageId, filterStatus);
            termCount = terms.length;
        } else {
            termCount = await termRepository.count(selectedLanguageId);
        }
    }

    async function handleLanguageChange() {
        await updateCount();
    }

    async function handleStatusChange() {
        await updateCount();
    }

    async function handleExport() {
        if (!selectedLanguageId) return;
        isExporting = true;
        try {
            const csv = await importExportService.exportToCSV(
                selectedLanguageId,
                filterStatus ?? undefined,
            );
            const lang = languages.find(l => l.id === selectedLanguageId);
            const filename = `${lang?.name || "vocabulary"}-export-${Date.now()}.csv`;
            importExportService.downloadCSV(csv, filename);
            exported = true;
            dispatch("exported", { count: termCount });
        } catch (err: any) {
            console.error("导出失败:", err);
        } finally {
            isExporting = false;
        }
    }
</script>

<div class="ll-export">
    {#if exported}
        <div class="ll-export__result">
            <h4>导出完成</h4>
            <p>已导出 {termCount} 个词条为 CSV 文件。</p>
        </div>
    {:else}
        <div class="ll-export__section">
            <label class="ll-export__label" for="ll-export-language">选择语言</label>
            <select
                id="ll-export-language"
                class="b3-select"
                bind:value={selectedLanguageId}
                on:change={handleLanguageChange}
            >
                {#each languages as lang}
                    <option value={lang.id}>{lang.name}</option>
                {/each}
            </select>
        </div>

        <div class="ll-export__section">
            <label class="ll-export__label" for="ll-export-status">状态筛选</label>
            <select
                id="ll-export-status"
                class="b3-select"
                bind:value={filterStatus}
                on:change={handleStatusChange}
            >
                {#each statusOptions as opt}
                    <option value={opt.value}>{opt.label}</option>
                {/each}
            </select>
        </div>

        <div class="ll-export__preview">
            <span class="ll-export__count">将导出 {termCount} 个词条</span>
            <span class="ll-export__format">格式: CSV（兼容 Lute）</span>
        </div>

        <div class="ll-export__actions">
            <button
                class="b3-button b3-button--text"
                on:click={handleExport}
                disabled={!selectedLanguageId || termCount === 0 || isExporting}
            >
                {isExporting ? "导出中..." : "下载 CSV"}
            </button>
        </div>
    {/if}
</div>

<style lang="scss">
    .ll-export {
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 16px;

        &__section { display: flex; flex-direction: column; gap: 6px; }
        &__label { font-size: 13px; font-weight: 600; color: var(--b3-theme-on-surface); }

        &__preview {
            display: flex;
            flex-direction: column;
            gap: 4px;
            padding: 12px;
            background: var(--b3-theme-surface);
            border: 1px solid var(--b3-border-color);
            border-radius: 6px;
        }
        &__count { font-size: 14px; font-weight: 600; }
        &__format { font-size: 12px; opacity: 0.6; }

        &__actions { display: flex; justify-content: flex-end; }

        &__result {
            display: flex;
            flex-direction: column;
            gap: 8px;
            h4 { margin: 0; }
            p { margin: 0; font-size: 14px; color: var(--b3-theme-on-surface); }
        }
    }
</style>
