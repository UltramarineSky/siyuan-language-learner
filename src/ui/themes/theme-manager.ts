/**
 * 主题管理器
 * 通过 CSS 变量切换亮色/暗色主题
 */

export type ThemeName = "light" | "dark";

const THEME_ATTR = "data-ll-theme";

/** 切换主题 */
export function setTheme(theme: ThemeName): void {
    document.body.setAttribute(THEME_ATTR, theme);
}

/** 获取当前主题 */
export function getTheme(): ThemeName {
    return (document.body.getAttribute(THEME_ATTR) as ThemeName) || "light";
}

/** 切换到另一主题 */
export function toggleTheme(): ThemeName {
    const current = getTheme();
    const next: ThemeName = current === "light" ? "dark" : "light";
    setTheme(next);
    return next;
}

/** 根据思源当前模式自动设定主题 */
export function syncWithSiyuanTheme(): void {
    const mode = document.body.getAttribute("data-theme-mode");
    setTheme(mode === "dark" ? "dark" : "light");
}
