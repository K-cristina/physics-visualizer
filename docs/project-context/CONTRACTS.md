# CONTRACTS.md — 类型与接口契约

- 生成日期：2026-12-10
- 主要证据：`reports/audit/batch1/B1-03-contracts.md` 与 `B1-03-contracts.json`（含 `logs/B1-03-evidence.log`、`logs/B1-03-scan.mjs`）；交叉参考 `B1-01`、`B1-02`、`B1-04`
- 代码基线：`b41dff8d3990637380f1171033a26d1ae007cf9d`

## 适用范围

列出当前代码中**可追溯的生产者/消费者关系**、字段默认值与类型不一致处。用于改动 `ProblemIR`、`ModelSceneConfig`、状态/帧/事件、求解输出时确认契约边界。不替代逐字段机器可读结果（见 `B1-03-contracts.json`）。

不适用：未实现的对外 JSON schema（当前代码中不存在，见 `T-2`）；运行时行为推断。

分类口径：`[证实]` 同时有生产者与业务消费者；`[无消费者]` 只有声明/校验；`[默认]` 由默认值补齐；`[未确认]` 语义或运行时行为无法确认。

## 一、核心类型与生产者/消费者

| 类型 | 定义位置 | 主要生产者 | 主要业务消费者 | 分类 |
|---|---|---|---|---|
| `ProblemIR` | `src/problem/types.ts:250` | `parser/assemble.ts:24-99`；`corrections.ts:44-172` | `builder.ts:19-35` → recipe；`validate.ts`；`solve.ts`；`problemPage.ts:478-529` | [证实] |
| `ScenarioRecipe` | `src/problem/scenarios/registry.ts:59-67` | 六个内置 recipe + `registerScenario()` | `builder.ts`、`parser/assemble.ts`、`capability.ts`、`llm.ts`；`outputs()` 仅测试调用 | [证实] / `outputs()` [无消费者]（运行时） |
| `ModelSceneConfig` | `src/model/types.ts:219-238` | 四个 recipe 的 `build()`；`legacy/adapters.ts:252-276` | `model/simulator.ts:160-180`；`render/modelScene.ts`；`problem/solve.ts` | [证实] |
| **代码无 `ModelState`** | 实际为 `ModelPhysicsState`（`model/types.ts:37`）与 `ModelStatePatch`（`:293`） | `simulator.ts:281-324`、`applyModelPatch`（`:87-136`） | `eventSystem.ts`、`motions.ts`/`forces.ts`/`constraints.ts`、`solve.ts` | [证实] |
| `ModelOutputDef` / `ModelOutputSource` | `model/types.ts:212` / `:171` | recipe 的 `outputsFor/outputsOf` | `problem/solve.ts:100-205` | [证实] |
| 帧（两套） | legacy `SimulationFrame`（`legacy/types.ts:30`，继承 `PhysicsState`:17）；模型帧 `ModelPhysicsState`（`model/types.ts:37`） | `legacy/simulator.ts:32-49`；`model/simulator.ts:38-51` | legacy 渲染/播放 + golden PHYS-001；模型渲染 + golden PHYS-002 | [证实] |
| 事件（三套 + legacy） | `CandidateEventIR`（`problem/types.ts:190`）、`ModelEventDef`（`model/types.ts:155`）、`ModelSimulationEvent`（`:330`）、legacy `SimulationEvent`（`legacy/types.ts:32`） | recipe assemble/build；`model/eventSystem.ts:53-67` | `simulator.ts:154-258`、`solve.ts:41-70`、`render/modelScene.ts:284-303` | [证实] |
| `TargetAnswer` | `src/problem/solve.ts:20-29` | `solveTargets()`（`:192-205`）、`makeAnswer()`（`:81-98`） | `answerFormat.ts:249-267`、`problemPage.ts`、golden answers 校验 | [证实] |
| Scene JSON | **无 TypeScript 定义 / 无序列化器** | — | `benchmarkSupport.ts`、`goldenScenarios.ts:44-53`（测试数据与结果快照） | [未确认] / `T-2` |

## 二、命名陷阱（先对齐名称，再谈契约）

任务/历史文档中的名字与代码不一致，B1-03 F-01 已定位：

| 文档名 | 代码实际 | 证据 |
|---|---|---|
| `geometries` | `ProblemIR.geometry`（单数，`problem/types.ts:278`） | `geometry: GeometryIR[]` |
| `ModelState` | `ModelPhysicsState`（`model/types.ts:37`）、`ModelStatePatch`（`:293`） | 代码中不存在 `ModelState` 符号 |
| `ProblemIR.events` | `ProblemIR.candidateEvents`（`types.ts:284`）；可执行事件声明是 `ModelSceneConfig.events`（`model/types.ts:235`） | 两者语义不同 |
| `Scene JSON` 运行时产物 | 不存在 | `src/**` 的 4 处 `JSON.stringify` 均无关（详见 `DATA-FLOW.md` §四） |

## 三、ProblemIR 字段契约（要点）

`validateProblemIR()`（`src/problem/validate.ts:684-697`）判定必填；完整逐字段表见 `B1-03-contracts.md §2.1`。

| 字段 | 类型 / 含义 | 生产者 | 业务消费者 | 分类 |
|---|---|---|---|---|
| `schemaVersion` | `"1.0"` | `parser/assemble.ts:33` 写死 | `validate.ts:411` | [证实] |
| `sceneId` | `string`；`scene_${questionId}` | `assemble.ts:34` | `builder.ts` → `config.id`；`validate.ts:412` | [证实] |
| `source` | `{kind:"gaokao_text";text;images?}` | `assemble.ts:37-45` | `validate.ts:416-421`；`images` 无下游消费者 | [证实] / `images` [无消费者] |
| `frame` | 坐标系声明；`origin` 缺省兜底 `{x:0,y:0}` | recipe | `builder.ts` 构造 `ModelFrame`；`solve.ts:197` | [证实] / `origin` [默认] |
| `givens` | `Quantity[]`（SI 值 + 原值溯源），必填非空 | rule/llm parser、`corrections.ts` | 全部 recipe `givenValue()`；`answerFormat.ts:79-115` | [证实] |
| `relations` | `RelationIR[]` | recipe | **仅** `validate.ts:503-518`，无 recipe 读取 | [无消费者] |
| `constraints` / `forces` / `candidateEvents` | 声明数组 | recipe | `bridge.ts:188/193/198` 与 projectile/connection/spring build；incline 不消费具体内容 | [证实]（部分场景） |
| `initialConditions` | `InitialConditionIR[]` | recipe | **仅** `corrections.ts:126-130` 与 `validate.ts:545-553`；build 不读 | [无消费者]（与 `bodies[].initial` 重复） |
| `motionStages` | `MotionStageIR[]` | recipe | **仅** `validate.ts:555-565` | [无消费者] |
| `unknowns` / `targets` / `status` | 缺参、问项、状态机 | `assemble.ts` / assessment / `corrections.ts` | UI 补参表单（`:481-495`）、recipe outputs、`solve.ts:198`、求解门禁 | [证实] |
| `outputSpec` | 展示字段 + `answerFormat` | `assemble.ts:56-64` 写 `{true,"magnitude",true,6}` | **只有** `answerFormat.ts:89` 消费 `answerFormat`；其余仅校验，渲染硬编码 | [默认] / [无消费者] |
| `validation` / `parseMeta` / `revisions?` | 校验快照 / 解析元信息 / 修正记录 | `assemble.ts` / recipe / `corrections.ts` | `validate.ts` 与 UI 部分字段 | [证实]（弱消费） |

## 四、ModelSceneConfig 契约（要点）

| 字段 | 事实 | 分类 |
|---|---|---|
| `id` | 由 `ir.sceneId` / `scene.id` 生成，业务读取很少（诊断用） | [证实]（弱消费） |
| `units` | 四处 recipe 都写 `"SI"`，无运行时消费者 | [无消费者] |
| `frame` | `id` 固定 `"world-xy-y-up"`；`gravityDirection` 被复制但不参与内核力学（内核用 `environment.gravity`） | [证实]（部分无消费者） |
| `environment` | `gravity` 被 `simulator.ts:301` 使用；`groundY` 被 `modelScene.ts:63,270` 使用；`airResistance` 内核未消费 | [证实] / `airResistance` [无消费者] |
| `bodies` | projectile 质量缺省 `1`（`projectile.ts:394-395`） | [证实] / [默认] |
| `geometry` / `forces` / `constraints` | 由 recipe build / adapters 产出，被 `simulator.ts:170-173`、力/约束模块与渲染 adapter 消费 | [证实] |
| `initial` / `stageGraph` | 初始状态与阶段路由；`terminal` 缺省 false | [证实] / [默认] |
| `events` | `restitution` 缺省 0（`events.ts:733`）；`priority` 由 recipe 给 | [证实] / [默认] |
| `outputs?` | 答案映射，**物理内核不读取**（`model/types.ts:236`），只由 `problemPage.ts:506` → `solveTargets()` 消费 | [证实] |

## 五、状态与答案取值契约

`ModelPhysicsState`（`model/types.ts:37-47`）：`time`、`body`、`stageId`、`q`、`activeConstraints`、`forces`、`scalars`、`bodies?`。初始帧 `forces` 由 `simulator.ts:35-50` 以 `h=0` 走一步补齐；`bodies` 仅多体时填充。`ModelStatePatch` 的字段均在 `simulator.ts:87-136,232-258` 有消费者（B1-03 §2.5）。

`ModelOutputDef.source.kind`（`model/types.ts:171-210`）及消费位置（`problem/solve.ts:100-189`）：

| `source.kind` | 消费位置 | 关键事实 |
|---|---|---|
| `event_time` | `solve.ts:107-110` | 取事件 `time`；`order` 生效 |
| `event_position` | `solve.ts:111-125` | 取 `x` / `y` / `x-origin.x`；`order` **未传** |
| `event_speed` | `solve.ts:126-135` | `hypot(vx,vy)`；`order` **未传** |
| `event_acceleration_magnitude` | `solve.ts:136-140` | 事件帧 `|a|`；`order` **未传** |
| `scalar` | `solve.ts:153-164` | 末帧或事件帧 `scalars[key]`；`order` 生效 |
| `state_q` | `solve.ts:141-152` | 末帧或事件帧 `q[key]`；`order` 生效 |
| `body_state` | `solve.ts:165-187` | 多体按 `bodyId`，单体回退 `state.body`；`order` 生效 |

`order` 在三个事件量分支声明但未消费（B1-03 F-14）；`castAnswerValue()`（`answerValue.ts:46-57`）支持 `"vector"`，但输出声明只允许 `"boolean"|"symbolic"`，`vector` 无触发路径（F-13）。`TargetAnswer.typed` 由 `makeAnswer()` 总是写入；Golden PHYS-002 的 `answers[]` 是历史子集（不含 `typed`），`golden.test.ts:45-61` 只读四个字段（B1-03 §2.9）。这些是已证实的接口/行为落差，不自行修复。

## 六、帧 / 事件 / Golden 形状

| 形状 | 位置 | 事实 |
|---|---|---|
| legacy flat 帧 | `legacy/types.ts:17-30`：`time,position,velocity,acceleration,stage,forces{gravity,normal?,friction?}` | `legacy/simulator.ts:32-49` 与 `adapters.ts:340-360` 产出；golden PHYS-001 使用 |
| 模型 nested 帧 | `model/types.ts:37-47`（见 §五） | `model/simulator.ts:281-324` 产出；golden PHYS-002 使用 |
| Golden 冻结快照 | `tests/golden/PHYS-001-baseline.json`、`PHYS-002-baseline.json` | `integrity.hashInput = "JSON.stringify({ frames, events })"`；两套形状并存，`goldenCompare.ts` 按数值容差比较（B1-03 §2.7） |

`legacy/adapters.ts:340-360 modelStateToLegacyState()` 丢弃 `q`、`scalars`、`bodies` 并要求 `forces.gravity` 存在，否则抛错——有损但**显式**的转换，不是隐式默认（B1-03 F-09）。

事件三层词表不一致：`problem/types.ts:190-206` IR 枚举、`problem/bridge.ts:39,128` 模型映射、`legacy/types.ts:10-15` legacy 大写联合；`legacy/simulator.ts:103` 用 `as EventType` 断言，不做运行时校验（B1-03 F-11）。

## 七、显式转换、硬断言、默认值与无消费者字段

1. 封闭词表转换：`src/problem/bridge.ts:84-168` 用显式 map 把 IR kind/type 映射到模型词表，`inspectBridge()`（`:181-204`）对不可映射项显式拒绝（B1-03 F-07、BR-4）。
2. 类型层硬断言：`src/problem/scenarios/incline.ts:43-45` 把 `degree/dimensionless/boolean` 断言为 `SIUnit`；`:327` 给 `ModelEventDef` 附加接口中不存在的 `mark:"returns"`。运行时靠 capability 扩展放行（`validate.ts:126-134,299,315`）（B1-03 F-10）。
3. 隐式默认：`bridge.ts:162-164` 的 `side="unilateral-outer"`；`incline.ts:223` 几何 id 默认 `"incline"`；`projectile.ts:394-395` 质量默认 `1`；`simulator.ts:168-169` 的 `dt/maxDuration=0.001/20`；`parser/assemble.ts:33-77` 补齐 `schemaVersion/status/outputSpec/validation/parseMeta/unknowns`；`events.ts:733` 补 `restitution`；`scene/sceneConfig.ts:4-20` 是 legacy 默认参数（B1-03 §5.3）。
4. 仅声明无业务消费者（B1-03 §5.2 / F-02..F-18 中已给出证据者）：`ProblemIR.relations`、`motionStages`、`initialConditions`；`InitialConditionIR.acceleration`；`outputSpec.showEventCoordinates/accelerationMode/showVectorArrows/precision`；`TargetIR.precision`；`ModelFrame.basis/plane/gravityInPlane/anchorReason/ambiguous/candidates`；`ModelSceneConfig.units`；`environment.airResistance`；`ModelForceDef/ConstraintDef/EventDef.description`；`ScenarioRecipe.outputs(ir)` 运行时调用；`Quantity.symbol/sourceText/span/sourceRegion`；`vector` cast 与 `order` 在三个事件量分支上的声明。

## 八、矛盾与待判定

- `T-2`：B1-02 §5 UNKNOWN-1 / B1-03 F-16 记「运行时 Scene JSON 不存在」；`src/problem/types.ts:8` 注释声称「对外 JSON 直接序列化本结构」。两种口径并存，未裁决。
- `T-5`：B1-02 §3.3 称 `ProblemIR` 为唯一对外契约；B1-03 §3 显示 incline 三个 recipe 只通过 `inspectBridge()` 校验声明，实际物理由硬编码决定。两种口径并存，未裁决。
- B1-03 §7 自述识别 18 条发现（F-01..F-18），机器可读明细见 `B1-03-contracts.json`；本文只引用材料中已给出证据的条目，不补写未见证据的编号。

## 九、UNKNOWN / TO BE DECIDED

- UNKNOWN：对外 Scene JSON schema 是否存在；`source.images` 的 IR 内语义；`SceneStatus` 中 `parsed` / `validation_failed` 无生产者；`CandidateEventIR.trigger` 无消费者；`ModelFrame.candidates` 无生产/消费代码；benchmark `gold.forces/stages/events` 字段实际填充情况（B1-03 §5.4、B1-02 UNKNOWN-3）。
- TO BE DECIDED：`T-2`、`T-5`；是否统一事件类型词表、是否收紧硬断言、是否消费 `order`，均需正式决策后另行执行。
