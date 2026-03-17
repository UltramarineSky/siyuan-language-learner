/**
 * BionicService — 仿生阅读渲染服务
 *
 * 基于 LingKuma 的思路，在文本中按比例加粗词首，
 * 提升视觉聚焦能力。
 */

export interface BionicConfig {
    enabled: boolean;
    /** 词首加粗比例（0.1 - 0.9） */
    boldRatio: number;
    /** 字体（空或 auto 表示不覆盖） */
    fontFamily: string;
    /** 字号（<=0 表示不覆盖） */
    fontSize: number;
}

export const DEFAULT_BIONIC_CONFIG: BionicConfig = {
    enabled: false,
    boldRatio: 0.4,
    fontFamily: "auto",
    fontSize: 16,
};

const MIN_RATIO = 0.1;
const MAX_RATIO = 0.9;
const MIN_WORD_LENGTH = 2;

export class BionicService {
    private config: BionicConfig = { ...DEFAULT_BIONIC_CONFIG };

    setConfig(partial: Partial<BionicConfig>): void {
        this.config = {
            ...this.config,
            ...partial,
        };
        this.config.boldRatio = clamp(this.config.boldRatio, MIN_RATIO, MAX_RATIO);
    }

    getConfig(): BionicConfig {
        return { ...this.config };
    }

    renderText(text: string): string {
        if (!this.config.enabled) return escapeHtml(text);

        const safeText = escapeHtml(text);
        return safeText.replace(/(\S+)/g, (word) => this.renderWord(word));
    }

    getStyle(): string {
        if (!this.config.enabled) return "";

        const fontFamily = normalizeFontFamily(this.config.fontFamily);
        const fontSize = normalizeFontSize(this.config.fontSize);

        const parts: string[] = [];
        if (fontFamily) {
            parts.push(`font-family: ${fontFamily} !important;`);
        }
        if (fontSize) {
            parts.push(`font-size: ${fontSize}px !important;`);
        }
        return parts.join(" ");
    }

    private renderWord(word: string): string {
        if (word.length < MIN_WORD_LENGTH) return word;

        const boldCount = Math.max(1, Math.ceil(word.length * this.config.boldRatio));
        const head = word.slice(0, boldCount);
        const tail = word.slice(boldCount);
        return `<span class="ll-bionic"><span class="ll-bionic__head">${head}</span>${tail}</span>`;
    }
}

function clamp(value: number, min: number, max: number): number {
    if (Number.isNaN(value)) return min;
    return Math.max(min, Math.min(max, value));
}

function normalizeFontFamily(fontFamily: string): string {
    const trimmed = (fontFamily || "").trim();
    if (!trimmed || trimmed === "auto") return "";
    return trimmed.includes(" ") ? `"${trimmed}"` : trimmed;
}

function normalizeFontSize(fontSize: number): number | null {
    if (!fontSize || fontSize <= 0) return null;
    return fontSize;
}

function escapeHtml(input: string): string {
    return input
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

export const bionicService = new BionicService();
