<script lang="ts">
    /**
     * BackupDialog — 数据备份与恢复对话框
     * 支持：下载备份 JSON / 保存到思源 / 从文件恢复
     */
    import { createEventDispatcher } from "svelte";
    import { backupService } from "@/core/services/backup-service";

    const dispatch = createEventDispatcher();

    let isBackingUp = false;
    let isRestoring = false;
    let message: { type: "success" | "error"; text: string } | null = null;
    let restoreResult: { languages: number; terms: number; books: number; pages: number } | null = null;

    async function handleDownloadBackup() {
        isBackingUp = true;
        message = null;
        try {
            await backupService.downloadBackup();
            message = { type: "success", text: "备份文件已下载" };
        } catch (err: any) {
            message = { type: "error", text: `备份失败: ${err.message}` };
        } finally {
            isBackingUp = false;
        }
    }

    async function handleSaveToSiyuan() {
        isBackingUp = true;
        message = null;
        try {
            const filename = await backupService.saveToSiyuan();
            message = { type: "success", text: `已保存到思源: ${filename}` };
        } catch (err: any) {
            message = { type: "error", text: `保存失败: ${err.message}` };
        } finally {
            isBackingUp = false;
        }
    }

    async function handleRestore(e: Event) {
        const input = e.target as HTMLInputElement;
        const file = input.files?.[0];
        if (!file) return;

        isRestoring = true;
        message = null;
        restoreResult = null;
        try {
            restoreResult = await backupService.restoreFromFile(file);
            message = { type: "success", text: "数据已恢复" };
            dispatch("restored", restoreResult);
        } catch (err: any) {
            message = { type: "error", text: `恢复失败: ${err.message}` };
        } finally {
            isRestoring = false;
        }
    }
</script>

<div class="ll-backup">
    <!-- 备份区 -->
    <div class="ll-backup__section">
        <h4>创建备份</h4>
        <p class="ll-backup__desc">将所有数据（语言、词条、书籍、页面）导出为 JSON 文件。</p>
        <div class="ll-backup__buttons">
            <button
                class="b3-button b3-button--outline"
                on:click={handleDownloadBackup}
                disabled={isBackingUp}
            >
                {isBackingUp ? "备份中..." : "下载备份文件"}
            </button>
            <button
                class="b3-button b3-button--outline"
                on:click={handleSaveToSiyuan}
                disabled={isBackingUp}
            >
                保存到思源目录
            </button>
        </div>
    </div>

    <hr class="ll-backup__divider" />

    <!-- 恢复区 -->
    <div class="ll-backup__section">
        <h4>恢复数据</h4>
        <p class="ll-backup__desc ll-backup__desc--warn">
            恢复操作将清空现有数据并用备份文件内容替换，请谨慎操作。
        </p>
        <div class="ll-backup__buttons">
            <label class="b3-button b3-button--outline ll-backup__file-btn">
                {isRestoring ? "恢复中..." : "选择备份文件"}
                <input
                    type="file"
                    accept=".json"
                    on:change={handleRestore}
                    disabled={isRestoring}
                    style="display:none"
                />
            </label>
        </div>
    </div>

    <!-- 结果 -->
    {#if message}
        <div class="ll-backup__message" class:ll-backup__message--error={message.type === "error"}>
            {message.text}
        </div>
    {/if}

    {#if restoreResult}
        <div class="ll-backup__result">
            <span>语言: {restoreResult.languages}</span>
            <span>词条: {restoreResult.terms}</span>
            <span>书籍: {restoreResult.books}</span>
            <span>页面: {restoreResult.pages}</span>
        </div>
    {/if}
</div>

<style lang="scss">
    .ll-backup {
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 16px;

        &__section {
            h4 { margin: 0 0 4px; font-size: 14px; }
        }
        &__desc {
            font-size: 12px;
            color: var(--b3-theme-on-surface);
            opacity: 0.6;
            margin: 0 0 8px;

            &--warn { color: var(--b3-theme-error, #e74c3c); opacity: 0.8; }
        }
        &__buttons { display: flex; gap: 8px; }
        &__file-btn { cursor: pointer; }

        &__divider {
            border: none;
            border-top: 1px solid var(--b3-border-color);
            margin: 4px 0;
        }

        &__message {
            padding: 8px 12px;
            border-radius: 4px;
            font-size: 13px;
            background: var(--b3-theme-primary-lightest, rgba(52, 152, 219, 0.1));
            color: var(--b3-theme-primary, #3498db);

            &--error {
                background: rgba(231, 76, 60, 0.1);
                color: var(--b3-theme-error, #e74c3c);
            }
        }

        &__result {
            display: flex;
            gap: 16px;
            font-size: 13px;
            font-weight: 600;
            padding: 8px 12px;
            background: var(--b3-theme-surface);
            border-radius: 4px;
        }
    }
</style>
