/**
 * ImportExportService — CSV 导入导出服务
 *
 * CSV 格式兼容 Lute 导出格式。
 * 支持词条批量导入（新增/更新/合并三种模式）和导出。
 */

import { type Term, TermStatus, createTerm } from "@/core/models/term";
import { termRepository } from "@/adapters/repositories/term-repository";
import { languageRepository } from "@/adapters/repositories/language-repository";

/** 导入选项 */
export interface ImportOptions {
    languageId: number;
    /** 导入模式：仅新增 / 仅更新 / 新增+更新 */
    mode: "create" | "update" | "both";
    /** 未指定状态时的默认值 */
    defaultStatus: TermStatus;
}

/** 导入结果 */
export interface ImportResult {
    /** 总行数 */
    total: number;
    /** 新增数 */
    created: number;
    /** 更新数 */
    updated: number;
    /** 跳过数 */
    skipped: number;
    /** 错误列表 */
    errors: Array<{ line: number; message: string }>;
}

/** CSV 列定义（兼容 Lute 格式） */
const CSV_HEADERS = [
    "language", "term", "translation", "parent", "status",
    "tags", "pronunciation", "link_status", "aliases",
];

export class ImportExportService {

    /**
     * 导出词条为 CSV 字符串
     * BOM 前缀确保中文 Excel 兼容
     */
    async exportToCSV(
        languageId: number,
        statusFilter?: TermStatus,
        termIds?: number[],
    ): Promise<string> {
        const language = await languageRepository.getById(languageId);
        if (!language) throw new Error("未找到语言配置");

        let terms: Term[];
        if (termIds && termIds.length > 0) {
            /* 导出选中的词条 */
            const allTerms = await termRepository.getAllByLanguage(languageId);
            terms = allTerms.filter(t => termIds.includes(t.id!));
        } else if (statusFilter !== undefined) {
            terms = await termRepository.getTermsByStatus(languageId, statusFilter);
        } else {
            terms = await termRepository.getAllByLanguage(languageId);
        }

        /* 构建 CSV */
        const rows: string[] = [];
        rows.push(CSV_HEADERS.join(","));

        for (const term of terms) {
            const row = [
                this.csvEscape(language.name),
                this.csvEscape(term.text),
                this.csvEscape(term.translation),
                "", /* parent — 暂不导出父词条 */
                this.statusToString(term.status),
                this.csvEscape(term.tags.join(", ")),
                this.csvEscape(term.romanization),
                term.linkStatus ? "Y" : "",
                this.csvEscape(term.aliases.join(", ")),
            ];
            rows.push(row.join(","));
        }

        /* BOM + CSV 内容 */
        return "\uFEFF" + rows.join("\n");
    }

    /**
     * 从 CSV 字符串导入词条
     * 使用批量预查 + 批量写入优化性能
     */
    async importFromCSV(csv: string, options: ImportOptions): Promise<ImportResult> {
        const result: ImportResult = { total: 0, created: 0, updated: 0, skipped: 0, errors: [] };

        /* 去除 BOM */
        const content = csv.replace(/^\uFEFF/, "");
        const lines = content.split(/\r?\n/).filter(l => l.trim());

        if (lines.length < 2) {
            result.errors.push({ line: 0, message: "CSV 文件为空或仅有表头" });
            return result;
        }

        /* 解析表头 */
        const headers = this.parseCSVLine(lines[0]).map(h => h.trim().toLowerCase());
        const termIdx = headers.indexOf("term");
        if (termIdx === -1) {
            result.errors.push({ line: 1, message: "缺少必需的 'term' 列" });
            return result;
        }

        const colMap = {
            term: termIdx,
            translation: headers.indexOf("translation"),
            status: headers.indexOf("status"),
            tags: headers.indexOf("tags"),
            pronunciation: headers.indexOf("pronunciation"),
            linkStatus: headers.indexOf("link_status"),
            aliases: headers.indexOf("aliases"),
        };

        /* 第一遍：解析所有行，收集 textLc 列表 */
        interface ParsedRow {
            lineIndex: number;
            termText: string;
            textLc: string;
            cols: string[];
        }
        const parsedRows: ParsedRow[] = [];
        const allTextLcList: string[] = [];

        for (let i = 1; i < lines.length; i++) {
            result.total++;
            try {
                const cols = this.parseCSVLine(lines[i]);
                const termText = cols[colMap.term]?.trim();
                if (!termText) {
                    result.skipped++;
                    continue;
                }
                const textLc = termText.toLowerCase();
                parsedRows.push({ lineIndex: i, termText, textLc, cols });
                allTextLcList.push(textLc);
            } catch (err: any) {
                result.errors.push({ line: i + 1, message: err.message || String(err) });
            }
        }

        if (parsedRows.length === 0) return result;

        /* 第二步：批量预查所有已存在词条 */
        const existingMap = await termRepository.getStoredTerms(options.languageId, allTextLcList);

        /* 第三步：构建待保存列表 */
        const termsToSave: Term[] = [];

        for (const row of parsedRows) {
            try {
                const existing = existingMap.get(row.textLc);

                if (existing && options.mode === "create") {
                    result.skipped++;
                    continue;
                }
                if (!existing && options.mode === "update") {
                    result.skipped++;
                    continue;
                }

                const term = existing || createTerm(options.languageId, row.termText);

                /* 填充字段 */
                if (colMap.translation >= 0 && row.cols[colMap.translation]?.trim()) {
                    term.translation = row.cols[colMap.translation].trim();
                }
                if (colMap.status >= 0 && row.cols[colMap.status]?.trim()) {
                    term.status = this.parseStatus(row.cols[colMap.status].trim(), options.defaultStatus);
                } else if (!existing) {
                    term.status = options.defaultStatus;
                }
                if (colMap.tags >= 0 && row.cols[colMap.tags]?.trim()) {
                    term.tags = row.cols[colMap.tags].split(",").map(t => t.trim()).filter(Boolean);
                }
                if (colMap.pronunciation >= 0 && row.cols[colMap.pronunciation]?.trim()) {
                    term.romanization = row.cols[colMap.pronunciation].trim();
                }
                if (colMap.linkStatus >= 0) {
                    term.linkStatus = row.cols[colMap.linkStatus]?.trim().toUpperCase() === "Y";
                }
                if (colMap.aliases >= 0 && row.cols[colMap.aliases]?.trim()) {
                    term.aliases = row.cols[colMap.aliases].split(",").map(a => a.trim()).filter(Boolean);
                }

                termsToSave.push(term);

                if (existing) {
                    result.updated++;
                } else {
                    result.created++;
                }
            } catch (err: any) {
                result.errors.push({ line: row.lineIndex + 1, message: err.message || String(err) });
            }
        }

        /* 第四步：批量写入 */
        if (termsToSave.length > 0) {
            await termRepository.bulkSaveTerms(termsToSave);
        }

        return result;
    }

    /** 触发浏览器下载 CSV 文件 */
    downloadCSV(csvContent: string, filename: string): void {
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
    }

    // ======================== CSV 解析辅助 ========================

    /** 解析一行 CSV（处理引号转义） */
    private parseCSVLine(line: string): string[] {
        const result: string[] = [];
        let current = "";
        let inQuotes = false;

        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (inQuotes) {
                if (ch === '"') {
                    if (i + 1 < line.length && line[i + 1] === '"') {
                        current += '"';
                        i++;
                    } else {
                        inQuotes = false;
                    }
                } else {
                    current += ch;
                }
            } else {
                if (ch === '"') {
                    inQuotes = true;
                } else if (ch === ",") {
                    result.push(current);
                    current = "";
                } else {
                    current += ch;
                }
            }
        }
        result.push(current);
        return result;
    }

    /** CSV 转义：包含逗号/引号/换行的字段用双引号包裹 */
    private csvEscape(value: string): string {
        if (!value) return "";
        if (value.includes(",") || value.includes('"') || value.includes("\n")) {
            return '"' + value.replace(/"/g, '""') + '"';
        }
        return value;
    }

    /** 状态字符串转枚举 */
    private parseStatus(value: string, defaultStatus: TermStatus): TermStatus {
        const upper = value.toUpperCase();
        if (upper === "W") return TermStatus.WELL_KNOWN;
        if (upper === "I") return TermStatus.IGNORED;
        const num = parseInt(value, 10);
        if (num >= 1 && num <= 5) return num as TermStatus;
        return defaultStatus;
    }

    /** 状态枚举转字符串 */
    private statusToString(status: TermStatus): string {
        if (status === TermStatus.WELL_KNOWN) return "W";
        if (status === TermStatus.IGNORED) return "I";
        if (status === TermStatus.UNKNOWN) return "0";
        return String(status);
    }
}

/** 全局单例 */
export const importExportService = new ImportExportService();
