# B1-03：领域模型与接口契约审计

审计时间：2026-12-10 12:17（GMT+8）
审计方式：只读静态审计 + 真实命令取证。未修改 `src/**`、`tests/**`、`package.json`、`package-lock.json`、任何类型定义或 Golden/Benchmark 数据。
证据：

- 原始日志：`reports/audit/batch1/logs/B1-03-evidence.log`（含首次扫描脚本失败与修复后重跑，失败记录未删除）
- 取证脚本：`reports/audit/batch1/logs/B1-03-scan.mjs`
- 机器可读结果：`reports/audit/batch1/B1-03-contracts.json`

分类标记：`[证实]` = 同时找到生产者与业务消费者；`[无消费者]` = 只有类型声明/校验，无业务消费；`[默认]` = 值由默认值隐式补齐；`[未确认]` = 无证据确认语义或运行时行为。

---

## 1. 核心类型总览

| 类型 | 定义位置 | 主要生产者 | 主要消费者 | 对应测试 |
|---|---|---|---|---|
| `ProblemIR` | `src/problem/types.ts:250` | `src/problem/parser/assemble.ts:24-99`（规则/LLM 共用）；`src/problem/corrections.ts:44-172` | `src/problem/builder.ts:19-35` → recipe；`src/problem/validate.ts`；`src/problem/solve.ts`；`src/render/problemPage.ts:478-529` | `milestoneP-step0/1/15`、`bridgeContract`、`generatedContracts`、`scenarioContract` |
| `ScenarioRecipe` | `src/problem/scenarios/registry.ts:59-67` | 六个内置 recipe（`incline/projectile/spring/connection`），`registerScenario()` 注册 | `builder.ts`、`parser/assemble.ts`、`capability.ts`、`llm.ts`；`outputs()` 仅测试调用 | `scenarioContract`、`capabilityContract`、`generatedContracts`、`inclineEndToEnd` |
| `ModelSceneConfig` | `src/model/types.ts:219-238` | 四个 recipe 的 `build()`；`src/legacy/adapters.ts:252-276` | `src/model/simulator.ts:160-180`；`src/render/modelScene.ts`；`src/problem/solve.ts` | `milestoneP-step2`、`batch0`、`p1a`、`p1b-*`、`geometryAdapter` |
| `ModelState` | **代码中不存在此符号**；实际为 `ModelPhysicsState`（`src/model/types.ts:37`）与 `ModelStatePatch`（:293） | `simulator.ts:281-324`、`applyModelPatch`（:87-136） | `eventSystem.ts`、`motions.ts`/`forces.ts`/`constraints.ts`、`solve.ts` | `batch0.test.ts B0-04`、`outputSources.test.ts OS-1..4` |
| `ModelOutput` | `ModelOutputDef`（`src/model/types.ts:212`）/`ModelOutputSource`（:171） | recipe 的 `outputsFor/outputsOf` | `src/problem/solve.ts:100-205` | `outputSources.test.ts`、`answerValues.test.ts AV-1..4` |
| `Frame` | 两套：`SimulationFrame`（`src/legacy/types.ts:30`，继承 `PhysicsState`:17）与模型帧 `ModelPhysicsState`（`src/model/types.ts:37`） | `src/legacy/simulator.ts:32-49`；`src/model/simulator.ts:38-51` | legacy 渲染/播放与 golden PHYS-001；模型渲染与 golden PHYS-002 | `milestoneC`、`milestoneE-step7`、`golden.test.ts`、`milestoneP-step3` |
| `Event` | 三套：`CandidateEventIR`（`src/problem/types.ts:190`）、`ModelEventDef`（`src/model/types.ts:155`）、`ModelSimulationEvent`（:330）、legacy `SimulationEvent`（`src/legacy/types.ts:32`） | recipe assemble/build、`src/model/eventSystem.ts:53-67` | `simulator.ts:154-258`、`solve.ts:41-70`、`render/modelScene.ts:284-303` | `milestoneE-step3/6`、`milestoneC`、`golden.test.ts` |
| `TargetAnswer` | `src/problem/solve.ts:20-29` | `solveTargets()`（:192-205）与 `makeAnswer()`（:81-98） | `src/problem/answerFormat.ts:249-267`、`src/render/problemPage.ts`、golden answers 校验 | `milestoneP-step3`、`outputSources`、`answerValues`、`benchmark` |
| `Scene JSON` | **无 TypeScript 定义/无序列化器**；仅有 `tests/benchmark/PhysicsSceneParser-Benchmark-V1.0.schema.json` 与 `tests/golden/*.json` | benchmark 数据集（输入契约）、golden 冻结脚本（结果快照） | `tests/benchmarkSupport.ts`、`tests/goldenScenarios.ts:44-53` | `benchmark.test.ts B-01..B-06`、`golden.test.ts` |

结论：任务文档中的 `geometries`、`ModelState`、ProblemIR 的 `events` 三个名字在代码中不存在；实际分别是 `ProblemIR.geometry`（单数，`types.ts:278`）、`ModelPhysicsState`/`ModelStatePatch`、`ProblemIR.candidateEvents`（`types.ts:284`）。`ModelSceneConfig.events`（`types.ts:235`）才是可执行的事件声明。（F-01）

---

## 2. 逐类型字段契约

### 2.1 ProblemIR 顶层字段

必填含义按 `validateProblemIR()`（`src/problem/validate.ts:684-697`）判断；`?` 为可选。生产者缩写：**A**=`parser/assemble.ts`，**R**=recipe `assemble()`，**C**=`corrections.ts`，**V**=`validate.ts`。消费者缩写：**B**=recipe `build()`，**S**=`solve.ts`，**Vld**=`validate.ts`，**UI**=`problemPage.ts`。

| 字段 | 类型 | 含义 | 必填 | 默认值 | 生产者 | 消费者 | 对应测试 | 分类 |
|---|---|---|---|---|---|---|---|---|
| `schemaVersion` | `"1.0"` | 对外 schema 版本 | 是 | 无（A 写死 `"1.0"`） | A:33 | Vld:411 | P0-1 | [证实] |
| `sceneId` | `string` | 场景 id | 是 | A 生成 `scene_${questionId}` | A:34 | B（`config.id`）、Vld:412 | P2-1 | [证实] |
| `questionId` | `string` | 题目 id | 是 | 无 | `ParseRequest.questionId` | Vld:413、golden | P0-1 | [证实] |
| `source` | `{kind:"gaokao_text"; text; images?}` | 原始题面/图片占位 | 是（`kind`/`text`） | `text` 空时用 `"[题面截图]"`，无图则省略 `images` | A:37-45 | Vld:416-421；`source.images` 无下游消费者 | P5-3、P1-6 | [证实] / [无消费者]（images） |
| `scenario` | `{kind; confidence; evidence[]}` | 场景分类与依据 | 是 | 来自 extraction | R/A:46-50 | `builder.ts:20` 分派、`assessProblemIR:717`、UI:517；`evidence` 仅 Vld | SC-1、TS-3 | [证实] |
| `frame` | `{units:"SI"; originAnchor; origin?; xAxis; yAxis; gravityDirection; groundYExpr?}` | 坐标系声明 | 是（`units/originAnchor/xAxis/yAxis/gravityDirection`） | `origin` 缺省时多处兜底 `{x:0,y:0}`（`solve.ts:197`、各 recipe `frameOf`） | R | B 构造 `ModelFrame`；`solve.ts:197` 取 origin；Vld:433-441 | P0-1、P3-5 | [证实] / [默认]（origin） |
| `givens` | `Quantity[]` | 已识别量（SI 值 + 原值溯源） | 是，非空 | 无；缺失由 `assessProblemIR` 产出 unknown，不自动补值 | parser rule/llm、C | 全部 recipe `givenValue`；`answerFormat.ts:79-115`；Vld:444-456 | P1-2、P4-13、P3-20 | [证实] |
| `assumptions` | `AssumptionIR[]` | 结构化假设 | 是（数组） | rule/llm 各自抽取；缺省列表为空 | parser、A | `assessProblemIR:713-751` 只检查必填假设；Vld:589-594 | TS-3、SC-4 | [证实]（弱消费） |
| `bodies` | `PhysicsBodyIR[]` | 物理对象 | 是，至少 1 | 无 | R | projectile `build():234,394`（初速、质量）；C:113；Vld:458-482 | P2-1、P1b-9 | [证实] |
| `geometry` | `GeometryIR[]` | 几何声明（任务文档的 geometries） | 是（数组） | 无 | R | `bridge.ts:183`、四个 recipe、C:132、Vld:484-500 | BR-1、BR-3、P05-1 | [证实]（部分 recipe 只读 id） |
| `relations` | `RelationIR[]` | 对象-几何空间关系 | 是（数组） | 无 | R | **仅** `validate.ts:503-518` 校验引用；无 recipe 读取 | P05-1、P05-5 | [无消费者] |
| `constraints` | `ConstraintIR[]` | Parser 识别的约束声明 | 是（数组） | 无 | R | `bridge.ts:188`、projectile/connection/spring `build()`；Vld:520-533 | BR-1、P05-1 | [证实]（incline 不消费） |
| `forces` | `ForceIR[]` | Parser 识别的受力条件（不含大小） | 是（数组） | 无 | R | `bridge.ts:193`、projectile/connection/spring `build()`；Vld:535-543 | BR-1、BR-2 | [证实]（incline 不消费） |
| `initialConditions` | `InitialConditionIR[]` | 初态声明 | 是（数组） | 无 | R | **仅** `corrections.ts:126-130` 更新与 Vld:545-553；build 不读 | P1.5-2 | [无消费者]（与 `bodies[].initial` 重复） |
| `motionStages` | `MotionStageIR[]` | 候选运动阶段 | 是（数组） | 无 | R | **仅** Vld:555-565 | SC-6 | [无消费者] |
| `candidateEvents` | `CandidateEventIR[]` | 候选事件（非已发生事件） | 是（数组） | 无；`verification` 固定 `"pending_physics"` | R | `bridge.ts:198`、projectile/connection build；Vld:567-575 | P05-4、BR-1 | [证实]（incline 不消费） |
| `unknowns` | `UnknownIR[]` | 缺失信息 | 是（数组） | A 先置 `[]`，再由 assessment 计算 | A/V/C | UI:481-495 补参表单、C:138-142、Vld:577-587 | P4-2、P1-3 | [证实] |
| `targets` | `TargetIR[]` | 求解目标 | 是，非空 | 无 | parser（按词表） | recipe `outputsFor`、solve:198、Vld:596-613 | P2-3、SC-2 | [证实] |
| `outputSpec` | `{showEventCoordinates:true; accelerationMode:"magnitude"; showVectorArrows?; precision?; answerFormat?}` | 输出/格式声明 | 是（前两项固定值） | A:56-64 写 `true`/`magnitude`/`true`/`6` | A | **只有** `answerFormat` 被 `answerFormat.ts:89` 消费；其余仅 Vld:615-643，渲染器硬编码 | P0-3、P3-22 | [默认] / [无消费者] |
| `validation` | `ValidationIR` | 静态校验快照 | 是 | `parametersComplete` 由 assessment 决定，`geometryValid` 由 recipe 决定 | A/R/V | Vld:397-404；UI 不直接读取 | P0-1、P05-2 | [证实]（弱消费） |
| `parseMeta` | `{parser; confidence; unresolved[]; warnings[]}` | 解析元信息 | 是 | `unresolved` 由 assessment.issues 回填 | A | Vld:647-653；UI 不读 `warnings` | P1-6、P4-19 | [证实]（弱消费） |
| `revisions?` | `SceneRevisionIR[]` | 用户修正记录 | 否 | 无；C 首次修正时创建 | C:50-105 | Vld:655-679、UI:511-513 | P1.5-1/3 | [证实] |
| `status` | `SceneStatus` | 场景状态机 | 是 | A 先 `"parsing"`，后由 assessment 改写 | A/C | UI:481 求解门禁；Vld:584 | P0-2、P1.5-1 | [证实] |

### 2.2 ProblemIR 内嵌 IR 类型（重点字段）

| 类型（位置） | 字段 / 类型 | 含义与必填 | 默认 | 生产者 | 消费者 | 测试 | 分类 |
|---|---|---|---|---|---|---|---|
| `Quantity`（types.ts:54-67） | `id:string, label:string, value:number, unit:SIUnit, sourceType:SourceType, confidence:number` 必填；`symbol?, rawValue?, rawUnit?, sourceText?, span?, sourceRegion?` 可选 | 标准化值与原值双保留 | rule/llm 填 `rawUnit ?? fallbackUnit`、`confidence=1` | rule `matchQuantity`、llm `parseGiven`、C | `givenValue()` 全部 recipe；`rawValue` → `answerFormat.ts:81`；溯源字段仅 Vld:229-245 | P1-2、P4-13、P3-20 | [证实]；`symbol/sourceText/span/sourceRegion` [无消费者] |
| `PhysicsBodyIR`（:70-81） | `id/type` 必填；`mass?`, `initial?{position?,velocity?,motionState?}`, `sourceType?`, `confidence?` | 物理对象 | 质量常为 `null`；速度由题面决定 | R | projectile `build():234,394`；C:113；Vld:458 | P2-1、P1b-9 | [证实]（仅 projectile 读质量/初速） |
| `GeometryIR`（:86-106） | `id, kind(13 种), params:Record<string, number\|string\|Vec2\|null>, sourceType` 必填；`orientation?, confidence?` 可选 | 几何声明 | params 由 recipe 填，如 `{angle, angleUnit:"degree"}` | R | bridge `GEOMETRY_KIND_MAP`（:84-101）；projectile `params.y`（:228-231）；connection/spring/incline 用 `kind`/`id`；Vld | BR-1/3/4、P05-1、E8-1 | [证实]；`point`/`projectile_region` 映射为 `undefined`，构建期拒绝 |
| `RelationIR`（:125-134） | `id,type,sourceId,targetId,sourceType` 必填；`contactSide?,properties?,verification?` 可选 | 空间关系 | 无 | R | Vld:503-518（含引用完整性） | P05-1、P05-5 | [无消费者] |
| `ConstraintIR`（:137-150） | `id,type(6 种),objectId,geometryId,sourceType` 必填；`contactSide?` | 约束声明 | `contactSide` 未给时 `toModelSide()` 取 `unilateral-outer` | R | bridge `CONSTRAINT_KIND_MAP`（:103-113）；projectile/connection/spring build | BR-1、P05-1 | [证实] / [默认]（side） |
| `ForceIR`（:153-166） | `id,type(7 种),targetObject,sourceType` 必填；`magnitude?` | 受力声明，明确不填支持力大小 | 无 | R | bridge `FORCE_KIND_MAP`（:115-126）；三个 recipe build | BR-1/2 | [证实] |
| `InitialConditionIR`（:169-176） | `objectId,sourceType` 必填；`position?,velocity?,acceleration?,motionState?` | 初态 | 无 | R | C:126；Vld:326-338,545 | P1.5-2 | [无消费者]；`acceleration` 无任何生产者 |
| `MotionStageIR`（:179-187） | `id,objectId,motionType,sourceType` 必填；`regionId?,startCondition?,endCondition?` | 候选阶段 | 无 | R | Vld:340-353,555 | SC-6 | [无消费者] |
| `CandidateEventIR`（:190-206） | `id,type(9 种),objectId,sourceType,verification:"pending_physics"` 必填；`trigger?` | 候选事件，非已发生 | `verification` 只能为 `pending_physics` | R | bridge `EVENT_TYPE_MAP`（:128-138）；projectile/connection build；Vld:355-369 | P05-4、BR-1 | [证实]；`verification` 类型窄于通用 `Verification` |
| `TargetIR`（:224-229） | `id,label,unit` 必填；`precision?` | 问项 | 词表给定 `unit` | parser `targetSpecsOf` | solve:198；recipe outputs；Vld:596 | SC-2、P2-3 | `precision` [无消费者] |
| `ValidationIR`（:232-238） | 4 个 boolean + `issues:string[]` 全必填 | 静态校验快照 | A 写 `schemaValid:true, constraintsValid:true` | A/R | Vld:397-404 | P0-1 | [证实]（弱消费） |
| `SceneRevisionIR`（:241-248） | `field,originalValue,correctedValue,source:"user",correctedAt` 必填；`note?` | 修正审计 | `correctedAt = now.toISOString()` | C | Vld、UI | P1.5-1/3 | [证实] |

### 2.3 ScenarioRecipe（`src/problem/scenarios/registry.ts:59-67`）

| 字段 | 类型 | 含义 | 必填 | 默认值 | 生产者 | 消费者 | 测试 | 分类 |
|---|---|---|---|---|---|---|---|---|
| `id` | `string` | 场景 id，与 `capability.id`/`ir.scenario.kind` 一致 | 是 | 无 | 六个 recipe 对象字面量 | `registerScenario()` 校验重复/一致性；`builder.ts:20` 查表 | SC-1/3 | [证实] |
| `capability` | `ScenarioCapability` | 能力唯一事实源（必抽量/问项/词表/原语/扩展） | 是 | `defineCapability()` 补齐缺省维度 | `defineCapability()` | catalog/validate/assemble/rule/llm/builder、运行时扩展词表 | CAP-1..3、SC-4/6 | [证实] |
| `assemble()` | `(input)=>ScenarioSkeleton` | 产出 IR 场景骨架 | 是 | 无 | 六个 recipe 实现 | `parser/assemble.ts:28-31` | SC-5、GEN-1..4 | [证实] |
| `build()` | `(ir)=>ModelSceneConfig` | IR → 可执行配置 | 是 | 无 | 四个场景文件中实现 | `builder.ts:34` | P2-1、BR-3、GEN-4 | [证实] |
| `outputs()` | `(ir)=>ModelOutputDef[]` | 问项→引擎取值映射 | 是（接口层） | 无 | 六个 recipe 实现 | **运行时无调用**；`tests/scenarioContract.test.ts:82` 调用 | SC-2、SC-6 | [无消费者]（运行时），与 `build().outputs` 重复 |

`ScenarioSkeleton`（:45-57）的 `geometryValid` 是唯一不写入 ProblemIR 同名结构的字段：它转成 `validation.geometryValid`（`parser/assemble.ts:29,68`）。这是显式转换，不是隐式默认值。

### 2.4 ModelSceneConfig（`src/model/types.ts:219-238`）

| 字段 | 类型 | 含义 | 必填 | 默认值 | 生产者 | 消费者 | 测试 | 分类 |
|---|---|---|---|---|---|---|---|---|
| `id` | `string` | 场景 id | 是 | 无 | recipe `ir.sceneId` / legacy `scene.id` | 几乎无业务读取（诊断用） | P2-1 | [证实]（弱消费） |
| `units` | `"SI"` | 单位制声明 | 是 | 四处 recipe 均写 `"SI"` | recipe/adapters | 无 runtime 消费者 | P2-1 | [无消费者] |
| `frame` | `ModelFrame` | 世界坐标帧 | 是 | 固定 `id:"world-xy-y-up"` | recipe `frameOf()` / adapters | `modelScene.ts:62-63` 读 origin；`gravityDirection` 被复制但不参与计算 | P3-4/5、B0-03 | [证实]（部分字段无消费者） |
| `environment` | `{gravity:number; airResistance:boolean; groundY:number}` | 重力大小/阻力/地面 | 是 | `airResistance:false`；`groundY` 各 recipe 不同（-1e6 / 0 / -100） | recipe build | `simulator.ts:301` 用 gravity；`modelScene.ts:63,270` 用 groundY；`airResistance` 无内核消费者 | P2-2、B4、B0-03 | [证实] / [无消费者]（airResistance） |
| `bodies` | `ModelBody[]` | 物体初始状态 | 是 | projectile 质量缺省为 1（:394-395） | recipe build | `simulator.ts:288-321` 构造初始 `bodies`；多体物理 | P1b-7..13、B0-04 | [证实] |
| `geometry` | `ModelGeometryDef[]`（7 种判别联合） | 可执行几何 | 是 | 无 | recipe build / adapters `buildGeometry()` | `simulator.ts:170-173` 建索引；`motion`/`constraint` 按 kind 取字段；渲染 adapter | GA-1..4、E5-1/2 | [证实] |
| `forces` | `ModelForceDef[]` | 力的计算规则声明 | 是 | `dependsOn:[]`；`coefficient/springConstant ?? 0`；`directionMode` 按 `direction` 推导 | recipe build / adapters | `model/forces.ts:155-411`、`contact.ts:34-110` | E4-1..3、P1b-* | [证实] |
| `constraints` | `ModelConstraintDef[]` | 约束声明 | 是 | `side` 由 `toModelSide(undefined)` 兜底 `unilateral-outer` | recipe build / adapters | `simulator.ts:127-134` 激活/解除；`model/constraints.ts` | E5-1/2、E6-1/2 | [证实] / [默认] |
| `initial` | `{stageId; body; q; activeConstraints[]}` | 初始状态 | 是 | 各 recipe 给 `q`（如 `{s:0,v:0}` / `{x:extension,v:0}`） | recipe build | `simulator.ts:286-321` `buildInitialState()` | E7-1/2、P2-2 | [证实] |
| `stageGraph` | `ModelStageDef[]` | 阶段→motion/force/constraint/event 绑定 | 是 | `terminal` 缺省 false（由 `isTerminalStage()` 判断） | recipe build / adapters | `simulator.ts:24-28,191-193,258` | E7-2、B0-03 | [证实] / [默认] |
| `events` | `ModelEventDef[]` | 事件声明 | 是 | `restitution` 缺省 0（events.ts:733）；`priority` 由 recipe 给 | recipe build / adapters | `createEventRegistry()`、`simulator.ts:154-258` | B0-02、E6-1..5、REG-1..5 | [证实] / [默认] |
| `outputs?` | `ModelOutputDef[]` | 答案映射，**物理内核不读取** | 否 | 无 | recipe `outputsFor/outputsOf` | `problemPage.ts:506` → `solveTargets()` | OS-1..4、P2-3 | [证实] |

模型层嵌套字段要点：

- `ModelFrame`：`id/origin/basis/gravityDirection/units/anchorReason/ambiguous` 必填，`plane?/gravityInPlane?/candidates?` 可选。取证脚本显示 `plane`、`gravityInPlane`、`candidates` 零命中；`basis` 唯一命中是 `TargetAnswer.basis`（`problemPage.ts:252`），不是 `ModelFrame.basis`。`gravityDirection` 只在 recipe/adapters 中写入，内核力学只用 `environment.gravity`。（F-05）
- `ModelForceDef`：`kind` 7 种（ gravity/normal/friction/applied/spring/tension/drag），字段如 `directionMode`、`angle`、`magnitude`、`springConstant`、`frictionMode`、`pairBodyId`、`normalForce` 均能在 `forces.ts`/`contact.ts` 找到消费者；`description` 无消费者。
- `ModelConstraintDef`：`kind` 7 种、`side` 3 种；`bodyId/otherBodyId/direction/otherDirection` 由绳约束消费；`description` 无消费者。
- `ModelEventDef` → `ModelEventModel`：`priority/fromStages` 被 `simulator.ts:154-193` 与 `events.ts:874` 消费；`nextStageId` 被事件 action 读取并带兜底（如 `events.ts:233`）; `restitution` 只在碰撞事件读取（:733）。`ModelEventDef.description` 无消费者。
- 显式断言点：`incline.ts:327` 给 `ModelEventDef` 附加了接口中不存在的 `mark: "returns"`；`incline.ts:43-45` 把 `degree/dimensionless/boolean` 断言为 `SIUnit`。运行时校验通过 capability 扩展放行（`validate.ts:126-134,299,315`），但类型层是硬断言。（F-10）

### 2.5 ModelState（实际符号 `ModelPhysicsState` / `ModelStatePatch`）

| 字段 | 类型 | 含义 | 必填 | 默认值 | 生产者 | 消费者 | 测试 | 分类 |
|---|---|---|---|---|---|---|---|---|
| `time` | `number` | 仿真时刻 | 是 | 初始 0 | simulator/事件步 | `solve.ts:65` 事件帧匹配、播放/插值 | C1/C2、P3-2 | [证实] |
| `body` | `ModelBody` | 主物体快照 | 是 | 来自 `initial.body` | simulator/motion/event patch | 几乎所有 motion、渲染、`solve.ts:138` | B1、P3-6 | [证实] |
| `stageId` | `string` | 当前阶段 | 是 | `initial.stageId` | simulator/stage patch | `simulator.ts:24-28,191` 路由、event `previousStage/nextStage` | E7-2、B0-03 | [证实] |
| `q` | `Record<string,number>` | 广义坐标 | 是 | 各 motion `initialize()` | motion `integrate()`、event patch.q | `solve.ts:141-151`、motion 派生 | OS-1/2、P1b-1 | [证实] |
| `activeConstraints` | `string[]` | 生效约束 id | 是 | `initial.activeConstraints` | simulator `applyModelPatch` | `constraints.ts` 按 id 取；渲染不读 | E6-1/2、B0-04 | [证实] |
| `forces` | `Record<string, ModelVec2>` | 当前受力矢量 | 是 | 初始帧由 `motion.integrate(h=0)` 补齐（`simulator.ts:35-50`） | forces/motions/event patch | `modelScene.ts:133-137` 只画 gravity/normal/friction；golden | P3-13、E4-1/2 | [证实] |
| `scalars` | `Record<string,number>` | 事件写入的派生量 | 是 | 初始 `{}` | event `patch.scalars` | `solve.ts:153-163` 取值（如 `returns`、`max_distance`） | OS-2、INC-E2E-2 | [证实] |
| `bodies?` | `Record<string, ModelBody>` | 多物体扩展位 | 否 | 单物体不填（`simulator.ts:306-320`） | simulator (`bodies.length>1`) | `applyModelPatch.bodyPatches`、`solve.ts:165-186` | B0-04、P1b-7/11 | [证实] |

`ModelStatePatch` 的 `bodyId/bodyPatches/q/position/velocity/activeConstraints/stageId/scalars/forces/terminate` 均在 `simulator.ts:87-136,232-258` 有消费者；无未消费字段。

### 2.6 ModelOutput（答案取值声明）

`ModelOutputDef` = `{id,label,unit,source}`，`id` 与 `ir.targets[].id` 对应，`source` 决定从何处取值。生产者：四个 recipe 的 `outputsFor/outputsOf`；消费者：`solve.ts:100-189`。

| `source.kind` | 关键字段 | 消费位置 | 行为 | `order` 是否生效 | 测试 |
|---|---|---|---|---|---|
| `event_time` | `eventType`, `order?` | `solve.ts:107-110` | 取事件 `time` | 是 | P2-2、OS-1 |
| `event_position` | `eventType`, `component`, `order?` | `solve.ts:111-125` | `x`/`y`/`x-origin.x` | **否**（未传 order） | P2-2、P3-21 |
| `event_speed` | `eventType`, `order?` | `solve.ts:126-135` | `hypot(vx,vy)` | **否** | P2-2、P3-35 |
| `event_acceleration_magnitude` | `eventType`, `order?` | `solve.ts:136-140` | 事件帧 `|a|`，取 `frame.body.acceleration` | **否** | P3-9、INC-E2E-1 |
| `scalar` | `key`, `eventType?`, `order?`, `cast?`, `symbolic?` | `solve.ts:153-164` | 末帧或事件帧 `scalars[key]` | 是 | OS-2、INC-E2E-2 |
| `state_q` | 同上 | `solve.ts:141-152` | 末帧或事件帧 `q[key]` | 是 | OS-1/2、E2E-1 |
| `body_state` | `bodyId`, `field`, `component?`, `eventType?`, `order?` | `solve.ts:165-187` | 多体按 id，单体回退 `state.body` | 是 | OS-4 |

`cast` 只出现在 `scalar`/`state_q`，联合类型为 `"boolean"|"symbolic"`；`castAnswerValue()` 还支持 `"vector"`（`answerValue.ts:56`），但没有声明可以触发它。（F-13）`order` 字段在三个事件量分支上被声明但未消费。（F-14）

### 2.7 Frame

| 形状 | 字段 | 必填 | 默认 | 生产者 | 消费者 | 测试 | 分类 |
|---|---|---|---|---|---|---|---|
| legacy `PhysicsState`/`SimulationFrame`（`legacy/types.ts:17-30`） | `time, position, velocity, acceleration, stage, forces{gravity,normal?,friction?}` | 全部除 normal/friction 必填 | 初始 acceleration `{0,0}`、friction `{0,0}` | `legacy/simulator.ts:32-49`；`modelStateToLegacyState()`（adapters:340-360） | golden PHYS-001、legacy 播放/渲染 | LEG-3、milestoneC、GOLDEN-1 | [证实] |
| 模型帧 `ModelPhysicsState`（`model/types.ts:37-47`，作为 `result.frames[]`） | 见 2.5 | 见 2.5 | 见 2.5 | `simulator.ts:281-324` | 模型渲染、`solve.ts`、golden PHYS-002 | E7-1/2、P3-11..18 | [证实] |
| `GoldenBaseline.frames`（`tests/golden/*.json`） | PHYS-001 = legacy 形状；PHYS-002 = 模型形状 | — | `integrity.hashInput = "JSON.stringify({ frames, events })"` | 冻结脚本（历史产物） | `tests/goldenScenarios.ts:49-53`、比较器 | GOLDEN-0/1、C-01..11 | [证实]（两套形状并存） |

`modelStateToLegacyState()` 明确丢弃 `q`、`scalars`、`bodies`，并要求 `forces.gravity` 存在，否则抛错（adapters.ts:341-343）。这不是隐式默认值，而是有损的显式转换。（F-09）

### 2.8 Event

| 形状 | 字段 | 必填 | 默认 | 生产者 | 消费者 | 测试 | 分类 |
|---|---|---|---|---|---|---|---|
| `CandidateEventIR`（types.ts:190-206） | `id,type,objectId,sourceType,verification:"pending_physics"`；`trigger?` | 全部除 trigger | verification 固定 | recipe assemble | bridge 类型映射、部分 build、validate | P05-4、BR-1 | [证实] |
| `ModelEventDef`（model/types.ts:155-165） | `id,type,priority,fromStages`；`geometryId?,nextStageId?,restitution?,description?` | 前四必填 | `restitution` 默认 0（碰撞事件）；其他无 | recipe build / adapters | `createEventRegistry()`、`events.ts`、`simulator.ts` | B0-02、E6-1..5 | [证实]；`description` [无消费者] |
| `ModelSimulationEvent`（model/types.ts:330-338） | `id,type,time,position,velocity,previousStage,nextStage` | 全必填 | `id = type + "_" + index` | `eventSystem.ts:53-67` | `solve.ts:41-70`、`modelScene.ts:284-303` | E3-2、P3-26/27 | [证实] |
| legacy `SimulationEvent`（legacy/types.ts:32-40） | `id,type,time,position,velocity,previousStage,nextStage` | 全必填 | 同上 | `legacy/simulator.ts:101-109` | golden PHYS-001、legacy 事件表 | C3/C4、GOLDEN-1 | [证实] |

事件类型词表跨三层不一致：IR 9 个小写枚举 → 模型层字符串（bridge `EVENT_TYPE_MAP`，`rope_slack/stop` 无映射）；legacy `EventType` 只有 5 个大写值，`legacy/adapters.ts:106` 用 `as EventType` 强转；recipe 扩展事件（如 `LINE_END_TYPE`、`TURN_AT_REST_TYPE`）不在 legacy 联合内。（F-11）

`src/model/types.ts:38` 的 `Verification` 联合包含 `confirmed/not_applicable`，但 `CandidateEventIR.verification` 字面量只能是 `pending_physics`，`validate.ts:362-364` 也强制这一点。语义是「候选事件不得伪装为已发生」，不是可自由切换的状态字段。

### 2.9 TargetAnswer（`src/problem/solve.ts:20-29`）

| 字段 | 类型 | 含义 | 必填 | 默认值 | 生产者 | 消费者 | 测试 | 分类 |
|---|---|---|---|---|---|---|---|---|
| `id` | `string` | 对应 `target.id` | 是 | 无 | `makeAnswer()` | UI 表格按 id 展示 | P2-3、SC-2 | [证实] |
| `label` | `string` | 题面问项标签 | 是 | 来自 `ModelOutputDef.label` | recipe outputs → solve | UI | P2-3 | [证实] |
| `value` | `number` | 数值答案（兼容既有算式/golden） | 是 | 无 | `answerOf()` | golden:53-60、格式化 | P3-19..25 | [证实] |
| `unit` | `string` | 单位 | 是 | 来自 `ModelOutputDef.unit` | recipe outputs → solve | 格式化、golden | P3-21 | [证实] |
| `basis` | `string` | 取值依据（事件/末帧/scalars 键） | 是 | 由 `answerOf()` 拼接 | solve | `problemPage.ts:252` | OS-1..4 | [证实] |
| `typed?` | `AnswerValue`（`number|boolean|SymbolicValue|VectorValue`） | 类型化答案 | 否 | `makeAnswer()` 总是写入：无 cast 时为 `value` 本身 | `castAnswerValue()` | `answerFormatters.ts`、`formatAnswers()` | AV-1..4、P3-21/35 | [证实] |

Golden PHYS-002 的 `answers[]` 只有 `id/label/value/unit/basis`，没有 `typed`，是历史快照的子集；`golden.test.ts:45-61` 只读这四个字段（不含 label），所以不会因新增 `typed` 失败。

### 2.10 Scene JSON

| 载体 | 定义位置 | 字段 | 生产者 | 消费者 | 测试 | 分类 |
|---|---|---|---|---|---|---|
| 运行时 Scene JSON | **不存在** | — | `src/**` 中 `JSON.stringify` 共 4 处：`llm.ts:91`（LLM 请求）、`problemPage.ts:150`（localStorage 设置）、`api.ts:66/83`（代理请求/HTTP 响应） | — | — | [未确认] |
| `types.ts:8` 注释声称「对外 JSON 直接序列化本结构」 | `src/problem/types.ts:8` | `ProblemIR` 全量 | 无对应代码 | 无 | 无 | [未确认]（注释与实现不一致） |
| Benchmark 输入 schema | `tests/benchmark/PhysicsSceneParser-Benchmark-V1.0.schema.json:1-206` | `id/category/tags/question/gold/checks/status` 必填；`gold.geometry/constraints/forces/events/targets/answers/unknowns` 等 | benchmark 数据集 | `tests/benchmarkSupport.ts`、`benchmark.test.ts` | B-01..B-06 | [证实]（测试数据集契约，非运行时 Scene JSON） |
| Golden 结果快照 | `tests/golden/PHYS-001-baseline.json`、`PHYS-002-baseline.json` | `schemaVersion/sceneId/coordinateSystem/tolerances/integrity/keyframes?/answers?/frames/events` | 基线冻结脚本 | `tests/goldenScenarios.ts`、`goldenCompare.ts` | GOLDEN-0/1、C-01..11 | [证实]（结果快照） |

不能确认是否存在「计划中的对外 Scene JSON schema」，因为仓库里没有序列化入口、没有 schema 文件、也没有相关测试。这一点保留为 UNKNOWN，不做推测。（F-16）

---

## 3. 重点检查：ProblemIR 字段是否真正被下游消费

矩阵中的 `只读 kind/id` 表示 build 只用声明的标识或类型，不读 `params`/数值；`硬编码` 表示该 recipe 完全不读对应 IR 数组。

| recipe（`build()`） | geometry | constraints | forces | candidateEvents |
|---|---|---|---|---|
| `incline.ts:214-260`（光滑） | 只读 `kind=incline` 的 `id`（:223） | **硬编码 `[]`**（:250） | **硬编码 `force.gravity`**（:249） | **硬编码 `LINE_END_TYPE`**（:230-237） |
| `incline.ts:269-358`（粗糙返回） | **硬编码** `geometry.incline`（:291） | **硬编码 `[]`**（:348） | **硬编码** gravity/friction（:343-347） | **硬编码** TURN/LINE_END（:313-328） |
| `incline.ts:367-420`（受外力） | **硬编码** `geometry.incline`（:380） | **硬编码 `[]`**（:412） | **硬编码** gravity/applied（:408-411） | **硬编码** LINE_END（:389-396） |
| `projectile.ts:368-424` | 读 `kind=ground` 的 `id` 与 `params.y`（:220,228-231） | 读 surface 约束 + side（:269,289） | 读 gravity 类型（:270） | 读 `landing`（:271） |
| `connection.ts:185-312` | 读 pulley/ground 的 kind 与 id（:201-202,222-223） | 读 rope 约束（:203,253） | 读 gravity/tension（:204-205） | 读 `release` 的 id（:206,227），**type 硬编码 `RELEASE`**（:264） |
| `spring.ts:170-283` | 读 spring 几何（:185,204） | 读 spring_constraint（:186） | 读 gravity/spring_force（:187-188） | 场景 `candidateEvents` 为空，config `events:[]`（:280） |

另有统一能力检查 `inspectBridge(ir)`（`bridge.ts:181-204`）会遍历四个数组，确认每个 `kind/type` 都有模型层映射；`builder.ts:27-33` 与 projectile `build():369-375` 在构建前调用它。因此 incline 的硬编码不会绕过「声明是否可翻译」校验，但声明的具体内容（id、magnitude、trigger）不影响构建结果。

结论：`geometry/forces/constraints/candidateEvents`（任务文档的 geometries/forces/constraints/events）**并非全链路等价契约**。它们对 projectile/connection/spring 是真实输入；对 incline 三个 recipe 只是通过校验的声明，实际物理由 recipe 内硬编码决定。（F-07、F-11）

---

## 4. 同义、重复、类型不一致与隐式转换

| 编号 | 现象 | 证据 | 判定 |
|---|---|---|---|
| F-01 | 文档名 `geometries`/`events`/`ModelState` 与代码名不符 | `types.ts:250,278,284`；`model/types.ts:37,225,235` | 命名不一致，非类型缺陷 |
| F-08 | 同一个 `forces` 表示四种东西：受力声明、力规则、实际矢量、legacy 三键结构 | `types.ts:153`；`model/types.ts:106`；`model/types.ts:43`；`legacy/types.ts:23` | 同名字段语义分层，需按类型限定 |
| F-03 | 初态双写：`bodies[].initial` 与 `initialConditions[]`；只有前者被 build 消费 | `projectile.ts:233-238`；`corrections.ts:113-130` | 重复表达；`acceleration` 从未被产出 |
| F-09 | Frame 两套形状（flat vs nested），golden 两套并存 | `legacy/types.ts:17-30`；`model/types.ts:37-47`；两个 golden JSON | 有显式转换但丢字段（q/scalars/bodies） |
| F-11 | 事件类型三套词表；legacy 出口用 `as EventType` 断言 | `types.ts:190-206`；`bridge.ts:128-138`；`legacy/types.ts:10-15`；`adapters.ts:106` | 未经运行时校验的断言 |
| F-10 | `degree/dimensionless/boolean` 被断言为 `SIUnit`；`mark:"returns"` 不在 `ModelEventDef` 中 | `incline.ts:43-45,327` | 类型层硬断言，靠 capability 运行时放行 |
| F-07 | IR 词表→模型词表存在显式 map（`normal_force→normal`、`external_force→applied` 等） | `bridge.ts:84-168` | 显式转换，符合契约；未映射值为拒绝而非静默丢弃 |
| F-06 | `outputs()` 与 `build().outputs` 两套问项映射实现 | `registry.ts:66`；`scenarioContract.test.ts:82` | 重复实现，运行时只走后者 |
| F-14 | `ModelOutputSource.order` 在三个事件量分支被声明但未消费 | `solve.ts:106-142` | 字段存在但无行为差异 |
| F-13 | `castAnswerValue(...,"vector")` 无触发路径 | `answerValue.ts:46-57`；`model/types.ts:171-210` | 死能力 |
| F-05 | `ModelFrame` 的 basis/plane/gravityInPlane/anchorReason/ambiguous/candidates 无消费者 | 取证日志 `CONSUMER|ModelFrame.*` | 声明性元数据，不影响仿真 |
| F-04 | `outputSpec` 展示字段、`TargetIR.precision` 只校验不生效 | `validate.ts:611,617-626`；`modelScene.ts:284` | 校验约定与渲染实现分离 |
| F-16 | 「对外 JSON 直接序列化 ProblemIR」的注释无对应实现 | `types.ts:8`；`JSON.stringify` 4 处均无关 | 语义未确认 |

---

## 5. 四类判定汇总

### 5.1 已证实的契约

- ProblemIR 由 `assembleProblemIR()` 统一装配；规则与 LLM 走同一骨架（`parser/assemble.ts:24-99`）。
- `buildSceneConfig()` → recipe `build()` → `runModelConfigSimulation()` → `solveTargets()` 是真实运行时链路（`builder.ts:19-35`、`problemPage.ts:502-509`）。
- `inspectBridge()` 对 geometry/constraint/force/event 做封闭词表检查，不可映射即抛错（`bridge.ts:181-204`、`BR-4`）。
- `ModelSimulationEvent` 的生成规则（id/type/time/position/velocity/前后阶段）在 `eventSystem.ts:53-67` 明确。
- `TargetAnswer` 的 `value`/`typed` 双表示与 `cast` 显式来源（不靠猜测）在 `solve.ts:81-98`、`answerValue.ts:45-57` 明确。
- 四个内置场景的问项映射由 `ir.targets` 经 `outputsFor/outputsOf` 生成，未被 LLM 直接给出物理结果。

### 5.2 仅有类型声明但没有实际消费者的字段

- `ProblemIR.relations`、`motionStages`、`initialConditions`（业务消费者为 0；只有 validate）。
- `InitialConditionIR.acceleration`（无生产者也无消费者）。
- `outputSpec.showEventCoordinates`、`accelerationMode`、`showVectorArrows`、`precision`；`TargetIR.precision`。
- `ModelFrame.basis/plane/gravityInPlane/anchorReason/ambiguous/candidates`；`ModelSceneConfig.units`；`environment.airResistance`（内核未消费）；`ModelForceDef/ConstraintDef/EventDef.description`。
- `ScenarioRecipe.outputs(ir)`（运行时无调用，只有测试）。
- `Quantity.symbol/sourceText/span/sourceRegion`（仅写入与校验，`rawValue` 例外）。
- `ModelOutputSource` 的 `vector` cast 能力、`order` 在三个事件量分支上的声明。

### 5.3 通过默认值隐式补充的字段

| 位置 | 字段 | 默认值 | 影响 |
|---|---|---|---|
| `parser/assemble.ts:33-77` | `schemaVersion/status/outputSpec/validation/parseMeta/unknowns` | `"1.0"` / assessment 结果 / `{true,"magnitude",true,6}` / 各类空数组与标记 | 调用方不传也会被补齐 |
| `bridge.ts:162-164` | `ModelConstraintDef.side` | `unilateral-outer` | IR 未声明接触侧时默认外侧 |
| `incline.ts:223` | 几何 id | `"incline"` | IR 找不到 incline 几何时静默用默认 id |
| `projectile.ts:394-395` | 质量 | `1` | 题面/IR 未给质量时按 1 kg 计算 |
| `simulator.ts:168-169` | `dt/maxDuration` | `0.001/20` | 未传 options 时的积分步长与时限 |
| `simulator.ts:35-50` | 初始帧 `forces` | 用 `h=0` 走一步补齐 | t=0 帧出现 N/f，legacy 初始帧为 0 |
| `events.ts:733` 等 | `restitution`、事件 `nextStageId` 兜底 | `0` / 固定字符串 | 声明缺省时行为仍确定 |
| `scene/sceneConfig.ts:4-20` | PhysicsScene 参数 | `gravity=9.8, mass=1, ...` | legacy PHYS-001 场景默认参数，非 ProblemIR 链路 |

### 5.4 无法确认的语义

- **Scene JSON 产物**：没有序列化器或 schema，无法确认「对外 Scene JSON」的字段全集与兼容策略（F-16）。
- **`source.images` 的 IR 内语义**：只被校验，题面图片实际走 `ParseRequest.images → LlmRequest.images`，不是从 `ProblemIR.source.images` 读取。
- **`status` 的 `parsed/validation_failed/needs_confirmation` 等取值**：`SceneStatus` 联合声明了 6 个值，但 `assessProblemIR()` 只产出 `missing_information/needs_confirmation/ready_for_simulation`，初始为 `parsing`；另外两个值没有生产者。
- **`CandidateEventIR.trigger`**：校验允许 `Record<string, GeometryParam>`，但没有 recipe 读取它；事件触发条件实际写在 `ModelEventModel.condition/locateCondition` 代码里。
- **`ModelFrame.candidates`**：类型允许候选坐标系数组，但没有生产/消费代码，无法确认预期语义。
- **Benchmark `gold.forces/stages/events`**：schema 允许这些字段（`additionalProperties:true`），但是否全部题项都填、如何与运行时字段对应，超出本次只读静态证据范围。

---

## 6. 测试覆盖与缺口

| 类型 | 已有测试 | 缺口 |
|---|---|---|
| ProblemIR | P0-1..5、P05-1..5、P1-1..6、P1.5-1..4、P2-1..7、P4-12/18、BR-1..4、SC-5 | 没有测试断言 `relations/motionStages/initialConditions` 不参与构建；没有测试锁定 `outputSpec.precision` 不生效 |
| ScenarioRecipe | SC-1..6、CAP-1..3、GEN-1..4、INC-E2E-4 | `outputs()` 仅契约测试调用，没有与 `build().outputs` 的一致性测试之外的运行时检查 |
| ModelSceneConfig | B0-01..05、E4/E5/E7、P1a/P1b 系列、GA-1..4 | `ModelFrame` 元数据字段、`environment.airResistance` 无行为测试 |
| ModelState | B0-04、OS-1..4、P3-11..18 | `bodies` 多体 patch 的边界情况未系统覆盖 |
| ModelOutput/TargetAnswer | OS-1..4、AV-1..4、P3-19..40 | `order` 在 event_position/speed/acceleration 分支无差异测试；vector cast 无测试 |
| Frame/Event | LEG-1..3、C1..C10、E3-2、E6-1..5、GOLDEN-1 | PHYS-001 与 PHYS-002 的 Frame 形状差异只在 golden 数据中体现，没有类型级统一测试 |
| Scene JSON | B-01..B-06、GOLDEN-0/1、C-01..11 | 没有运行时 Scene JSON 输出测试（因为不存在序列化器） |

本次未执行测试命令：任务是只读契约审计，结论来自源码与既有测试文件的静态证据；日志中的命令是取证扫描与 git 状态检查，不是测试运行。不得据此声称「测试通过」。

---

## 7. 最终判定

1. 九个核心对象里，六个有明确的 TypeScript 定义与端到端消费者；`ModelState` 和 `Scene JSON` 在代码中不存在同名实体；`Event`/`Frame` 各有多套并存形状。
2. ProblemIR 的四个重点字段（`geometry`、非 `geometries`；`forces`；`constraints`；`candidateEvents`，非 `events`）只在 projectile/connection/spring 三个场景被真实消费；incline 三个 recipe 通过 bridge 校验后使用硬编码声明。
3. 已识别出 18 条可追溯发现（F-01..F-18），其中 7 条属于「仅有类型声明但无业务消费者」（F-02/03/04/05/06/13/18），4 条属于「无法确认语义」（F-01/08/11/16），1 条属于「隐式默认值」（F-15），其余 6 条为已证实契约或语义分层说明。详细机器可读条目见 `B1-03-contracts.json`。
4. 本报告不修改任何代码、类型、测试或基线数据。
