<script lang="ts">
    import { onDestroy, onMount } from "svelte";
    import { showMessage } from "siyuan";
    import { languageRepository } from "@/adapters/repositories/language-repository";
    import { termRepository, type TermStats } from "@/adapters/repositories/term-repository";
    import { learnerService } from "@/core/services/learner-service";
    import type { Language } from "@/core/models/language";
    import {
        TermStatus,
        createTerm,
        type SampleSentence,
    } from "@/core/models/term";
    import { panelContextStore, type PanelContext, formatPanelMetaValue } from "@/ui/store/panel-context";

    type TabKey = "add" | "stats";

    let activeTab: TabKey = "add";
    let context: PanelContext | null = null;
    let languages: Language[] = [];
    let selectedLanguageId: number | null = null;
    let statsLanguageId: number | null = null;
    let unsubscribe: () => void;

    let termText = "";
    let translation = "";
    let status: TermStatus = TermStatus.UNKNOWN;
    let tagsInput = "";
    let notes = "";
    let aliasesInput = "";
    let romanization = "";
    let imageUrl = "";
    let sentencesInput = "";
    let isSaving = false;

    let statsLoading = false;
    let stats: TermStats | null = null;
    let lastStatsLanguageId: number | null = null;

    const MAX_PREVIEW_LENGTH = 50;
    const SENTENCE_SEPARATOR = "\t";

    const statusOptions = [
        { value: TermStatus.UNKNOWN, label: "未知" },
        { value: TermStatus.LEARNING_1, label: "学习中 1" },
        { value: TermStatus.LEARNING_2, label: "学习中 2" },
        { value: TermStatus.LEARNING_3, label: "学习中 3" },
        { value: TermStatus.LEARNING_4, label: "学习中 4" },
        { value: TermStatus.LEARNING_5, label: "学习中 5" },
        { value: TermStatus.WELL_KNOWN, label: "已掌握" },
        { value: TermStatus.IGNORED, label: "忽略" },
    ];

    onMount(async () => {
        languages = await languageRepository.getAll();
        if (languages.length > 0) {
            selectedLanguageId = selectedLanguageId ?? languages[0].id ?? null;
            statsLanguageId = statsLanguageId ?? languages[0].id ?? null;
        }
        unsubscribe = panelContextStore.subscribe(value => {
            syncContext(value);
        });
    });

    onDestroy(() => {
        unsubscribe?.();
    });

    $: previewText = context?.text
        ? context.text.length > MAX_PREVIEW_LENGTH
            ? `${context.text.slice(0, MAX_PREVIEW_LENGTH)}…`
            : context.text
        : "";

    $: if (activeTab === "stats") {
        refreshStats();
    }

    function syncContext(value: PanelContext | null) {
        context = value;
        if (value?.text) {
            termText = value.text;
        }
        if (value?.languageId) {
            selectedLanguageId = value.languageId;
            statsLanguageId = value.languageId;
            lastStatsLanguageId = null;
        }
    }

    function toNumber(value: string): number {
        return Number(value);
    }

    function handleStatusChange(value: string) {
        status = toNumber(value) as TermStatus;
    }

    function parseList(input: string): string[] {
        return input
            .split(",")
            .map(s => s.trim())
            .filter(Boolean);
    }

    function parseSentences(input: string): SampleSentence[] {
        const lines = input
            .split("\n")
            .map(line => line.trim())
            .filter(Boolean);

        return lines.map(line => {
            const [text, translation] = line.split(SENTENCE_SEPARATOR).map(v => v.trim());
            return {
                text,
                translation: translation || undefined,
            };
        }).filter(item => item.text.length > 0);
    }

    async function handleSave() {
        if (isSaving) return;
        const cleanedText = termText.trim();
        if (!cleanedText) {
            showMessage("请输入词条文本", 2000, "error");
            return;
        }
        if (selectedLanguageId == null) {
            showMessage("请选择语言", 2000, "error");
            return;
        }

        isSaving = true;
        try {
            const textLc = cleanedText.toLowerCase();
            const existed = await termRepository.getTermByText(selectedLanguageId, textLc);
            const aliasMatch = await termRepository.getTermByAlias(selectedLanguageId, textLc);
            if (existed || aliasMatch) {
                showMessage("词条已存在，未覆盖", 3000, "error");
                return;
            }

            const term = createTerm(selectedLanguageId, cleanedText, 1);
            term.translation = translation.trim();
            term.romanization = romanization.trim();
            term.image = imageUrl.trim();
            term.tags = parseList(tagsInput);
            term.notes = notes.trim();
            term.aliases = parseList(aliasesInput);
            term.sentences = parseSentences(sentencesInput);
            term.sourceBlockId = context?.blockId ?? undefined;
            term.sourceDocId = context?.docId ?? undefined;

            const id = await termRepository.saveTerm(term);
            term.id = id;

            if (status !== TermStatus.UNKNOWN) {
                await learnerService.updateTermStatus(id, status, "Dock 添加");
            }

            await forceRefreshStats();
            clearForm();
            showMessage("已保存到词库", 2000);
        } catch (err) {
            console.error("保存词条失败:", err);
            showMessage("保存词条失败", 3000, "error");
        } finally {
            isSaving = false;
        }
    }

    async function refreshStats() {
        if (statsLoading || statsLanguageId == null) return;
        if (statsLanguageId === lastStatsLanguageId && stats) return;
        statsLoading = true;
        try {
            stats = await termRepository.getTermStats(statsLanguageId);
            lastStatsLanguageId = statsLanguageId;
        } catch (err) {
            console.error("获取统计失败:", err);
            showMessage("统计加载失败", 3000, "error");
        } finally {
            statsLoading = false;
        }
    }

    async function forceRefreshStats() {
        if (statsLanguageId == null) return;
        lastStatsLanguageId = null;
        stats = null;
        await refreshStats();
    }

    function clearForm() {
        termText = "";
        translation = "";
        status = TermStatus.UNKNOWN;
        tagsInput = "";
        notes = "";
        aliasesInput = "";
        romanization = "";
        imageUrl = "";
        sentencesInput = "";
    }

    function getLearningCount(stat: TermStats | null): number {
        if (!stat) return 0;
        const learningStatuses = [
            TermStatus.LEARNING_1,
            TermStatus.LEARNING_2,
            TermStatus.LEARNING_3,
            TermStatus.LEARNING_4,
            TermStatus.LEARNING_5,
        ];
        return learningStatuses.reduce((sum, s) => sum + (stat.byStatus[s] || 0), 0);
    }
</script>

<div class="ll-dock ll-dock--learning">
    <div class="ll-dock__header">
        <div class="ll-dock__title">学习面板</div>
        <div class="ll-dock__meta">
            来源：{formatPanelMetaValue(context?.source)} · 语言：{formatPanelMetaValue(context?.languageId)} · 文档：{formatPanelMetaValue(context?.docId)} · 块：{formatPanelMetaValue(context?.blockId)}
        </div>
    </div>

    <div class="ll-dock__tabs">
        <button
            class:ll-dock__tab--active={activeTab === "add"}
            class="ll-dock__tab"
            on:click={() => (activeTab = "add")}
        >
            加入词库
        </button>
        <button
            class:ll-dock__tab--active={activeTab === "stats"}
            class="ll-dock__tab"
            on:click={() => (activeTab = "stats")}
        >
            统计
        </button>
    </div>

    {#if activeTab === "add"}
        <div class="ll-dock__section ll-dock__surface">
            <div class="ll-dock__field">
                <label for="ll-dock-source-word">来源词</label>
                <div id="ll-dock-source-word" class="ll-dock__input ll-dock__input--readonly">{previewText || "-"}</div>
            </div>
            <div class="ll-dock__field">
                <label for="ll-dock-term-text">词条文本</label>
                <input id="ll-dock-term-text" class="ll-dock__input" bind:value={termText} placeholder="输入词条" />
            </div>
            <div class="ll-dock__field">
                <label for="ll-dock-language">语言</label>
                <select
                    id="ll-dock-language"
                    class="ll-dock__input"
                    value={selectedLanguageId ?? ""}
                    on:change={(event) => (selectedLanguageId = toNumber(event.currentTarget.value))}
                >
                    {#each languages as language}
                        <option value={language.id}>{language.name}</option>
                    {/each}
                </select>
            </div>
            <div class="ll-dock__field">
                <label for="ll-dock-translation">翻译</label>
                <textarea id="ll-dock-translation" class="ll-dock__textarea" rows="3" bind:value={translation} placeholder="输入翻译"></textarea>
            </div>
            <div class="ll-dock__field">
                <label for="ll-dock-status">状态</label>
                <select
                    id="ll-dock-status"
                    class="ll-dock__input"
                    value={status}
                    on:change={(event) => handleStatusChange(event.currentTarget.value)}
                >
                    {#each statusOptions as option}
                        <option value={option.value}>{option.label}</option>
                    {/each}
                </select>
            </div>
            <div class="ll-dock__field">
                <label for="ll-dock-tags">标签</label>
                <input id="ll-dock-tags" class="ll-dock__input" bind:value={tagsInput} placeholder="逗号分隔" />
            </div>
            <div class="ll-dock__field">
                <label for="ll-dock-notes">备注</label>
                <textarea id="ll-dock-notes" class="ll-dock__textarea" rows="3" bind:value={notes} placeholder="备注"></textarea>
            </div>
            <div class="ll-dock__field">
                <label for="ll-dock-aliases">别名</label>
                <input id="ll-dock-aliases" class="ll-dock__input" bind:value={aliasesInput} placeholder="逗号分隔" />
            </div>
            <div class="ll-dock__field">
                <label for="ll-dock-romanization">注音 / 发音</label>
                <input id="ll-dock-romanization" class="ll-dock__input" bind:value={romanization} placeholder="罗马字/注音" />
            </div>
            <div class="ll-dock__field">
                <label for="ll-dock-image">图片</label>
                <input id="ll-dock-image" class="ll-dock__input" bind:value={imageUrl} placeholder="图片 URL 或 Base64" />
            </div>
            <div class="ll-dock__field">
                <label for="ll-dock-sentences">例句</label>
                <textarea
                    id="ll-dock-sentences"
                    class="ll-dock__textarea"
                    rows="4"
                    bind:value={sentencesInput}
                    placeholder={`每行一条：原文${SENTENCE_SEPARATOR}翻译`}
                ></textarea>
            </div>
            <button class="b3-button b3-button--outline ll-dock__action" on:click={handleSave} disabled={isSaving}>
                {isSaving ? "保存中..." : "保存到词库"}
            </button>
        </div>
    {:else}
        <div class="ll-dock__section ll-dock__surface">
            <div class="ll-dock__field">
                <label for="ll-dock-stats-language">语言</label>
                <select
                    id="ll-dock-stats-language"
                    class="ll-dock__input"
                    value={statsLanguageId ?? ""}
                    on:change={(event) => {
                        statsLanguageId = toNumber(event.currentTarget.value);
                        lastStatsLanguageId = null;
                        stats = null;
                    }}
                >
                    {#each languages as language}
                        <option value={language.id}>{language.name}</option>
                    {/each}
                </select>
            </div>

            {#if statsLoading}
                <div class="ll-dock__placeholder-text">统计加载中...</div>
            {:else if stats}
                <div class="ll-dock__stats">
                    <div class="ll-dock__stat-item">
                        <span>总词条</span>
                        <strong>{stats.total}</strong>
                    </div>
                    <div class="ll-dock__stat-item">
                        <span>未知</span>
                        <strong>{stats.byStatus[TermStatus.UNKNOWN] || 0}</strong>
                    </div>
                    <div class="ll-dock__stat-item">
                        <span>学习中</span>
                        <strong>{getLearningCount(stats)}</strong>
                    </div>
                    <div class="ll-dock__stat-item">
                        <span>已掌握</span>
                        <strong>{stats.byStatus[TermStatus.WELL_KNOWN] || 0}</strong>
                    </div>
                    <div class="ll-dock__stat-item">
                        <span>忽略</span>
                        <strong>{stats.byStatus[TermStatus.IGNORED] || 0}</strong>
                    </div>
                </div>
            {:else}
                <div class="ll-dock__placeholder-text">暂无统计数据</div>
            {/if}
        </div>
    {/if}
</div>
