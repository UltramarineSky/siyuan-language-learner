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
import SearchDock from "@/ui/docks/SearchDock.svelte";
import LearningDock from "@/ui/docks/LearningDock.svelte";
import { PluginGateway } from "@/adapters/plugin-gateway";
import { registerBuiltinParsers } from "@/core/parse/builtin";
import { registerDictionaryEngines } from "@/core/dictionary/engine-configs";
import { languageRepository } from "@/adapters/repositories/language-repository";
import { SiyuanIntegration } from "@/adapters/siyuan-integration";
import { ensureReady } from "@/adapters/repositories/database";
import { debugService } from "@/core/services/debug-service";
import { ttsService, DEFAULT_TTS_CONFIG } from "@/core/services/tts-service";
import {
    setHighlightExcludeConfig,
    DEFAULT_HIGHLIGHT_EXCLUDE_CONFIG,
    setHighlightColorConfig,
    DEFAULT_HIGHLIGHT_COLOR_CONFIG,
} from "@/adapters/protyle-highlight";
import {
    immersiveReaderManager,
    setImmersiveReadingConfig,
    DEFAULT_IMMERSIVE_READING_CONFIG,
} from "@/adapters/immersive-reader";

const STORAGE_NAME = "ll-config";
const TAB_TYPE = "ll-reading-tab";
const SEARCH_DOCK_TYPE = "ll-search-dock";
const LEARNING_DOCK_TYPE = "ll-learning-dock";
const DOCK_WIDTH = 320;
const DOCK_SIZE = { width: DOCK_WIDTH, height: null } as const;

export default class LanguageLearnerPlugin extends Plugin {
    private gateway!: PluginGateway;
    private isMobile = false;
    private openReadingTab!: () => Custom;
    private integration!: SiyuanIntegration;

    async onload() {
        const frontEnd = getFrontend();
        this.isMobile = frontEnd === "mobile" || frontEnd === "browser-mobile";

        const debugConfig = this.data[STORAGE_NAME]?.debug || {};
        debugService.init({
            enabled: debugConfig.enabled || false,
            logLevel: debugConfig.logLevel || 1,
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

        this.addIcons(`
<symbol id="iconLanguageLearner" viewBox="0 0 32 32">
<path d="M4 4h10v2H6v8h8v2H4V4zm14 0h10v12H18V4zm2 2v8h6V6h-6zM4 18h12v2H6v6h10v2H4V18zm14 0h10v10H18V18zm2 2v6h6v-6h-6zM9 7l3 6H6l3-6zm14 0l3 6h-6l3-6zm-14 14l3 6H6l3-6zm14 0l3 6h-6l3-6z"/>
</symbol>
<symbol id="iconLanguageLearnerImmersive" viewBox="0 0 24 24">
<path d="M3 7V5a2 2 0 0 1 2-2h2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M17 3h2a2 2 0 0 1 2 2v2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M21 17v2a2 2 0 0 1-2 2h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M7 21H5a2 2 0 0 1-2-2v-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M7 12h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
</symbol>
<symbol id="iconLanguageLearnerImmersiveExit" viewBox="0 0 24 24">
<path d="M9 3H5a2 2 0 0 0-2 2v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M15 3h4a2 2 0 0 1 2 2v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M21 15v4a2 2 0 0 1-2 2h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M3 15v4a2 2 0 0 0 2 2h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
<path d="m9 9 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
<path d="m15 9-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
</symbol>`);

        if (!this.isMobile) {
            this.addDock({
                config: {
                    position: "LeftTop",
                    size: DOCK_SIZE,
                    icon: "iconLanguageLearner",
                    title: "查词",
                    show: true,
                },
                data: {},
                type: SEARCH_DOCK_TYPE,
                init() {
                    const app = new SearchDock({
                        target: this.element,
                    });
                    const element = this.element as HTMLElement & { __svelteComponent?: SearchDock };
                    element.__svelteComponent = app;
                },
                destroy() {
                    const element = this.element as HTMLElement & { __svelteComponent?: SearchDock };
                    element.__svelteComponent?.$destroy();
                },
            });

            this.addDock({
                config: {
                    position: "RightTop",
                    size: DOCK_SIZE,
                    icon: "iconLanguageLearner",
                    title: "学习",
                    show: true,
                },
                data: {},
                type: LEARNING_DOCK_TYPE,
                init() {
                    const app = new LearningDock({
                        target: this.element,
                    });
                    const element = this.element as HTMLElement & { __svelteComponent?: LearningDock };
                    element.__svelteComponent = app;
                },
                destroy() {
                    const element = this.element as HTMLElement & { __svelteComponent?: LearningDock };
                    element.__svelteComponent?.$destroy();
                },
            });
        }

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
                    },
                });
                const element = this.element as HTMLElement & { __svelteComponent?: ReadingTab };
                element.__svelteComponent = app;
            },
            beforeDestroy() {
                debugService.debug("Tab", "阅读 Tab 即将销毁");
            },
            destroy() {
                const element = this.element as HTMLElement & { __svelteComponent?: ReadingTab };
                element.__svelteComponent?.$destroy();
                debugService.debug("Tab", "阅读 Tab 已销毁");
            },
        });

        this.addCommand({
            langKey: "openLearner",
            hotkey: "⇧⌘L",
            callback: () => {
                debugService.debug("Command", "打开学习中心命令触发");
                this.openLearnerTab();
            },
        });

        this.data[STORAGE_NAME] = this.data[STORAGE_NAME] || {};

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

        registerBuiltinParsers();
        registerDictionaryEngines();

        languageRepository.initPresets().catch(err => {
            debugService.error("Language", "初始化预置语言失败", err);
            console.error("初始化预置语言失败:", err);
        });

        immersiveReaderManager.init(DEFAULT_IMMERSIVE_READING_CONFIG);
        this.integration.init();

        debugService.info("Plugin", "插件加载完成");
        console.log("语言学习插件已加载");
    }

    onLayoutReady() {
        debugService.debug("Plugin", "布局就绪");

        this.addTopBar({
            icon: "iconLanguageLearner",
            title: this.i18n.pluginName,
            position: "right",
            callback: () => {
                debugService.debug("TopBar", "顶栏按钮点击");
                this.openLearnerTab();
            },
        });

        this.gateway.loadSettings().then(settings => {
            const savedTts = settings?.tts || {};
            ttsService.setConfig({
                ...DEFAULT_TTS_CONFIG,
                ...savedTts,
                edge: {
                    ...DEFAULT_TTS_CONFIG.edge,
                    ...(savedTts.edge || {}),
                },
            });

            const savedHighlight = settings?.highlightExclude || {};
            setHighlightExcludeConfig({
                ...DEFAULT_HIGHLIGHT_EXCLUDE_CONFIG,
                ...savedHighlight,
            });

            const savedHighlightColors = settings?.highlightColors || {};
            setHighlightColorConfig({
                ...DEFAULT_HIGHLIGHT_COLOR_CONFIG,
                ...savedHighlightColors,
            });

            const savedImmersive = settings?.immersiveReading || {};
            const immersiveConfig = {
                ...DEFAULT_IMMERSIVE_READING_CONFIG,
                ...savedImmersive,
            };
            setImmersiveReadingConfig(immersiveConfig);
            immersiveReaderManager.updateConfig(immersiveConfig);
        });

        debugService.info("Plugin", "插件布局就绪");
        console.log("语言学习插件布局就绪");
    }

    async onunload() {
        debugService.info("Plugin", "插件开始卸载");
        immersiveReaderManager.destroyAll();
        this.integration.destroy();
        debugService.info("Plugin", "插件卸载完成");
        console.log("语言学习插件已卸载");
    }

    uninstall() {
        debugService.info("Plugin", "插件已删除");
        console.log("语言学习插件已删除");
    }

    openSetting(): void {
        const dialog = new Dialog({
            title: this.i18n.settings,
            content: `<div id="LLSettingsPanel" style="height: 100%;"></div>`,
            width: "800px",
            destroyCallback: () => {
                panel.$destroy();
            },
        });
        const panel = new SettingsPanel({
            target: dialog.element.querySelector("#LLSettingsPanel")!,
            props: {
                plugin: this,
            },
        });
    }

    private openLearnerTab() {
        openTab({
            app: this.app,
            custom: {
                icon: "iconLanguageLearner",
                title: this.i18n.pluginName,
                data: {},
                id: this.name + TAB_TYPE,
            },
        });
    }
}
