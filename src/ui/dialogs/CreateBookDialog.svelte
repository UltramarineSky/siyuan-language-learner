<script lang="ts">
    /**
     * CreateBookDialog — 创建/编辑书籍对话框
     * 用于 svelteDialog 内，支持从文本或思源文档创建书籍。
     */
    import { onMount } from "svelte";
    import type { Language } from "@/core/models/language";
    import type { SplitMode } from "@/core/models/book";
    import { DEFAULT_WORDS_PER_PAGE } from "@/core/models/book";
    import { languageRepository } from "@/adapters/repositories/language-repository";
    import { bookService } from "@/core/services/book-service";

    /** 创建完成回调（返回书籍 ID） */
    export let onCreated: ((bookId: number) => void) | undefined = undefined;

    let languages: Language[] = [];
    let isCreating = false;
    let errorMsg = "";

    /** 表单字段 */
    let title = "";
    let languageId: number | null = null;
    let source: "text" | "document" = "text";
    let inputText = "";
    let docId = "";
    let splitMode: SplitMode = "words";
    let wordsPerPage = DEFAULT_WORDS_PER_PAGE;

    onMount(async () => {
        languages = await languageRepository.getAll();
        if (languages.length > 0) {
            languageId = languages[0].id!;
        }
    });

    async function handleCreate() {
        if (!title.trim() || !languageId) {
            errorMsg = "请填写书名并选择语言";
            return;
        }

        isCreating = true;
        errorMsg = "";

        try {
            let book;
            if (source === "text") {
                if (!inputText.trim()) {
                    errorMsg = "请输入文本内容";
                    isCreating = false;
                    return;
                }
                book = await bookService.createFromText(title.trim(), inputText, languageId, splitMode, wordsPerPage);
            } else {
                if (!docId.trim()) {
                    errorMsg = "请输入思源文档 ID";
                    isCreating = false;
                    return;
                }
                book = await bookService.createFromDocument(docId.trim(), languageId, splitMode, wordsPerPage);
            }

            onCreated?.(book.id!);
        } catch (err) {
            errorMsg = `创建失败: ${(err as Error).message}`;
        } finally {
            isCreating = false;
        }
    }
</script>

<div class="ll-create-book">
    <!-- 书名 -->
    <div class="ll-create-book__field">
        <label for="cb-title">书名</label>
        <input id="cb-title" class="b3-text-field fn__block" bind:value={title} placeholder="输入书名..." />
    </div>

    <!-- 语言 -->
    <div class="ll-create-book__field">
        <label for="cb-lang">语言</label>
        <select id="cb-lang" class="b3-select fn__block" bind:value={languageId}>
            {#each languages as lang}
                <option value={lang.id}>{lang.name}</option>
            {/each}
        </select>
    </div>

    <!-- 内容来源 -->
    <div class="ll-create-book__field">
        <span id="cb-source-label">内容来源</span>
        <div class="ll-create-book__source-tabs" aria-labelledby="cb-source-label">
            <button
                class="ll-create-book__source-tab"
                class:ll-create-book__source-tab--active={source === "text"}
                on:click={() => source = "text"}
            >文本输入</button>
            <button
                class="ll-create-book__source-tab"
                class:ll-create-book__source-tab--active={source === "document"}
                on:click={() => source = "document"}
            >思源文档</button>
        </div>
    </div>

    {#if source === "text"}
        <div class="ll-create-book__field">
            <label for="cb-text">文本内容</label>
            <textarea
                id="cb-text"
                class="b3-text-field fn__block"
                bind:value={inputText}
                rows="8"
                placeholder="粘贴或输入学习文本..."
            ></textarea>
        </div>
    {:else}
        <div class="ll-create-book__field">
            <label for="cb-docid">文档 ID</label>
            <input
                id="cb-docid"
                class="b3-text-field fn__block"
                bind:value={docId}
                placeholder="粘贴思源文档 ID（如 20240101120000-abcdefg）"
            />
            <span class="ll-create-book__hint">可在思源中右键文档 → 复制块 ID 获取</span>
        </div>
    {/if}

    <!-- 分页设置 -->
    <div class="ll-create-book__row">
        <div class="ll-create-book__field ll-create-book__field--half">
            <label for="cb-split">分页模式</label>
            <select id="cb-split" class="b3-select fn__block" bind:value={splitMode}>
                <option value="words">按字数</option>
                <option value="sentences">按句子</option>
                <option value="paragraphs">按段落</option>
            </select>
        </div>
        <div class="ll-create-book__field ll-create-book__field--half">
            <label for="cb-wpp">每页字数</label>
            <input
                id="cb-wpp"
                class="b3-text-field fn__block"
                type="number"
                min="50"
                max="2000"
                bind:value={wordsPerPage}
            />
        </div>
    </div>

    {#if errorMsg}
        <div class="ll-create-book__error">{errorMsg}</div>
    {/if}

    <!-- 操作按钮 -->
    <div class="ll-create-book__actions">
        <button
            class="b3-button b3-button--text"
            on:click={handleCreate}
            disabled={isCreating || !title.trim() || !languageId}
        >
            {isCreating ? "创建中..." : "创建书籍"}
        </button>
    </div>
</div>

<style lang="scss">
    .ll-create-book {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 16px;
        height: 100%;
        box-sizing: border-box;
        overflow-y: auto;

        &__field {
            display: flex;
            flex-direction: column;
            gap: 4px;

            label {
                font-size: 12px;
                font-weight: 600;
                color: var(--b3-theme-on-surface);
                opacity: 0.8;
            }

            &--half {
                flex: 1;
            }
        }

        &__row {
            display: flex;
            gap: 12px;
        }

        &__source-tabs {
            display: flex;
            gap: 4px;
        }

        &__source-tab {
            padding: 4px 12px;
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

        &__hint {
            font-size: 11px;
            color: var(--b3-theme-on-surface);
            opacity: 0.5;
        }

        &__error {
            color: var(--b3-theme-error);
            font-size: 13px;
            padding: 4px 0;
        }

        &__actions {
            display: flex;
            justify-content: flex-end;
            padding-top: 8px;
            border-top: 1px solid var(--b3-border-color);
        }
    }
</style>
