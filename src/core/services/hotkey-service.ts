/**
 * HotkeyService — 快捷键管理服务
 *
 * 使用 event.code（非 event.key）确保多键盘布局兼容。
 * 支持自定义映射，按上下文（reading/global）分组注册。
 */

/** 快捷键映射 */
export interface HotkeyMapping {
    /** 动作标识符 */
    action: string;
    /** 显示名称 */
    label: string;
    /** 默认键码（event.code 格式） */
    defaultCode: string;
    /** 用户自定义键码 */
    currentCode: string;
    /** 作用域 */
    context: "reading" | "global";
}

/** 预置阅读快捷键 */
export const DEFAULT_READING_HOTKEYS: HotkeyMapping[] = [
    { action: "set-status-1", label: "设置状态 1", defaultCode: "Digit1", currentCode: "Digit1", context: "reading" },
    { action: "set-status-2", label: "设置状态 2", defaultCode: "Digit2", currentCode: "Digit2", context: "reading" },
    { action: "set-status-3", label: "设置状态 3", defaultCode: "Digit3", currentCode: "Digit3", context: "reading" },
    { action: "set-status-4", label: "设置状态 4", defaultCode: "Digit4", currentCode: "Digit4", context: "reading" },
    { action: "set-status-5", label: "设置状态 5", defaultCode: "Digit5", currentCode: "Digit5", context: "reading" },
    { action: "set-well-known", label: "设置已掌握", defaultCode: "KeyW", currentCode: "KeyW", context: "reading" },
    { action: "set-ignored", label: "设置忽略", defaultCode: "KeyI", currentCode: "KeyI", context: "reading" },
    { action: "save-term", label: "保存词条", defaultCode: "KeyS", currentCode: "KeyS", context: "reading" },
    { action: "copy-term", label: "复制词条", defaultCode: "KeyC", currentCode: "KeyC", context: "reading" },
    { action: "toggle-theme", label: "切换主题", defaultCode: "KeyT", currentCode: "KeyT", context: "reading" },
    { action: "page-next", label: "下一页", defaultCode: "ArrowRight", currentCode: "ArrowRight", context: "reading" },
    { action: "page-prev", label: "上一页", defaultCode: "ArrowLeft", currentCode: "ArrowLeft", context: "reading" },
];

/** 快捷键处理器 */
export type HotkeyHandler = (action: string, event: KeyboardEvent) => void;

export class HotkeyService {
    private mappings: HotkeyMapping[];
    private handler: HotkeyHandler | null = null;
    private boundListener: ((e: KeyboardEvent) => void) | null = null;
    private targetElement: HTMLElement | null = null;

    constructor() {
        this.mappings = DEFAULT_READING_HOTKEYS.map(m => ({ ...m }));
    }

    /** 加载用户自定义映射（从设置加载） */
    loadUserMapping(customMappings: Partial<Record<string, string>>): void {
        for (const mapping of this.mappings) {
            if (customMappings[mapping.action]) {
                mapping.currentCode = customMappings[mapping.action]!;
            }
        }
    }

    /** 注册快捷键监听 */
    register(element: HTMLElement, handler: HotkeyHandler): void {
        this.unregister();

        this.handler = handler;
        this.targetElement = element;

        this.boundListener = (event: KeyboardEvent) => {
            /* 忽略输入框中的快捷键 */
            const target = event.target as HTMLElement;
            if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) {
                return;
            }

            /* 忽略带修饰键的组合（Ctrl/Alt/Meta），但 Shift 允许 */
            if (event.ctrlKey || event.altKey || event.metaKey) {
                return;
            }

            const code = event.code;
            const matched = this.mappings.find(m => m.currentCode === code);

            if (matched && this.handler) {
                event.preventDefault();
                event.stopPropagation();
                this.handler(matched.action, event);
            }
        };

        element.addEventListener("keydown", this.boundListener);
    }

    /** 移除快捷键监听 */
    unregister(): void {
        if (this.boundListener && this.targetElement) {
            this.targetElement.removeEventListener("keydown", this.boundListener);
        }
        this.boundListener = null;
        this.targetElement = null;
        this.handler = null;
    }

    /** 获取当前映射列表（用于设置面板展示） */
    getMappings(): HotkeyMapping[] {
        return this.mappings.map(m => ({ ...m }));
    }

    /** 根据动作名获取键码显示文本 */
    getKeyDisplayText(action: string): string {
        const mapping = this.mappings.find(m => m.action === action);
        if (!mapping) return "";
        return codeToDisplayText(mapping.currentCode);
    }
}

/** 将 event.code 转换为可读的显示文本 */
function codeToDisplayText(code: string): string {
    if (code.startsWith("Digit")) return code.replace("Digit", "");
    if (code.startsWith("Key")) return code.replace("Key", "");
    const map: Record<string, string> = {
        "ArrowLeft": "←",
        "ArrowRight": "→",
        "ArrowUp": "↑",
        "ArrowDown": "↓",
        "Space": "Space",
        "Enter": "Enter",
        "Escape": "Esc",
        "Backspace": "⌫",
    };
    return map[code] || code;
}

/** 全局单例 */
export const hotkeyService = new HotkeyService();
