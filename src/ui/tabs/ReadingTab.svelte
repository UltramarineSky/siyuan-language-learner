<script lang="ts">
    /**
     * ReadingTab — 学习中心（核心容器）
     * 七种视图：文本输入/阅读 | 书籍列表 | 书籍分页阅读 | 词库管理 | 复习 | 统计
     * 支持外部传入 initialText（从思源菜单启动）或 initialBookId（直接打开书籍）
     */
    /** 思源 app 实例（用于打开文档 Tab） */
    export let app: any;
    /** 插件实例（用于读取最新设置） */
    export let plugin: any;
    /** 从思源集成传入的初始文本（块分析/文档扫描/查词） */
    export let initialText: string = "";
    /** 从思源集成传入的书籍 ID（文档导入为书籍后直接打开） */
    export let initialBookId: number | null = null;
    /** 父文档 ID（来自设置，用于创建学习文档） */
    export let parentDocId: string = "";

    import { onMount, onDestroy } from "svelte";
    import ReadingArea from "@/ui/components/ReadingArea.svelte";
    import TermPopup from "@/ui/components/TermPopup.svelte";
    import CountBar from "@/ui/components/CountBar.svelte";
    import DictionaryPanel from "@/ui/components/DictionaryPanel.svelte";
    import BookListTab from "@/ui/tabs/BookListTab.svelte";
    import BookReaderTab from "@/ui/tabs/BookReaderTab.svelte";
    import VocabularyTab from "@/ui/tabs/VocabularyTab.svelte";
    import ReviewTab from "@/ui/tabs/ReviewTab.svelte";
    import StatsTab from "@/ui/tabs/StatsTab.svelte";
    import { renderService } from "@/core/render/render-service";
    import { learnerService } from "@/core/services/learner-service";
    import { hotkeyService } from "@/core/services/hotkey-service";
    import { languageRepository } from "@/adapters/repositories/language-repository";
    import { TermStatus } from "@/core/models/term";
    import { svelteDialog } from "@/libs/dialog";
    import { termRepository } from "@/adapters/repositories/term-repository";
    import TermDetailDialog from "@/ui/dialogs/TermDetailDialog.svelte";
    import type { TextItem } from "@/core/models/text-item";
    import type { Language } from "@/core/models/language";
    import { createDocWithMd, getPathByID, setBlockAttrs } from "@/adapters/kernel-gateway";
    import { openTab, showMessage } from "siyuan";
    import { bionicService, DEFAULT_BIONIC_CONFIG } from "@/core/render/bionic-service";

    /** 视图模式 */
    type ViewMode = "input" | "reading" | "books" | "book-reader" | "vocabulary" | "review" | "stats";
    let viewMode: ViewMode = "input";
    let activeBookId: number | null = null;

    let inputText = "";
    let isLoading = false;

    /** 语言选择 */
    let languages: Language[] = [];
    let selectedLanguageId: number | null = null;
    let selectedLanguage: Language | null = null;

    /** 仿生阅读设置 */
    let bionicEnabled = false;

    /** 渲染数据 */
    let paragraphData: TextItem[][][] = [];
    let flatItems: TextItem[] = [];

    /** 弹窗状态 */
    let selectedItem: TextItem | null = null;
    let popupVisible = false;
    let popupX = 0;
    let popupY = 0;

    /** 容器引用 */
    let containerEl: HTMLElement;

    const TITLE_PREFIX = "语言";
    const DOC_EXTENSION = ".sy";
    const PATH_SEPARATOR = "/";
    const DATE_PART_LENGTH = 2;
    const MONTH_OFFSET = 1;
    const DUPLICATE_TITLE_START = 2;
    const MAX_CREATE_ATTEMPTS = 20;
    const PARENT_DOC_ID_EVENT = "ll-parent-doc-id-updated";
    const BIONIC_CONFIG_EVENT = "ll-bionic-config-updated";

    function handleParentDocIdUpdated(event: Event) {
        const detail = (event as CustomEvent<{ parentDocId?: string }>).detail;
        parentDocId = (detail?.parentDocId || "").trim();
    }

    onMount(async () => {
        languages = await languageRepository.getAll();
        if (languages.length > 0) {
            selectedLanguageId = languages[0].id!;
            selectedLanguage = languages[0];
        }

        const bionicConfig = plugin?.data?.["ll-config"]?.bionic || {};
        bionicService.setConfig({ ...DEFAULT_BIONIC_CONFIG, ...bionicConfig });
        bionicEnabled = bionicService.getConfig().enabled;

        window.addEventListener(PARENT_DOC_ID_EVENT, handleParentDocIdUpdated as EventListener);
        window.addEventListener(BIONIC_CONFIG_EVENT, handleBionicConfigUpdated as EventListener);

        /* 处理从思源集成传入的初始数据 */
        if (initialBookId) {
            activeBookId = initialBookId;
            viewMode = "book-reader";
        } else if (initialText) {
            inputText = initialText;
            /* 自动开始阅读 */
            if (selectedLanguage) {
                await handleStartReading();
            }
        }
    });

    onDestroy(() => {
        window.removeEventListener(PARENT_DOC_ID_EVENT, handleParentDocIdUpdated as EventListener);
        window.removeEventListener(BIONIC_CONFIG_EVENT, handleBionicConfigUpdated as EventListener);
        hotkeyService.unregister();
    });

    function handleLanguageChange() {
        selectedLanguage = languages.find(l => l.id === selectedLanguageId) || null;
    }

    function buildDateString(): string {
        const now = new Date();
        const year = now.getFullYear().toString();
        const month = (now.getMonth() + MONTH_OFFSET).toString().padStart(DATE_PART_LENGTH, "0");
        const day = now.getDate().toString().padStart(DATE_PART_LENGTH, "0");
        return `${year}${month}${day}`;
    }

    function buildTitle(sequence: number | null): string {
        const baseTitle = `${TITLE_PREFIX}${buildDateString()}`;
        if (!sequence) return baseTitle;
        return `${baseTitle}-${sequence}`;
    }

    function normalizeDocPath(docPath: string): string {
        if (!docPath) return PATH_SEPARATOR;
        return docPath.startsWith(PATH_SEPARATOR) ? docPath : `${PATH_SEPARATOR}${docPath}`;
    }

    function buildDocPath(parentPath: string, title: string): string {
        const normalizedParent = normalizeDocPath(parentPath);
        const trimmedParent = normalizedParent.endsWith(DOC_EXTENSION)
            ? normalizedParent.slice(0, -DOC_EXTENSION.length)
            : normalizedParent;
        const base = trimmedParent.endsWith(PATH_SEPARATOR)
            ? trimmedParent.slice(0, -PATH_SEPARATOR.length)
            : trimmedParent;
        return `${base}${PATH_SEPARATOR}${title}${DOC_EXTENSION}`;
    }

    function resolveParentDocId(): string {
        const latestFromPlugin = plugin?.data?.["ll-config"]?.parentDocId;
        if (typeof latestFromPlugin === "string" && latestFromPlugin.trim()) {
            return latestFromPlugin.trim();
        }
        return (parentDocId || "").trim();
    }

    function handleBionicConfigUpdated(event: Event) {
        const detail = (event as CustomEvent<{ bionic?: typeof DEFAULT_BIONIC_CONFIG }>).detail;
        if (detail?.bionic) {
            bionicService.setConfig(detail.bionic);
            bionicEnabled = bionicService.getConfig().enabled;
        }
    }

    async function createLearningDoc(markdown: string): Promise<string> {
        const parentId = resolveParentDocId();
        if (!parentId) {
            showMessage("请先在设置中填写父文档 ID", 3000, "error");
            throw new Error("父文档 ID 为空");
        }
        const pathInfo = await getPathByID(parentId);
        const parentPath = (pathInfo as any)?.path;
        const notebookId = (pathInfo as any)?.notebook;
        if (!parentPath || !notebookId) {
            showMessage("父文档 ID 无效或无法获取路径", 3000, "error");
            throw new Error("父文档路径获取失败");
        }

        let sequence = null as number | null;
        for (let attempt = 0; attempt < MAX_CREATE_ATTEMPTS; attempt += 1) {
            const title = buildTitle(sequence);
            const docPath = buildDocPath(parentPath, title);
            try {
                const docId = await createDocWithMd(notebookId, docPath, markdown);
                if (!docId) throw new Error("创建失败");
                return docId as string;
            } catch (error: any) {
                if (attempt === MAX_CREATE_ATTEMPTS - 1) {
                    throw error;
                }
                if (sequence === null) {
                    sequence = DUPLICATE_TITLE_START;
                } else {
                    sequence += 1;
                }
            }
        }

        throw new Error("创建学习文档失败");
    }

    async function handleStartReading() {
        if (!inputText.trim() || !selectedLanguage) return;
        isLoading = true;
        try {
            const docId = await createLearningDoc(inputText.trim());
            await setBlockAttrs(docId, { "custom-ling": "true" });
            await openTab({ app, doc: { id: docId } });
            inputText = "";
            viewMode = "input";
            paragraphData = [];
            flatItems = [];
            selectedItem = null;
            popupVisible = false;
            hotkeyService.unregister();
        } catch (err) {
            console.error("创建学习文档失败:", err);
            showMessage("创建学习文档失败，请检查父文档 ID", 4000, "error");
        } finally {
            isLoading = false;
        }
    }

    function handleClear() {
        inputText = "";
        viewMode = "input";
        paragraphData = [];
        flatItems = [];
        selectedItem = null;
        popupVisible = false;
        hotkeyService.unregister();
    }

    function handleShowBooks() {
        viewMode = "books";
        hotkeyService.unregister();
    }

    function handleOpenBook(event: CustomEvent<{ bookId: number }>) {
        activeBookId = event.detail.bookId;
        viewMode = "book-reader";
    }

    function handleBackToList() {
        activeBookId = null;
        viewMode = "books";
    }

    function handleBackToInput() {
        viewMode = "input";
    }

    function handleShowVocabulary() {
        viewMode = "vocabulary";
        hotkeyService.unregister();
    }

    function handleShowReview() {
        viewMode = "review";
        hotkeyService.unregister();
    }

    function handleShowStats() {
        viewMode = "stats";
        hotkeyService.unregister();
    }

    // ======= 阅读交互逻辑 =======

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
        await learnerService.updateTermStatus(selectedItem.term.id, event.detail.status);
        await refreshRendering();
        popupVisible = false;
        selectedItem = null;
    }

    async function handleHotkeyAction(action: string, _event: KeyboardEvent) {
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
            await learnerService.updateTermStatus(selectedItem.term.id, statusMap[action]);
            await refreshRendering();
            popupVisible = false;
            selectedItem = null;
        }
    }

    async function refreshRendering() {
        if (!selectedLanguage || !inputText.trim()) return;
        paragraphData = await renderService.getParagraphs(inputText, selectedLanguage);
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

{#if viewMode === "books"}
    <!-- 书籍列表视图 -->
    <div class="ll-reading-tab" style="padding: 16px;">
        <div class="ll-reading-tab__toolbar">
            <button class="b3-button b3-button--cancel" on:click={handleBackToInput} style="font-size:12px; padding: 2px 10px;">
                ← 返回
            </button>
            <span class="ll-reading-tab__title">书籍管理</span>
        </div>
        <BookListTab on:open-book={handleOpenBook} />
    </div>
{:else if viewMode === "book-reader" && activeBookId}
    <!-- 书籍阅读视图 -->
    <BookReaderTab bookId={activeBookId} on:back-to-list={handleBackToList} />
{:else if viewMode === "vocabulary"}
    <!-- 词库管理视图 -->
    <div class="ll-reading-tab" style="padding: 0;">
        <VocabularyTab onBack={handleBackToInput} />
    </div>
{:else if viewMode === "review"}
    <!-- 复习视图 -->
    <div class="ll-reading-tab" style="padding: 0;">
        <ReviewTab onBack={handleBackToInput} />
    </div>
{:else if viewMode === "stats"}
    <!-- 统计视图 -->
    <div class="ll-reading-tab" style="padding: 0;">
        <div class="ll-reading-tab__toolbar" style="padding: 16px 16px 0;">
            <button class="b3-button b3-button--cancel" on:click={handleBackToInput} style="font-size:12px; padding: 2px 10px;">
                ← 返回
            </button>
            <span class="ll-reading-tab__title">学习统计</span>
        </div>
        <StatsTab />
    </div>
{:else}
    <!-- 文本输入/阅读视图 -->
    <!-- svelte-ignore a11y-click-events-have-key-events -->
    <div class="ll-reading-tab" bind:this={containerEl} on:click={handleContainerClick} role="application">
        <div class="ll-reading-tab__toolbar">
            <span class="ll-reading-tab__title">语言学习</span>
            {#if viewMode === "input" && languages.length > 0}
                <select
                    class="b3-select ll-reading-tab__lang-select"
                    bind:value={selectedLanguageId}
                    on:change={handleLanguageChange}
                >
                    {#each languages as lang}
                        <option value={lang.id}>{lang.name}</option>
                    {/each}
                </select>
                <button class="b3-button b3-button--outline" on:click={handleShowBooks} style="font-size:12px; margin-left:auto;">
                    书籍管理
                </button>
                <button class="b3-button b3-button--outline" on:click={handleShowVocabulary} style="font-size:12px;">
                    词库
                </button>
                <button class="b3-button b3-button--outline" on:click={handleShowReview} style="font-size:12px;">
                    复习
                </button>
                <button class="b3-button b3-button--outline" on:click={handleShowStats} style="font-size:12px;">
                    统计
                </button>
            {/if}
            {#if viewMode === "reading" && selectedLanguage}
                <span class="ll-reading-tab__lang-label">{selectedLanguage.name}</span>
            {/if}
        </div>

        {#if viewMode === "input"}
            <div class="ll-reading-tab__input">
                <div class="ll-reading-tab__hint">
                    粘贴或输入待学习的文本，或前往「书籍管理」导入长文本
                </div>
                <textarea
                    class="b3-text-field fn__block"
                    bind:value={inputText}
                    placeholder="在此输入或粘贴文本..."
                    rows="10"
                ></textarea>
                <div class="ll-reading-tab__actions">
                    <button
                        class="b3-button b3-button--text"
                        on:click={handleStartReading}
                        disabled={isLoading || !inputText.trim() || !selectedLanguage}
                    >
                        {isLoading ? "处理中..." : "开始阅读"}
                    </button>
                </div>
            </div>
        {:else if viewMode === "reading"}
            <CountBar items={flatItems} />

            <div class="ll-reading-tab__content">
                <div class="ll-reading-tab__reading-area">
                    <ReadingArea
                        paragraphs={paragraphData}
                        {selectedItem}
                        languageId={selectedLanguageId}
                        docId={null}
                        blockId={null}
                        showFurigana={selectedLanguage?.showFurigana || selectedLanguage?.showRomanization || false}
                        bionicEnabled={bionicEnabled}
                        on:select={handleSelect}
                        on:hover={handleHover}
                    />
                </div>
                <div class="ll-reading-tab__sidebar">
                    <DictionaryPanel
                        {selectedItem}
                        language={selectedLanguage}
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

            <div class="ll-reading-tab__footer">
                <button class="b3-button b3-button--cancel" on:click={handleClear}>
                    返回
                </button>
            </div>
        {/if}
    </div>
{/if}

<style lang="scss">
    .ll-reading-tab {
        display: flex;
        flex-direction: column;
        height: 100%;
        padding: 16px;
        box-sizing: border-box;
        outline: none;

        &__toolbar {
            display: flex;
            align-items: center;
            gap: 12px;
            margin-bottom: 12px;
            padding-bottom: 8px;
            border-bottom: 1px solid var(--b3-border-color);
        }

        &__title {
            font-size: 16px;
            font-weight: 600;
        }

        &__lang-select {
            font-size: 13px;
            padding: 2px 8px;
        }

        &__lang-label {
            font-size: 13px;
            color: var(--b3-theme-on-surface);
            opacity: 0.7;
            padding: 2px 8px;
            background: var(--b3-theme-surface);
            border-radius: 4px;
        }

        &__input {
            display: flex;
            flex-direction: column;
            gap: 12px;
            flex: 1;
        }

        &__hint {
            color: var(--b3-theme-on-surface);
            opacity: 0.6;
            font-size: 14px;
        }

        &__actions {
            display: flex;
            justify-content: flex-end;
            gap: 8px;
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

        &__footer {
            display: flex;
            justify-content: flex-start;
            padding-top: 8px;
            margin-top: 8px;
            border-top: 1px solid var(--b3-border-color);
        }
    }
</style>
