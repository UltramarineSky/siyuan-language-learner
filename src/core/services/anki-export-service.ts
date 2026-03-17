/**
 * AnkiExportService — Anki 导出服务
 *
 * 通过 AnkiConnect（本地 HTTP API）将词条导出到 Anki。
 * 支持自定义字段映射和完形填空生成。
 */

import type { Term } from "@/core/models/term";

/** AnkiConnect 配置 */
export interface AnkiConfig {
    /** AnkiConnect URL（默认 http://localhost:8765） */
    url: string;
    /** 目标牌组名称 */
    deckName: string;
    /** 卡片模板名称 */
    modelName: string;
    /** 字段映射：Anki字段名 → 词条字段名 */
    fieldMapping: Record<string, string>;
    /** 标签 */
    tags: string[];
}

/** 默认配置 */
const DEFAULT_CONFIG: AnkiConfig = {
    url: "http://localhost:8765",
    deckName: "Language Learner",
    modelName: "Basic",
    fieldMapping: {
        "Front": "text",
        "Back": "translation",
    },
    tags: ["language-learner"],
};

/** 导出结果 */
export interface AnkiExportResult {
    /** 成功导出数量 */
    success: number;
    /** 失败数量 */
    failed: number;
    /** 已存在（跳过） */
    duplicates: number;
    /** 错误详情 */
    errors: string[];
}

export class AnkiExportService {
    private config: AnkiConfig = { ...DEFAULT_CONFIG };

    /** 更新配置 */
    setConfig(config: Partial<AnkiConfig>): void {
        Object.assign(this.config, config);
    }

    /** 获取当前配置 */
    getConfig(): AnkiConfig {
        return { ...this.config };
    }

    /** 测试 AnkiConnect 连接 */
    async testConnection(): Promise<boolean> {
        try {
            const result = await this.invoke("version");
            return typeof result === "number" && result >= 6;
        } catch {
            return false;
        }
    }

    /** 获取可用牌组列表 */
    async getDecks(): Promise<string[]> {
        return this.invoke("deckNames");
    }

    /** 获取可用模板列表 */
    async getModels(): Promise<string[]> {
        return this.invoke("modelNames");
    }

    /** 获取模板字段列表 */
    async getModelFields(modelName: string): Promise<string[]> {
        return this.invoke("modelFieldNames", { modelName });
    }

    /** 导出单个词条 */
    async exportTerm(term: Term): Promise<boolean> {
        const fields = this.buildFields(term);
        try {
            await this.invoke("addNote", {
                note: {
                    deckName: this.config.deckName,
                    modelName: this.config.modelName,
                    fields,
                    tags: [...this.config.tags, ...term.tags],
                    options: {
                        allowDuplicate: false,
                        duplicateScope: "deck",
                    },
                },
            });
            return true;
        } catch {
            return false;
        }
    }

    /** 批量导出词条 */
    async exportTerms(terms: Term[]): Promise<AnkiExportResult> {
        const result: AnkiExportResult = { success: 0, failed: 0, duplicates: 0, errors: [] };

        const notes = terms.map(term => ({
            deckName: this.config.deckName,
            modelName: this.config.modelName,
            fields: this.buildFields(term),
            tags: [...this.config.tags, ...term.tags],
            options: {
                allowDuplicate: false,
                duplicateScope: "deck",
            },
        }));

        try {
            /* 先检查哪些已存在 */
            const canAdd = await this.invoke("canAddNotes", { notes });

            for (let i = 0; i < notes.length; i++) {
                if (!canAdd[i]) {
                    result.duplicates++;
                    continue;
                }
                try {
                    await this.invoke("addNote", { note: notes[i] });
                    result.success++;
                } catch (err: any) {
                    result.failed++;
                    result.errors.push(`${terms[i].text}: ${err.message || err}`);
                }
            }
        } catch (err: any) {
            /* 如果 canAddNotes 失败，逐个尝试 */
            for (const term of terms) {
                const ok = await this.exportTerm(term);
                if (ok) result.success++;
                else result.failed++;
            }
        }

        return result;
    }

    /**
     * 生成完形填空文本
     * 将句子中的目标词替换为 {{c1::word}} 格式
     */
    generateCloze(sentence: string, targetWord: string): string {
        const escaped = targetWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const regex = new RegExp(`\\b${escaped}\\b`, "gi");
        return sentence.replace(regex, `{{c1::${targetWord}}}`);
    }

    // ======================== 内部方法 ========================

    /** 根据字段映射构建 Anki 字段 */
    private buildFields(term: Term): Record<string, string> {
        const fields: Record<string, string> = {};
        const termData: Record<string, string> = {
            text: term.text,
            translation: term.translation,
            romanization: term.romanization,
            notes: term.notes,
            tags: term.tags.join(", "),
            aliases: term.aliases.join(", "),
            image: term.image ? `<img src="${term.image}">` : "",
            sentences: term.sentences.map(s =>
                s.translation ? `${s.text}\n${s.translation}` : s.text
            ).join("\n\n"),
            cloze: term.sentences.length > 0
                ? this.generateCloze(term.sentences[0].text, term.text)
                : term.text,
        };

        for (const [ankiField, termField] of Object.entries(this.config.fieldMapping)) {
            fields[ankiField] = termData[termField] || "";
        }

        return fields;
    }

    /** 调用 AnkiConnect API */
    private async invoke(action: string, params?: any): Promise<any> {
        const response = await fetch(this.config.url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action, version: 6, params }),
        });

        const result = await response.json();
        if (result.error) {
            throw new Error(result.error);
        }
        return result.result;
    }
}

/** 全局单例 */
export const ankiExportService = new AnkiExportService();
