<script lang="ts">
    /**
     * LanguageSettings — 语言管理设置面板
     * 查看/编辑/添加/删除语言配置，集成到 SettingsPanel 的"语言"标签。
     */
    import { onMount } from "svelte";
    import type { Language } from "@/core/models/language";
    import { PRESET_LANGUAGES } from "@/core/models/language";
    import { languageRepository } from "@/adapters/repositories/language-repository";
    import { PARSER_TYPE_MAP } from "@/core/parse/builtin";
    import { parserRegistry } from "@/core/parse/registry";

    let languages: Language[] = [];
    let isLoading = true;

    /** 编辑状态 */
    let editingLang: Language | null = null;
    let isCreating = false;

    /** 可用解析器类型列表 */
    const parserTypes = Object.entries(PARSER_TYPE_MAP).map(([key, name]) => ({
        value: key,
        label: name,
        available: parserRegistry.has(name),
    }));

    onMount(async () => {
        await loadLanguages();
    });

    async function loadLanguages() {
        isLoading = true;
        languages = await languageRepository.getAll();
        isLoading = false;
    }

    /** 创建空语言模板 */
    function handleCreate() {
        editingLang = {
            name: "",
            parserType: "spacedel",
            wordCharacters: "",
            splitSentences: ".!?",
            exceptionsSplitSentences: "",
            characterSubstitutions: "",
            rightToLeft: false,
            showRomanization: false,
            showFurigana: false,
        };
        isCreating = true;
    }

    /** 编辑已有语言 */
    function handleEdit(lang: Language) {
        editingLang = { ...lang };
        isCreating = false;
    }

    /** 保存语言 */
    async function handleSave() {
        if (!editingLang || !editingLang.name.trim()) return;
        await languageRepository.save(editingLang);
        editingLang = null;
        isCreating = false;
        await loadLanguages();
    }

    /** 取消编辑 */
    function handleCancel() {
        editingLang = null;
        isCreating = false;
    }

    /** 删除语言 */
    async function handleDelete(lang: Language) {
        if (!lang.id) return;
        const confirmed = confirm(`确定要删除语言「${lang.name}」吗？关联的词条和书籍不会被删除。`);
        if (!confirmed) return;
        await languageRepository.delete(lang.id);
        await loadLanguages();
    }

    /** 重置为预置语言 */
    async function handleResetPresets() {
        const confirmed = confirm("确定要重置为预置语言列表吗？已有的自定义修改将被覆盖。");
        if (!confirmed) return;
        for (const preset of PRESET_LANGUAGES) {
            const existing = languages.find(l => l.name === preset.name);
            if (existing) {
                await languageRepository.save({ ...preset, id: existing.id });
            } else {
                await languageRepository.save(preset);
            }
        }
        await loadLanguages();
    }

    /** 获取解析器显示名称 */
    function parserLabel(type: string): string {
        return PARSER_TYPE_MAP[type] || type;
    }
</script>

<div class="ll-lang-settings">
    <div class="ll-lang-settings__header">
        <h3>语言管理</h3>
        <div class="ll-lang-settings__actions">
            <button class="b3-button b3-button--outline" on:click={handleCreate} style="font-size:12px;">
                添加语言
            </button>
            <button class="b3-button b3-button--cancel" on:click={handleResetPresets} style="font-size:12px;">
                重置预置
            </button>
        </div>
    </div>

    {#if isLoading}
        <div class="ll-lang-settings__empty">加载中...</div>
    {:else if editingLang}
        <!-- 编辑表单 -->
        <div class="ll-lang-settings__form">
            <div class="ll-lang-settings__form-title">
                {isCreating ? "添加语言" : `编辑 - ${editingLang.name}`}
            </div>

            <label class="ll-lang-settings__field">
                <span class="ll-lang-settings__label">名称</span>
                <input class="b3-text-field" type="text" bind:value={editingLang.name} placeholder="如：English" />
            </label>

            <label class="ll-lang-settings__field">
                <span class="ll-lang-settings__label">解析器</span>
                <select class="b3-select" bind:value={editingLang.parserType}>
                    {#each parserTypes as pt}
                        <option value={pt.value}>
                            {pt.label}{pt.available ? "" : "（不可用）"}
                        </option>
                    {/each}
                </select>
            </label>

            <label class="ll-lang-settings__field">
                <span class="ll-lang-settings__label">词字符正则</span>
                <input class="b3-text-field" type="text" bind:value={editingLang.wordCharacters}
                    placeholder="留空使用解析器默认值" />
                <span class="ll-lang-settings__hint">字符类内容（不含方括号），如 \p&#123;L&#125;\p&#123;M&#125;</span>
            </label>

            <label class="ll-lang-settings__field">
                <span class="ll-lang-settings__label">句子分隔符</span>
                <input class="b3-text-field" type="text" bind:value={editingLang.splitSentences}
                    placeholder=".!?" />
            </label>

            <label class="ll-lang-settings__field">
                <span class="ll-lang-settings__label">分句例外</span>
                <input class="b3-text-field" type="text" bind:value={editingLang.exceptionsSplitSentences}
                    placeholder="Mr.|Mrs.|Dr." />
                <span class="ll-lang-settings__hint">以 | 分隔</span>
            </label>

            <label class="ll-lang-settings__field">
                <span class="ll-lang-settings__label">字符替换</span>
                <input class="b3-text-field" type="text" bind:value={editingLang.characterSubstitutions}
                    placeholder="´='|`='" />
                <span class="ll-lang-settings__hint">格式：from=to|from=to</span>
            </label>

            <div class="ll-lang-settings__toggles">
                <label class="ll-lang-settings__toggle">
                    <input type="checkbox" bind:checked={editingLang.rightToLeft} />
                    <span>从右到左书写</span>
                </label>
                <label class="ll-lang-settings__toggle">
                    <input type="checkbox" bind:checked={editingLang.showRomanization} />
                    <span>显示注音/罗马字</span>
                </label>
                <label class="ll-lang-settings__toggle">
                    <input type="checkbox" bind:checked={editingLang.showFurigana} />
                    <span>显示振假名</span>
                </label>
            </div>

            <div class="ll-lang-settings__form-actions">
                <button class="b3-button b3-button--text" on:click={handleSave}>
                    保存
                </button>
                <button class="b3-button b3-button--cancel" on:click={handleCancel}>
                    取消
                </button>
            </div>
        </div>
    {:else}
        <!-- 语言列表 -->
        <div class="ll-lang-settings__list">
            {#each languages as lang}
                <div class="ll-lang-settings__item">
                    <div class="ll-lang-settings__item-info">
                        <span class="ll-lang-settings__item-name">{lang.name}</span>
                        <span class="ll-lang-settings__item-parser">{parserLabel(lang.parserType)}</span>
                        {#if lang.showFurigana}
                            <span class="ll-lang-settings__item-tag">振假名</span>
                        {/if}
                        {#if lang.showRomanization}
                            <span class="ll-lang-settings__item-tag">注音</span>
                        {/if}
                        {#if lang.rightToLeft}
                            <span class="ll-lang-settings__item-tag">RTL</span>
                        {/if}
                    </div>
                    <div class="ll-lang-settings__item-actions">
                        <button class="b3-button b3-button--outline" on:click={() => handleEdit(lang)} style="font-size:11px; padding: 1px 8px;">
                            编辑
                        </button>
                        <button class="b3-button b3-button--cancel" on:click={() => handleDelete(lang)} style="font-size:11px; padding: 1px 8px;">
                            删除
                        </button>
                    </div>
                </div>
            {/each}
            {#if languages.length === 0}
                <div class="ll-lang-settings__empty">暂无语言配置</div>
            {/if}
        </div>
    {/if}
</div>

<style lang="scss">
    .ll-lang-settings {
        &__header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 16px;

            h3 { margin: 0; font-size: 16px; }
        }

        &__actions {
            display: flex;
            gap: 8px;
        }

        &__list {
            display: flex;
            flex-direction: column;
            gap: 4px;
        }

        &__item {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 10px 12px;
            border: 1px solid var(--b3-border-color);
            border-radius: 6px;
            background: var(--b3-theme-surface);
        }

        &__item-info {
            display: flex;
            align-items: center;
            gap: 8px;
        }

        &__item-name {
            font-weight: 600;
            font-size: 14px;
        }

        &__item-parser {
            font-size: 12px;
            color: var(--b3-theme-on-surface);
            opacity: 0.6;
        }

        &__item-tag {
            font-size: 10px;
            padding: 1px 5px;
            border-radius: 3px;
            background: var(--b3-theme-primary-lightest, rgba(52, 152, 219, 0.1));
            color: var(--b3-theme-primary);
        }

        &__item-actions {
            display: flex;
            gap: 6px;
        }

        &__form {
            border: 1px solid var(--b3-border-color);
            border-radius: 8px;
            padding: 16px;
            display: flex;
            flex-direction: column;
            gap: 12px;
        }

        &__form-title {
            font-size: 15px;
            font-weight: 600;
            margin-bottom: 4px;
        }

        &__field {
            display: flex;
            flex-direction: column;
            gap: 4px;
        }

        &__label {
            font-size: 13px;
            font-weight: 500;
            color: var(--b3-theme-on-background);
        }

        &__hint {
            font-size: 11px;
            color: var(--b3-theme-on-surface);
            opacity: 0.5;
        }

        &__toggles {
            display: flex;
            flex-wrap: wrap;
            gap: 16px;
        }

        &__toggle {
            display: flex;
            align-items: center;
            gap: 6px;
            font-size: 13px;
            cursor: pointer;
        }

        &__form-actions {
            display: flex;
            gap: 8px;
            justify-content: flex-end;
            padding-top: 8px;
            border-top: 1px solid var(--b3-border-color);
        }

        &__empty {
            text-align: center;
            padding: 40px 0;
            color: var(--b3-theme-on-surface);
            opacity: 0.4;
            font-size: 14px;
        }
    }
</style>
