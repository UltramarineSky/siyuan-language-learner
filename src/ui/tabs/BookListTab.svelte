<script lang="ts">
    /**
     * BookListTab — 书籍列表页
     * 展示所有书籍，支持新建/打开/归档/删除，切换活跃/归档视图。
     */
    import { createEventDispatcher, onMount } from "svelte";
    import type { Book } from "@/core/models/book";
    import type { Language } from "@/core/models/language";
    import { bookRepository } from "@/adapters/repositories/book-repository";
    import { languageRepository } from "@/adapters/repositories/language-repository";
    import { bookService } from "@/core/services/book-service";
    import { statsService, type TextDifficulty } from "@/core/services/stats-service";
    import { svelteDialog } from "@/libs/dialog";
    import CreateBookDialog from "@/ui/dialogs/CreateBookDialog.svelte";

    const dispatch = createEventDispatcher<{
        "open-book": { bookId: number };
    }>();

    let books: Book[] = [];
    let languages: Language[] = [];
    let languageMap = new Map<number, Language>();
    let showArchived = false;
    let isLoading = true;

    /** 难度统计缓存（bookId → TextDifficulty） */
    let difficultyMap = new Map<number, TextDifficulty>();

    onMount(async () => {
        languages = await languageRepository.getAll();
        languageMap = new Map(languages.map(l => [l.id!, l]));
        await loadBooks();
    });

    async function loadBooks() {
        isLoading = true;
        difficultyMap = new Map();
        if (showArchived) {
            books = await bookRepository.getArchivedBooks();
        } else {
            books = await bookRepository.getActiveBooks();
        }
        isLoading = false;

        /* 异步懒加载每本书的难度统计 */
        for (const book of books) {
            loadDifficulty(book);
        }
    }

    /** 异步计算单本书的难度 */
    async function loadDifficulty(book: Book) {
        if (!book.id) return;
        const lang = languageMap.get(book.languageId);
        if (!lang) return;

        const pages = await bookRepository.getPages(book.id);
        const fullText = pages.map(p => p.text).join("\n");
        if (!fullText.trim()) return;

        const difficulty = await statsService.getTextDifficulty(fullText, lang);
        difficultyMap.set(book.id, difficulty);
        difficultyMap = difficultyMap; /* 触发响应式更新 */
    }

    function handleOpenBook(book: Book) {
        dispatch("open-book", { bookId: book.id! });
    }

    function handleCreateBook() {
        svelteDialog({
            title: "创建新书籍",
            constructor: (container: HTMLElement) => {
                return new CreateBookDialog({
                    target: container,
                    props: {
                        onCreated: async (bookId: number) => {
                            await loadBooks();
                            dispatch("open-book", { bookId });
                        },
                    },
                });
            },
            width: "520px",
            height: "560px",
        });
    }

    async function handleArchive(book: Book) {
        await bookRepository.toggleArchive(book.id!);
        await loadBooks();
    }

    async function handleDelete(book: Book) {
        if (!confirm(`确定删除书籍「${book.title}」及其所有页面？`)) return;
        await bookRepository.deleteBook(book.id!);
        await loadBooks();
    }

    function toggleView() {
        showArchived = !showArchived;
        loadBooks();
    }

    function getLanguageName(langId: number): string {
        return languageMap.get(langId)?.name || "未知语言";
    }

    function formatDate(timestamp: number | undefined): string {
        if (!timestamp) return "-";
        return new Date(timestamp).toLocaleDateString("zh-CN", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        });
    }

    async function getProgress(book: Book): Promise<string> {
        const progress = await bookService.getProgress(book.id!);
        return `${progress.readPages}/${progress.totalPages} (${progress.percent}%)`;
    }
</script>

<div class="ll-book-list">
    <div class="ll-book-list__header">
        <span class="ll-book-list__title">
            {showArchived ? "已归档书籍" : "我的书籍"}
        </span>
        <div class="ll-book-list__header-actions">
            <button class="b3-button b3-button--outline" on:click={toggleView}>
                {showArchived ? "查看活跃" : "查看归档"}
            </button>
            {#if !showArchived}
                <button class="b3-button b3-button--text" on:click={handleCreateBook}>
                    + 新建书籍
                </button>
            {/if}
        </div>
    </div>

    {#if isLoading}
        <div class="ll-book-list__loading">加载中...</div>
    {:else if books.length === 0}
        <div class="ll-book-list__empty">
            {showArchived ? "暂无归档书籍" : "暂无书籍，点击「新建书籍」开始学习"}
        </div>
    {:else}
        <div class="ll-book-list__grid">
            {#each books as book}
                <!-- svelte-ignore a11y-click-events-have-key-events -->
                <div class="ll-book-list__card" on:click={() => handleOpenBook(book)} role="button" tabindex="0">
                    <div class="ll-book-list__card-header">
                        <span class="ll-book-list__card-title">{book.title}</span>
                        <span class="ll-book-list__card-lang">{getLanguageName(book.languageId)}</span>
                    </div>
                    <div class="ll-book-list__card-meta">
                        <span>第 {book.currentPage}/{book.totalPages} 页</span>
                        <span>·</span>
                        <span>{book.splitMode === "words" ? "按字数" : book.splitMode === "sentences" ? "按句子" : "按段落"}</span>
                    </div>
                    {#if book.id && difficultyMap.has(book.id)}
                        {@const diff = difficultyMap.get(book.id)}
                        <div class="ll-book-list__card-difficulty">
                            <div class="ll-book-list__diff-bar">
                                <div class="ll-book-list__diff-fill ll-book-list__diff-fill--known"
                                    style="width: {diff.knownPercent}%"
                                ></div>
                            </div>
                            <span class="ll-book-list__diff-label"
                                title="{diff.uniqueWords} 独立词 · {diff.knownWords} 已知 · {diff.unknownWords} 未知"
                            >已知 {diff.knownPercent}%</span>
                        </div>
                    {/if}
                    <div class="ll-book-list__card-footer">
                        <span class="ll-book-list__card-date">
                            {formatDate(book.lastOpenedAt || book.updatedAt)}
                        </span>
                        <!-- svelte-ignore a11y-click-events-have-key-events -->
                        <div
                            class="ll-book-list__card-actions"
                            on:click|stopPropagation
                            role="toolbar"
                            tabindex="0"
                        >
                            <button
                                class="ll-book-list__action-btn"
                                on:click={() => handleArchive(book)}
                                title={book.archived ? "取消归档" : "归档"}
                            >
                                {book.archived ? "恢复" : "归档"}
                            </button>
                            <button
                                class="ll-book-list__action-btn ll-book-list__action-btn--danger"
                                on:click={() => handleDelete(book)}
                                title="删除"
                            >删除</button>
                        </div>
                    </div>
                </div>
            {/each}
        </div>
    {/if}
</div>

<style lang="scss">
    .ll-book-list {
        display: flex;
        flex-direction: column;
        height: 100%;
        gap: 12px;

        &__header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding-bottom: 8px;
            border-bottom: 1px solid var(--b3-border-color);
        }

        &__title {
            font-size: 16px;
            font-weight: 600;
        }

        &__header-actions {
            display: flex;
            gap: 8px;
        }

        &__loading, &__empty {
            text-align: center;
            padding: 60px 0;
            color: var(--b3-theme-on-surface);
            opacity: 0.4;
            font-size: 14px;
        }

        &__grid {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
            gap: 12px;
            overflow-y: auto;
            flex: 1;
        }

        &__card {
            border: 1px solid var(--b3-border-color);
            border-radius: 8px;
            padding: 14px 16px;
            cursor: pointer;
            transition: all 0.2s;
            background: var(--b3-theme-surface);
            display: flex;
            flex-direction: column;
            gap: 8px;

            &:hover {
                border-color: var(--b3-theme-primary);
                box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
            }
        }

        &__card-header {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            gap: 8px;
        }

        &__card-title {
            font-size: 15px;
            font-weight: 600;
            color: var(--b3-theme-on-background);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            flex: 1;
        }

        &__card-lang {
            font-size: 11px;
            padding: 1px 6px;
            background: var(--b3-theme-primary-light, rgba(52, 152, 219, 0.1));
            border-radius: 3px;
            color: var(--b3-theme-primary);
            white-space: nowrap;
        }

        &__card-meta {
            display: flex;
            gap: 6px;
            font-size: 12px;
            color: var(--b3-theme-on-surface);
            opacity: 0.6;
        }

        &__card-difficulty {
            display: flex;
            align-items: center;
            gap: 8px;
        }

        &__diff-bar {
            flex: 1;
            height: 6px;
            background: var(--b3-theme-background);
            border-radius: 3px;
            overflow: hidden;
        }

        &__diff-fill {
            height: 100%;
            border-radius: 3px;
            transition: width 0.3s;

            &--known { background: var(--b3-theme-primary, #3498db); }
        }

        &__diff-label {
            font-size: 11px;
            color: var(--b3-theme-on-surface);
            opacity: 0.6;
            white-space: nowrap;
            flex-shrink: 0;
        }

        &__card-footer {
            display: flex;
            align-items: center;
            justify-content: space-between;
        }

        &__card-date {
            font-size: 11px;
            color: var(--b3-theme-on-surface);
            opacity: 0.5;
        }

        &__card-actions {
            display: flex;
            gap: 4px;
        }

        &__action-btn {
            padding: 2px 8px;
            font-size: 11px;
            border: 1px solid var(--b3-border-color);
            border-radius: 3px;
            background: var(--b3-theme-background);
            cursor: pointer;
            color: var(--b3-theme-on-surface);

            &:hover {
                border-color: var(--b3-theme-primary);
            }

            &--danger:hover {
                border-color: var(--b3-theme-error);
                color: var(--b3-theme-error);
            }
        }
    }
</style>
