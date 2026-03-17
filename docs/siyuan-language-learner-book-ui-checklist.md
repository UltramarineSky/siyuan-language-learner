---
mode: plan
cwd: e:/00Base/思源折腾/dev思源笔记
scope: 书籍管理UI细节澄清与补齐清单
status: draft
---

# 书籍管理 UI 细节澄清与补齐清单

## 🎯 目标与约束

- 书籍仅来源于思源文档属性（无纯文本书籍）。
- 创建=绑定文档；删除=解除绑定（保留文档）；归档写回文档属性。
- 重分页：文档更新时提示 + 手动触发。

## 📌 文档属性规范（必须一致）

- `custom-ll-book-id`: 书籍 ID（插件内部）
- `custom-ll-language`: 语言 ID
- `custom-ll-book-title`: 标题（默认取文档标题，可覆盖）
- `custom-ll-book-archived`: 是否归档（true/false）
- `custom-ll-page-size`: 每页字数（数字）
- `custom-ll-split-mode`: words / sentences / paragraphs
- `custom-ll-audio`: 音频资源路径/URL（可选）
- `custom-ll-updated-at`: 上次分页时文档更新时间（用于提示重分页）

## ✅ 需求澄清要点（待用户确认）

1. **文档选择方式**：
   - A. 仅「粘贴文档ID」
   - B. 追加「当前文档一键绑定」
   - C. 追加「文档树选择器/搜索」

2. **重分页影响**：
   - A. 保留已读标记，超出页码的已读状态截断
   - B. 重置全部已读状态
   - C. 仅当文本变化超过阈值才重置

3. **解绑（删除）行为**：
   - A. 仅清除文档属性 + 删除本地分页/进度
   - B. 清除文档属性但保留本地分页（可恢复）

4. **标题策略**：
   - A. 始终与文档标题同步（只读）
   - B. 默认取文档标题，可在插件中改名（写回文档属性但不改文档标题）

5. **归档显示范围**：
   - A. 书籍列表支持「活跃/归档」切换
   - B. 书籍列表支持「全部/仅当前语言」切换

## 🧩 UI 细节补齐清单

### 1) 书籍列表页（BookList）

- 数据来源：**扫描有 `custom-ll-book-id` 的文档**，而非本地 Dexie 全量。
- 关键字段展示：书名、语言、页数、进度、最后打开时间、文档链接。
- 视觉标记：
  - 「已归档」标签
  - 「文档已更新」提示（对比 `custom-ll-updated-at` 与文档更新时间）
- 交互按钮：
  - 打开阅读
  - 归档/恢复（写回 `custom-ll-book-archived`）
  - 解绑（删除）
  - 重新分页
  - 刷新（重新扫描文档属性）
- 排序与筛选：
  - 默认按 `lastOpenedAt` 降序
  - 归档/活跃切换
  - 语言过滤（可选）
- 空状态文案：
  - 无书籍 → 引导「绑定文档」

### 2) 创建/绑定书籍对话框（CreateBook）

- **仅保留文档来源**，移除“文本输入”选项。
- 表单字段：
  - 文档ID（必填）
  - 书名（默认读取文档标题）
  - 语言（必填）
  - 分页模式
  - 每页字数
  - 音频链接（可选）
- 增强能力：
  - 「使用当前文档」快捷按钮（若实现）
  - 校验：文档是否存在、是否已有 `custom-ll-book-id`
- 成功后：
  - 写入文档属性
  - 生成分页 + 打开阅读页

### 3) 阅读页（BookReader）

- 顶栏补齐：
  - 文档标题（可点击打开原文档）
  - 归档/解绑入口（可选）
  - 文档更新提示 + 重新分页按钮
- 分页状态：
  - 当前页/总页
  - 已读页统计
- 操作确认：
  - 重新分页 → 弹窗说明「可能影响已读状态」

## 🔁 行为与状态规范

- **归档**：只改文档属性 `custom-ll-book-archived`，列表实时更新。
- **解绑**：清除文档属性（至少 `book-id`、`language`、`book-title`、`split`、`page-size`、`archived`、`audio`），并删除本地分页/进度（按确认项）。
- **重分页**：读取最新文档 → 重新 split → 写回 `custom-ll-updated-at`。
- **文档更新检测**：
  - 读取文档 `updated`（SQL 或 block attrs）
  - 若 `updated > custom-ll-updated-at` → 标记“需重分页”。

## ⚠️ 现状差异（需补齐）

- 现有列表读取 Dexie 本地书籍，不以文档属性聚合。
- 创建对话框仍支持文本输入。
- 归档/删除仅本地字段，未写回文档属性。
- 无文档更新检测与重分页提示。
- 属性集缺少 `page-size/split-mode/archived/audio/updated-at` 的完整回写流程。

## 🔎 参考代码位置

- 书籍列表现状：`BookListTab.svelte` (siyuan-language-learner/src/ui/tabs/BookListTab.svelte:1)
- 创建对话框现状：`CreateBookDialog.svelte` (siyuan-language-learner/src/ui/dialogs/CreateBookDialog.svelte:1)
- 书籍服务：`book-service.ts` (siyuan-language-learner/src/core/services/book-service.ts:1)
- 文档属性访问：`kernel-gateway.ts` (siyuan-language-learner/src/adapters/kernel-gateway.ts:1)

