<script lang="ts">
    /**
     * ReadingArea — 阅读区域组件
     * 将 TextItem 渲染为交互式 <span> 元素，支持点击选词、状态着色、hover 高亮。
     * 支持振假名（ruby）渲染：当 showFurigana=true 且 TextItem 有 reading 时，
     * 使用 HTML <ruby> 标签在词上方显示注音。
     */
    import { createEventDispatcher } from "svelte";
    import type { TextItem } from "@/core/models/text-item";
    import { computeHtmlDisplayText } from "@/core/models/text-item";
    import { TermStatus } from "@/core/models/term";
    import { bionicService } from "@/core/render/bionic-service";
    import { publishPanelContext } from "@/ui/store/panel-context";

    /** 三级嵌套结构：段落 → 句子 → TextItem */
    export let paragraphs: TextItem[][][] = [];
    /** 当前选中的 TextItem */
    export let selectedItem: TextItem | null = null;
    /** 是否显示振假名/注音 */
    export let showFurigana: boolean = false;
    /** 是否启用仿生阅读 */
    export let bionicEnabled: boolean = false;

    export let languageId: number | null = null;
    export let docId: string | null = null;
    export let blockId: string | null = null;

    const dispatch = createEventDispatcher<{
        select: { item: TextItem; index: number };
        hover: { item: TextItem | null };
    }>();

    /** 获取词条的 CSS 类 */
    function getWordClass(item: TextItem): string {
        if (!item.isWord) return "";

        let cls = "ll-word";
        cls += ` ll-word--status-${item.status}`;

        if (selectedItem && selectedItem.spanId === item.spanId) {
            cls += " ll-word--selected";
        }

        if (item.displayText !== item.text) {
            cls += " ll-word--overlapped";
        }

        return cls;
    }

    /** 获取显示文本（Bionic 模式输出 HTML） */
    function getDisplayText(item: TextItem): string {
        const text = computeHtmlDisplayText(item);
        if (!bionicEnabled || !item.isWord) return text;
        return bionicService.renderText(text);
    }

    /** 判断是否应显示振假名/注音 */
    function hasReading(item: TextItem): boolean {
        return showFurigana && !!item.reading && item.isWord;
    }

    /** 处理词条点击 */
    function handleClick(item: TextItem, event: MouseEvent) {
        if (!item.isWord) return;
        event.stopPropagation();

        publishPanelContext({
            text: item.text,
            normalizedText: item.textLc,
            source: "token-click",
            languageId,
            blockId,
            docId,
        });

        /* 查找该 item 在扁平列表中的索引 */
        let flatIndex = 0;
        for (const para of paragraphs) {
            for (const sent of para) {
                for (const ti of sent) {
                    if (ti.spanId === item.spanId) {
                        dispatch("select", { item, index: flatIndex });
                        return;
                    }
                    flatIndex++;
                }
            }
        }
    }

    /** 处理 hover */
    function handleMouseEnter(item: TextItem) {
        if (!item.isWord) return;
        dispatch("hover", { item });
    }

    function handleMouseLeave() {
        dispatch("hover", { item: null });
    }
</script>

<div class="ll-reading-area" class:ll-reading-area--furigana={showFurigana} role="article">
    {#each paragraphs as para, paraIdx}
        <div class="ll-paragraph" data-paragraph-id={paraIdx}>
            {#each para as sentence, sentIdx}
                <span class="ll-sentence" data-sentence-id={sentIdx}>
                    {#each sentence as item (item.spanId)}
                        {#if item.isWord}
                            <span
                                id={item.spanId}
                                class={getWordClass(item)}
                                data-text={item.textLc}
                                data-status={item.status}
                                data-order={item.index}
                                tabindex="-1"
                                role="button"
                                on:click={(e) => handleClick(item, e)}
                                on:mouseenter={() => handleMouseEnter(item)}
                                on:mouseleave={handleMouseLeave}
                            >{#if hasReading(item)}<ruby>{getDisplayText(item)}<rp>(</rp><rt>{item.reading}</rt><rp>)</rp></ruby>{:else}<span class="ll-bionic__word" style={bionicService.getStyle()}>{@html getDisplayText(item)}</span>{/if}</span>
                        {:else}
                            <span class="textitem">{getDisplayText(item)}</span>
                        {/if}
                    {/each}
                </span>
            {/each}
        </div>
    {/each}
</div>

<style lang="scss">
    .ll-reading-area {
        line-height: 2;
        font-size: 16px;
        user-select: none;
        outline: none;

        /* 振假名模式增加行高以容纳 ruby 注音 */
        &--furigana {
            line-height: 2.8;
        }
    }

    /* ruby 注音样式 */
    ruby {
        ruby-align: center;
    }

    rt {
        font-size: 0.55em;
        color: var(--b3-theme-on-surface);
        opacity: 0.65;
        font-weight: normal;
    }
    .ll-bionic__word {
        display: inline-block;
    }

    .ll-bionic__head {
        font-weight: 700;
    }
</style>
