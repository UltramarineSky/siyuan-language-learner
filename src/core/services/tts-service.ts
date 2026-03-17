/**
 * TTSService — 语音朗读服务
 *
 * 使用 Web Speech API（浏览器原生，零依赖）实现文本朗读。
 * 支持语速/音调调节、语言匹配、语音列表查询。
 */

/** TTS 配置 */
export interface TTSConfig {
    /** 语速（0.1 - 10，默认 1） */
    rate: number;
    /** 音调（0 - 2，默认 1） */
    pitch: number;
    /** 音量（0 - 1，默认 1） */
    volume: number;
    /** 指定语音名称（可选，空字符串表示使用默认） */
    voiceName: string;
}

const DEFAULT_CONFIG: TTSConfig = {
    rate: 1,
    pitch: 1,
    volume: 1,
    voiceName: "",
};

/** 语言代码到 BCP 47 标签的映射 */
const LANG_MAP: Record<string, string> = {
    "English": "en",
    "Français": "fr",
    "Deutsch": "de",
    "Español": "es",
    "日本語": "ja",
    "普通话": "zh-CN",
    "古汉语": "zh-CN",
};

export class TTSService {
    private synth: SpeechSynthesis | null = null;
    private config: TTSConfig = { ...DEFAULT_CONFIG };
    private cachedVoices: SpeechSynthesisVoice[] = [];

    constructor() {
        if (typeof window !== "undefined" && window.speechSynthesis) {
            this.synth = window.speechSynthesis;
            /* 部分浏览器需要异步加载语音列表 */
            this.synth.onvoiceschanged = () => {
                this.cachedVoices = this.synth?.getVoices() || [];
            };
            this.cachedVoices = this.synth.getVoices();
        }
    }

    /** 检查 TTS 是否可用 */
    isAvailable(): boolean {
        return this.synth !== null;
    }

    /** 朗读文本 */
    speak(text: string, languageName?: string): void {
        if (!this.synth || !text.trim()) return;

        /* 停止当前朗读 */
        this.synth.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = this.config.rate;
        utterance.pitch = this.config.pitch;
        utterance.volume = this.config.volume;

        /* 匹配语言和语音 */
        const langCode = languageName ? (LANG_MAP[languageName] || "en") : "en";
        utterance.lang = langCode;

        /* 尝试匹配指定的语音 */
        const voice = this.findVoice(langCode);
        if (voice) {
            utterance.voice = voice;
        }

        this.synth.speak(utterance);
    }

    /** 停止朗读 */
    stop(): void {
        this.synth?.cancel();
    }

    /** 是否正在朗读 */
    isSpeaking(): boolean {
        return this.synth?.speaking || false;
    }

    /** 获取可用语音列表 */
    getVoices(langCode?: string): SpeechSynthesisVoice[] {
        const voices = this.cachedVoices.length > 0
            ? this.cachedVoices
            : (this.synth?.getVoices() || []);

        if (!langCode) return voices;
        return voices.filter(v => v.lang.startsWith(langCode));
    }

    /** 更新配置 */
    setConfig(config: Partial<TTSConfig>): void {
        Object.assign(this.config, config);
    }

    /** 获取当前配置 */
    getConfig(): TTSConfig {
        return { ...this.config };
    }

    /** 设置语速 */
    setRate(rate: number): void {
        this.config.rate = Math.max(0.1, Math.min(10, rate));
    }

    /** 设置音调 */
    setPitch(pitch: number): void {
        this.config.pitch = Math.max(0, Math.min(2, pitch));
    }

    /** 根据语言代码查找最佳语音 */
    private findVoice(langCode: string): SpeechSynthesisVoice | null {
        const voices = this.getVoices();

        /* 优先匹配用户指定的语音名称 */
        if (this.config.voiceName) {
            const named = voices.find(v => v.name === this.config.voiceName);
            if (named) return named;
        }

        /* 按语言匹配：精确匹配 > 前缀匹配 > 默认 */
        const exact = voices.find(v => v.lang === langCode);
        if (exact) return exact;

        const prefix = voices.find(v => v.lang.startsWith(langCode.split("-")[0]));
        if (prefix) return prefix;

        return null;
    }

    /** 获取语言名称对应的 BCP 47 代码 */
    getLangCode(languageName: string): string {
        return LANG_MAP[languageName] || "en";
    }
}

/** 全局单例 */
export const ttsService = new TTSService();
