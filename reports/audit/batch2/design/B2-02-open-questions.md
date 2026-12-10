# B2-02 — Open Questions（数据契约设计）

- 性质：需人工确认或后续正式批准的事项；本设计**不裁决**、不实施
- 基线：`5931c07`（branch `batch2`）
- 状态说明：`TO BE DECIDED` = 需要人工作出取舍；`UNKNOWN` = 当前证据不足；`DEFERRED` = 设计结论已定但实施需另行批准
- 关联：B2-01 `open-questions.md` OQ-1~OQ-6、`docs/project-context/DECISIONS.md` T-2/T-4/T-5

## OQ-D1 — Incline 候选事件词表是否改造

- 现象：三 incline recipe 的 IR `candidateEvents` 声明 `release`/`reach_position`，经 `bridge.ts:39-42,128-138` 可翻译；build 实际使用扩展事件 `LINE_END`（及摩擦题 `TURN_AT_REST`），`incline.ts:230-240,313-328,389-396`。
- 设计已定：id/type 必须从 IR 绑定；不匹配时须显式登记派生，禁止静默硬编码（D-1、映射 JSON `T-06`）。
- 待人工确认：是否把 IR 事件类型改为 `LINE_END`/`TURN_AT_REST`（需扩 `CandidateEventIR.type` 与 `EVENT_TYPE_MAP`），还是保留现有 IR 类型并在 recipe 内记录派生关系。
- 状态：`TO BE DECIDED`；实施 `DEFERRED`。

## OQ-D2 — 派生关系是否需要进入类型层

- 现象：本设计用文档字段 `Transformation` / `targetRule` / `derivedWithConflictCheck` 表达权威与派生；当前 TypeScript 接口没有 `authority` / `derivedFrom` 字段。
- 待人工确认：后续是否允许给 IR/Config 增加显式来源元数据（会改现有接口，本任务禁止），还是维持“设计文档 + Contract Test”作为唯一约束载体。
- 状态：`TO BE DECIDED`；若不允许改接口，则所有派生规则只能由测试与评审保证。

## OQ-D3 — `order` 未支持分支的最终处理

- 现象：`event_position`、`event_speed`、`event_acceleration_magnitude` 未声明/未传 `order`（`solve.ts:111-140`）。
- 设计已定：先按“单匹配事件”定义目标契约，多匹配由 Contract Test 标 `AMBIGUOUS_EVENT_SELECTION`（D-4）。
- 待人工确认：未来是扩展 `ModelOutputSource` 给三个分支加 `order`，还是收紧场景事件定义以确保唯一匹配。
- 状态：`TO BE DECIDED`；本轮不实现新排序行为。

## OQ-D4 — 场景名称文档修订

- 现象：`PRODUCT.md:48-53` 的三个 incline 名称与 `registry.ts`/`incline.ts:35-37` 不一致。
- 设计已定：代码 id 为运行时权威，不新增兼容别名（D-6）。
- 待人工确认：文档是改为代码 id，还是保留展示名并显式标注“非契约 id”；仓库外是否有消费者依赖旧名仍 `UNKNOWN`（B2-01 OQ-5）。
- 状态：`TO BE DECIDED`（文档修订需另立任务）。

## OQ-D5 — `ScenarioRecipe.outputs()` 的外部消费者

- 现象：`src/**` 中 `.outputs(` 调用命中 0（仅 `capability.ts:86` 注释）；测试可能直接调用，B2-01 审计只覆盖 `src` 运行时。
- 设计已定：保留接口并作为唯一映射来源（D-3）。
- 待人工确认：是否存在仓库外插件/调用方；若没有，未来是否允许把接口改为私有实现细节。
- 状态：`UNKNOWN`；本设计不删除、不改签名。

## OQ-D6 — `source.images` 的后续语义

- 现象：`ParseRequest.images → LlmRequest.images` 被 LLM 解析路径消费；IR 的 `source.images` 仅被 `validate.ts:420` 校验，无下游消费者（B2-01）。
- 待人工确认：是否应在 UI 或渲染层显示原图，还是继续作为纯溯源元数据。
- 状态：`TO BE DECIDED`；当前显式列入“不映射 ModelSceneConfig”。

## OQ-D7 — `relations` / `motionStages` 是否升级为模型权威

- 现象：两者由 recipe 骨架生产、仅被 `validate.ts` 校验；`stageGraph`、`forces`、`constraints` 由 recipe 直接硬编码/派生（B2-01 §4，`logs/code-facts.log:1296-1302`）。
- 待人工确认：未来是否让 `relations` 驱动桥接、`motionStages` 驱动 `stageGraph`，还是永久作为候选元数据。
- 状态：`TO BE DECIDED`；本设计按 `VALIDATION_ONLY` 登记，不赋予权威。

## OQ-D8 — 同一 Config 两次仿真的结果一致性

- 现象：`problemPage.ts:503-508` 与 `:414` 对同一 config 各仿真一次，答案用第一份、画面用第二份（`DECISIONS.md T-4`）。
- 与数据契约的关系：本设计定义 Config 字段语义，但未规定“结果只算一次”；两次结果一致性没有代码层保证。
- 状态：延续 `T-4`，`TO BE DECIDED`；不属 B2-02 实施范围，不得在本轮合并仿真。

## OQ-D9 — 延期实施项的批准顺序

- 现象：D-1~D-5 的设计结论需要改 recipe/build/补参/测试；D-6 需要改文档；任务卡 §6 禁止本轮改代码。
- 待人工确认：哪些 DECIDED 项进入下一批次、是否先补 Contract Test、是否按 Recipe 分片实施。
- 状态：`TO BE DECIDED`；项目负责人批准数据契约设计后才可启动最小代码改造（任务卡 §9）。

## 通用边界

- 以上问题不改变 B2-02 已形成的 D-1~D-6 设计结论；任何实施都必须重新核对当前 `src/**`，并重跑审计/契约验证。
- 未取得运行期、DOM 或真实浏览器证据前，不把静态设计推断写成已验证行为。
- PHYS-001 Canonical SHA 漂移、Scene JSON 是否存在（T-2）、answerFormat 运行期环等既有登记均未被本设计改写。
