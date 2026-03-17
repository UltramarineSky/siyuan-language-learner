<script lang="ts">
    /**
     * ReviewTab — 复习页面
     * 基于 FSRS 间隔重复的闪卡复习界面。
     * 卡片正面显示词条文本，背面显示翻译/注音/图像/例句。
     */
    export let onBack: (() => void) | undefined = undefined;

    import { onMount, onDestroy } from "svelte";
    import type { Term } from "@/core/models/term";
    import type { Language } from "@/core/models/language";
    import { reviewScheduler, ReviewRating } from "@/core/services/review-scheduler";
    import type { ReviewStats } from "@/core/services/review-scheduler";
    import { languageRepository } from "@/adapters/repositories/language-repository";
    import { ttsService } from "@/core/services/tts-service";

    /** 语言 */
    let languages: Language[] = [];
    let selectedLanguageId: number | null = null;

    /** 复习队列 */
    let queue: Term[] = [];
    let currentIndex = 0;
    let currentTerm: Term | null = null;
    let isFlipped = false;
    let isLoading = true;
    let sessionFinished = false;

    /** 统计 */
    let stats: ReviewStats = { dueCount: 0, reviewedToday: 0, newToday: 0, learnedToday: 0 };
    let sessionReviewed = 0;
    let ttsEnabled = ttsService.isAvailable();

    onDestroy(() => {
        ttsService.stop();
    });

    /** 朗读当前词条 */
    function speakCurrentTerm() {
        if (!currentTerm || !ttsEnabled) return;
        const lang = languages.find(l => l.id === selectedLanguageId);
        ttsService.speak(currentTerm.text, lang?.name);
    }

    onMount(async () => {
        languages = await languageRepository.getAll();
        if (languages.length > 0) {
            selectedLanguageId = languages[0].id!;
            await startSession();
        } else {
            isLoading = false;
        }
    });

    async function startSession() {
        isLoading = true;
        sessionFinished = false;
        sessionReviewed = 0;
        currentIndex = 0;
        isFlipped = false;

        if (!selectedLanguageId) { isLoading = false; return; }

        /* 加载待复习 + 新词 */
        const dueTerms = await reviewScheduler.getDueTerms(selectedLanguageId, 50);
        const newTerms = await reviewScheduler.getNewTerms(selectedLanguageId, 10);

        /* 合并：先到期的在前，新词补充 */
        const seen = new Set(dueTerms.map(t => t.id));
        queue = [...dueTerms];
        for (const t of newTerms) {
            if (!seen.has(t.id)) queue.push(t);
        }

        stats = await reviewScheduler.getReviewStats(selectedLanguageId);
        currentTerm = queue.length > 0 ? queue[0] : null;
        sessionFinished = queue.length === 0;
        isLoading = false;
    }

    async function handleLanguageChange() {
        await startSession();
    }

    function handleFlip() {
        isFlipped = true;
    }

    async function handleRate(rating: ReviewRating) {
        if (!currentTerm?.id) return;

        await reviewScheduler.recordReview(currentTerm.id, rating);
        sessionReviewed++;

        /* 下一张卡片 */
        currentIndex++;
        if (currentIndex < queue.length) {
            currentTerm = queue[currentIndex];
            isFlipped = false;
        } else {
            currentTerm = null;
            sessionFinished = true;
            /* 刷新统计 */
            if (selectedLanguageId) {
                stats = await reviewScheduler.getReviewStats(selectedLanguageId);
            }
        }
    }

    /** 快捷键 */
    function handleKeydown(e: KeyboardEvent) {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        if (!currentTerm) return;

        if (!isFlipped) {
            if (e.code === "Space" || e.code === "Enter") {
                e.preventDefault();
                handleFlip();
            }
            if (e.code === "KeyT") {
                e.preventDefault();
                speakCurrentTerm();
            }
        } else {
            const keyMap: Record<string, ReviewRating> = {
                "Digit1": ReviewRating.AGAIN,
                "Digit2": ReviewRating.HARD,
                "Digit3": ReviewRating.GOOD,
                "Digit4": ReviewRating.EASY,
            };
            if (keyMap[e.code]) {
                e.preventDefault();
                handleRate(keyMap[e.code]);
            }
            if (e.code === "KeyT") {
                e.preventDefault();
                speakCurrentTerm();
            }
        }
    }

    /** 评分按钮配置 */
    const ratingButtons: { rating: ReviewRating; label: string; key: string; color: string }[] = [
        { rating: ReviewRating.AGAIN, label: "忘记", key: "1", color: "var(--b3-theme-error, #e74c3c)" },
        { rating: ReviewRating.HARD, label: "困难", key: "2", color: "var(--ll-status-1-bg, #ffcccc)" },
        { rating: ReviewRating.GOOD, label: "一般", key: "3", color: "var(--ll-status-4-bg, #ccffcc)" },
        { rating: ReviewRating.EASY, label: "简单", key: "4", color: "var(--b3-theme-primary, #3498db)" },
    ];

    $: progressPercent = queue.length > 0 ? Math.round((currentIndex / queue.length) * 100) : 0;
</script>

<!-- svelte-ignore a11y-no-noninteractive-tabindex -->
<div class="ll-review" on:keydown={handleKeydown} tabindex="0" role="application">
    <!-- 工具栏 -->
    <div class="ll-review__toolbar">
        {#if onBack}
            <button class="b3-button b3-button--cancel ll-review__back" on:click={onBack}>
                ← 返回
            </button>
        {/if}
        <span class="ll-review__title">复习</span>
        {#if languages.length > 0}
            <select
                class="b3-select ll-review__lang-select"
                bind:value={selectedLanguageId}
                on:change={handleLanguageChange}
            >
                {#each languages as lang}
                    <option value={lang.id}>{lang.name}</option>
                {/each}
            </select>
        {/if}
        <div class="ll-review__stats">
            <span class="ll-review__stat" title="待复习">📋 {stats.dueCount}</span>
            <span class="ll-review__stat" title="今日已复习">✅ {stats.reviewedToday}</span>
            <span class="ll-review__stat" title="今日新学">🆕 {stats.newToday}</span>
        </div>
    </div>

    <!-- 进度条 -->
    {#if queue.length > 0}
        <div class="ll-review__progress">
            <div class="ll-review__progress-bar" style="width: {progressPercent}%"></div>
        </div>
        <div class="ll-review__progress-text">
            {currentIndex} / {queue.length} · 本次已复习 {sessionReviewed}
        </div>
    {/if}

    <!-- 主体 -->
    <div class="ll-review__body">
        {#if isLoading}
            <div class="ll-review__message">加载中...</div>
        {:else if sessionFinished}
            <div class="ll-review__finished">
                <div class="ll-review__finished-icon">🎉</div>
                <div class="ll-review__finished-text">
                    {sessionReviewed > 0 ? `本次复习完成！共复习 ${sessionReviewed} 个词条。` : "暂无待复习词条。"}
                </div>
                <div class="ll-review__finished-stats">
                    今日已复习 {stats.reviewedToday} · 新学 {stats.newToday} · 待复习 {stats.dueCount}
                </div>
                <button class="b3-button b3-button--outline" on:click={startSession} style="margin-top: 16px;">
                    刷新队列
                </button>
            </div>
        {:else if currentTerm}
            <!-- 闪卡 -->
            <!-- svelte-ignore a11y-click-events-have-key-events -->
            <div
                class="ll-review__card"
                class:ll-review__card--flipped={isFlipped}
                on:click={() => { if (!isFlipped) handleFlip(); }}
                role="button"
                tabindex="0"
            >
                <!-- 正面 -->
                <div class="ll-review__card-front">
                    <div class="ll-review__card-text">{currentTerm.text}</div>
                    {#if ttsEnabled}
                        <button class="ll-review__tts-btn" on:click|stopPropagation={speakCurrentTerm} title="朗读 (T)">
                            🔊
                        </button>
                    {/if}
                    {#if currentTerm.romanization && isFlipped}
                        <div class="ll-review__card-romanization">{currentTerm.romanization}</div>
                    {/if}
                    {#if !isFlipped}
                        <div class="ll-review__card-hint">点击或按空格翻转</div>
                    {/if}
                </div>

                <!-- 背面 -->
                {#if isFlipped}
                    <div class="ll-review__card-back">
                        {#if currentTerm.translation}
                            <div class="ll-review__card-translation">{currentTerm.translation}</div>
                        {:else}
                            <div class="ll-review__card-translation ll-review__card-translation--empty">（无翻译）</div>
                        {/if}

                        {#if currentTerm.image}
                            <img class="ll-review__card-image" src={currentTerm.image} alt="" />
                        {/if}

                        {#if currentTerm.sentences.length > 0}
                            <div class="ll-review__card-sentences">
                                {#each currentTerm.sentences.slice(0, 2) as s}
                                    <div class="ll-review__card-sentence">
                                        <div class="ll-review__card-sentence-text">{s.text}</div>
                                        {#if s.translation}
                                            <div class="ll-review__card-sentence-trans">{s.translation}</div>
                                        {/if}
                                    </div>
                                {/each}
                            </div>
                        {/if}

                        {#if currentTerm.notes}
                            <div class="ll-review__card-notes">{currentTerm.notes}</div>
                        {/if}
                    </div>
                {/if}
            </div>

            <!-- 评分按钮 -->
            {#if isFlipped}
                <div class="ll-review__rating">
                    {#each ratingButtons as btn}
                        <button
                            class="ll-review__rating-btn"
                            style="--btn-color: {btn.color}"
                            on:click={() => handleRate(btn.rating)}
                        >
                            <span class="ll-review__rating-label">{btn.label}</span>
                            <span class="ll-review__rating-key">{btn.key}</span>
                        </button>
                    {/each}
                </div>
            {/if}
        {/if}
    </div>
</div>

<style lang="scss">
    .ll-review {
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
        }

        &__lang-select {
            font-size: 13px;
            padding: 2px 8px;
        }

        &__stats {
            display: flex;
            gap: 12px;
            margin-left: auto;
            font-size: 13px;
        }

        &__stat {
            white-space: nowrap;
        }

        &__progress {
            height: 4px;
            background: var(--b3-border-color);
            border-radius: 2px;
            overflow: hidden;
            flex-shrink: 0;
        }

        &__progress-bar {
            height: 100%;
            background: var(--b3-theme-primary);
            border-radius: 2px;
            transition: width 0.3s ease;
        }

        &__progress-text {
            font-size: 12px;
            color: var(--b3-theme-on-surface);
            opacity: 0.6;
            text-align: center;
            flex-shrink: 0;
        }

        &__body {
            flex: 1;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 24px;
        }

        &__message {
            font-size: 14px;
            color: var(--b3-theme-on-surface);
            opacity: 0.4;
        }

        &__finished {
            text-align: center;

            &-icon { font-size: 48px; margin-bottom: 16px; }
            &-text { font-size: 18px; font-weight: 600; color: var(--b3-theme-on-background); }
            &-stats { font-size: 13px; color: var(--b3-theme-on-surface); opacity: 0.6; margin-top: 8px; }
        }

        &__card {
            width: 100%;
            max-width: 500px;
            min-height: 250px;
            border: 1px solid var(--b3-border-color);
            border-radius: 12px;
            background: var(--b3-theme-surface);
            padding: 32px 24px;
            cursor: pointer;
            transition: box-shadow 0.2s;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 16px;

            &:hover { box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08); }

            &--flipped { cursor: default; }
        }

        &__card-front {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 8px;
        }

        &__card-text {
            font-size: 28px;
            font-weight: 700;
            color: var(--b3-theme-on-background);
            text-align: center;
            word-break: break-word;
        }

        &__card-romanization {
            font-size: 16px;
            color: var(--b3-theme-on-surface);
            opacity: 0.6;
        }

        &__card-hint {
            font-size: 12px;
            color: var(--b3-theme-on-surface);
            opacity: 0.3;
            margin-top: 16px;
        }

        &__tts-btn {
            background: none;
            border: 1px solid var(--b3-border-color);
            border-radius: 6px;
            padding: 4px 10px;
            cursor: pointer;
            font-size: 16px;
            transition: all 0.15s;

            &:hover { background: var(--b3-theme-surface); border-color: var(--b3-theme-primary); }
        }

        &__card-back {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 12px;
            width: 100%;
            border-top: 1px solid var(--b3-border-color);
            padding-top: 16px;
        }

        &__card-translation {
            font-size: 20px;
            color: var(--b3-theme-on-background);
            text-align: center;

            &--empty { opacity: 0.3; font-style: italic; }
        }

        &__card-image {
            max-width: 200px;
            max-height: 120px;
            border-radius: 6px;
            object-fit: contain;
        }

        &__card-sentences {
            width: 100%;
            display: flex;
            flex-direction: column;
            gap: 8px;
        }

        &__card-sentence {
            padding: 8px 12px;
            background: var(--b3-theme-background);
            border-radius: 6px;
            font-size: 13px;

            &-text { color: var(--b3-theme-on-background); }
            &-trans { color: var(--b3-theme-on-surface); opacity: 0.6; font-size: 12px; margin-top: 4px; }
        }

        &__card-notes {
            font-size: 12px;
            color: var(--b3-theme-on-surface);
            opacity: 0.6;
            font-style: italic;
            text-align: center;
        }

        &__rating {
            display: flex;
            gap: 12px;
        }

        &__rating-btn {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 4px;
            padding: 12px 20px;
            border: 2px solid var(--btn-color);
            border-radius: 8px;
            background: var(--b3-theme-surface);
            cursor: pointer;
            transition: all 0.15s;
            min-width: 70px;

            &:hover {
                background: var(--btn-color);
                color: #fff;

                .ll-review__rating-key { opacity: 0.8; }
            }
        }

        &__rating-label {
            font-size: 14px;
            font-weight: 600;
        }

        &__rating-key {
            font-size: 11px;
            opacity: 0.5;
        }
    }
</style>
