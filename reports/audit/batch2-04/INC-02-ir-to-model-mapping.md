# B2-04-01 — INC-02 ProblemIR → ModelSceneConfig 映射契约（冻结设计稿）

- 任务 ID：`B2-04-01-INC02-CONTRACT-FREEZE`
- 性质：**设计稿 / 冻结目标**；本轮不实施。凡标 `[CURRENT]` 为当前 `6101708` 代码事实，`[TARGET]` 为冻结设计规则，需 B2-04-02 另立任务并人工批准后才实施。
- 遵循：B2-02 D-1~D-6 与全局 R-1~R-8（`reports/audit/batch2/design/B2-02-decision-log.md`）
- 证据：`INC-02-current-state.md`、`logs/*.log`、`logs/inc02-probe.mts`、`logs/inc02-mutation.mts`

> ID 生成总原则（`[TARGET]`）：**IR 声明的 id 是语义权威**。一对多派生只允许从 IR id + 具名后缀显式生成，并在映射表中登记；禁止硬编码、禁止静默覆盖、禁止同名冲突。所有转换统一经 `bridge.toModelId(prefix, id)`（幂等前缀，`bridge.ts:171-173`）。

---

## 1. Geometry 映射（一条 IR incline → 上滑 + 返回两条 Model geometry）

| # | IR 来源 | Model 目标 | 转换规则 `[TARGET]` | 当前 `[CURRENT]` | 分类 |
|---|---|---|---|---|---|
| G1 | `geometry[kind=incline].id`（唯一一条） | 上滑 geometry id | `upId = toModelId("geometry", irGeometry.id)`，即 `geometry.<IR id>` | 硬编码 `geometry.incline`，改 IR id 不生效（M1） | 原始→转换 |
| G2 | 同一 `irGeometry.id` | 返回 geometry id | `returnId = upId + ".return"`；显式登记为一对多派生 | 硬编码 `geometry.incline_return` | 派生 |
| G3 | `givens.sin_theta`（权威）或 `givens.theta` | 两条 geometry 的 `slopeAngle/tangent/normal` | `angle = asin(sin_theta)`（0<sin<1），否则 `theta*π/180`；`tangent={cosθ,-sinθ}`、`normal={sinθ,cosθ}`、`slopeAngle=θ`。`cos_theta` 必须参与一致性校验（见 G6） | `buildFriction:502-505` + `inclineGeometry:115-134` | 派生 |
| G4 | 上滑 line 几何形状 | 上滑 `from/to` | `from = bodies[].initial.position`（权威）；`to = from + L_up×tangent`，`L_up` 取 IR `geometry.params.length` 或具名派生上限 | `from=(0,0)`，`to=(1e6·cosθ,-1e6·sinθ)`（哨兵 1e6） | 派生 |
| G5 | 派生 `max_distance` | 返回 line `to` | `max_distance = v0²/(2g(sinθ+μcosθ))`；`return.to = return.from + max_distance×tangent`；`return.from` 必须等于上滑顶点世界坐标（见 §7 连续性） | `max_distance=5`，`return.from=(0,0)`、`to=(4,-3)` | 派生 |
| G6 | `theta/sin_theta/cos_theta` 三角一致性 | 构建门禁 | 若三者同时存在：`|sinθ − sin(theta°)|≤eps` 且 `|cosθ − cos(theta°)|≤eps` 且 `sin²+cos²≈1`，否则 `ProblemBuildError("invalid_geometry")` 列出各侧值 | 无校验，cos_theta 被静默忽略（M4/M5） | `[TARGET]` 新增 |
| G7 | `geometry.params.angle/angleUnit` | 派生视图校验 | `angle` 与 `givens.theta` 一致、`angleUnit=degree`，否则冲突失败（R-2） | INC-02 未做（INC-01 `buildSmoothGeometry:286-309` 已做） | `[TARGET]` 对齐 INC-01 |

### 1.1 改 `geometry.id` 时的同步清单（T2）

`irGeometry.id = "rampX"` 时，`[TARGET]` 期望：
- `config.geometry[0].id = "geometry.rampX"`，`config.geometry[1].id = "geometry.rampX.return"`
- `stageGraph[incline].geometryId` = `geometry.rampX`；`stageGraph[slide_down_return].geometryId` = `geometry.rampX.return`
- `forces[friction].geometryId = geometry.rampX`；`forces[friction.return].geometryId = geometry.rampX.return`
- `events[turn].geometryId`（若声明）= `geometry.rampX`；`events[lineEnd].geometryId = geometry.rampX.return`
- `[CURRENT]`：以上全部仍为 `geometry.incline*`；`inclineEvents.ts` 的 `lineEndEvent.guard/action` 用字面 `event.lineEnd` 查事件再取 `geometryId`（`:13,24,59`），若改 Runtime event id 需同步改适配器——此项列为阻断/待决策（见 §7、open-questions OQ-A）。

---

## 2. Force 映射（一条 IR friction → 两个 Model force）

唯一推荐方案（消除冲突 ID 设计）：

| # | IR 来源 | Model 目标 | 转换规则 `[TARGET]` | 当前 `[CURRENT]` |
|---|---|---|---|---|
| F1 | `forces[type=gravity].id`（唯一） | `forces[]` 主重力 | `gravityId = toModelId("force", irGravity.id)`；两个阶段 `forceIds` 都引用它 | 硬编码 `force.gravity`（`:561-562,574`） |
| F2 | `forces[type=friction].id`（唯一） | 上滑摩擦 force | `frictionId = toModelId("force", irFriction.id)`；`coefficient = givens.mu`；`geometryId = upId` | 硬编码 `force.friction`（`:575`） |
| F3 | 同一 IR friction（一对多派生） | 返回摩擦 force | `frictionReturnId = frictionId + ".return"`；显式登记派生；`coefficient = 同一 givens.mu`；`geometryId = returnId` | 硬编码 `force.friction.return`（`:576`） |
| F4 | `givens.mu` | 两个 friction 的 coefficient | 单一数值权威，两处都引用同一 `mu`（R-1） | 已如此（`:575-576`） |
| F3b | IR friction `targetObject` | force 作用对象 | 当前 ModelForceDef 无 bodyId 绑定；`[TARGET]` 若需多体，显式写入 `bodyId=toModelId("body", targetObject)` 并校验唯一 block | 未绑定 |

### 2.1 力集合严格校验 `[TARGET]`

- IR `forces` 必须**恰好**包含 1 个 gravity + 1 个 friction；其余任何力（normal_force、external_force、重复 gravity/friction）一律 `ProblemBuildError(reason="unsupported_force")`，错误信息列出实际力数量与类型。
- 缺失 gravity / friction、重复任一、类型非 gravity/friction → 同样 `unsupported_force`。
- 不得静默忽略（当前 M8/M9 静默构建是缺陷，B2-03-CLOSE-01 已在 INC-01 `buildSmoothForce:376-396` 建立严格校验范式，INC-02 应保持一致）。
- gravity 的 IR id 经 `toModelId("force", id)` 进入两个阶段 `forceIds`（G 阶段）：`stage[incline].forceIds=[gravityId, frictionId]`、`stage[slide_down_return].forceIds=[gravityId, returnFrictionId]`。
- 多余/重复/缺失力统一 `reason="unsupported_force"`（与 `ProblemBuildError` 现有 reason 集合一致，`buildError.ts`）。

### 2.2 ID 可追溯示例（以真实 IR 为例）

IR：`force.gravity/gravity`、`force.friction/friction`
→ 推荐 Config：
- `forces[0] = {id:"force.gravity", kind:"gravity"}`（来自 IR gravity id）
- `forces[1] = {id:"force.friction", kind:"friction", geometryId:"geometry.incline", coefficient:mu}`（IR friction）
- `forces[2] = {id:"force.friction.return", kind:"friction", geometryId:"geometry.incline.return", coefficient:mu}`（派生，后缀 `.return` 显式登记）

唯一推荐方案，避免“两个 friction 同 id”或“返回力无来源”的二义性。

---

## 3. CandidateEvent 映射（IR 语义 → 运行时事件）

任务卡指定：

| IR CandidateEvent | Runtime Event | 语义 |
|---|---|---|
| `release` | 不映射 | 初始释放语义（仅表示 t=0 释放，不产生运行时事件定义） |
| `turning_point` | `TURN_AT_REST` | 上滑速度由负到 0 的转折点 |
| `reach_position` | `LINE_END` | 返回到斜面底端 |

关键问题（bridge 词表不一致）：`bridge.EVENT_TYPE_MAP.turning_point = "TURNING_POINT"`，`reach_position = "REACH_SURFACE"`（`bridge.ts:128-138`），但运行时斜面自定义事件是 `TURN_AT_REST`/`LINE_END`（`inclineEvents.ts:74,30`）。**不能直接调用通用 bridge 输出**，必须使用显式事件映射表。

`[TARGET]` 冻结规则：
- E1：`release` → 不生成事件；仅作为初始条件语义标记，登记为“不映射”。
- E2：`turning_point` → `TURN_AT_REST`。`runtimeId = toModelId("event", irEvent.id)`（如 `event.turning_point` → `event.turning_point`），事件定义 `type=TURN_AT_REST`。但 `turnAtRestEvent.action` 依赖 id `"event.turnAtRest"`（`inclineEvents.ts:95`）命中，因此实施时需引入 id 绑定表或让 action 支持从 eventDef 读取 id（属 B2-04-02 内核/适配层改造，见 §7 阻断）。
- E3：`reach_position` → `LINE_END`。`runtimeId = toModelId("event", irEvent.id)`；`lineEndEvent` 内部硬编码 `id="event.lineEnd"`（`inclineEvents.ts:13,24,59`），同样需 id 绑定或适配。
- E4：`assembleFriction()` **应**声明 `turning_point`、`reach_position` 两个候选事件（当前只有 release），作为 IR 语义来源；`reach_position` 可带 `params.geometryId` 指向返回几何。
- E5：显式 event mapping table 必须存在（映射字段：IR type → runtime type、runtime id 规则、fromStages、nextStageId、geometryId 来源），不得用 bridge 通用词表代替。
- E6：错误规则：缺失 `turning_point`/`reach_position` → `ProblemBuildError("unsupported_event")`；重复同类 → 显式拒绝；未知 type → `ProblemBuildError("unsupported_event")`；`release` 多于一条 → 允许但登记不映射（或按人工决策收紧）。
- E7：`fromStages/nextStageId/geometryId` 来源：`turning_point.fromStages=["incline"]`（上滑阶段），`nextStageId="slide_down_return"`，`geometryId=upId`；`reach_position.fromStages=["slide_down_return"]`，`nextStageId="bottom"`，`geometryId=returnId`。
- E8：`mark="returns"` 继续作为接口外扩展记录（`incline.ts:557` 的 `as ModelEventDef`），由 `LINE_END.action` 写 `scalars.returns=1`（`inclineEvents.ts:56-65`）供 boolean 答案取值；映射表中登记为派生扩展，不写入 `ModelEventDef` 类型。

---

## 4. Body 与 Initial State（D-2 权威）

`[TARGET]` 冻结规则：

| # | 项 | 规则 | 当前 `[CURRENT]` |
|---|---|---|---|
| B1 | `bodies[].initial.position` | 运行时位置**权威**；上滑几何 `from` 与 `config.bodies[0].position`、`config.initial.body.position` 必须一致 | 被忽略，硬编码 (0,0)（初值证据日志） |
| B2 | `bodies[].initial.velocity` | 运行时速度**权威**；必须存在且为有限向量 | 被忽略，由 `givens.v0` 硬编码 |
| B3 | `initial.q.v` | 从 IR 初速在 tangent 上投影：`q.v = velocity·tangent`；必须等于 `-v0`（上滑） | `-v0`（由 givens 派生） |
| B4 | `initial.q.s` | `s=0`，对应上滑几何起点 | `s=0` |
| B5 | `givens.v0` 与 `bodies[].initial.velocity` 关系 | 以 `bodies[].initial.velocity` 为运行时权威，`givens.v0` 为数值事实；二者投影不一致 → `ProblemBuildError("invalid_geometry")` 并列出两侧值（R-2） | 无校验，仅用 v0 |
| B6 | 质量 | IR `bodies[].mass` 缺失时具名派生默认 `1 kg`（R-3）；提供时校验 `kg` 且 >0 | `mass=1` 硬编码 |
| B7 | 法向速度 | `|velocity·normal|≤eps`，否则 `ProblemBuildError("invalid_geometry")`；不与 INC-01 混淆 | 未实现（INC-02 body 速度由 givens 派生，天然无分量） |
| B8 | `initialConditions[]` | 兼容/校验投影，不参与 build（D-2）；写入需与权威同步 | 仅校验 |
| B9 | TURN_AT_REST 时 q/velocity 重置 | `q={v:0,s:0}`、`velocity=(0,0)`（当前 `inclineEvents.ts:98-99`）；**但必须同时保证世界位置连续，见 §7** | 重置 q/velocity，位置未处理 |
| B10 | 返回阶段世界位置 | 必须由事件 action 把 body.position 显式设为上滑顶点，或返回几何 `from` 设为该顶点并保持 q.s 连续；二选一由人工决策 | 位置跳变 5 m（阻断） |

---

## 5. Outputs 单一来源（R-5/R-6）

`[TARGET]` 冻结规则：
- O1：`recipe.outputs(ir)` 是**唯一**映射定义；`build(ir)` 必须调用同一函数写入 `config.outputs`，不得在 build 内另写一份（当前 `buildFriction:582-586` 与 `frictionInclineRecipe.outputs():717-721` 重复）。
- O2 映射表：

| target.id | ModelOutputDef.source | 取值位置 |
|---|---|---|
| `max_distance` | `{kind:"scalar", key:"max_distance", eventType:"TURN_AT_REST", order:"first"}` | `solve.ts:153-164` 事件帧 scalar |
| `returns` | `{kind:"scalar", key:"returns", eventType:"LINE_END", cast:"boolean"}` | `solve.ts:153-164` + `castAnswerValue` |
| `bottom_speed` | `{kind:"event_speed", eventType:"LINE_END"}` | `solve.ts:126-135` 取 `hypot(vx,vy)` |

- O3：`targets[].id` 与 `outputs[].id` **一一对应且顺序一致**；未知 target → `ProblemBuildError("unsupported_target")`（当前 `outputsFor` 用 flatMap 静默丢弃，M12）；重复 target → 显式拒绝（当前 M13 未拒绝）。
- O4：`returns` 的 boolean 由 `LINE_END.action` 的 `scalars.returns=1` 产生（mark 派生），非物理计算。
- O5：数值不重算；`max_distance/bottom_speed` 全部来自仿真帧/事件（solve.ts 设计）。

---

## 6. 原始输入 / 派生输入 / 非映射字段分类

| 类别 | 字段 |
|---|---|
| 原始输入（IR 语义来源） | `geometry[].id/kind`、`forces[].id/type`、`candidateEvents[].id/type`、`bodies[].initial.*`、`targets[].id/label/unit`、`givens[].value/unit` |
| 派生输入（具名规则，见 §1~§5） | `slopeAngle/tangent/normal`、`max_distance`、`returnId=upId+".return"`、`force.friction.return`、`q.v=-v0`、三角门控、stageGraph、event priority/fromStages/nextStageId、mark="returns"、mass=1 kg |
| 显式不映射（登记理由） | `constraints[].*`（incline 物理由 motion+geometry 表达，D-1）、`release` 候选（初始语义标记，E1）、`motionStages/relations/initialConditions`（仅校验/D-2）、`givens[].rawValue/rawUnit/sourceText/span/confidence`（溯源展示）、`frame.gravityDirection`（复制但内核不读）、`targets[].precision`、`outputSpec.*` |

---

## 7. 两阶段运动的连续性与误差规则（`[TARGET]` 待人工决策）

当前代码已证实：**答案正确但位置不连续**（turn→post 5.000001 m，见 current-state §6.2）。冻结设计必须二选一：

| 方案 | 做法 | 影响 |
|---|---|---|
| A（推荐） | 让 `TURN_AT_REST.action` 同时写 `position = upGeometry.from + tangent×s_at_turn`（上滑顶点世界坐标），返回几何 `from` 设为同一顶点，`q.s` 继续从 0 递增 | 需修改 `inclineEvents.ts` 的 action 与 `buildFriction` 的返回几何；属内核/事件适配层 |
| B | 保持返回几何 `from=(0,0)`，但在 action 中不重置 `q.s`（保留 `-max_distance`），返回运动模型按 q.s 连续积分 | 需改事件 action 的 q 重置与返回阶段 s 语义；同样触及模型层 |

两者都**超出 B2-04-02 的纯 recipe 映射范围**，需人工批准并另立任务；本设计不自行选择实施。误差口径：连续性判据 `|pos(post) − pos(turn)| ≤ 1e-6·max(1,|pos|)`；数值容差沿用 `1e-6`。

---

## 8. 错误处理规则汇总（`[TARGET]`）

| 场景 | reason | 当前 `[CURRENT]` |
|---|---|---|
| 缺 `givens`（mu/v0/g/sin_theta 等） | `missing_parameter` | `givenValue` 抛 missing_parameter（已符合） |
| `cos_theta` 与 theta/sin 冲突 | `invalid_geometry` | 未校验（M5） |
| `sinθ≤μcosθ`（不返回） | `invalid_geometry`（保留当前 reason） | 已抛 invalid_geometry（M6） |
| 力缺失/重复/额外/未知 type | `unsupported_force` | 静默构建（M8/M9），与 INC-01 严格校验不一致 |
| 候选事件缺失/重复/未知 type | `unsupported_event` | 静默（M10/M11） |
| 未知/重复 target | `unsupported_target` | 静默跳过（M12/M13） |
| 几何 kind 不可翻译 | `invalid_geometry` | `inspectBridge` 已拒绝 |
| 位置不连续 | 构建期无法判定（运行时），登记为阻断风险 | 实测 5 m 跳变 |

---

## 9. 冻结结论

本映射契约给出唯一推荐方案；任何实施必须另立 B2-04-02 任务卡、取得人工批准，并保留 Golden/Benchmark 与容差不变。
`[TARGET]` 条目中涉及 `src/model/**` 或 `inclineEvents.ts` 的改动（§7 连续性、§3 E2/E3 id 绑定）属于范围外阻断，须人工决定是否授权。
