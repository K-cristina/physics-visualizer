# B2-02 — ModelSceneConfig 数据契约设计

- 任务性质：**设计稿**；以当前 `src/model/types.ts:219-238` 与运行时消费者为准；不修改任何类型或实现
- 代码基线：`5931c07`（branch `batch2`）；证据：`logs/code-facts.log`、`logs/baseline.log`
- 重要判据：**字段被构建出来 ≠ 被运行时使用**。本文把“生产者存在”和“消费者存在”分开记录；无消费者字段显式列出，不据此删除字段。

## 1. 顶层字段契约（12/12）

“物理/答案/渲染”列只记**直接**运行时效果；间接影响（例如 gravity 通过帧影响答案）在备注中说明。

| Field | 数据来源（当前） | 类型 | 单位 / 坐标 | 当前默认 / 兜底 | 目标合法性约束（当前未全部实现） | 运行时消费者（证据） | 物理仿真 | 答案提取 | 渲染 |
|---|---|---|---|---|---|---|---|---|---|
| `id` | `ir.sceneId`（四个 recipe 与三 incline build） | `string` | 无 | 无；直接取 IR | 必须与 `ProblemIR.sceneId` 一致；仅作关联 id | `src/config.id` 读取命中 0；`src/legacy/adapters.ts:255` 是 legacy 写入侧（`logs/code-facts.log:1271-1273`） | 否 | 否 | 否 |
| `units` | 四个 recipe 写 `"SI"` | `"SI"` | SI 单位制声明 | `"SI"` | 只能为 `"SI"`；单位换算必须在 IR 阶段完成 | `config.units` 读取命中 0（`logs/code-facts.log:1268-1269`） | 否 | 否 | 否 |
| `frame` | `ir.frame` + recipe 固定值 | `ModelFrame` | 世界 xy、y 向上；长度 m | `id="world-xy-y-up"`、`origin=ir.frame.origin ?? (0,0)`、`basis={(1,0),(0,1)}`、`gravityDirection={0,-1}` | `origin` 必须有限；`basis` 必须正交归一；`gravityDirection` 只作声明，重力数值由 `environment.gravity` 提供 | `src/model/**` 中 `scene.frame/config.frame` 命中 0；`render/modelScene.ts:62` 读 `frame.origin`；`solve.ts:197` 读 `frame.origin` | 否 | 是（仅 `horizontal_from_origin`） | 是（仅 `origin`） |
| `environment` | `givens.g` + 场景几何 | `{gravity:number; airResistance:boolean; groundY:number}` | `gravity` m/s²；`groundY` 世界 y | `airResistance=false`；projectile `groundY` 取 `-h`/`geometry.params.y`，spring `-100`，connection `0`，incline `-1e6` | `gravity` 必须有限且按场景 >0；`groundY` 必须有限；`airResistance` 无消费者，保留为显式声明 | `forces.ts:81,146`、`motions.ts:173,227,317`、`events.ts:139,377` 读 `gravity`；`events.ts:140` 读 `groundY`；`render/modelScene.ts:63,270` 读 `groundY` | 是（`gravity`/`groundY`） | 间接（由事件/帧取值） | 是（仅 `groundY`） |
| `bodies` | `ir.bodies[].id/mass/initial` + `givens` 数值 | `ModelBody[]` | 质量 kg；position/velocity/acceleration 世界坐标 | projectile 质量 `1` kg；incline 光滑/摩擦 `mass=1`；位置/速度各 recipe 显式给 | `id` 唯一且非空；`mass>0`；初值有限；多体场景 `bodyId` 必须能在 `bodies` 中找到 | `simulator.ts:287-320` 读 `initial.body`/`bodies` 建初态；`forces.ts:24,107`、`motions.ts:125,150,658-659`、`constraints.ts:42,105` 读质量与位置 | 是 | 间接（`body_state` 从帧取，非直接读 Config） | 间接（渲染读帧，不直接读 `config.bodies`） |
| `geometry` | `ir.geometry[].id/kind` + 场景参数 | `ModelGeometryDef[]`（line/circle/ground/vertical_plane/spring/pulley/wedge） | m / rad；世界坐标 | ID 前缀 `geometry.`；spring `restLength=0`；connection pulley `center=(1,0), radius=0.1` | `id` 唯一；`geometryId` 引用必须存在；line 需有限的 `from/to/tangent/normal`；circle 需 `radius>0` | `motions.ts:68-100,544`、`events.ts:24-45`、`forces.ts:110` 按 id 查表；`render/geometryAdapter.ts:58` 绘制 | 是 | 间接（事件/帧） | 是 |
| `forces` | `ir.forces[].id/type` + `givens`（k/mu/F 等） | `ModelForceDef[]` | 系数无量纲；`springConstant` N/m；`magnitude` N | ID 前缀 `force.`；`dependsOn=[]`；`restitution` 不属 force | `id` 唯一；`kind` 必须在注册表；`geometryId/bodyId` 引用存在；`friction` 系数 ≥0（incline 校验 μ≥0） | `motions.ts:135,151,242,423,506,642`、`forces.ts:54,351` 按 id/kind 读取；`stageGraph.forceIds` 绑定 | 是 | 间接 | 否（渲染只画帧内 `forces` 摘要，不读配置定义） |
| `constraints` | `ir.constraints[].id/type/geometryId/contactSide` | `ModelConstraintDef[]` | side 枚举；几何引用 | ID 前缀 `constraint.`；`side` 缺省 `unilateral-outer`（`bridge.ts:163`） | `id` 唯一；`kind/side` 在枚举内；`geometryId` 存在；rope 的 `bodyId/otherBodyId` 存在 | `simulator.ts:170-173` 建几何表（间接）；`constraints.ts:105-124`、`motions.ts:114,616`、`events.ts:462,625` 读取 | 是 | 间接 | 否 |
| `initial` | 由 `bodies`/`givens` 派生 | `{stageId;body;q;activeConstraints}` | 同 `ModelBody`；`q` 为场景广义坐标 | `projectile q={t:0}`；spring `{x:mg/k,v:0}`；connection `{}`；incline `{s:0,v:0 或 -v0}` | `stageId` 必须命中 `stageGraph`；`body.id` 应存在于 `bodies`；`activeConstraints` 应引用已声明 constraint id | `simulator.ts:287-298` 读全部子字段建初态；`motions.ts:724,835,979` 读 `initial.body.id` | 是 | 间接（初态决定帧/事件） | 间接 |
| `stageGraph` | recipe 按场景硬编码/派生 | `ModelStageDef[]` | 阶段 id 字符串；引用 id | `terminal` 缺省 false（`simulator.ts:24-27` 按 `===true` 判定） | `id` 唯一；`initial.stageId` 与事件 `nextStageId` 必须存在；`forceIds/constraintIds/eventIds` 引用存在；至少一个 terminal 阶段 | `simulator.ts:26,173,191`、`motions.ts:68,1079`、`events.ts:38,456,611,673` | 是 | 间接 | 是（`problemPage.ts:601` 展示阶段链） |
| `events` | `ir.candidateEvents[].id/type`（projectile/connection）或 recipe 硬编码（incline） | `ModelEventDef[]` | 时间 s；事件 type 字符串 | `restitution` 缺省 0（`model/events.ts`）；`nextStageId` 多处兜底 | `id` 唯一；`type` 必须在事件注册表；`fromStages`/`nextStageId` 引用存在；同级事件 `priority` 决定优先级 | `simulator.ts:174,193-215` 建事件注册表并选优先级；`inclineEvents.ts:13,24,59,95` 读 `events[].geometryId/nextStageId/mark` | 是 | 是（`solve.ts:107-140` 按事件取值） | 是（`eventTable.ts` 用结果事件） |
| `outputs?` | `ir.targets[].id/label/unit` + recipe 取值词汇 | `ModelOutputDef[]` | `unit` 来自 target；`source` 为取值器 | 可选；缺失时 `problemPage.ts:506` 用 `?? []` | 每个 `ir.targets[]` 必须有唯一对应 output id；未知 id 必须显式报错；`source.kind` 必须在 capability.outputSources 词表 | `model/types.ts:236` 明确“物理内核不读取”；`problemPage.ts:506` → `solve.ts:192-205` | 否 | 是（唯一入口） | 否 |

## 2. 关键嵌套字段消费者

| 字段 | 生产者（当前） | 运行时消费者与效果 | 是否实际参与物理/答案/渲染 |
|---|---|---|---|
| `frame.id` | 四个 recipe + incline `frameOf` 写 `"world-xy-y-up"` | `src/model/**` 无 `frame` 读取 | 否（类型/文档声明） |
| `frame.origin` | `ir.frame.origin ?? (0,0)` | `render/modelScene.ts:62-63` 纳入视图范围；`solve.ts:197` 作为 `horizontal_from_origin` 基准 | 答案：是；渲染：是；内核：否 |
| `frame.basis / plane / gravityInPlane / units / anchorReason / ambiguous / candidates` | recipe 固定值；`anchorReason` 由 `originAnchor/xAxis/yAxis` 拼字符串 | `frame.basis/anchorReason/ambiguous/candidates` 扫描命中 0；`src/model/**` 无 `frame` 读取 | 否；显式列为“构造但无消费者” |
| `frame.gravityDirection` | `ir.frame.gravityDirection` 复制 | 无读者；重力方向数值来自 `environment.gravity` | 否 |
| `environment.gravity` | `givens.g` | 全部运动/力/事件模型的重力数值源 | 物理：是；答案：间接；渲染：否 |
| `environment.airResistance` | 所有 recipe 写 `false` | 扫描仅命中声明与赋值（`logs/code-facts.log:1275-1287`） | 否 |
| `environment.groundY` | 按场景常量或 `-h`/`params.y` | `events.ts:140,377` 落地判定；`render/modelScene.ts:63,270` 地面线 | 物理：是；渲染：是 |
| `bodies[].mass` | projectile `1` 缺省；其余由 `givens` | `forces.ts:107,124`、`motions.ts:150,299,658-659` 计算加速度/张力 | 物理：是 |
| `bodies[].position/velocity` | recipe/初值派生 | `simulator.ts:287-320` 写入初态；renderer 只消费仿真帧 | 物理：是；渲染：间接 |
| `geometry[].id` | `toModelId("geometry", id)` 或 incline 固定 `geometry.incline` | `events.ts:13,24`、`motions.ts:68`、`render/geometryAdapter.ts:58` 按 id 关联 | 物理/渲染：是 |
| `geometry[].slopeAngle/tangent/normal/from/to` | incline 由 `givens.theta/L` 经 `inclineGeometry()` 派生 | `model/motions.ts`、`model/constraints.ts`、`model/forces.ts` 读取 | 物理：是；渲染：是 |
| `forces[].id/kind` | `toModelId("force", id)` + `toModelForceKind()` | `motions.ts`/`forces.ts` 注册表按 id/kind 查找 | 物理：是 |
| `forces[].coefficient/springConstant/magnitude/directionMode` | `givens.mu/k/F` 或固定 | `forces.ts:351` 系数查找；`motions.ts:242,642` applied 力；spring 常量由 `motions.ts` 读取 | 物理：是 |
| `forces[].description` | recipe 少量填写 | 无读者 | 否 |
| `constraints[].id/kind/side/geometryId` | `toModelId("constraint", id)` + bridge 词表 | `constraints.ts:105-124`、`events.ts:462,625`、`motions.ts:114,616` | 物理：是 |
| `constraints[].description` | projectile 填写 | 无读者 | 否 |
| `initial.stageId/body/q/activeConstraints` | recipe 派生 | `simulator.ts:287-298`、`buildInitialState()`（`:38-51`） | 物理：是 |
| `stageGraph[].id/motionId/forceIds/constraintIds/eventIds/geometryId/terminal` | recipe 硬编码 | `simulator.ts:26,173,191`、`motions.ts:1079`、`events.ts:38,456,611,673` | 物理：是；渲染：阶段链文本 |
| `events[].id/type/priority/fromStages/geometryId/nextStageId` | IR 声明绑定或 recipe 硬编码 | `simulator.ts:174,193-215`；`inclineEvents.ts:13,24,59,95` 按 id 读取 `geometryId/nextStageId/mark` | 物理：是；答案：是（结果事件） |
| `events[].restitution` | 缺省 0 | 内核碰撞模型使用（既有登记：`model/events.ts`） | 物理：是（碰撞场景） |
| `events[].mark` | incline friction 通过类型断言附加（`incline.ts:327`） | `inclineEvents.ts:23-25,56-64` 写 `scalars[mark]`；不在 `ModelEventDef` 接口中 | 物理/答案：是（扩展字段，需显式登记） |
| `events[].description` | projectile 填写 | 无读者 | 否 |
| `outputs[].id/label/unit` | 来自 `ir.targets[]` | `solve.ts:91-98` 构造 `TargetAnswer` | 答案：是 |
| `outputs[].source.kind` | recipe 词汇表 | `solve.ts:100-189` 分支取值 | 答案：是；物理：否 |
| `outputs[].source.order` | 仅 event_time/scalar/state_q/body_state 声明 | `solve.ts:108,142,154,166` 传入；`event_position/event_speed/event_acceleration_magnitude` 未传 | 答案：部分生效；规则见 D-4 |

## 3. 构造但当前无消费者的字段

以下字段允许继续存在，但不得在契约说明中被称为“参与物理/答案/渲染”：

- `id`、`units`
- `frame.id`、`frame.basis`、`frame.plane`、`frame.gravityInPlane`、`frame.units`、`frame.anchorReason`、`frame.ambiguous`、`frame.candidates`、`frame.gravityDirection`
- `environment.airResistance`
- `ModelForceDef.description`、`ModelConstraintDef.description`、`ModelEventDef.description`
- `outputs?` 对物理内核不可见（`model/types.ts:236`）

证据：`logs/code-facts.log:1265-1294` 的定向阴性扫描，以及 B2-01 §8 的既有登记。此清单不是删除建议；如需删除或赋义，须另立任务并获批准。

## 4. 引用完整性要求（目标）

当前代码只在构建期由各 recipe 自行保证；目标契约要求 Contract Test 显式检查：

1. `initial.stageId ∈ stageGraph[].id`；`stageGraph[].eventIds`、`nextStageId` 指向存在的事件/阶段。
2. `stageGraph[].forceIds ⊆ forces[].id`；`constraintIds ⊆ constraints[].id`；`geometryId ∈ geometry[].id`。
3. `constraints[].geometryId`、`events[].geometryId`、`forces[].geometryId` 可解析。
4. `stageGraph` 至少有一个 `terminal:true`，且从 `initial.stageId` 可达。
5. `outputs[].id` 与 `ir.targets[].id` 一一对应；不允许未映射或被静默丢弃的 target。
6. `bodies[].id` 与 `initial.body.id`、rope 的 `bodyId/otherBodyId` 一致。

这些是**目标约束**，本轮未新增校验代码，也未声称已被运行时验证。
