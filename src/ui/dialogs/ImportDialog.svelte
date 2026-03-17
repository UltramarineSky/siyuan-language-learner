<script lang="ts">
    /**
     * ImportDialog — CSV 导入对话框
     * 文件选择 → 预览 → 导入模式 → 执行导入 → 结果报告
     */
    import { createEventDispatcher } from "svelte";
    import { importExportService, type ImportOptions, type ImportResult } from "@/core/services/import-export-service";
    import { languageRepository } from "@/adapters/repositories/language-repository";
    import { TermStatus } from "@/core/models/term";
    import type { Language } from "@/core/models/language";

    const dispatch = createEventDispatcher();

    let languages: Language[] = [];
    let selectedLanguageId: number | null = null;
    let importMode: ImportOptions["mode"] = "both";
    let defaultStatus: TermStatus = TermStatus.LEARNING_1;

    let fileContent: string = "";
    let fileName: string = "";
    let previewLines: string[] = [];
    let isImporting = false;
    let result: ImportResult | null = null;

    async function init() {
        languages = await languageRepository.getAll();
        if (languages.length > 0) selectedLanguageId = languages[0].id!;
    }
    init();

    function handleFileSelect(e: Event) {
        const input = e.target as HTMLInputElement;
        const file = input.files?.[0];
        if (!file) return;

        fileName = file.name;
        const reader = new FileReader();
        reader.onload = () => {
            fileContent = reader.result as string;
            const lines = fileContent.split(/\r?\n/).filter(l => l.trim());
            previewLines = lines.slice(0, 6);
        };
        reader.readAsText(file);
    }

    async function handleImport() {
        if (!fileContent || !selectedLanguageId) return;
        isImporting = true;
        result = null;
        try {
            result = await importExportService.importFromCSV(fileContent, {
                languageId: selectedLanguageId,
                mode: importMode,
                defaultStatus,
            });
            dispatch("imported", result);
        } catch (err: any) {
            result = { total: 0, created: 0, updated: 0, skipped: 0, errors: [{ line: 0, message: err.message }] };
        } finally {
            isImporting = false;
        }
    }
</script>

<div class="ll-import">
    {#if result}
        <div class="ll-import__result">
            <h4>导入完成</h4>
            <div class="ll-import__stats">
                <span>总行数: {result.total}</span>
                <span class="ll-import__stat--success">新增: {result.created}</span>
                <span class="ll-import__stat--update">更新: {result.updated}</span>
                <span>跳过: {result.skipped}</span>
            </div>
            {#if result.errors.length > 0}
                <div class="ll-import__errors">
                    <h5>错误 ({result.errors.length})</h5>
                    {#each result.errors.slice(0, 10) as err}
                        <div class="ll-import__error-item">第 {err.line} 行: {err.message}</div>
                    {/each}
                    {#if result.errors.length > 10}
                        <div class="ll-import__error-item">...还有 {result.errors.length - 10} 个错误</div>
                    {/if}
                </div>
            {/if}
        </div>
    {:else}
        <div class="ll-import__section">
            <label class="ll-import__label" for="ll-import-file">选择 CSV 文件</label>
            <input
                id="ll-import-file"
                type="file"
                accept=".csv,.txt"
                on:change={handleFileSelect}
                class="b3-text-field"
            />
            {#if fileName}
                <span class="ll-import__filename">{fileName}</span>
            {/if}
        </div>

        {#if previewLines.length > 0}
            <div class="ll-import__section">
                <span id="ll-import-preview-label" class="ll-import__label">预览</span>
                <div class="ll-import__preview" aria-labelledby="ll-import-preview-label">
                    {#each previewLines as line, i}
                        <div class="ll-import__preview-line" class:ll-import__preview-header={i === 0}>{line}</div>
                    {/each}
                    {#if fileContent.split("\n").length > 6}
                        <div class="ll-import__preview-line ll-import__preview-more">...共 {fileContent.split("\n").filter(l => l.trim()).length} 行</div>
                    {/if}
                </div>
            </div>
        {/if}

        <div class="ll-import__section">
            <label class="ll-import__label" for="ll-import-language">目标语言</label>
            <select id="ll-import-language" class="b3-select" bind:value={selectedLanguageId}>
                {#each languages as lang}
                    <option value={lang.id}>{lang.name}</option>
                {/each}
            </select>
        </div>

        <div class="ll-import__section">
            <label class="ll-import__label" for="ll-import-mode">导入模式</label>
            <select id="ll-import-mode" class="b3-select" bind:value={importMode}>
                <option value="both">新增 + 更新</option>
                <option value="create">仅新增（跳过已存在）</option>
                <option value="update">仅更新（跳过不存在）</option>
            </select>
        </div>

        <div class="ll-import__section">
            <label class="ll-import__label" for="ll-import-default-status">默认状态</label>
            <select id="ll-import-default-status" class="b3-select" bind:value={defaultStatus}>
                <option value={1}>学习中 1</option>
                <option value={2}>学习中 2</option>
                <option value={3}>学习中 3</option>
                <option value={99}>已掌握</option>
            </select>
        </div>

        <div class="ll-import__actions">
            <button
                class="b3-button b3-button--text"
                on:click={handleImport}
                disabled={!fileContent || !selectedLanguageId || isImporting}
            >
                {isImporting ? "导入中..." : "开始导入"}
            </button>
        </div>
    {/if}
</div>

<style lang="scss">
    .ll-import {
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 16px;

        &__section { display: flex; flex-direction: column; gap: 6px; }
        &__label { font-size: 13px; font-weight: 600; color: var(--b3-theme-on-surface); }
        &__filename { font-size: 12px; color: var(--b3-theme-on-surface); opacity: 0.6; }

        &__preview {
            border: 1px solid var(--b3-border-color);
            border-radius: 4px;
            max-height: 120px;
            overflow-y: auto;
            font-family: monospace;
            font-size: 11px;
        }
        &__preview-line { padding: 2px 8px; border-bottom: 1px solid var(--b3-border-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        &__preview-header { font-weight: 600; background: var(--b3-theme-surface); }
        &__preview-more { opacity: 0.5; font-style: italic; }

        &__actions { display: flex; justify-content: flex-end; }

        &__result { display: flex; flex-direction: column; gap: 12px; }
        &__stats { display: flex; gap: 16px; font-size: 14px; }
        &__stat--success { color: #4caf50; font-weight: 600; }
        &__stat--update { color: #2196f3; font-weight: 600; }
        &__errors { font-size: 12px; color: #f44336; }
        &__error-item { padding: 2px 0; }
    }
</style>
