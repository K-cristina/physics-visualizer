# B2-02 Independent Review — 六个强制设计挑战审查（D-1 ~ D-6）

- 审查对象：B2-02 设计稿 @ `033634f`，文件 `B2-02-decision-log.md`
- 判定口径：✅ 明确决定 + 代码证据支持 / ⚠️ 决定成立但有保留 / ❌ 决定缺失或与代码冲突
- 证据：`logs/source-spot-check.log`、`logs/consistency-check.log`、独立阅读的 `src/**`

## D-1 — Incline IR 权威来源 ✅

任务卡 7 个子问题逐项核对：

| 子问题 | 设计稿回答 | 独立核对 |
|---|---|---|
| 1. 哪些是原始事实 | 数值一律来自 `givens[].value/unit`；质量 m 仅外力题出现，光滑/摩擦题写死 1 是显式派生默认 | ✅ 与 `incline.ts:96-103,215-221` 一致 |
| 2. 哪些可派生 | `geometry.params.angle/length` 是 `givens.theta/L` 派生视图；`stageGraph`、`slopeAngle/tangent` 等 | ✅ build 由 givens 重建 line（:223-228），符合 |
| 3. 哪些由 Recipe 决定 | stageGraph/事件优先级/最大距离标量等，逐条须有 Transformation 与来源 | ✅ 映射表逐条列出 |
| 4. 哪些应由 IR 驱动 | `geometry/forces/constraints/candidateEvents` 的 `id/type/geometryId/side` | ✅ 目标规则清晰 |
| 5. IR 与派生冲突如何处理 | 同一事实双声明不一致 → 构建失败并列两侧值 | ✅ R-2 明确 |
| 6. 是否存在静默覆盖 | 明确当前 incline 校验后硬编码（forces :249、constraints=[] :250、events :327/331-332），禁止静默覆盖 | ✅ 独立核实一致，未伪装为已修复 |
| 7. 如何验证一致性 | Contract Test 对三 incline 检查「硬编码值 == IR 绑定值 或 在显式派生清单」 | ✅ 可测 |

**关键正面点**：设计稿明确「不能以让所有字段都被消费为设计目标」，且未把当前硬编码写成已驱动。符合任务卡 D-1 红线。

## D-2 — 初始条件权威来源 ✅

- 明确列出 `applyUserCorrections()` 同时写 4 处：`givens[]`、`bodies[ball_001].initial.velocity`、`initialConditions[ball_001].velocity`、`geometry[ground].params.y`（`corrections.ts:49-136`）。独立逐行核实无误。
- **明确否定错误表述**「补参只更新 initialConditions」——符合任务卡「必须避免错误声称」。
- 权威判定：运行时初值 = `bodies[].initial`，`initialConditions` 为兼容投影，无 build 读取（B2-01 consumer-search.log:949-955 独立复核一致）。
- 目标规则：补参顺序 givens → bodies.initial → 派生 params.y/initialConditions；冲突以 bodies 为准并输出诊断；Contract Test 断言两者一致。
- 未把 `initial.q`（场景广义坐标）伪装成 IR 直接映射——准确。

## D-3 — ScenarioRecipe.outputs() ✅

- 明确保留为正式接口（`registry.ts:66`），承认 src 内 `.outputs(` 命中 0 但测试可能调用——诚实，未擅自删除。
- 唯一来源：`outputs(ir)` 定义，`build()` 引用它；指出 incline 当前 build（:254/352/416）与 outputs（:449/490/529）重复两份——独立核实一致。
- `targets → ModelOutputDef` 规则明确；未知 target.id 显式失败（替代当前 flatMap 静默丢弃，:428-431）。
- 明确 `outputs` 不被物理内核读取（model/types.ts:236），仅 solveTargets 消费。

## D-4 — ModelOutputSource.order ✅

- 语义准确：`first`/`last` 在同类 eventType 中按发生顺序取，默认 `first`（solve.ts:41-51 的 `eventOf` 独立确认）。
- 支持的 source.kind 与代码一致：`event_time`(108)、`scalar`(166)、`state_q`(154)、`body_state`（经 frameOf :142/166 传入）；明确三个不支持分支 `event_position`(112)、`event_speed`(127)、`event_acceleration_magnitude`(137) 未传 order——独立逐行核实**完全一致**。
- 多匹配处理：不支持分支视为单匹配，Contract Test 标 `AMBIGUOUS_EVENT_SELECTION`，人工决定扩展或收紧；不新增排序代码（因改类型被任务禁止）。
- 未把「声明但部分不生效」模糊成「order 全部支持」——符合任务卡红线。

## D-5 — geometry.params ✅

- 逐场景逐键给出 INPUT/DERIVED/METADATA 判定表，覆盖 projectile/spring/connection/incline。
- 明确当前只有 `projectile.ts:228` 真读 `params.y`（独立 grep 确认唯一读取点），其余 params 在 build 硬编码（spring :216-222、connection :229-237）。
- degree→rad 显式转换、冲突检查、缺省具名规则清晰。
- 未把硬编码重写误写成契约消费——准确。

## D-6 — 场景 ID 与文档一致性 ⚠️（P3 行号偏差）

- 运行时权威：代码 id（`incline.block_slide` 等，`incline.ts:35-37` 独立确认）正确。
- 文档现状：`docs/project-context/PRODUCT.md:51-53` 写旧名 `incline.smooth/friction/applied`——**设计稿写 `PRODUCT.md:48-53`，实际路径与行号为 `docs/project-context/PRODUCT.md:51-53`**。文件名与场景名结论正确，仅引用行号/路径层级有偏差（P3，不影响契约决策）。
- 不加兼容别名（任务禁止、避免第二套契约）——正确。
- 仓库外消费者标 UNKNOWN（承接 B2-01 OQ-5）——诚实。

## 综合判定

| 挑战 | 结论 | 严重程度 |
|---|---|---|
| D-1 | ✅ DECIDED + 实施 DEFERRED，7 问全答 | 无 |
| D-2 | ✅ DECIDED + 实施 DEFERRED，否定错误表述 | 无 |
| D-3 | ✅ DECIDED + 实施 DEFERRED，单一来源 | 无 |
| D-4 | ✅ DECIDED + 新排序 DEFERRED，语义与代码一致 | 无 |
| D-5 | ✅ DECIDED + 实施 DEFERRED，逐场景判定 | 无 |
| D-6 | ⚠️ DECIDED + 文档修订 DEFERRED，决策正确 | P3（引用行号偏差） |

**任务卡 §10 第 10 条满足**：六个挑战均有明确决定（DECIDED）或有理由的延期（DEFERRED 仅针对实施，设计口径未决）。所有 DEFERRED 均标注「需另行审批最小代码改造」，未越权实施。

**全局防隐式丢弃规则 R-1~R-8**（decision-log §7）逐条对应到 ProblemIR 契约、映射 JSON 与 Contract Test Hint，覆盖完整。
