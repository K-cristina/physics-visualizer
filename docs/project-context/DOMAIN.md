# DOMAIN.md — 领域模型与术语

- 生成日期：2026-12-10
- 主要证据：`reports/audit/batch1/B1-03-contracts.md`（含 `B1-03-contracts.json`、`logs/B1-03-evidence.log`）、`B1-01-project-structure.md`、`B1-02-data-flow.md`
- 代码基线：`b41dff8d3990637380f1171033a26d1ae007cf9d`

## 适用范围

描述当前代码中实际存在的物理题面领域对象、字段语义与名称陷阱，供解析、桥接、求解改动前对齐术语。不定义产品需求（见 `PRODUCT.md`），不列模块依赖（见 `DEPENDENCY-RULES.md`）。

不适用：物理教材层面的概念解释；仓库中不存在的 `geometries`、`ModelState`、`ProblemIR.events`、`Scene JSON` 运行时类型。

## 一、核心对象与真实符号

| 领域概念 | 代码中的实际符号 | 定义位置 | 证据化职责 |
|---|---|---|---|
| 题面结构化结果 | `ProblemIR`（任务文档称 `ProblemIR`，代码同） | `src/problem/types.ts:250` | 由 `src/problem/parser/assemble.ts:24 assembleProblemIR()` 统一装配；规则与 LLM 共用骨架；由 `builder.ts:19 buildSceneConfig()` 消费 |
| 场景能力声明 | `ScenarioCapability` / `ScenarioRecipe` | `src/problem/scenarios/registry.ts:59-67` | `defineCapability()` 给出必抽量/问项/假设/原语；六个内置 recipe 注册进 `registry.ts:122-132` |
| 可执行场景配置 | `ModelSceneConfig` | `src/model/types.ts:219-238` | 由 recipe `build()` 或 `src/legacy/adapters.ts:252 legacySceneToModelConfig()` 产出；`src/model/simulator.ts:160 simulateConfig()` 消费 |
| 仿真状态 | **代码无 `ModelState` 符号**；实际为 `ModelPhysicsState`（`src/model/types.ts:37`）与 `ModelStatePatch`（`:293`） | 同上 | `simulator.ts:281-324` 产出；`applyModelPatch()`（`:87`）更新 |
| 帧 | 两套：`SimulationFrame`（legacy，`src/legacy/types.ts:30`，继承 `PhysicsState`:17）；模型帧 `ModelPhysicsState`（`model/types.ts:37`） | 同上 | golden PHYS-001 用 legacy 形状，PHYS-002 用模型形状；`modelStateToLegacyState()`（`legacy/adapters.ts:340`）为有损显式转换，丢弃 `q`/`scalars`/`bodies`（B1-03 F-09） |
| 事件 | `CandidateEventIR`（`problem/types.ts:190`）、`ModelEventDef`（`model/types.ts:155`）、`ModelSimulationEvent`（`:330`）、legacy `SimulationEvent`（`legacy/types.ts:32`） | 同上 | 候选声明 → 可执行定义 → 已发生记录，三层形状不同；事件类型词表跨三层不一致（B1-03 F-11） |
| 答案 | `TargetAnswer`（`problem/solve.ts:20-29`） | 同上 | `{id,label,value,unit,basis,typed?}`；`value` 为数值，`typed` 可为 boolean/symbolic/vector（B1-03 §2.9） |
| 对外 Scene JSON | **代码中不存在** | `src/problem/types.ts:8` 仅有注释 | 见 `T-2`；运行时无序列化器、无端点 |

任务文档中的 `geometries`、`ModelState`、ProblemIR 的 `events` 三个名称在代码中不存在：实际分别是 `ProblemIR.geometry`（单数，`types.ts:278`）、`ModelPhysicsState`/`ModelStatePatch`、`ProblemIR.candidateEvents`（`types.ts:284`）。`ModelSceneConfig.events`（`model/types.ts:235`）才是可执行事件声明。（B1-03 F-01）

## 二、领域分层与真实数据流语义

| 层 | 输入 → 输出 | 关键符号 | 领域职责边界 |
|---|---|---|---|
| 抽取层 | 题面 → `ProblemExtraction` / `ScenarioExtractionFacts` | `src/problem/parser/rule.ts:123 RuleProblemParser`、`parser/llm.ts:514 LlmProblemParser`、`parser/chain.ts:25 ParserChain`、`parser/assemble.ts:24 assembleProblemIR()` | 只产出事实与候选声明；提示词明确「只抽取、不解題」（`llm.ts:173,234`）；B1-02 §4.5 未发现 LLM 输出最终物理量 |
| 校验/补参 | `ProblemIR` → status / unknowns / revisions | `src/problem/validate.ts:685 validateProblemIR()`、`:709 assessProblemIR()`、`src/problem/unknowns.ts:buildUnknownFields()`、`src/problem/corrections.ts:44 applyUserCorrections()` | 缺参不抛错，写 `missing_information`；补参在 `corrections.ts:113-136` 重建部分物理初值（B1-02 §4.6） |
| 构建层 | `ProblemIR` → `ModelSceneConfig` | `src/problem/builder.ts:19 buildSceneConfig()`、`src/problem/bridge.ts:181-204 inspectBridge()`、各 `scenarios/*.ts` 的 `build()` | IR → 模型的封闭词表映射；不可翻译显式拒绝（`BR-4`） |
| 物理内核 | `ModelSceneConfig` → `ModelSimulationResult` | `src/model/simulator.ts:160 simulateConfig()`、`:281 runModelConfigSimulation()`、`:87 applyModelPatch()` | 按 stage 取 motion/event，RK4 积分、二分定位事件、产出 `frames/events/meta` |
| 求解层 | 结果 → 答案 | `src/problem/solve.ts:192 solveTargets()`、`src/problem/answerValue.ts:castAnswerValue()`、`src/problem/exactForm.ts:toExactForm()` | 只按 `ModelOutputDef.source` 从结果取值，不做物理计算（`solve.ts:3-5`） |

## 三、核心领域对象

1. **`ProblemIR`（`src/problem/types.ts:250`）**：题面结构化 IR。B1-03 §1/§2.1 记录 `schemaVersion:"1.0"`、`sceneId`、`questionId`、`source`、`scenario`、`frame`、`givens`、`bodies`、`geometry`、`relations`、`constraints`、`forces`、`initialConditions`、`motionStages`、`candidateEvents`、`unknowns`、`targets`、`outputSpec`、`validation`、`parseMeta`、`status`、`revisions?`。生产者在 `parser/assemble.ts:24` 与 `corrections.ts:44`；消费者在 `builder.ts:19`、`validate.ts`、`solve.ts`、`problemPage.ts:478-529`。
2. **`ModelSceneConfig`（`src/model/types.ts:219-238`）**：可执行配置。`frame`、`environment{gravity,airResistance,groundY}`、`bodies`、`geometry`、`forces`、`constraints`、`initial`、`stageGraph`、`events`、`outputs?`。`outputs` 注明「物理内核不读取」（`types.ts:236`）；B1-03 §2.4 记录 `units` 无运行时消费者、`airResistance` 内核未消费。
3. **`ModelPhysicsState`（`src/model/types.ts:37-47`）**：仿真状态与帧。`time`、`body`、`stageId`、`q`、`activeConstraints`、`forces`、`scalars`、`bodies?`（B1-03 §2.5）。初始帧的 `forces` 由 `simulator.ts:35-50` 以 `h=0` 走一步补齐。
4. **事件三层形状**：`CandidateEventIR`（`problem/types.ts:190`，候选声明，`verification` 只能是 `"pending_physics"`）、`ModelEventDef`（`model/types.ts:155`，可执行事件声明）、`ModelSimulationEvent`（`model/types.ts:330`，已发生事件）；另有 legacy `SimulationEvent`（`legacy/types.ts:32`）。B1-03 §2.8 / F-11 记录事件类型词表跨三层不一致，`legacy/simulator.ts:103` 用 `as EventType` 断言。
5. **`TargetAnswer`（`src/problem/solve.ts:20-29`）**：`{id,label,value,unit,basis,typed?}`。`value` 与 `typed` 双表示；`typed` 由 `castAnswerValue()` 依据输出声明生成（B1-03 §2.9）。
6. **`PhysicsScene`（`src/scene/types.ts:33`）**：旧场景形状，由 `src/scene/sceneConfig.ts:28 buildScene()` 构造 PHYS-001 默认场景；经 `legacy/adapters.ts:252` 进入新内核（B1-01 §二、§七）。

## 四、单位、坐标系与常量口径

- `ProblemIR.frame` 声明 `units:"SI"`、`originAnchor`、`xAxis`、`yAxis`、`gravityDirection`、`groundYExpr?`；`origin` 缺省时多处兜底 `{x:0,y:0}`（B1-03 §2.1）。
- `ModelSceneConfig.frame` 的 `id` 固定为 `"world-xy-y-up"`；`gravityDirection` 被复制但不参与力学计算，内核使用 `environment.gravity`（B1-03 §2.4、F-05）。
- 单位换算在 `src/problem/parser/units.ts`：`normalizeUnit()`；不认识单位时「数值原样、单位取 fallback」（`units.ts:51-53`，B1-02 §4.3）。
- 隐式默认值（非推测，代码中显式）：质量 `1` kg（`projectile.ts:394-395`）、`dt=0.001` 与 `maxDuration=20`（`simulator.ts:168-169`）、接触侧 `unilateral-outer`（`bridge.ts:162-164`）、事件 `restitution=0`（`events.ts:733`，B1-02 §4.3 / B1-03 §5.3）。
- LLM 单位识别失败时 `siValue = given`、`siUnit = fallback`（`llm.ts:392-397`）：数值与单位可能来自不同依据，无告警（B1-02 §4.4）。这是已证实的结构事实，风险等级判断见原报告；不在本文件解决。

## 五、IR 声明的实际消费范围

B1-03 §3 的矩阵结论：`geometry`、`forces`、`constraints`、`candidateEvents` 对 `projectile` / `connection` / `spring` 是真实输入；`incline.smooth` / `incline.friction` / `incline.applied` 三个 recipe 通过 `inspectBridge()` 校验声明后，在 `build()` 内硬编码力、约束与事件。示例：`incline.ts:250` 约束 `[]`、`:249` 仅 `force.gravity`、`:230-237` 硬编码 `LINE_END_TYPE`。

因此「IR 是唯一对外契约」的说法（B1-02 §3.3）与「重点字段并非全链路等价契约」（B1-03 §3）是不同口径，登记为 `T-5`；本文件不裁决，也不把硬编码写成已修复问题。

## 六、Golden 与领域数值口径

- `tests/golden/PHYS-001-baseline.json` 为 legacy flat 帧形状，`PHYS-002-baseline.json` 为模型 nested 形状（B1-03 §2.7）。
- PHYS-001 Canonical SHA 实测 `4df2d202…` ≠ 基线 `ceeea14e…`，但数值比较 `equal=true`、`diffs=0`、`maxAbsDiff=3.552714e-15`、`epsilon=1e-6`（B1-05 §0）。**漂移仍存在**，不得写成已一致；SHA 当前只记录不参与 pass/fail。
- 历史根因材料：`reports/audit/batch0-baseline/PHYS-001-drift-root-cause.md`；原始证据在 `reports/audit/batch0-baseline/logs/`。本文件不重做判定。

## 七、UNKNOWN / TO BE DECIDED

- UNKNOWN：`Scene JSON` 是否存在计划中的对外 schema（B1-03 F-16）；`source.images` 的 IR 内语义（题面图片实际走 `ParseRequest.images → LlmRequest.images`）；`SceneStatus` 中 `parsed` / `validation_failed` 无生产者；`CandidateEventIR.trigger` 无消费者；`ModelFrame.candidates` 无生产/消费代码（B1-03 §5.4）。
- UNKNOWN：`BENCHMARK_FORCE_TYPE_MAP` 的 `centripetal` 落点不在 `IR_FORCE_KINDS`（B1-02 §4.4 UNKNOWN-3）。
- TO BE DECIDED：`T-2` Scene JSON 口径、`T-5` IR 契约覆盖口径；incline 硬编码是否应改为读 IR 声明属于架构争议，本文件不提出修改指令。
