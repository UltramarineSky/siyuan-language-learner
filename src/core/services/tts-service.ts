/**
 * TTSService — 语音朗读服务
 *
 * 支持 Web Speech API 与 Edge TTS（通过思源 forwardProxy）。
 */

export type TTSProvider = "webspeech" | "edge";

export interface EdgeTTSConfig {
    endpoint: string;
    token: string;
    voice: string;
    outputFormat: string;
    rate: string;
    pitch: string;
}

/** TTS 配置 */
export interface TTSConfig {
    /** 使用的引擎 */
    provider: TTSProvider;
    /** 语速（0.1 - 10，默认 1） */
    rate: number;
    /** 音调（0 - 2，默认 1） */
    pitch: number;
    /** 音量（0 - 1，默认 1） */
    volume: number;
    /** 指定语音名称（可选，空字符串表示使用默认） */
    voiceName: string;
    /** Edge TTS 配置 */
    edge: EdgeTTSConfig;
}

export const DEFAULT_TTS_CONFIG: TTSConfig = {
    provider: "webspeech",
    rate: 1,
    pitch: 1,
    volume: 1,
    voiceName: "",
    edge: {
        endpoint: "https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken={token}",
        token: "",
        voice: "zh-CN-XiaoxiaoNeural",
        outputFormat: "audio-24khz-48kbitrate-mono-mp3",
        rate: "0%",
        pitch: "0%",
    },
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

const EDGE_PROXY_ENDPOINT = "/api/network/forwardProxy";
const EDGE_DEFAULT_TIMEOUT = 12000;

interface ForwardProxyResponse {
    code: number;
    msg: string;
    data?: {
        status: number;
        body: string;
        bodyEncoding: string;
        contentType: string;
    };
}

export class TTSService {
    private synth: SpeechSynthesis | null = null;
    private config: TTSConfig = { ...DEFAULT_TTS_CONFIG };
    private cachedVoices: SpeechSynthesisVoice[] = [];
    private audioContext: AudioContext | null = null;
    private currentSource: AudioBufferSourceNode | null = null;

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
        if (this.config.provider === "edge") {
            return this.isEdgeAvailable();
        }
        return this.synth !== null;
    }

    /** 朗读文本 */
    speak(text: string, languageName?: string): void {
        if (!text.trim()) return;

        if (this.config.provider === "edge") {
            void this.speakWithEdge(text, languageName).catch(err => {
                console.error("[TTS] Edge TTS 播放失败:", err);
            });
            return;
        }

        if (!this.synth) return;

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
        this.stopEdge();
    }

    /** 是否正在朗读 */
    isSpeaking(): boolean {
        const edgeSpeaking = this.currentSource !== null;
        return this.synth?.speaking || edgeSpeaking;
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
        this.config = {
            ...this.config,
            ...config,
            edge: {
                ...this.config.edge,
                ...(config.edge || {}),
            },
        };
    }

    /** 获取当前配置 */
    getConfig(): TTSConfig {
        return {
            ...this.config,
            edge: { ...this.config.edge },
        };
    }

    /** 设置语速 */
    setRate(rate: number): void {
        this.config.rate = Math.max(0.1, Math.min(10, rate));
    }

    /** 设置音调 */
    setPitch(pitch: number): void {
        this.config.pitch = Math.max(0, Math.min(2, pitch));
    }

    /** 获取语言名称对应的 BCP 47 代码 */
    getLangCode(languageName: string): string {
        return LANG_MAP[languageName] || "en";
    }

    private isEdgeAvailable(): boolean {
        const edge = this.config.edge;
        if (!edge.endpoint || !edge.voice) return false;
        if (!edge.token && edge.endpoint.includes("{token}")) return false;
        return typeof AudioContext !== "undefined";
    }

    private async speakWithEdge(text: string, languageName?: string): Promise<void> {
        if (!this.isEdgeAvailable()) {
            throw new Error("Edge TTS 未配置或不可用");
        }

        this.stopEdge();

        const edgeConfig = this.getEdgeConfig();
        const ssml = this.buildEdgeSsml(text, edgeConfig, languageName);
        const audioBuffer = await this.fetchEdgeAudio(ssml, edgeConfig);
        await this.playAudioBuffer(audioBuffer);
    }

    private getEdgeConfig(): EdgeTTSConfig {
        return { ...this.config.edge };
    }

    private buildEdgeSsml(text: string, config: EdgeTTSConfig, languageName?: string): string {
        const lang = languageName ? (LANG_MAP[languageName] || "en") : "en";
        const escaped = this.escapeXml(text);
        const rate = config.rate || "0%";
        const pitch = config.pitch || "0%";

        return `<?xml version="1.0" encoding="utf-8"?>
<speak version="1.0" xml:lang="${lang}">
  <voice name="${config.voice}">
    <prosody rate="${rate}" pitch="${pitch}">${escaped}</prosody>
  </voice>
</speak>`;
    }

    private resolveEdgeEndpoint(config: EdgeTTSConfig): string {
        const endpoint = config.endpoint.trim();
        if (!config.token) return endpoint;
        if (endpoint.includes("{token}")) {
            return endpoint.replace("{token}", encodeURIComponent(config.token));
        }
        if (endpoint.includes("TrustedClientToken=")) {
            return endpoint;
        }
        const connector = endpoint.includes("?") ? "&" : "?";
        return `${endpoint}${connector}TrustedClientToken=${encodeURIComponent(config.token)}`;
    }

    private async fetchEdgeAudio(ssml: string, config: EdgeTTSConfig): Promise<ArrayBuffer> {
        const url = this.resolveEdgeEndpoint(config);

        const payload = {
            url,
            method: "POST",
            timeout: EDGE_DEFAULT_TIMEOUT,
            contentType: "application/ssml+xml",
            headers: [
                { "User-Agent": "Mozilla/5.0" },
                { "X-Microsoft-OutputFormat": config.outputFormat },
            ],
            payloadEncoding: "text",
            responseEncoding: "base64-std",
            payload: ssml,
        };

        const resp = await fetch(EDGE_PROXY_ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });

        const data = (await resp.json()) as ForwardProxyResponse;
        if (data.code !== 0 || !data.data) {
            throw new Error(data.msg || "Edge TTS 请求失败");
        }

        if (!data.data.body) {
            throw new Error("Edge TTS 返回空音频");
        }

        const bytes = this.decodeBase64ToBytes(data.data.body);
        const buffer = new ArrayBuffer(bytes.byteLength);
        new Uint8Array(buffer).set(bytes);
        return buffer;
    }

    private async playAudioBuffer(buffer: ArrayBuffer): Promise<void> {
        if (!this.audioContext) {
            this.audioContext = new AudioContext();
        }

        const audioBuffer = await this.audioContext.decodeAudioData(buffer.slice(0));
        const source = this.audioContext.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(this.audioContext.destination);
        source.start(0);

        this.currentSource = source;
        source.onended = () => {
            if (this.currentSource === source) {
                this.currentSource.disconnect();
                this.currentSource = null;
            }
        };
    }

    private stopEdge(): void {
        if (this.currentSource) {
            try {
                this.currentSource.stop();
            } catch {
                // ignore
            }
            this.currentSource.disconnect();
            this.currentSource = null;
        }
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

    private escapeXml(text: string): string {
        return text
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/\"/g, "&quot;")
            .replace(/'/g, "&apos;");
    }

    private decodeBase64ToBytes(base64: string): Uint8Array {
        const binary = atob(base64);
        const len = binary.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i += 1) {
            bytes[i] = binary.charCodeAt(i);
        }
        return bytes;
    }
}

/** 全局单例 */
export const ttsService = new TTSService();
