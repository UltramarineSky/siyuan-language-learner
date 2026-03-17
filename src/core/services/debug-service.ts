/**
 * DebugService — 调试日志服务
 *
 * 功能：
 * - 分级日志收集（debug/info/warn/error）
 * - 内存缓冲区（最多保留 1000 条）
 * - Electron 环境下写入文件
 * - 性能监控
 * - 错误追踪
 * - 日志导出
 */

/** 日志级别 */
export enum LogLevel {
    DEBUG = 0,
    INFO = 1,
    WARN = 2,
    ERROR = 3,
}

/** 日志条目 */
export interface LogEntry {
    timestamp: number;
    level: LogLevel;
    category: string;
    message: string;
    data?: any;
    stack?: string;
}

/** 性能指标 */
export interface PerformanceMetric {
    name: string;
    startTime: number;
    endTime?: number;
    duration?: number;
    metadata?: Record<string, any>;
}

/** 调试配置 */
export interface DebugConfig {
    enabled: boolean;
    logLevel: LogLevel;
    maxBufferSize: number;
    enableFileLogging: boolean;
    enablePerformanceTracking: boolean;
}

export class DebugService {
    private config: DebugConfig = {
        enabled: false,
        logLevel: LogLevel.INFO,
        maxBufferSize: 1000,
        enableFileLogging: false,
        enablePerformanceTracking: false,
    };

    private logBuffer: LogEntry[] = [];
    private performanceMetrics: Map<string, PerformanceMetric> = new Map();
    private isElectron: boolean = false;

    constructor() {
        // 检测 Electron 环境
        this.isElectron = typeof window !== "undefined" &&
                         typeof (window as any).require === "function";
    }

    /** 初始化配置 */
    init(config: Partial<DebugConfig>): void {
        this.config = { ...this.config, ...config };

        if (this.config.enabled) {
            this.log(LogLevel.INFO, "DebugService", "调试模式已启用", {
                config: this.config,
                isElectron: this.isElectron,
            });
        }
    }

    /** 更新配置 */
    updateConfig(config: Partial<DebugConfig>): void {
        const wasEnabled = this.config.enabled;
        this.config = { ...this.config, ...config };

        if (!wasEnabled && this.config.enabled) {
            this.log(LogLevel.INFO, "DebugService", "调试模式已启用");
        } else if (wasEnabled && !this.config.enabled) {
            this.log(LogLevel.INFO, "DebugService", "调试模式已禁用");
        }
    }

    /** 记录日志 */
    log(level: LogLevel, category: string, message: string, data?: any): void {
        if (!this.config.enabled) return;
        if (level < this.config.logLevel) return;

        const entry: LogEntry = {
            timestamp: Date.now(),
            level,
            category,
            message,
            data,
        };

        // 如果是错误，捕获堆栈
        if (level === LogLevel.ERROR && data instanceof Error) {
            entry.stack = data.stack;
        }

        // 添加到缓冲区
        this.logBuffer.push(entry);

        // 限制缓冲区大小
        if (this.logBuffer.length > this.config.maxBufferSize) {
            this.logBuffer.shift();
        }

        // 输出到控制台
        this.logToConsole(entry);

        // 写入文件（Electron 环境）
        if (this.config.enableFileLogging && this.isElectron) {
            this.logToFile(entry);
        }
    }

    /** 便捷方法 */
    debug(category: string, message: string, data?: any): void {
        this.log(LogLevel.DEBUG, category, message, data);
    }

    info(category: string, message: string, data?: any): void {
        this.log(LogLevel.INFO, category, message, data);
    }

    warn(category: string, message: string, data?: any): void {
        this.log(LogLevel.WARN, category, message, data);
    }

    error(category: string, message: string, error?: any): void {
        this.log(LogLevel.ERROR, category, message, error);
    }

    /** 性能追踪开始 */
    startPerformance(name: string, metadata?: Record<string, any>): void {
        if (!this.config.enabled || !this.config.enablePerformanceTracking) return;

        this.performanceMetrics.set(name, {
            name,
            startTime: performance.now(),
            metadata,
        });
    }

    /** 性能追踪结束 */
    endPerformance(name: string): number | null {
        if (!this.config.enabled || !this.config.enablePerformanceTracking) return null;

        const metric = this.performanceMetrics.get(name);
        if (!metric) {
            this.warn("DebugService", `性能指标 "${name}" 未找到`);
            return null;
        }

        metric.endTime = performance.now();
        metric.duration = metric.endTime - metric.startTime;

        this.debug("Performance", `${name} 耗时 ${metric.duration.toFixed(2)}ms`, metric.metadata);

        this.performanceMetrics.delete(name);
        return metric.duration;
    }

    /** 获取所有日志 */
    getLogs(filter?: { level?: LogLevel; category?: string; limit?: number }): LogEntry[] {
        let logs = [...this.logBuffer];

        if (filter?.level !== undefined) {
            logs = logs.filter(log => log.level >= filter.level!);
        }

        if (filter?.category) {
            logs = logs.filter(log => log.category === filter.category);
        }

        if (filter?.limit) {
            logs = logs.slice(-filter.limit);
        }

        return logs;
    }

    /** 清空日志 */
    clearLogs(): void {
        this.logBuffer = [];
        this.info("DebugService", "日志已清空");
    }

    /** 导出日志为 JSON */
    exportLogsAsJSON(): string {
        return JSON.stringify({
            exportTime: new Date().toISOString(),
            config: this.config,
            logs: this.logBuffer,
        }, null, 2);
    }

    /** 导出日志为文本 */
    exportLogsAsText(): string {
        const lines: string[] = [];
        lines.push(`=== 调试日志导出 ===`);
        lines.push(`导出时间: ${new Date().toISOString()}`);
        lines.push(`日志数量: ${this.logBuffer.length}`);
        lines.push(`配置: ${JSON.stringify(this.config)}`);
        lines.push(`\n`);

        for (const entry of this.logBuffer) {
            const time = new Date(entry.timestamp).toISOString();
            const level = LogLevel[entry.level];
            lines.push(`[${time}] [${level}] [${entry.category}] ${entry.message}`);

            if (entry.data) {
                lines.push(`  数据: ${JSON.stringify(entry.data)}`);
            }

            if (entry.stack) {
                lines.push(`  堆栈: ${entry.stack}`);
            }

            lines.push(``);
        }

        return lines.join("\n");
    }

    /** 获取统计信息 */
    getStats(): {
        totalLogs: number;
        byLevel: Record<string, number>;
        byCategory: Record<string, number>;
        oldestLog?: Date;
        newestLog?: Date;
    } {
        const byLevel: Record<string, number> = {};
        const byCategory: Record<string, number> = {};

        for (const entry of this.logBuffer) {
            const levelName = LogLevel[entry.level];
            byLevel[levelName] = (byLevel[levelName] || 0) + 1;
            byCategory[entry.category] = (byCategory[entry.category] || 0) + 1;
        }

        return {
            totalLogs: this.logBuffer.length,
            byLevel,
            byCategory,
            oldestLog: this.logBuffer.length > 0 ? new Date(this.logBuffer[0].timestamp) : undefined,
            newestLog: this.logBuffer.length > 0 ? new Date(this.logBuffer[this.logBuffer.length - 1].timestamp) : undefined,
        };
    }

    /** 输出到控制台 */
    private logToConsole(entry: LogEntry): void {
        const time = new Date(entry.timestamp).toLocaleTimeString();
        const prefix = `[${time}] [${entry.category}]`;

        switch (entry.level) {
            case LogLevel.DEBUG:
                console.debug(prefix, entry.message, entry.data || "");
                break;
            case LogLevel.INFO:
                console.info(prefix, entry.message, entry.data || "");
                break;
            case LogLevel.WARN:
                console.warn(prefix, entry.message, entry.data || "");
                break;
            case LogLevel.ERROR:
                console.error(prefix, entry.message, entry.data || "");
                if (entry.stack) {
                    console.error(entry.stack);
                }
                break;
        }
    }

    /** 写入文件（Electron 环境） */
    private logToFile(entry: LogEntry): void {
        if (!this.isElectron) return;

        try {
            const fs = (window as any).require("fs");
            const path = (window as any).require("path");
            const os = (window as any).require("os");

            // 日志文件路径：用户数据目录/siyuan-language-learner-debug.log
            const logDir = path.join(os.homedir(), ".siyuan-language-learner");
            const logFile = path.join(logDir, "debug.log");

            // 确保目录存在
            if (!fs.existsSync(logDir)) {
                fs.mkdirSync(logDir, { recursive: true });
            }

            // 格式化日志行
            const time = new Date(entry.timestamp).toISOString();
            const level = LogLevel[entry.level];
            let line = `[${time}] [${level}] [${entry.category}] ${entry.message}`;

            if (entry.data) {
                line += ` | 数据: ${JSON.stringify(entry.data)}`;
            }

            if (entry.stack) {
                line += ` | 堆栈: ${entry.stack}`;
            }

            line += "\n";

            // 追加写入
            fs.appendFileSync(logFile, line, "utf8");
        } catch (err) {
            console.error("[DebugService] 写入日志文件失败:", err);
        }
    }
}

/** 全局单例 */
export const debugService = new DebugService();
