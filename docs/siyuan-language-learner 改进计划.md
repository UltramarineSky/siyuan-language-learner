# siyuan-language-learner 改进计划

> 基于 LingKuma 2026-02-21 ~ 2026-03-14 更新的对比分析，针对 siyuan-language-learner 现有代码提出的改进计划。
> 对比分析详见 `lingkuma-vs-sll-comparison.md`。

---

## 一、改进总览

| # | 改进项 | 优先级 | 影响文件 | 预估工时 |
|---|--------|--------|----------|----------|
| 1 | clearBlockHighlights 空实现 BUG | **P0** | protyle-highlight.ts | 0.5h |
| 2 | MutationObserver 丢弃后续变更 BUG | **P0** | protyle-highlight.ts | 0.5h |
| 3 | 文本节点过滤增强（隐藏元素 + Base64） | **P0** | protyle-highlight.ts | 1h |
| 4 | 缓存状态保护 + 实时同步 | **P0** | protyle-highlight.ts | 2h |
| 5 | 块级边界空格处理 | **P1** | context-extractor.ts | 1h |
| 6 | 多 API 密钥轮询 | **P1** | ai-engine.ts, AiSettings.svelte | 4h |
| 7 | Edge TTS 支持 | **P1** | tts-service.ts, TtsSettings.svelte | 6h |
| 8 | 版本更新通知 | **P2** | index.ts | 1h |

**P0 合计 4h · P1 合计 11h · P2 合计 1h · 总计约 16h**

---

## 二、P0 改进（BUG 修复 + 健壮性）

### 2.1 clearBlockHighlights 空实现修复

**问题**：`protyle-highlight.ts` 中 `clearBlockHighlights()` 是桩函数，MutationObserver 触发增量更新时不会清除旧 Range，导致编辑后出现重复高亮或幽灵高亮。

**现状代码**：
```typescript
private clearBlockHighlights(block: HTMLElement): void {
    this.highlights.forEach(highlight => { /* simplified strategy */ });
    this.processedBlocks.delete(block);
}
```

**修复方案**：遍历所有高亮组，移除 `startContainer` 在目标 block 内的 Range：

```typescript
private clearBlockHighlights(block: HTMLElement): void {
    for (const [key, highlight] of this.highlights) {
        const toRemove: Range[] = [];
        highlight.forEach((range: Range) => {
            if (block.contains(range.startContainer)) {
                toRemove.push(range);
            }
        });
        for (const range of toRemove) {
            highlight.delete(range);
        }
    }
    this.processedBlocks.delete(block);
}
```

> CSS Custom Highlight API 的 `Highlight` 对象实现了 Set 接口，支持 `forEach()`、`delete()`、`has()`。

---

### 2.2 MutationObserver 节流策略修正

**问题**：当 `mutationTimer` 已在运行时，后续 MutationObserver 回调直接 `return`，丢弃了后续的 mutations。用户在 100ms 内编辑多个块时，只有第一个块的变更被处理。

**现状代码**：
```typescript
this.mutationObserver = new MutationObserver((mutations) => {
    if (this.mutationTimer !== null) return; // ← 丢弃后续 mutations！
    this.mutationTimer = window.setTimeout(() => {
        this.handleMutations(mutations); // ← 只处理第一批
        this.mutationTimer = null;
    }, MUTATION_THROTTLE);
});
```

**修复方案**：改为收集所有 mutations，debounce 后批量处理：

```typescript
private pendingMutations: MutationRecord[] = [];

private initMutationObserver(): void {
    if (!this.currentContainer) return;
    this.mutationObserver = new MutationObserver((mutations) => {
        // 收集而不丢弃
        this.pendingMutations.push(...mutations);

        // 重置 debounce 定时器
        if (this.mutationTimer !== null) clearTimeout(this.mutationTimer);
        this.mutationTimer = window.setTimeout(() => {
            const collected = this.pendingMutations.splice(0); // 取出并清空
            this.handleMutations(collected);
            this.mutationTimer = null;
        }, MUTATION_THROTTLE);
    });
    this.mutationObserver.observe(this.currentContainer, {
        childList: true,
        subtree: true,
        characterData: true,
    });
}
```

**关键变化**：throttle → debounce，收集 → 批处理。

---

### 2.3 文本节点过滤增强

**来源**：LingKuma 提交 `71c3153`（2026-03-14）

**问题**：`collectTextNodes()` 仅过滤了 `code/pre/.protyle-action` 和空白节点，缺少：
1. **隐藏元素过滤** — 思源的 `protyle-attr` 等 `contenteditable=false` 区域可能不在排除列表中
2. **Base64 图片数据过滤** — 嵌入图片的 alt 文本或 base64 可能被误当文本处理
3. **思源特有不可编辑区域** — `.protyle-attr`、`.protyle-breadcrumb`、`.protyle-title__icon`

**修复方案**：

```typescript
private collectTextNodes(container: HTMLElement): Text[] {
    const walker = document.createTreeWalker(
        container, NodeFilter.SHOW_TEXT,
        {
            acceptNode: (node: Text): number => {
                const parent = node.parentElement;
                if (!parent) return NodeFilter.FILTER_REJECT;

                // 原有排除
                if (parent.closest("code, pre, .protyle-action")) return NodeFilter.FILTER_REJECT;
                if (!node.textContent?.trim()) return NodeFilter.FILTER_REJECT;

                // 【新增】排除隐藏元素
                if (this.isElementHidden(parent)) return NodeFilter.FILTER_REJECT;

                // 【新增】排除 Base64 图片数据
                if (this.isBase64ImageData(node.textContent)) return NodeFilter.FILTER_REJECT;

                // 【新增】排除思源特有不可编辑区域
                if (parent.closest(".protyle-attr, .protyle-breadcrumb, .protyle-title__icon"))
                    return NodeFilter.FILTER_REJECT;

                return NodeFilter.FILTER_ACCEPT;
            },
        }
    );
    // ...
}

// 移植自 LingKuma：递归检测隐藏元素
private isElementHidden(element: HTMLElement | null): boolean {
    if (!element) return true;
    if ((element as any).hidden) return true;
    if (element.tagName === "INPUT" && (element as HTMLInputElement).type === "hidden") return true;
    try {
        const style = getComputedStyle(element);
        if (style.display === "none" || style.visibility === "hidden") return true;
    } catch { /* 忽略 */ }
    let parent = element.parentElement;
    while (parent && parent !== document.documentElement) {
        if ((parent as any).hidden) return true;
        try {
            if (getComputedStyle(parent).display === "none") return true;
        } catch { /* 忽略 */ }
        parent = parent.parentElement;
    }
    return false;
}

private isBase64ImageData(text: string | null): boolean {
    if (!text) return false;
    return text.trimStart().startsWith("data:image");
}
```

---

### 2.4 缓存状态保护 + 实时同步

**来源**：LingKuma 提交 `51a16d8`（2026-02-22）

**问题**：当异步 DB 查询返回空数据（null/undefined/status=0）时，已有的缓存状态（用户已标记的 1-4）可能被覆盖。此外，用户在 ReadingArea 标记词语后，Protyle 高亮引擎的 `termCache` 未同步更新，高亮状态与用户操作不一致。

**修复方案 A — 缓存实时同步**：

```typescript
// 在 ScopeHighlighter 中添加状态更新通知
updateTermStatus(textLc: string, newStatus: TermStatus): void {
    // 更新缓存
    this.termCache.set(textLc, { status: newStatus });

    // 如果该词有活跃高亮，迁移 Range 到新的高亮组
    this.migrateRangesForTerm(textLc, newStatus);
}

private migrateRangesForTerm(textLc: string, newStatus: TermStatus): void {
    const allGroups = [...this.highlights.entries()];
    const rangesToMigrate: Range[] = [];

    // 从所有组中收集该词的 Range
    for (const [key, highlight] of allGroups) {
        highlight.forEach((range: Range) => {
            const rangeText = range.toString();
            if (rangeText.toLowerCase() === textLc) {
                rangesToMigrate.push(range);
                highlight.delete(range);
            }
        });
    }

    // 放入新组（或不高亮）
    if (!needsHighlight(newStatus)) return; // Known/Ignored 不需要高亮
    const targetKey = `${HL_PREFIX}${newStatus}`;
    const targetGroup = this.highlights.get(targetKey);
    for (const range of rangesToMigrate) {
        targetGroup?.add(range);
    }
}
```

**修复方案 B — 防御性 Cache-wins 保护**：

```typescript
private async loadTermCache(languages: Language[]): Promise<void> {
    const newCache = new Map<string, TermCacheEntry>();

    for (const lang of languages) {
        const terms = await termRepository.getAllByLanguage(lang.id!);
        for (const term of terms) {
            const existing = this.termCache.get(term.textLc);
            // 防御：如果现有缓存有有效状态（1-5），DB 返回 0/undefined 时保留缓存
            if (existing && existing.status >= 1 && existing.status <= 5
                && (term.status === undefined || term.status === 0)) {
                newCache.set(term.textLc, existing);
            } else {
                newCache.set(term.textLc, { status: term.status });
            }
        }

        // 保留缓存中存在但 DB 未返回的条目（可能是刚标记还未持久化的）
        for (const [key, entry] of this.termCache) {
            if (!newCache.has(key) && entry.status >= 1 && entry.status <= 5) {
                newCache.set(key, entry);
            }
        }
    }

    this.termCache = newCache;
}
```

---

## 三、P1 改进（功能增强）

### 3.1 块级边界空格处理

**来源**：LingKuma 提交 `40b5219`（2026-03-11）+ `522601f`（2026-03-11）

**问题**：跨块级元素拼接文本时缺少空格，句子提取结果粘连。LingKuma 用了两个连续提交修复——第一次简单按 block 边界插空格但误判了同块内 inline 元素，第二次改为追踪**最近块级祖先**，只有祖先不同时才插空格。

**影响**：`context-extractor.ts` 的 `extractSentence()` 逻辑。

**修复方案**：

```typescript
// 在 TreeWalker 遍历拼接全文时追踪块级祖先
private buildFullText(container: HTMLElement): string {
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    let result = "";
    let lastBlockAncestor: HTMLElement | null = null;

    let currentNode: Text | null;
    while ((currentNode = walker.nextNode() as Text | null)) {
        const parent = currentNode.parentElement;
        if (!parent) continue;

        // 查找最近的块级祖先
        let blockAncestor: HTMLElement | null = parent;
        while (blockAncestor && blockAncestor !== container && !this.isBlockElement(blockAncestor)) {
            blockAncestor = blockAncestor.parentElement;
        }

        // 跨块级元素时插入空格
        if (lastBlockAncestor && blockAncestor && blockAncestor !== lastBlockAncestor) {
            result += " ";
        }

        result += currentNode.textContent || "";
        lastBlockAncestor = blockAncestor;
    }
    return result;
}

private isBlockElement(el: HTMLElement): boolean {
    const display = getComputedStyle(el).display;
    return display === "block" || display === "flex" || display === "grid"
        || display === "list-item" || display === "table";
}
```

---

### 3.2 多 API 密钥轮询

**来源**：LingKuma 提交 `89f0dd0`（2026-02-21）

**现状**：`ai-engine.ts` 只支持单个 API 配置（单 provider + 单 key）。无密钥轮询、无 fallback 链。

**LingKuma 方案**：
- 用户可配置多个 API profile（name + baseURL + model + key + temperature）
- 请求时 round-robin 选择：`profiles[index % length]`，index 递增
- 至少 2 个 profile 才激活轮询
- 降级链：轮询 → 单个自定义 URL → 默认 key 池

**修复方案**：

```typescript
// 新增：API 配置 profile
interface ApiProfile {
    name: string;
    provider: string;
    baseUrl: string;
    model: string;
    apiKey: string;
    temperature?: number;
}

// 在 AiEngine 中添加轮询
export class AiEngine implements DictionaryEngine {
    private pollingIndex = 0;

    private resolveApiConfig(config: DictionaryConfig): ApiProfile {
        const api = config.apiConfig!;
        const profiles = api.profiles || [];

        // 多配置轮询
        if (api.enablePolling && profiles.length > 1) {
            const profile = profiles[this.pollingIndex % profiles.length];
            this.pollingIndex++;
            return profile;
        }

        // 降级：单配置
        return {
            name: "default",
            provider: api.provider || "openai",
            baseUrl: api.baseUrl || PROVIDER_BASE_URLS[api.provider || "openai"],
            model: api.model || PROVIDER_DEFAULT_MODELS[api.provider || "openai"],
            apiKey: api.apiKey,
            temperature: 0.3,
        };
    }

    // lookup() 和 lookupStream() 中改用 resolveApiConfig()
}
```

**UI 变更**：在 `AiSettings.svelte` 中添加 profile 管理 UI（添加/删除/编辑多个配置）。

---

### 3.3 Edge TTS 支持

**来源**：LingKuma 提交 `0352b6d`（2026-02-27）

**现状**：`tts-service.ts` 仅使用 Web Speech API（`window.speechSynthesis`），音质和语种受限于浏览器内置引擎。

**LingKuma 方案**：通过 `declarativeNetRequest` 修改 WebSocket 请求头，使浏览器能连接微软 Edge TTS 端点。

**思源适配**：思源是 Electron 应用，有更简单的实现路径：

```typescript
// src/core/services/tts-service.ts — 扩展为多 provider 架构
export type TTSProvider = "webspeech" | "edgetts" | "custom-url";

export interface TTSProviderConfig {
    provider: TTSProvider;
    edgeTtsVoice?: string;  // 如 "zh-CN-XiaoxiaoNeural"
    customUrl?: string;     // 如 "https://your-tts-server/api/tts"
}

class EdgeTTSProvider {
    // 利用思源的正向代理 API 绕过 CORS 限制
    async speak(text: string, voice: string): Promise<ArrayBuffer> {
        const wsUrl = `wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=...`;

        // 方式 1：通过思源 /api/network/forwardProxy 转发
        const resp = await fetch("/api/network/forwardProxy", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                url: `https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1`,
                method: "POST",
                contentType: "application/ssml+xml",
                payload: this.buildSSML(text, voice),
                responseEncoding: "base64",
            }),
        });
        // 解码 base64 → AudioBuffer → 播放

        // 方式 2：直接在 Electron 的 Node.js 环境中发起 WebSocket
        //         （Electron 无浏览器跨域限制）
    }
}
```

**优势**：Edge TTS 提供高质量神经网络语音（特别是中日韩语），且免费。思源的 Electron 环境比浏览器扩展更容易实现。

---

## 四、P2 改进（体验优化）

### 4.1 版本更新通知

**来源**：LingKuma 提交 `f942ef5`（2026-02-27）

**现状**：无版本更新通知机制。

**修复方案**：思源插件可用 `Dialog` API 实现：

```typescript
// src/index.ts — onload() 中
const CURRENT_VERSION = "1.0.0"; // 从 plugin.json 读取
const lastVersion = await this.loadData("last-version");
if (lastVersion && lastVersion !== CURRENT_VERSION) {
    const dialog = new Dialog({
        title: `语言学习器更新到 ${CURRENT_VERSION}`,
        content: `<div class="b3-dialog__content">
            <p>新功能：</p>
            <ul>
                <li>Edge TTS 高质量语音</li>
                <li>多 API 密钥轮询</li>
                <li>高亮引擎性能优化</li>
            </ul>
        </div>`,
        width: "400px",
    });
}
await this.saveData("last-version", CURRENT_VERSION);
```

---

## 五、实施建议

### 建议实施顺序

```
第 1 轮（P0 BUG，~4h）
  ├── 2.1 clearBlockHighlights 修复          0.5h
  ├── 2.2 MutationObserver debounce 修正     0.5h
  ├── 2.3 文本节点过滤增强                    1h
  └── 2.4 缓存状态保护                        2h

第 2 轮（P1 功能，~11h）
  ├── 3.1 块级边界空格处理                    1h
  ├── 3.2 多 API 密钥轮询                     4h
  └── 3.3 Edge TTS 支持                       6h

第 3 轮（P2 体验，~1h）
  └── 4.1 版本更新通知                        1h
```

### 关联实施计划章节

| 改进项 | 实施计划关联章节 |
|--------|-----------------|
| 2.1 clearBlockHighlights | §9.3.1 高亮引擎改进 |
| 2.2 MutationObserver | §9.3.1 高亮引擎改进 |
| 2.3 文本节点过滤 | §9.3.1 高亮引擎改进 |
| 2.4 缓存状态保护 | §9.3.2 数据层改进 |
| 3.1 块级边界空格 | 新增，建议写入 §9.3 |
| 3.2 多 API 密钥轮询 | §9.3.4 AI 功能增强 |
| 3.3 Edge TTS | §9.3.5 TTS 系统增强 |
| 4.1 版本更新通知 | 新增，建议写入 §9.3 |

### LingKuma 提交索引

| 提交 | 日期 | 内容 | 对应改进 |
|------|------|------|----------|
| `89f0dd0` | 02-21 | API 密钥轮询 | 3.2 |
| `51a16d8` | 02-22 | 缓存状态保护 | 2.4 |
| `0352b6d` | 02-27 | Edge TTS WebSocket | 3.3 |
| `f942ef5` | 02-27 | 版本更新通知 | 4.1 |
| `40b5219` | 03-11 | 块级边界空格 v1 | 3.1 |
| `522601f` | 03-11 | 块级边界空格 v2 | 3.1 |
| `71c3153` | 03-14 | 隐藏元素 + Base64 过滤 | 2.3 |

> LingKuma 仓库已迁移至 `https://github.com/lingkuma/LingKuma`（原 `nicepkg/LingKuma`）
