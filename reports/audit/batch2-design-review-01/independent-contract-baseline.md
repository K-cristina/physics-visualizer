# B2-02 Independent Review — Phase A 独立重建的数据契约基线

- 审查对象：B2-02 设计稿 @ `033634fd15c0bd95a89274327ee7d6683c189156`
- 代码基线：`f65a413`（`f65a413..HEAD` 在 `src tests/golden tests/benchmark` 差异为空）
- 证据：本目录 `logs/source-spot-check.log`（独立从 `src/**` 抽取），B2-01 字段消费地图（已提交版）
- **方法论声明（诚实披露）**：任务卡 §3 要求 Phase A「先不读设计稿结论」以形成盲审基线。但用户在 Phase A 前明确指令「继续读文档，把设计稿内容读出来」，故该盲审隔离已被用户指令解除。本基线仍严格从 `src/**` 代码与 B2-01 已批准审计独立重建，每条附代码符号/行号；凡与设计稿相同的结论，均标记其代码证据来源，不照抄设计稿措辞。此限制不隐瞒、不美化。

## 1. ProblemIR 数据分组与字段语义（独立重建）

从 `src/problem/types.ts:250-312` 的 `ProblemIR` 接口提取 23 个顶层字段，按语义独立分组：

| 组 | 字段 | 代码事实（Producer / Consumer） |
|---|---|---|
| 身份/来源 | `schemaVersion` `"1.0"`、`sceneId`、`questionId`、`source{kind,text,images?}`、`parseMeta{parser,confidence,unresolved,warnings}`、`revisions?` | `assemble.ts:33-45` 装配；`validate.ts:411-421,647-679` 校验；`revisions` 仅 `problemPage.ts:511-514` 读 length |
| 场景分派 | `scenario{kind,confidence,evidence}` | `builder.ts:20` 按 kind 选 recipe；`validate.ts:717` |
| 坐标系 | `frame{units,originAnchor,origin?,xAxis,yAxis,gravityDirection,groundYExpr?}` | `validate.ts:435-441`；`origin` 被 `solve.ts:197`、`modelScene.ts:62` 读；`gravityDirection` 复制进 ModelFrame 但 model 层无读者 |
| 原始题面事实 | `givens: Quantity[]`（含 rawValue/rawUnit/sourceText/span）、`assumptions: AssumptionIR[]` | `parse/rule.ts`、`parse/llm.ts`、`corrections.ts:49-105`；`givens` 被全部 recipe `givenValue()` 读；`assumptions` 经 unknowns/status 间接影响门禁 |
| 物体与初值 | `bodies: PhysicsBodyIR[]`（id/type/mass/initial）、`initialConditions: InitialConditionIR[]` | 双轨：`corrections.ts:113-130` 同时写两套；四个 recipe build 读 `bodies[].initial`（projectile.ts:235），无 build 读 initialConditions（B2-01 consumer-search.log:949-955） |
| 场景结构 | `geometry: GeometryIR[]`、`relations: RelationIR[]` | `geometry[].id/kind` 驱动 ModelSceneConfig；`relations` 仅 `validate.ts:502-518` 校验（B2-01: VALIDATED_ONLY） |
| 约束/受力 | `constraints: ConstraintIR[]`、`forces: ForceIR[]` | projectile/spring/connection 真实驱动 config；三 incline 经 `inspectBridge()`（`bridge.ts:181-204`）校验后硬编码 |
| 运动候选 | `motionStages: MotionStageIR[]`、`candidateEvents: CandidateEventIR[]` | `motionStages` 仅校验；`candidateEvents` 驱动 projectile/connection 事件、incline 硬编码 |
| 问项/缺参 | `unknowns: UnknownIR[]`、`targets: TargetIR[]` | `unknowns` 驱动补参表单/门禁；`targets` 经 `outputsOf/For` → `config.outputs` → `solveTargets()` |
| 呈现 | `outputSpec{showEventCoordinates,accelerationMode,showVectorArrows?,precision?,answerFormat?}` | 只有 `answerFormat` 被 `answerFormat.ts:88-121` 消费；其余子字段仅校验 |
| 校验/状态 | `validation: ValidationIR`、`status: SceneStatus` | `status` 是 `problemPage.ts:481` 唯一 build/solve 门禁；`validation` 为静态快照 |

## 2. ModelSceneConfig 数据分组与字段语义（独立重建）

从 `src/model/types.ts:212-238` 提取 12 个顶层字段。核心判据：**「被构建出来」≠「被运行时消费」**。

| 字段 | 类型/结构 | 独立确认的运行时消费者 |
|---|---|---|
| `id` | string | `config.id` 在 `src/**`（非 legacy）读取命中 0 —— 构造但无读者 |
| `units` | `"SI"` | 读取命中 0 —— 构造但无读者 |
| `frame` | ModelFrame | `frame.origin` 被 `modelScene.ts:62`、`solve.ts:197` 读；`frame.basis/anchorReason/ambiguous/candidates/gravityDirection` 无读者 |
| `environment` | `{gravity,airResistance,groundY}` | `gravity` 被全部运动/力/事件模型读；`groundY` 被 `events.ts:140,377`、`modelScene.ts:63,270` 读；`airResistance` 无读者 |
| `bodies` | ModelBody[] | `simulator.ts:287-320` 建初态；`forces.ts`/`motions.ts` 读质量与位置 |
| `geometry` | ModelGeometryDef[]（line/circle/ground/vertical_plane/spring/pulley/wedge） | `motions.ts`/`events.ts`/`forces.ts` 按 id 查表；`geometryAdapter.ts` 绘制 |
| `forces` | ModelForceDef[] | `motions.ts`/`forces.ts` 按 id/kind 读；`stageGraph.forceIds` 绑定 |
| `constraints` | ModelConstraintDef[] | `simulator.ts:170-173`、`constraints.ts:105-124` 读 |
| `initial` | `{stageId,body,q,activeConstraints}` | `simulator.ts:287-298` 建初态 |
| `stageGraph` | ModelStageDef[] | `simulator.ts:26,173,191`、`motions.ts`、`events.ts` 读；`problemPage.ts:601` 展示阶段链 |
| `events` | ModelEventDef[] | `simulator.ts:174,193-215` 注册/选优先级；`inclineEvents.ts` 读；`solve.ts:107-140` 按事件取值 |
| `outputs?` | ModelOutputDef[] | **物理内核不读**（`model/types.ts:236` 注释明示）；仅 `problemPage.ts:506` → `solve.ts:192-205` 消费 |

**构造但无消费者的字段**（独立确认）：`id`、`units`、`frame.id/basis/plane/gravityInPlane/units/anchorReason/ambiguous/candidates/gravityDirection`、`environment.airResistance`、三个 `*Def.description`。

## 3. 各 ScenarioRecipe 的数据来源（6 个全部，非仅 incline）

注册清单（`registry.ts:127-132`）：`projectile.horizontal_launch`、`spring.vertical_static_equilibrium`、`connection.fixed_pulley_horizontal_hanging`、`incline.block_slide`、`incline.block_slide_with_friction_reversal`、`incline.block_slide_with_applied_force`。

| Recipe | 几何/力/约束/事件数据来源 | 关键事实 |
|---|---|---|
| projectile | IR `geometry/forces/constraints/candidateEvents` 真实驱动 config（`projectile.ts:220-320`） | 唯一真正读 `geometry.params.y` 的 recipe（:228）；质量缺省 1 kg（:394-395） |
| spring | IR 声明驱动 config（`spring.ts:185-241`） | `geometry.params.anchor/axis/restLength` 被 build **硬编码**（:216-222），IR params 未消费 |
| connection | IR 声明驱动 config（`connection.ts:201-268`） | pulley `center/radius/axle`、table `y`、rope 方向、张力方向均**硬编码**（:229-248,237） |
| incline（三个） | IR 声明仅经 `inspectBridge()` 校验，build 硬编码 | forces 写死 id（:249）、constraints=`[]`（:250,348,412）、events 写死 `LINE_END`/`TURN_AT_REST`（:327,331-332）；几何由 givens 重建（:223-228 等） |

## 4. 当前 IR → Model 映射（独立重建要点）

- 通用：`sceneId→id`（无读者）、`frame.origin→frame.origin`（`?? (0,0)`）、`targets[]→outputs[]`、`status/unknowns` 门禁不写 Config、`answerFormat` 不写 Config。
- 数值权威：`givens[].value/unit` 是 SI 数值事实源；`geometry.params`、`bodies[].initial`、`initialConditions` 不反向覆盖。
- 派生量：`extension=mg/k`（spring）、`slopeAngle/tangent/normal`（incline 由 givens）、`max_distance` 事件标量、`groundY=-h`、`side` 缺省 `unilateral-outer`（`bridge.ts:165`）。

## 5. 数据重复、硬编码、隐式默认、字段丢失（独立发现）

1. **重复**：`incline.ts` 三个 recipe 在 `build()`（:254/352/416）与 `recipe.outputs`（:449/490/529）各写一份相同 outputs 映射。
2. **硬编码**：三 incline 的 forces/constraints/events 与 spring/connection 的部分 geometry params 由 build 写死，与 IR 声明「同值但未读取」。
3. **隐式默认**：`origin ?? (0,0)`、`side ?? "unilateral-outer"`、projectile 质量 `1` kg、answerFormat 位数 `[2,3]`、`eventOf` 的 `order="first"`。
4. **字段丢失**：`flatMap` 对未知 target.id 返回空数组（`projectile.ts:428-431` 等）——静默丢弃问项。
5. **双轨初值**：`corrections.ts:113-130` 同时写 `bodies[].initial.velocity` 与 `initialConditions[].velocity` 与 `geometry.params.y`，但 build 只读前者——「补参只写 initialConditions」的错误描述被否定。

## 6. 有必要保留的场景差异

- projectile/spring/connection 的 `geometry/forces/constraints/candidateEvents` 是真实输入、驱动 Config；三 incline 是「校验后硬编码」。这是 `DECISIONS.md T-5` / B2-01 OQ-1 登记的结构张力，属于真实场景差异，不得在设计中伪装成已统一。

## 7. 无法从代码确认的语义（记为 UNKNOWN / TO BE DECIDED）

- `outputs()` 是否有仓库外消费者（src 内 `.outputs(` 命中 0，测试可能调用）。
- `source.images`、`relations`、`motionStages` 未来是否升级为权威。
- 同一 Config 两次仿真结果一致性（DECISIONS.md T-4）。
- 缺失值/非法单位的「目标」错误行为——当前代码行为与设计目标需区分。

## 8. 独立识别的设计风险（供 Phase B/C 对照）

- R-A：`config.id/units` 等构造无读者字段若被写成「参与模型」即为失实。
- R-B：D-2 初值统一若只改 initialConditions 不改 bodies[].initial，补参仍无效。
- R-C：D-5 改 geometry.params 消费者会改变数值结果，需 Golden/Benchmark 回归（不得无审批改基线）。
- R-D：D-4 三个 order 未传分支的歧义事件选择需 Contract Test 标记。
- R-E：把「硬编码值与 IR 声明同值」误当作消费——须按「是否读取字段」判定，而非字符串相同。
