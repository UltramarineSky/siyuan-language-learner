/**
 * 插件 API 封装层
 * 提供对思源 Plugin 实例的统一访问接口
 */
import type { Plugin } from "siyuan";

const STORAGE_NAME = "ll-config";

export class PluginGateway {
    private plugin: Plugin;

    constructor(plugin: Plugin) {
        this.plugin = plugin;
    }

    get app() {
        return this.plugin.app;
    }

    get i18n() {
        return this.plugin.i18n;
    }

    get name() {
        return this.plugin.name;
    }

    /** 加载持久化设置 */
    async loadSettings(): Promise<Record<string, any>> {
        const data = await this.plugin.loadData(STORAGE_NAME);
        if (data) {
            this.plugin.data[STORAGE_NAME] = data;
        }
        return this.plugin.data[STORAGE_NAME] || {};
    }

    /** 保存持久化设置 */
    async saveSettings(settings: Record<string, any>): Promise<void> {
        this.plugin.data[STORAGE_NAME] = settings;
        await this.plugin.saveData(STORAGE_NAME, settings);
    }

    /** 获取当前设置值 */
    getSettings(): Record<string, any> {
        return this.plugin.data[STORAGE_NAME] || {};
    }

    /** 获取单个设置值 */
    getSetting<T>(key: string, defaultValue: T): T {
        const settings = this.getSettings();
        return (settings[key] as T) ?? defaultValue;
    }

    /** 设置单个值并保存 */
    async setSetting<T>(key: string, value: T): Promise<void> {
        const settings = this.getSettings();
        settings[key] = value;
        await this.saveSettings(settings);
    }

    /** 注册事件总线监听 */
    onEvent(event: string, handler: (...args: any[]) => void): void {
        this.plugin.eventBus.on(event, handler);
    }

    /** 取消事件总线监听 */
    offEvent(event: string, handler: (...args: any[]) => void): void {
        this.plugin.eventBus.off(event, handler);
    }
}
