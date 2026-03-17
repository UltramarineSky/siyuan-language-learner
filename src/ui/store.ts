/**
 * 全局响应式状态
 */
import { writable } from "svelte/store";
import type { TextItem } from "@/core/models/text-item";
import type { Language } from "@/core/models/language";

/** 当前选中的语言 ID */
export const currentLanguageId = writable<number | null>(null);

/** 当前语言对象 */
export const currentLanguage = writable<Language | null>(null);

/** 当前阅读的文本内容 */
export const readingText = writable<string>("");

/** 当前渲染的 TextItem 列表（扁平） */
export const textItems = writable<TextItem[]>([]);

/** 当前渲染的段落结构 */
export const paragraphs = writable<TextItem[][][]>([]);

/** 当前选中的词条 ID */
export const selectedTermId = writable<number | null>(null);

/** 当前选中的 TextItem */
export const selectedTextItem = writable<TextItem | null>(null);

/** 当前主题 */
export const currentTheme = writable<"light" | "dark">("light");

/** 插件是否就绪 */
export const pluginReady = writable<boolean>(false);

/** 是否处于阅读模式（false = 输入模式） */
export const isReadingMode = writable<boolean>(false);
