# siyuan-language-learner 实施计划可行性评估（M1-M4）

**评估对象**：[`siyuan-language-learner-实施计划.md`](siyuan-language-learner/docs/siyuan-language-learner-实施计划.md:1)

**补充参考**：[`siyuan-language-learner-熟练度标记方案.md`](siyuan-language-learner/docs/siyuan-language-learner-熟练度标记方案.md:1)

---

**🎯 总体结论**

整体可行，但按原计划在 M3-M4 存在多项高复杂度与跨系统依赖（文档双向同步、移动端适配、AnkiConnect、AI 词典、TTS 多后端、统计图表等）。建议将 M3-M4 中的“可选/高风险”功能以验证性任务前置，并将“默认交付”限定为 M1-M2 的稳定闭环；M3-M4 以“可选增强”推进。

---

**🧠 分阶段可行性评估**

**M1（阶段1-5）可行性：高**

- 结构分层清晰，核心链路（解析 → 存储 → 渲染 → 交互）闭环完整。
- 依赖均为常规前端库（Svelte/Vite/Dexie/ac-auto），不存在明显不可行点。
- 关键风险在“阅读渲染性能”和“Protyle 文本提取准确性”，但方案中已有缓存/虚拟化与分层设计可控（见渲染与性能方案 [`siyuan-language-learner-实施计划.md`](siyuan-language-learner/docs/siyuan-language-learner-实施计划.md:972)）。

**M2（阶段6-8）可行性：中-高**

- 词典系统、复习系统与“基于思源文档的书籍管理”均可在现有插件 API 与内核 API 范围内实现。
- 书籍管理改为“文档属性驱动”后，风险点转向“文档属性一致性与重分页触发策略”。
- 词典多来源整合与复习算法持久化一致性仍是主要复杂度。
- 若词库规模增大，词库列表与筛选需提前验证性能（计划中已提出分页/虚拟化建议）。

**M3（阶段9-10）可行性：中**

- 多语言解析器本身可行，但涉及较重依赖（kuromoji/jieba）与词典数据体积（计划中已提示按需加载与缓存，见 [`siyuan-language-learner-实施计划.md`](siyuan-language-learner/docs/siyuan-language-learner-实施计划.md:941)）。
- “思源深度集成”中包含 **文档双向同步**、**自动扫描高亮**、**多 Protyle 兼容**，属于高风险项，建议先完成“可读不写”的只读集成，再逐步开放写入与同步（双向同步见 [`siyuan-language-learner-实施计划.md`](siyuan-language-learner/docs/siyuan-language-learner-实施计划.md:972)）。
- “熟练度高亮”方案本身可行，但需重点验证 Protyle DOM 的范围高亮兼容与性能，详见补充方案中的 CSS Highlight 机制与范围管理风险（[`siyuan-language-learner-熟练度标记方案.md`](siyuan-language-learner/docs/siyuan-language-learner-熟练度标记方案.md:63)）。

**M4（阶段11-12）可行性：中-低**

- TTS/Anki/统计/移动端/发布是多个独立子系统并行上线，建议拆分为多次迭代交付。
- AnkiConnect、外部 AI 词典、TTS 外部 API均涉及外部依赖与网络策略；应设为“可选能力”，默认关闭并提供配置与异常降级路径。
- 移动端交互（无 hover、触控替代）需要专门设计与验证，不宜与发布准备并行推进。

---

**⚠️ 关键风险与前置验证建议**

1. **Protyle 实时高亮与性能**
   - 影响：大文档性能、Range 生命周期、编辑中 DOM 变化。方案 B 的风险与处理策略已列出（[`siyuan-language-learner-熟练度标记方案.md`](siyuan-language-learner/docs/siyuan-language-learner-熟练度标记方案.md:607)）。
   - 建议：在 M1 末设置“高亮 PoC”验证，验证点：Range 数量上限、滚动性能、编辑冲突。

2. **文档双向同步**
   - 影响：数据一致性与冲突处理；需要明确“单向优先级”和冲突合并规则。
   - 建议：先做“只读同步”（IndexedDB → 思源文档）并加开关；回写延后。

3. **多语言解析依赖体积**
   - 影响：插件体积与首次加载体验。计划已明确按需加载，但需验证资源存储与缓存策略（[`siyuan-language-learner-实施计划.md`](siyuan-language-learner/docs/siyuan-language-learner-实施计划.md:941)）。

4. **外部系统依赖（Anki/TTS/AI 词典）**
   - 影响：不可控失败、网络限制、API 变动。
   - 建议：默认关闭 + 明确错误提示 + 可在设置中单独启用。

5. **统计图表与移动端适配**
   - 影响：引入重依赖与 UI 复杂度，可能影响包体积与维护。
   - 建议：统计先做“表格/简图”版本，图表库延后；移动端设为独立里程碑。

---

**🛠️ 调整建议（不改变总体方向，仅调整节奏）**

1. **新增“可行性验证门槛”**
   - M1 结束前新增两个验证条目：
     - Protyle 高亮 PoC（基于方案 B）
     - Dexie 大规模词条（>1w）查询性能验证

2. **拆分 M3 的“深度集成”**
   - 先完成“只读集成（菜单/跳转/扫描）”，再进入“写入/同步”。

3. **将 M4 拆为两个增量**
   - M4A：TTS + CSV 导入导出 + 简版统计
   - M4B：AnkiConnect + AI 词典 + 移动端 + 发布

4. **设置“可选功能默认关闭”**
   - 外部 API、同步、自动扫描、高亮烘焙均默认关闭，避免首发体验不稳定。

---

**✅ 可行性结论（简要）**

- **M1-M2：可行，建议按计划执行。**
- **M3：可行但需先行验证与拆分“只读/写入”。**
- **M4：可行但建议拆分为两个迭代，并将外部依赖设为可选能力。**

---

**📎 参考**

- [`siyuan-language-learner-实施计划.md`](siyuan-language-learner/docs/siyuan-language-learner-实施计划.md:1)
- [`siyuan-language-learner-熟练度标记方案.md`](siyuan-language-learner/docs/siyuan-language-learner-熟练度标记方案.md:1)
