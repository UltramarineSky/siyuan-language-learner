---
mode: architect
cwd: e:/00Base/思源折腾/dev思源笔记
task: obsidian-language-learner 到 siyuan-language-learner API 映射表
created_at: 2026-03-08T14:15:30+08:00
related_files:
  - 迁移实施方案.md
  - 功能对照表.md
references:
  - ../开发参考文档/API/petal/siyuan.d.ts
  - ../siyuan/API_zh_CN.md
  - ../开发参考文档/API/API_补充文档.md
  - ../开发参考文档/思源笔记开发者指南/插件开发 Quick Start.md
---

# siyuan-language-learner API 映射表

## 1. 文档目的

本表用于回答三个实际实现问题：

1. 原 Obsidian 插件在某类场景下通常调用什么能力
2. 在思源里应该优先替换成什么 API
3. 该替代 API 的稳定性、风险和封装建议是什么

这份文档的重点不是列出所有思源 API，而是给 `siyuan-language-learner` 提供**实现时可直接套用的 API 选型清单**。

---

## 2. 选型原则

### API 选型优先级

1. **插件 API 优先**
   - 用于生命周期、界面入口、事件监听、插件私有存储
2. **稳定开放内核 API 第二优先**
   - 用于块内容、文档树、属性、SQL、文件相关数据操作
3. **补充 API 最后使用**
   - 仅在稳定 API 无法满足时使用
   - 必须包在单独 adapter 中
   - 不允许进入核心主链路

### 封装原则

所有 API 调用必须经过统一适配层，建议至少拆成：

- `plugin-gateway.ts`：封装插件 API
- `kernel-gateway.ts`：封装稳定内核 API
- `experimental-gateway.ts`：封装补充 API

这样即使思源升级，也不会把调用散落在业务层各处。

---

## 3. 映射总览

## A. 生命周期与插件骨架

### 1. 插件初始化

- **Obsidian 常见能力**：`onload()`
- **思源替代 API**：`Plugin.onload()`
- **来源**：[`siyuan.d.ts`](../开发参考文档/API/petal/siyuan.d.ts)
- **稳定性**：高
- **用途**：注册顶栏入口、命令、Tab、设置、事件、服务初始化
- **封装建议**：放入 `src/index.ts`，只做装配，不写业务逻辑

### 2. 布局加载完成后初始化

- **Obsidian 常见能力**：布局 ready 后挂载 view
- **思源替代 API**：`Plugin.onLayoutReady()`
- **稳定性**：高
- **用途**：需要等界面可用后再注册的 UI 或状态恢复逻辑
- **封装建议**：仅做与布局相关的初始化，不做核心数据计算

### 3. 插件卸载

- **Obsidian 常见能力**：`onunload()`
- **思源替代 API**：`Plugin.onunload()`
- **稳定性**：高
- **用途**：注销 eventBus、销毁定时器、清理 DOM 引用
- **封装建议**：统一走 `dispose()` 机制

---

## B. 插件设置与本地持久化

### 4. 插件设置读取

- **Obsidian 常见能力**：`loadData()`
- **思源替代 API**：`Plugin.loadData(storageName)`
- **来源**：[`loadData()`](../开发参考文档/API/petal/siyuan.d.ts:481)
- **稳定性**：高
- **用途**：加载设置、缓存配置、词典配置
- **封装建议**：封装成 `settingsRepository.load()`

### 5. 插件设置保存

- **Obsidian 常见能力**：`saveData()`
- **思源替代 API**：`Plugin.saveData(storageName, content)`
- **来源**：[`saveData()`](../开发参考文档/API/petal/siyuan.d.ts:483)
- **稳定性**：高
- **用途**：保存设置、学习库、缓存索引
- **封装建议**：业务层不要直接调用，统一经 repository

### 6. 删除插件私有数据

- **Obsidian 常见能力**：删除本地插件存储
- **思源替代 API**：`Plugin.removeData(storageName)`
- **稳定性**：高
- **用途**：重置缓存、删除临时数据
- **封装建议**：只用于显式清理，不做隐式 fallback

---

## C. UI 入口与页面打开

### 7. 顶栏入口

- **Obsidian 常见能力**：Ribbon icon / command 入口
- **思源替代 API**：`Plugin.addTopBar()`
- **来源**：[`addTopBar()`](../开发参考文档/API/petal/siyuan.d.ts:463)
- **稳定性**：高
- **用途**：打开主菜单、扫描当前文档、打开学习中心
- **封装建议**：封装 `registerTopBar()`

### 8. 状态栏入口

- **Obsidian 常见能力**：status bar item
- **思源替代 API**：`Plugin.addStatusBar()`
- **稳定性**：高
- **用途**：显示扫描状态、待复习数
- **封装建议**：可选能力，放 M3 以后

### 9. 自定义主页面

- **Obsidian 常见能力**：自定义 view / leaf
- **思源替代 API**：`Plugin.addTab()` + `openTab()`
- **来源**：[`addTab()`](../开发参考文档/API/petal/siyuan.d.ts:494), [`openTab()`](../开发参考文档/API/petal/siyuan.d.ts:329)
- **稳定性**：高
- **用途**：学习中心、词库总览、统计面板、复习页面
- **封装建议**：`ui/tab` 层统一管理 tab type 与 init 逻辑

### 10. 移动端打开文档

- **Obsidian 常见能力**：在当前 app 环境中打开目标笔记
- **思源替代 API**：`openMobileFileById(app, id)`
- **来源**：[`openMobileFileById()`](../开发参考文档/API/petal/siyuan.d.ts:327)
- **稳定性**：高
- **用途**：移动端跳回学习来源文档
- **封装建议**：封装成 `navigation.openDocument()`，内部区分平台

### 11. 对话框

- **Obsidian 常见能力**：modal
- **思源替代 API**：`Dialog`
- **稳定性**：高
- **用途**：词条详情、快速添加词条、局部设置
- **封装建议**：封装统一 dialog factory

### 12. 菜单

- **Obsidian 常见能力**：menu / context menu
- **思源替代 API**：`Menu`
- **稳定性**：高
- **用途**：顶栏菜单、块菜单扩展、快捷操作菜单
- **封装建议**：把菜单构造与业务动作分离

### 13. 消息提示

- **Obsidian 常见能力**：Notice
- **思源替代 API**：`showMessage()` / `hideMessage()`
- **来源**：[`showMessage()`](../开发参考文档/API/petal/siyuan.d.ts:421)
- **稳定性**：高
- **用途**：提示扫描完成、保存成功、词典查询失败
- **封装建议**：统一由 `notify.ts` 管理

---

## D. 事件与上下文感知

### 14. 当前编辑器变化监听

- **Obsidian 常见能力**：active leaf / editor change
- **思源替代 API**：`eventBus` 的 `switch-protyle`
- **来源**：[`switch-protyle`](../开发参考文档/API/petal/siyuan.d.ts:162)
- **稳定性**：高
- **用途**：切换当前文档时刷新上下文
- **封装建议**：统一进入 `protyle-adapter`

### 15. Protyle 加载监听

- **Obsidian 常见能力**：view open / editor ready
- **思源替代 API**：`loaded-protyle-static`、`loaded-protyle-dynamic`
- **来源**：[`loaded-protyle-static`](../开发参考文档/API/petal/siyuan.d.ts:158), [`loaded-protyle-dynamic`](../开发参考文档/API/petal/siyuan.d.ts:154)
- **稳定性**：高
- **用途**：挂接文档扫描、延迟增强、高亮入口
- **封装建议**：后续涉及 DOM 时一定加防抖和幂等控制

### 16. 块菜单注入

- **Obsidian 常见能力**：editor context menu
- **思源替代 API**：`click-blockicon`
- **来源**：[`click-blockicon`](../开发参考文档/API/petal/siyuan.d.ts:128)
- **稳定性**：高
- **用途**：对块添加“加入学习”“忽略词条”“查看状态”
- **封装建议**：只做菜单装配，真实逻辑调用 service

### 17. 文档标题菜单注入

- **Obsidian 常见能力**：file menu / title menu
- **思源替代 API**：`click-editortitleicon`
- **来源**：[`click-editortitleicon`](../开发参考文档/API/petal/siyuan.d.ts:137)
- **稳定性**：高
- **用途**：对当前文档执行扫描、批量加入学习
- **封装建议**：适合做文档级操作入口

### 18. 内容区点击或选择感知

- **Obsidian 常见能力**：editor selection / click event
- **思源替代 API**：`click-editorcontent`
- **来源**：[`click-editorcontent`](../开发参考文档/API/petal/siyuan.d.ts:133)
- **稳定性**：中
- **用途**：后续用于点击词条、上下文交互
- **封装建议**：属于增强项，不建议首版重依赖

---

## E. 文档与块读取

### 19. 读取当前文档上下文

- **Obsidian 常见能力**：读取当前 note 文本
- **思源替代 API**：当前 Protyle + 文档 ID + 需要时结合块 API
- **稳定性**：高
- **用途**：扫描当前文档、回显来源
- **封装建议**：封装为 `documentContext.getCurrent()`

### 20. 读取块源码

- **Obsidian 常见能力**：读取某段文本片段
- **思源替代 API**：`/api/block/getBlockKramdown`
- **来源**：[`API_zh_CN.md`](../siyuan/API_zh_CN.md)
- **稳定性**：高
- **用途**：按块抽取原始文本，作为解析输入
- **封装建议**：不要直接操作 DOM 文本作为唯一数据源

### 21. 获取子块

- **Obsidian 常见能力**：读取标题下内容或结构化片段
- **思源替代 API**：`/api/block/getChildBlocks`
- **来源**：[`API_zh_CN.md`](../siyuan/API_zh_CN.md)
- **稳定性**：高
- **用途**：对某个文档节点递归扫描
- **封装建议**：适合分段扫描或局部扫描

### 22. 通过 SQL 读取块数据

- **Obsidian 常见能力**：Vault 索引、metadata cache 查询
- **思源替代 API**：`/api/query/sql`
- **来源**：[`API_zh_CN.md`](../siyuan/API_zh_CN.md)
- **稳定性**：高
- **用途**：批量查文档、查特定块、查属性关联、做索引
- **封装建议**：所有 SQL 统一放 repository，禁止散落在 UI 层

### 23. 文档树信息读取

- **Obsidian 常见能力**：遍历文件树
- **思源替代 API**：`/api/filetree/*` 相关接口
- **来源**：[`API_zh_CN.md`](../siyuan/API_zh_CN.md)
- **稳定性**：高
- **用途**：按文档、笔记本范围做扫描任务
- **封装建议**：文件树扫描与块扫描分开建 service

---

## F. 文档与块写入

### 24. 更新块内容

- **Obsidian 常见能力**：直接修改编辑器文本或文件内容
- **思源替代 API**：`/api/block/updateBlock`
- **来源**：[`API_zh_CN.md`](../siyuan/API_zh_CN.md)
- **稳定性**：高
- **用途**：如果未来需要写入标记、注释、学习结果
- **封装建议**：谨慎使用，避免插件过度改写用户正文

### 25. 插入块

- **Obsidian 常见能力**：插入注释、学习卡片、笔记模板
- **思源替代 API**：`/api/block/insertBlock` 或子块插入 API
- **稳定性**：高
- **用途**：插入学习记录块、生成复习文档
- **封装建议**：统一经 `blockWriter`

### 26. 创建文档

- **Obsidian 常见能力**：创建新笔记文件
- **思源替代 API**：`/api/filetree/createDocWithMd`
- **来源**：[`API_zh_CN.md`](../siyuan/API_zh_CN.md)
- **稳定性**：高
- **用途**：导出词单、生成复习文档、生成学习日报
- **封装建议**：仅在明确需要生成文档时使用，不作为默认存储方式

### 27. 写入文件

- **Obsidian 常见能力**：写 JSON、写 Markdown、写缓存文件
- **思源替代 API**：`/api/file/putFile` 或同类文件写入接口
- **来源**：[`API_zh_CN.md`](../siyuan/API_zh_CN.md)
- **稳定性**：高
- **用途**：导入导出、缓存文件、学习库备份
- **封装建议**：遵循官方建议，不直接用 Node `fs` 操作工作空间数据

---

## G. 属性与状态绑定

### 28. 绑定块状态

- **Obsidian 常见能力**：通过 frontmatter、cache 或自定义 metadata 标注状态
- **思源替代 API**：`/api/attr/setBlockAttrs`
- **来源**：[`API_zh_CN.md`](../siyuan/API_zh_CN.md)
- **稳定性**：高
- **用途**：记录块已扫描、块含学习词条、块关联状态
- **封装建议**：属性名统一前缀，如 `custom-ll-*`

### 29. 读取块状态

- **Obsidian 常见能力**：读取 metadata / frontmatter / cache
- **思源替代 API**：`/api/attr/getBlockAttrs`
- **稳定性**：高
- **用途**：回显块学习状态、局部过滤、增量扫描判断
- **封装建议**：读写必须经同一个 repository

### 30. 批量块属性操作

- **Obsidian 常见能力**：批量 metadata 更新
- **思源替代 API**：优先稳定单项接口；若后续确需批量能力，可评估补充 API 或 transaction
- **稳定性**：中
- **用途**：大批量扫描后的状态回写
- **封装建议**：先别依赖补充 API，等性能瓶颈出现再引入

---

## H. 学习数据检索与统计

### 31. 统计学习词条数量

- **Obsidian 常见能力**：遍历本地缓存或索引
- **思源替代 API**：优先插件私有数据读取，必要时结合 `/api/query/sql`
- **稳定性**：高
- **用途**：学习中心统计卡片、待复习总量
- **封装建议**：把统计缓存作为派生数据，不要当主数据源

### 32. 按来源文档回查

- **Obsidian 常见能力**：根据文件路径回查来源
- **思源替代 API**：记录 `rootID`、`blockID`，再用 SQL 或打开文档 API 回查
- **稳定性**：高
- **用途**：词条详情跳回出处
- **封装建议**：存来源时必须保存足够上下文字段

### 33. 全库扫描索引

- **Obsidian 常见能力**：基于 vault 全局索引
- **思源替代 API**：`/api/query/sql` + `/api/filetree/*` + 块扫描
- **稳定性**：高
- **用途**：按笔记本或文档集合重建候选词索引
- **封装建议**：先做任务化处理，不要在 UI 线程同步扫全库

---

## I. 导航与回跳

### 34. 打开来源文档

- **Obsidian 常见能力**：open file / open leaf
- **思源替代 API**：`openTab()` 或 `openMobileFileById()`
- **稳定性**：高
- **用途**：从词条详情跳回原文
- **封装建议**：统一由导航服务根据平台判断

### 35. 跳到具体块

- **Obsidian 常见能力**：跳到文件内具体位置
- **思源替代 API**：`openTab({ doc: { id } })` 直接使用块 ID
- **稳定性**：高
- **用途**：词条详情跳到具体块位置
- **封装建议**：优先保存块 ID，而不是只保存文档 ID

---

## J. 不建议首版强依赖的 API 路径

### 36. 深层 DOM 改写

- **替代路径**：优先用块菜单、Dialog、主 Tab
- **原因**：版本脆弱，难维护
- **建议**：若必须做高亮，也要在独立 `protyle-enhancer.ts` 中实现

### 37. 非开放补充 API 主流程依赖

- **替代路径**：优先稳定 API + repository 组合
- **原因**：升级风险高
- **建议**：只在后期性能优化或边缘功能中评估使用

### 38. 直接 `fs` 操作思源数据目录

- **替代路径**：使用 `/api/file/*`
- **原因**：官方文档已明确不建议，可能影响同步与数据完整性
- **建议**：作为硬约束写进工程规范

---

## 4. 推荐适配层结构

```text
src/adapters/
├── plugin-gateway.ts
├── kernel-gateway.ts
├── experimental-gateway.ts
├── protyle-adapter.ts
├── navigation.ts
└── repositories/
    ├── settings-repository.ts
    ├── learning-repository.ts
    ├── block-state-repository.ts
    └── scan-repository.ts
```

### `plugin-gateway.ts`

负责封装：

- `addTopBar`
- `addTab`
- `openTab`
- `openMobileFileById`
- `showMessage`
- `loadData`
- `saveData`
- `eventBus`

### `kernel-gateway.ts`

负责封装：

- `/api/query/sql`
- `/api/attr/*`
- `/api/block/*`
- `/api/filetree/*`
- `/api/file/*`

### `experimental-gateway.ts`

负责封装：

- 来自 [`API_补充文档.md`](../开发参考文档/API/API_补充文档.md) 的接口
- 明确标记 experimental
- 每个调用都写注释说明替代方案与风险

---

## 5. 首阶段必须落地的 API 组合

M1 最小闭环建议只用以下 API：

### 插件 API

- `Plugin.onload`
- `Plugin.onunload`
- `Plugin.loadData`
- `Plugin.saveData`
- `Plugin.addTopBar`
- `Plugin.addTab`
- `openTab`
- `showMessage`

### 内核 API

- `/api/query/sql`
- `/api/block/getBlockKramdown`
- `/api/attr/getBlockAttrs`
- `/api/attr/setBlockAttrs`

只用这一组 API 就足够跑通：

- 插件启动
- 打开学习中心
- 扫描当前文档
- 生成候选词
- 保存学习状态
- 回显块关联状态

这也是最稳的第一阶段技术边界。

---

## 6. 第二阶段建议增加的 API 组合

M2 再引入：

- `Dialog`
- 块菜单事件 `click-blockicon`
- 标题菜单事件 `click-editortitleicon`
- `/api/filetree/createDocWithMd` 如需导出或生成复习文档
- `/api/file/*` 如需备份导入导出

这样可以补齐：

- 词条详情
- 文档级学习动作
- 批量学习文档
- 轻量导入导出

---

## 7. 风险备注

### 风险 1

若未来为了性能过早引入补充 API，会把系统复杂度拉高。

### 风险 2

若业务层直接写 SQL 或直接调 `fetchPost`，后期很难统一重构。

### 风险 3

若把块属性当成完整学习库，会导致统计、去重、复习调度极其混乱。

因此这份 API 映射表真正想强调的，不只是“用哪个 API”，而是“哪些 API 应该只放在什么层”。

---

## 8. 下一步最值得补的文档

如果继续细化，下一份最有价值的文档是：

1. `数据模型设计.md`
   - 定义 settings、entry、reviewRecord、blockState 字段
2. `M1 实施拆解.md`
   - 把第一里程碑拆成按文件执行的开发顺序

这两份文档会直接把规划推进到可编码状态。
