/**
 * ParserRegistry — 解析器注册中心
 *
 * 参考 Lute lute/parse/registry.py 设计：
 * - 通过 register() 注册解析器实例
 * - 通过 get() 按名称获取解析器
 * - 模块加载时自动注册内置解析器
 */

import { AbstractParser } from "@/core/parse/abstract-parser";

class ParserRegistry {
    private parsers = new Map<string, AbstractParser>();

    /** 注册解析器（使用解析器自带名称） */
    register(parser: AbstractParser): void {
        this.registerAlias(parser.name(), parser);
    }

    /** 注册解析器别名（使用自定义名称） */
    registerAlias(name: string, parser: AbstractParser): void {
        if (this.parsers.has(name)) {
            console.warn(`解析器 "${name}" 已存在，将被覆盖`);
        }
        this.parsers.set(name, parser);
    }

    /** 按名称获取解析器 */
    get(name: string): AbstractParser | undefined {
        return this.parsers.get(name);
    }

    /** 获取所有已注册的解析器名称 */
    listNames(): string[] {
        return Array.from(this.parsers.keys());
    }

    /** 获取所有可用的解析器（isSupported 为 true） */
    listAvailable(): AbstractParser[] {
        return Array.from(this.parsers.values()).filter(p => p.isSupported());
    }

    /** 检查某解析器是否已注册 */
    has(name: string): boolean {
        return this.parsers.has(name);
    }
}

/** 全局单例 */
export const parserRegistry = new ParserRegistry();
