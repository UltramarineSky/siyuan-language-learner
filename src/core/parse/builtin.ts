/**
 * 解析器自动注册
 * 模块导入时将内置解析器注册到全局注册表
 */

import { parserRegistry } from "@/core/parse/registry";
import { SpaceDelimitedParser } from "@/core/parse/space-delimited-parser";
import { ClassicalChineseParser } from "@/core/parse/character-parser";
import { JapaneseParser } from "@/core/parse/japanese-parser";
import { ChineseParser } from "@/core/parse/chinese-parser";

/** 注册所有内置解析器 */
export function registerBuiltinParsers(): void {
    const spaceDelimited = new SpaceDelimitedParser();
    parserRegistry.register(spaceDelimited);
    parserRegistry.registerAlias("spacedel", spaceDelimited);

    const classicalChinese = new ClassicalChineseParser();
    parserRegistry.register(classicalChinese);
    parserRegistry.registerAlias("classicalchinese", classicalChinese);

    const japanese = new JapaneseParser();
    parserRegistry.register(japanese);
    parserRegistry.registerAlias("japanese", japanese);

    const chinese = new ChineseParser();
    parserRegistry.register(chinese);
    parserRegistry.registerAlias("chinese", chinese);
}

/**
 * 解析器类型映射表
 * Language.parserType → 解析器名称
 */
export const PARSER_TYPE_MAP: Record<string, string> = {
    "spacedel": "Space Delimited",
    "japanese": "Japanese",
    "chinese": "Chinese",
    "classicalchinese": "Classical Chinese",
};

/** 根据 parserType 获取解析器名称 */
export function getParserNameByType(parserType: string): string {
    return PARSER_TYPE_MAP[parserType] || parserType;
}
