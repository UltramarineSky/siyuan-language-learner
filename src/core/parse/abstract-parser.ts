/**
 * AbstractParser — 解析器抽象基类
 *
 * 参考 Lute lute/parse/base.py 的 AbstractParser 设计：
 * - name(): 解析器名称
 * - getParsedTokens(): 核心解析方法
 * - getLowercase(): 小写转换（土耳其语等需特殊处理）
 * - getReading(): 获取读音（日语振假名）
 * - isSupported(): 运行环境检查
 */

import type { ParsedToken } from "@/core/models/parsed-token";
import type { Language } from "@/core/models/language";

export abstract class AbstractParser {
    /** 解析器名称，用于注册和 UI 显示 */
    abstract name(): string;

    /**
     * 将文本解析为 ParsedToken 数组
     * 调用前必须先 resetCounters()
     */
    abstract getParsedTokens(text: string, language: Language): ParsedToken[];

    /** 检查解析器运行环境是否就绪（如 WASM 是否加载） */
    isSupported(): boolean {
        return true;
    }

    /** 获取词的读音/注音（日语返回振假名，其他语言返回 null） */
    getReading(_text: string): string | null {
        return null;
    }

    /** 获取小写形式（用于查询匹配） */
    getLowercase(text: string): string {
        return text.toLowerCase();
    }

    /** 是否需要外部数据目录（如词典文件） */
    usesDataDirectory(): boolean {
        return false;
    }
}
