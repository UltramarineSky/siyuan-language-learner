<script lang="ts">
    /**
     * BookReaderTab — 书籍分页阅读页
     * 整合 ReadingArea + DictionaryPanel + PageNavigator，实现分页阅读闭环。
     */
    import { createEventDispatcher, onMount, onDestroy } from "svelte";
    import ReadingArea from "@/ui/components/ReadingArea.svelte";
    import TermPopup from "@/ui/components/TermPopup.svelte";
    import CountBar from "@/ui/components/CountBar.svelte";
    import DictionaryPanel from "@/ui/components/DictionaryPanel.svelte";
    import PageNavigator from "@/ui/components/PageNavigator.svelte";
    import { renderService } from "@/core/render/render-service";
    import { learnerService } from "@/core/services/learner-service";
    import { bookService } from "@/core/services/book-service";
    import { bookRepository } from "@/adapters/repositories/book-repository";
    import { languageRepository } from "@/adapters/repositories/language-repository";
    import { readingSessionRepository } from "@/adapters/repositories/reading-session-repository";
    import type { ReadingSession } from "@/adapters/repositories/database";
    import { hotkeyService } from "@/core/services/hotkey-service";
    import { TermStatus } from "@/core/models/term";
    import { svelteDialog } from "@/libs/dialog";
    import { termRepository } from "@/adapters/repositories/term-repository";
    import TermDetailDialog from "@/ui/dialogs/TermDetailDialog.svelte";
    import type { TextItem } from "@/core/models/text-item";
    import type { Language } from "@/core/models/language";
    import type { Book } from "@/core/models/book";
    import { bionicService, DEFAULT_BIONIC_CONFIG } from "@/core/render/bionic-service";

    /** 要打开的书籍 ID */
    export let bookId: number;

    const dispatch = createEventDispatcher<{
        "back-to-list": void;
    }>();

    let book: Book | null = null;
    let language: Language | null = null;
    let currentPageText = "";
    let isLoading = true;

    /** 渲染数据 */
    let paragraphData: TextItem[][][] = [];
    let flatItems: TextItem[] = [];

    /** 进度 */
    let currentPage = 1;
    let totalPages = 1;
    let readPages = 0;

    /** 弹窗 */
    let selectedItem: TextItem | null = null;
    let popupVisible = false;
    let popupX = 0;
    let popupY = 0;

    /** 容器 */
    let containerEl: HTMLElement;

    /** 仿生阅读设置 */
    let bionicEnabled = false;

    /** 阅读会话跟踪 */
    let sessionStartTime = 0;
    let pagesReadInSession = 0;
    let newTermsInSession = 0;

    const BIONIC_CONFIG_EVENT = "ll-bionic-config-updated";

    onMount(async () => {
        const bionicConfig = (window as any)?.siyuan?.config?.plugins?.data?.["ll-config"]?.bionic;
        bionicService.setConfig({ ...DEFAULT_BIONIC_CONFIG, ...(bionicConfig || {}) });
        bionicEnabled = bionicService.getConfig().enabled;
        window.addEventListener(BIONIC_CONFIG_EVENT, handleBionicConfigUpdated as EventListener);
        await loadBook();
    });

    onDestroy(() => {
        window.removeEventListener(BIONIC_CONFIG_EVENT, handleBionicConfigUpdated as EventListener);
        hotkeyService.unregister();
        saveSession();
    });

    async function loadBook() {
        isLoading = true;
        book = (await bookRepository.getBook(bookId)) || null;
        if (!book) { isLoading = false; return; }

        language = (await languageRepository.get(book.languageId)) || null;
        currentPage = book.currentPage;
        totalPages = book.totalPages;

        await bookRepository.touchBook(bookId);

        /* 开始阅读会话 */
        sessionStartTime = Date.now();
        pagesReadInSession = 0;
        newTermsInSession = 0;

        await loadPage(currentPage);
    }

    /** 保存阅读会话记录 */
    function saveSession() {
        if (!sessionStartTime || !book) return;
        const endTime = Date.now();
        const elapsed = endTime - sessionStartTime;
        /* 最短有效会话：10秒 */
        if (elapsed < 10_000) return;

        const session: ReadingSession = {
            languageId: book.languageId,
            bookId: book.id!,
            startTime: sessionStartTime,
            endTime,
            pagesRead: pagesReadInSession,
            newTermsCount: newTermsInSession,
        };
        /* 异步保存，不阻塞销毁流程 */
        readingSessionRepository.save(session);
        sessionStartTime = 0;
    }

    async function loadPage(page: number) {
        if (!book || !language) return;
        isLoading = true;

        const pageData = await bookRepository.getPage(bookId, page);
        currentPageText = pageData?.text || "";
        currentPage = page;

        /* 更新进度 */
        const progress = await bookService.getProgress(bookId);
        readPages = progress.readPages;

        if (currentPageText.trim()) {
            paragraphData = await renderService.getParagraphs(currentPageText, language);
            flatItems = paragraphData.flat(2);
        } else {
            paragraphData = [];
            flatItems = [];
        }

        isLoading = false;

        /* 注册快捷键 */
        requestAnimationFrame(() => {
            if (containerEl) {
                containerEl.setAttribute("tabindex", "0");
                containerEl.focus();
                hotkeyService.register(containerEl, handleHotkeyAction);
            }
        });
    }

    /** 翻页 */
    async function handlePageChange(event: CustomEvent<{ page: number }>) {
        const { page } = event.detail;
        await bookService.updateCurrentPage(bookId, page);
        await loadPage(page);
        selectedItem = null;
        popupVisible = false;
    }

    /** 标记已读 */
    async function handleMarkRead(event: CustomEvent<{ page: number }>) {
        pagesReadInSession++;
        const nextPage = await bookService.markReadAndNext(bookId, event.detail.page);
        await loadPage(nextPage);
        selectedItem = null;
        popupVisible = false;
    }

    /** 返回书籍列表 */
    function handleBack() {
        hotkeyService.unregister();
        saveSession();
        dispatch("back-to-list");
    }

    function handleBionicConfigUpdated(event: Event) {
        const detail = (event as CustomEvent<{ bionic?: typeof DEFAULT_BIONIC_CONFIG }>).detail;
        if (detail?.bionic) {
            bionicService.setConfig(detail.bionic);
            bionicEnabled = bionicService.getConfig().enabled;
        }
    }

    // ======= 以下为 ReadingTab 复用的交互逻辑 =======

    function handleSelect(event: CustomEvent<{ item: TextItem; index: number }>) {
        const { item } = event.detail;
        selectedItem = item;
        popupVisible = true;

        const spanEl = containerEl?.querySelector(`#${CSS.escape(item.spanId)}`);
        if (spanEl) {
            const rect = spanEl.getBoundingClientRect();
            popupX = rect.left;
            popupY = rect.bottom + 4;
            if (popupX + 240 > window.innerWidth) popupX = window.innerWidth - 250;
            if (popupY + 150 > window.innerHeight) popupY = rect.top - 154;
        }
    }

    function handleHover(_event: CustomEvent<{ item: TextItem | null }>) {}

    async function handleSetStatus(event: CustomEvent<{ status: TermStatus }>) {
        if (!selectedItem?.term?.id) return;
        /* 统计新词（从 UNKNOWN 变为其他状态） */
        if (selectedItem.term.status === TermStatus.UNKNOWN && event.detail.status !== TermStatus.UNKNOWN) {
            newTermsInSession++;
        }
        await learnerService.updateTermStatus(selectedItem.term.id, event.detail.status);
        await refreshRendering();
        popupVisible = false;
        selectedItem = null;
    }

    async function handleHotkeyAction(action: string, _event: KeyboardEvent) {
        /* 翻页快捷键 */
        if (action === "prev-page") {
            if (currentPage > 1) {
                await bookService.updateCurrentPage(bookId, currentPage - 1);
                await loadPage(currentPage - 1);
            }
            return;
        }
        if (action === "next-page") {
            if (currentPage < totalPages) {
                await bookService.updateCurrentPage(bookId, currentPage + 1);
                await loadPage(currentPage + 1);
            }
            return;
        }

        if (!selectedItem?.term?.id) return;
        const statusMap: Record<string, TermStatus> = {
            "set-status-1": TermStatus.LEARNING_1,
            "set-status-2": TermStatus.LEARNING_2,
            "set-status-3": TermStatus.LEARNING_3,
            "set-status-4": TermStatus.LEARNING_4,
            "set-status-5": TermStatus.LEARNING_5,
            "set-well-known": TermStatus.WELL_KNOWN,
            "set-ignored": TermStatus.IGNORED,
        };
        if (statusMap[action] !== undefined) {
            /* 统计新词 */
            if (selectedItem.term.status === TermStatus.UNKNOWN && statusMap[action] !== TermStatus.UNKNOWN) {
                newTermsInSession++;
            }
            await learnerService.updateTermStatus(selectedItem.term.id, statusMap[action]);
            await refreshRendering();
            popupVisible = false;
            selectedItem = null;
        }
    }

    async function refreshRendering() {
        if (!language || !currentPageText.trim()) return;
        paragraphData = await renderService.getParagraphs(currentPageText, language);
        flatItems = paragraphData.flat(2);
    }

    function handleClosePopup() {
        popupVisible = false;
        selectedItem = null;
    }

    function handleContainerClick() {
        if (popupVisible) {
            popupVisible = false;
            selectedItem = null;
        }
    }

    function handleOpenTermEditor(event: CustomEvent<{ item: TextItem }>) {
        const { item } = event.detail;
        if (!item.term?.id) return;
        const termId = item.term.id;
        svelteDialog({
            title: `编辑词条 - ${item.text}`,
            constructor: (container: HTMLElement) => {
                return new TermDetailDialog({
                    target: container,
                    props: {
                        termId,
                        onSaved: async () => { await refreshRendering(); },
                    },
                });
            },
            width: "560px",
            height: "600px",
        });
    }

    async function handleSaveTranslation(event: CustomEvent<{ termId: number; translation: string }>) {
        const { termId, translation } = event.detail;
        const term = await termRepository.getTerm(termId);
        if (!term) return;
        term.translation = translation;
        await learnerService.saveTerm(term);
        await refreshRendering();
    }
</script>

<!-- svelte-ignore a11y-click-events-have-key-events -->
<div class="ll-book-reader" bind:this={containerEl} on:click={handleContainerClick} role="application">
    <div class="ll-book-reader__toolbar">
        <button class="b3-button b3-button--cancel ll-book-reader__back" on:click={handleBack}>
            ← 返回
        </button>
        {#if book}
            <span class="ll-book-reader__title">{book.title}</span>
        {/if}
        {#if language}
            <span class="ll-book-reader__lang">{language.name}</span>
        {/if}
    </div>

    {#if isLoading}
        <div class="ll-book-reader__loading">加载中...</div>
    {:else if !book}
        <div class="ll-book-reader__error">书籍未找到</div>
    {:else}
        <PageNavigator
            {currentPage}
            {totalPages}
            {readPages}
            on:page-change={handlePageChange}
            on:mark-read={handleMarkRead}
        />

        <CountBar items={flatItems} />

        <div class="ll-book-reader__content">
            <div class="ll-book-reader__reading-area">
                <ReadingArea
                    paragraphs={paragraphData}
                    {selectedItem}
                    languageId={language?.id || null}
                    docId={book?.sourceDocId || null}
                    blockId={null}
                    showFurigana={language?.showFurigana || language?.showRomanization || false}
                    bionicEnabled={bionicEnabled}
                    on:select={handleSelect}
                    on:hover={handleHover}
                />
            </div>
            <div class="ll-book-reader__sidebar">
                <DictionaryPanel
                    {selectedItem}
                    {language}
                    {flatItems}
                    on:open-term-editor={handleOpenTermEditor}
                    on:save-translation={handleSaveTranslation}
                />
            </div>
        </div>

        <TermPopup
            item={selectedItem}
            x={popupX}
            y={popupY}
            visible={popupVisible}
            on:set-status={handleSetStatus}
            on:close={handleClosePopup}
        />
    {/if}
</div>

<style lang="scss">
    .ll-book-reader {
        display: flex;
        flex-direction: column;
        height: 100%;
        padding: 16px;
        box-sizing: border-box;
        outline: none;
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
            flex: 1;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        &__lang {
            font-size: 13px;
            color: var(--b3-theme-on-surface);
            opacity: 0.7;
            padding: 2px 8px;
            background: var(--b3-theme-surface);
            border-radius: 4px;
        }

        &__loading, &__error {
            text-align: center;
            padding: 60px 0;
            color: var(--b3-theme-on-surface);
            opacity: 0.4;
        }

        &__content {
            display: flex;
            flex: 1;
            gap: 16px;
            overflow: hidden;
        }

        &__reading-area {
            flex: 1;
            overflow-y: auto;
        }

        &__sidebar {
            width: 360px;
            border-left: 1px solid var(--b3-border-color);
            padding-left: 16px;
            overflow-y: auto;
        }
    }
</style>
