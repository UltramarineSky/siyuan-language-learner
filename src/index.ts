import {
    Plugin,
    showMessage,
    Dialog,
    openTab,
    getFrontend,
    Custom,
} from "siyuan";
import "./index.scss";

import ReadingTab from "@/ui/tabs/ReadingTab.svelte";
import SettingsPanel from "@/ui/settings/SettingsPanel.svelte";
import { svelteDialog } from "@/libs/dialog";
import { PluginGateway } from "@/adapters/plugin-gateway";
import { registerBuiltinParsers } from "@/core/parse/builtin";
import { registerDictionaryEngines } from "@/core/dictionary/engine-configs";
import { languageRepository } from "@/adapters/repositories/language-repository";
import { SiyuanIntegration } from "@/adapters/siyuan-integration";
import { ensureReady } from "@/adapters/repositories/database";
import { debugService } from "@/core/services/debug-service";

const STORAGE_NAME = "ll-config";
const TAB_TYPE = "ll-reading-tab";

export default class LanguageLearnerPlugin extends Plugin {

    private gateway: PluginGateway;
    private isMobile: boolean;
    private openReadingTab: () => Custom;
    private integration: SiyuanIntegration;

    async onload() {
        const frontEnd = getFrontend();
        this.isMobile = frontEnd === "mobile" || frontEnd === "browser-mobile";

        // 初始化调试服务（从持久化配置加载）
        const debugConfig = this.data[STORAGE_NAME]?.debug || {};
        debugService.init({
            enabled: debugConfig.enabled || false,
            logLevel: debugConfig.logLevel || 1, // INFO
            maxBufferSize: debugConfig.maxBufferSize || 1000,
            enableFileLogging: debugConfig.enableFileLogging || false,
            enablePerformanceTracking: debugConfig.enablePerformanceTracking || false,
        });

        debugService.info("Plugin", "插件开始加载", {
            frontEnd,
            isMobile: this.isMobile,
        });

        this.gateway = new PluginGateway(this);
        this.integration = new SiyuanIntegration(this);

        // 注册自定义图标
        this.addIcons(`<symbol id="iconLanguageLearner" viewBox="0 0 32 32">
<path d="M4 4h10v2H6v8h8v2H4V4zm14 0h10v12H18V4zm2 2v8h6V6h-6zM4 18h12v2H6v6h10v2H4V18zm14 0h10v10H18V18zm2 2v6h6v-6h-6zM9 7l3 6H6l3-6zm14 0l3 6h-6l3-6zm-14 14l3 6H6l3-6zm14 0l3 6h-6l3-6z"/>
</symbol>`);

        // 注册阅读 Tab（支持通过 data 传入 initialText / initialBookId）
        this.openReadingTab = this.addTab({
            type: TAB_TYPE,
            init() {
                const tabData = this.data || {};
                debugService.debug("Tab", "阅读 Tab 初始化", tabData);
                const app = new ReadingTab({
                    target: this.element,
                    props: {
                        app: this.app,
                        plugin: this,
                        parentDocId: this.data[STORAGE_NAME]?.parentDocId || "",
                        initialText: tabData.initialText || "",
                        initialBookId: tabData.initialBookId || null,
                    }
                });
                this.element.__svelteComponent = app;
            },
            beforeDestroy() {
                debugService.debug("Tab", "阅读 Tab 即将销毁");
            },
            destroy() {
                const app = this.element?.__svelteComponent;
                app?.$destroy();
                debugService.debug("Tab", "阅读 Tab 已销毁");
            }
        });

        // 注册命令：打开学习中心
        this.addCommand({
            langKey: "openLearner",
            hotkey: "⇧⌘L",
            callback: () => {
                debugService.debug("Command", "打开学习中心命令触发");
                this.openLearnerTab();
            },
        });

        // 初始化数据存储
        this.data[STORAGE_NAME] = {};

        // 确保数据库就绪（带超时保护）
        debugService.startPerformance("database-init");
        try {
            await ensureReady();
            const duration = debugService.endPerformance("database-init");
            debugService.info("Database", "数据库初始化成功", { duration });
        } catch (err) {
            debugService.error("Database", "数据库初始化失败", err);
            console.error("数据库初始化失败:", err);
            showMessage("语言学习插件：数据库初始化失败，请重启思源笔记", 10000, "error");
            return;
        }

        // 注册内置解析器
        debugService.debug("Parser", "注册内置解析器");
        registerBuiltinParsers();

        // 注册词典引擎
        debugService.debug("Dictionary", "注册词典引擎");
        registerDictionaryEngines();

        // 初始化预置语言配置
        debugService.debug("Language", "初始化预置语言配置");
        languageRepository.initPresets().catch(err => {
            debugService.error("Language", "初始化预置语言失败", err);
            console.error("初始化预置语言失败:", err);
        });

        // 注册思源深度集成（块菜单/标题菜单/右键菜单/文档高亮/命令）
        debugService.debug("Integration", "注册思源深度集成");
        this.integration.init();

        debugService.info("Plugin", "插件加载完成");
        console.log("语言学习插件已加载");
    }

    onLayoutReady() {
        debugService.debug("Plugin", "布局就绪");

        // 注册顶栏按钮
        this.addTopBar({
            icon: "iconLanguageLearner",
            title: this.i18n.pluginName,
            position: "right",
            callback: () => {
                debugService.debug("TopBar", "顶栏按钮点击");
                this.openLearnerTab();
            }
        });

        // 加载持久化设置
        this.gateway.loadSettings();

        debugService.info("Plugin", "插件布局就绪");
        console.log("语言学习插件布局就绪");
    }

    async onunload() {
        debugService.info("Plugin", "插件开始卸载");
        this.integration.destroy();
        debugService.info("Plugin", "插件卸载完成");
        console.log("语言学习插件已卸载");
    }

    uninstall() {
        debugService.info("Plugin", "插件已删除");
        console.log("语言学习插件已删除");
    }

    /** 打开设置面板（使用 Svelte 组件） */
    openSetting(): void {
        const dialog = new Dialog({
            title: this.i18n.settings,
            content: `<div id="LLSettingsPanel" style="height: 100%;"></div>`,
            width: "800px",
            destroyCallback: () => {
                panel.$destroy();
            }
        });
        const panel = new SettingsPanel({
            target: dialog.element.querySelector("#LLSettingsPanel")!,
            props: {
                plugin: this,
            }
        });
    }

    /** 打开阅读学习 Tab */
    private openLearnerTab() {
        openTab({
            app: this.app,
            custom: {
                icon: "iconLanguageLearner",
                title: this.i18n.pluginName,
                data: {},
                id: this.name + TAB_TYPE
            },
        });
    }
}
