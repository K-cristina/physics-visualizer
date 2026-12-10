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
| G3 | `givens.sin_theta` + `givens.cos_theta`（并存时为**几何数值权威**，R2-02）；缺值时才用 `givens.theta` | 两条 geometry 的 `slopeAngle/tangent/normal` | **权威口径**：两三角值均显式存在时，`tangent={cosθ,−sinθ}`、`normal={sinθ,cosθ}` 的两个分量**直接取给定值**（不再由 `asin` 反算 cos，避免污染 `cos=0.8`）；`slopeAngle=atan2(sinθ,cosθ)`（内核 `motions.ts:120` 亦由 tangent 派生 `atan2(−t.y,t.x)`，一致）。theta 此时仅名义，`sin(theta°)/cos(theta°)` 不参与构造或比对（见 G6）。**派生口径**：仅缺值时按 G6 第 5 条从 theta 派生，且不得与显式值静默混合 | `buildFriction:502-505`（仅 `asin(sin)`）+ `inclineGeometry:115-134` | 派生 |
| G4 | 上滑 line 几何形状 | 上滑 `from/to` | `from = bodies[].initial.position`（权威）；`to = from + L_up×tangent`，`L_up` 取 IR `geometry.params.length` 或具名派生上限 | `from=(0,0)`，`to=(1e6·cosθ,-1e6·sinθ)`（哨兵 1e6） | 派生 |
| G5 | 派生 `max_distance` | 返回 line `from/to` | `max_distance = v0²/(2g(sinθ+μcosθ))`；上滑初速沿 `−tangent`，`q.s` 由 0 递减到 `−max_distance`，故上滑顶点 `P_turn = up.from + tangent×(−max_distance) = up.from − max_distance×tangent`（标准样例 `(−4,3)`）；`return.from = P_turn`（**连续性关键：不得为世界原点**）；返回阶段 `q.s` 被 action 重置为 0 后递增到 `+max_distance`，`return.to = return.from + max_distance×tangent = up.from`（滑回底端世界原点 `(0,0)`） | `max_distance=5`，`return.from=(0,0)`、`to=(4,-3)`（`from` 错设为原点导致 5 m 跳变；修正后应为 `from=(−4,3)`、`to=(0,0)`） | 派生 |
| G6 | `theta/sin_theta/cos_theta` 三角数值权威与校验 | 构建门禁 | **R2-02 冻结口径（eps=1e-6，不放宽、不改比较规则）**：①**数值权威**：题面同时显式给出 `sin_theta` 与 `cos_theta` 时，两者即几何数值权威，`theta` 退化为名义角度信息；②**单位圆校验（必须有）**：`abs(sinθ²+cosθ²−1)≤eps`，不满足 → `invalid_geometry`；③**角度范围与方向校验（必须有）**：校验当前斜面场景允许的角度范围与方向（第一象限：`sinθ>0`、`cosθ>0`、对应 `θ∈(0,π/2)`），不得只校验平方和而忽略象限；④**theta 不再参与精度比对**：两三角值均存在时，**不使用** `sin(theta°)/cos(theta°)` 与近似三角值做 `1e-6` 精度比较（标准样例 sin37°≈0.6018 vs 给定 0.6 属题面显式近似，不判冲突）；⑤**派生规则**：缺少三角值时按明确规则从 `theta` 派生（`sinθ=sin(theta°)`、`cosθ=cos(theta°)`），再走②③；不得静默混合不相容的显式值与派生值（例如仅给 sin、cos 由 theta 派生，但派生后与给定 sin 不满足单位圆 → 同样 `invalid_geometry`）。任一失败 `ProblemBuildError("invalid_geometry")` 并列出各侧值 | 无校验，cos_theta 被静默忽略（M4/M5） | `[TARGET]` 新增 |
| G7 | `geometry.params.angle/angleUnit` | 派生视图校验 | `angle` 与 `givens.theta` 一致、`angleUnit=degree`，否则冲突失败（R-2） | INC-02 未做（INC-01 `buildSmoothGeometry:286-309` 已做） | `[TARGET]` 对齐 INC-01 |

### 1.1 改 `geometry.id` 时的同步清单（T2）

`irGeometry.id = "rampX"` 时，`[TARGET]` 期望：
- `config.geometry[0].id = "geometry.rampX"`，`config.geometry[1].id = "geometry.rampX.return"`
- `stageGraph[incline].geometryId` = `geometry.rampX`；`stageGraph[slide_down_return].geometryId` = `geometry.rampX.return`
- `forces[friction].geometryId = geometry.rampX`；`forces[friction.return].geometryId = geometry.rampX.return`
- `events[turn].geometryId`（若声明）= `geometry.rampX`；`events[lineEnd].geometryId = geometry.rampX.return`
- `[CURRENT]`：以上全部仍为 `geometry.incline*`；`inclineEvents.ts` 的 `lineEndEvent.guard/action` 用运行时 registry id 字面 `event.lineEnd` 查事件再取 `geometryId`（`:13,24,59`）。
- `[TARGET]`：运行时 registry id（`event.turnAtRest` / `event.lineEnd`，见 §3）**冻结不变**，由 mapping table 把 IR 事件语义绑定到固定 registry id；因此改 IR event id 不影响运行时查找，无需修改 `inclineEvents.ts`。geometryId 同步完全在 recipe 的 mapping 输出中完成（T2），不构成内核阻断。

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

**R2-03 统一 Event ID 契约（唯一口径，禁止再出现第二种写法）**：

| IR CandidateEvent | Runtime Type | Runtime Registry ID |
|---|---|---|
| `release` | 不映射 | 不生成 |
| `turning_point` | `TURN_AT_REST` | `event.turnAtRest` |
| `reach_position` | `LINE_END` | `event.lineEnd` |

三层定义（不得混用）：
- **IR ID**：`candidateEvents[].id`，是**语义来源**，仅存在于 IR。
- **Runtime Type**：`TURN_AT_REST` / `LINE_END`，事件模型类型。
- **Runtime Registry ID**：`ModelSceneConfig.events[].id` 的**实际值**，即 `event.turnAtRest` / `event.lineEnd`（`inclineEvents.ts:109-112` 注册常量）。
- `toModelId("event", …)` 生成的派生 ID **不得冒充** Runtime Registry ID。
- `sourceEventId` 只能作为映射审计/追溯信息，**不得声称它已存在于 ModelSceneConfig**。
- 本契约不改 `inclineEvents.ts`、不改 `src/model/events.ts`、不改 `src/model/types.ts`（Registry 机制冻结）。

关键问题（bridge 词表不一致）：`bridge.EVENT_TYPE_MAP.turning_point = "TURNING_POINT"`，`reach_position = "REACH_SURFACE"`（`bridge.ts:128-138`），但运行时斜面自定义事件是 `TURN_AT_REST`/`LINE_END`（`inclineEvents.ts:74,30`）。**不能直接调用通用 bridge 输出**，必须使用显式事件映射表。

上述统一表即 §3 唯一的 Event ID 契约，下方 E1~E8 与 §1.1、OQ-D、DD-4 均引用它，不再另立映射表。补充两点定义（不构成第二套口径）：
- `toModelId("event", irEvent.id)` 只在 IR 侧派生**追溯 id**（如 `sourceEventId`，示例 `event.turning_point`），仅存在 IR/映射审计中，**不得**写入 `config.events[].id`。
- Model Event Registry id 的注册常量定义在 `inclineEvents.ts:109-112`（注册调用在 `:106-107`），仿真器按它查注册表并触发 guard/action（`:13,24,59,95`）。

`[TARGET]`：registry id 是**冻结常量**，不随 IR id 改名；IR id → registry id 由上表三列显式绑定。改 IR event id 只影响映射表输入，不需要改 `inclineEvents.ts`，不构成内核阻断。

`[TARGET]` 冻结规则：
- E1：`release` → 不生成事件；仅作为初始条件语义标记，登记为“不映射”。
- E2：`turning_point` → 事件定义 `type=TURN_AT_REST`、`id="event.turnAtRest"`（registry 常量）；IR id 经 `toModelId("event", irEvent.id)` 派生为追溯字段（如 `sourceEventId`），**不作为** `config.events[].id`。`turnAtRestEvent.action` 继续按 `event.turnAtRest` 命中（`inclineEvents.ts:95`），无需改适配器。
- E3：`reach_position` → `type=LINE_END`、`id="event.lineEnd"`（registry 常量）；`lineEndEvent` 的 guard/action 按 `event.lineEnd` 查表（`inclineEvents.ts:13,24,59`），无需 id 绑定改造；IR id 仅登记为追溯字段。
- E4：`assembleFriction()` **应**声明 `turning_point`、`reach_position` 两个候选事件（当前只有 release），作为 IR 语义来源；`reach_position` 可带 `params.geometryId` 指向返回几何。
- E5：显式 event mapping table 必须存在（映射字段：IR type → runtime type、**registryId（冻结）**、IR 侧派生 id、fromStages、nextStageId、geometryId 来源），不得用 bridge 通用词表代替。
- E6：错误规则：缺失 `turning_point`/`reach_position` → `ProblemBuildError("unsupported_event")`；重复同类 → 显式拒绝；未知 type → `ProblemBuildError("unsupported_event")`；`release` 多于一条 → 允许但登记不映射（或按人工决策收紧）。
- E7：`fromStages/nextStageId/geometryId` 来源：`turning_point.fromStages=["incline"]`（上滑阶段），`nextStageId="slide_down_return"`，`geometryId=upId`；`reach_position.fromStages=["slide_down_return"]`，`nextStageId="bottom"`，`geometryId=returnId`。
- E8（R2-04 关闭 OQ-G）：`mark="returns"` 保留现有接口外扩展方式（`incline.ts:557` 的 `as ModelEventDef` 断言），由 `LINE_END`（registry id `event.lineEnd`）的 `markOf()`（`inclineEvents.ts:23-25`）读取、`LINE_END.action` 写 `scalars.returns=1`（`:56-65`），再经 O2 的 `{kind:"scalar",key:"returns",eventType:"LINE_END",cast:"boolean"}` 由 `castAnswerValue` 转 boolean。映射表中登记为派生扩展，**不新增** `ModelEventDef.mark` 字段、**不改** `src/model/types.ts`；状态 `DESIGN RESOLVED — retain existing extension`，不再列为实施阻断。

---

## 4. Body 与 Initial State（D-2 权威；初速向量的生成阶段）

**权威归属已由 B2-02 D-2 冻结（`DECIDED`），本节不再重新讨论权威。** 运行时初值权威 = `bodies[].initial`，`initialConditions[]` 为兼容投影。本节只定义“合法初速向量在哪个阶段、如何生成到权威字段”，使 `buildFriction` 可直接消费而无须再按 givens 硬编码重建。

### 4.1 生成阶段与公式 `[TARGET]`

- 生成点：Parser/Assembly 阶段 `assembleProblemIR` → `recipe.assemble({request, extraction})`（`assemble.ts:24-99`；INC-02 = `assembleFriction`）。骨架 `makeSkeleton`（`incline.ts:110-185`）当前把 `bodies[].initial.velocity` 与 `initialConditions[].velocity` 写死 `{0,0}`（`:135,:172`），这是**生成缺口**，不是权威冲突。
- 输入（数值来自 givens，D-1）：`v0 = givens.v0`（m/s）；`sinθ/cosθ` 按 G6/OQ-E 的精度口径取值；`tangent=(cosθ,−sinθ)`（`inclineGeometry:115-134`）。
- 世界系初速向量（上滑沿斜面向上 = `+tangent` 方向）：`velocity = −v0 × tangent = (−v0·cosθ, v0·sinθ)`。标准样例 `v0=10, sinθ=0.6, cosθ=0.8` → `(−8, 6)`，与当前 Config 实测速度逐分量一致（`[证实]`，call-chain-evidence.log）。
- 同步写 `initialConditions[].velocity`（D-2 目标契约 1：权威 → 兼容投影）；`q.v = velocity·tangent = −v0` 由 recipe 从权威投影派生（下表 B3），不另立双声明。
- 法向分量必为 0（构造上满足 B7）；位置权威按 B1 保留。

`[TARGET]` 冻结规则：

| # | 项 | 规则 | 当前 `[CURRENT]` |
|---|---|---|---|
| B1 | `bodies[].initial.position` | 运行时位置**权威**；上滑几何 `from` 与 `config.bodies[0].position`、`config.initial.body.position` 必须一致 | 被忽略，硬编码 (0,0)（初值证据日志） |
| B2 | `bodies[].initial.velocity` | 运行时速度**权威**；由 §4.1 在 Assembly 阶段生成合法世界向量；必须存在且为有限向量 | 被忽略，由 `givens.v0` 在 build 阶段硬编码 |
| B3 | `initial.q.v` | 从权威初速在 tangent 上投影：`q.v = velocity·tangent`，恒等于 `-v0`（上滑）；不反向覆盖权威 | `-v0`（由 givens 派生） |
| B4 | `initial.q.s` | `s=0`，对应上滑几何起点 | `s=0` |
| B5 | `givens.v0` 与 `bodies[].initial.velocity` 关系 | 生成器写入权威后二者应一致；若权威速度与 `givens.v0` 投影不一致（如外部 IR 手改）→ `ProblemBuildError("invalid_geometry")` 并列出两侧值（R-2）。该校验是防双声明漂移，不是重新判定谁权威 | 无校验，仅用 v0 |
| B6 | 质量 | IR `bodies[].mass` 缺失时具名派生默认 `1 kg`（R-3）；提供时校验 `kg` 且 >0 | `mass=1` 硬编码 |
| B7 | 法向速度 | `|velocity·normal|≤eps`，否则 `ProblemBuildError("invalid_geometry")`；生成公式天然满足（零法向分量） | 未实现（INC-02 body 速度由 givens 派生，天然无分量） |
| B8 | `initialConditions[]` | 兼容/校验投影（D-2），由 §4.1 与权威同步写入，不参与 build 决策 | 仅校验 |
| B9 | TURN_AT_REST 时 q/velocity 重置 | `q={v:0,s:0}`、`velocity=(0,0)`（`inclineEvents.ts:98-99`），保持不变；**不要求 action 写 position**——位置连续性由返回几何 `from`（G5）承担，见 §7 | 重置 q/velocity，位置未处理 |
| B10 | 返回阶段世界位置 | 由 recipe 把返回几何 `from` 设为上滑顶点 `P_turn`（G5），`q.s` 从 0 起算 → 首帧 `position=P_turn` 连续（recipe-only）；无事件层写 position | 位置跳变 5 m（阻断，方案见 §7） |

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

## 7. 两阶段运动的连续性与误差规则（`[TARGET]` 唯一方案：recipe-only）

当前代码已证实：**答案正确但位置不连续**（turn→post 5.000001 m，见 current-state §6.2）。根因是返回几何 `from` 被 recipe 设为世界原点，而非物理内核缺陷。冻结设计收敛为**唯一方案**：

| 方案（唯一） | 做法 | 改动范围 |
|---|---|---|
| recipe-only | 在 `buildFriction` 构造返回 line 时把 `return.from = P_turn = up.from − max_distance×tangent`（上滑顶点世界坐标，G5；上滑 `q.s` 递减至负值），`return.to = P_turn + max_distance×tangent = up.from`（滑回底端）；`TURN_AT_REST.action` 保持现状（只重置 `q/velocity`，`q.s=0`），不写 position | **仅 recipe 映射层**（`incline.ts` 的 `buildFriction`）；不改 `inclineEvents.ts`、不改 `src/model/**`、不改 q/s 语义或物理公式 |

**机制（静态代码证据，非运行结论）**：运行时 `position = geometry.from + tangent×q.s`（`motions.ts:233`）；事件 action 已把 `q.s` 重置为 0（`inclineEvents.ts:95-99`），`applyModelPatch` 不重算位置（`simulator.ts:229-256`）。故返回首帧 `position = return.from + tangent×0 = P_turn`，与 TURN 帧的 `body.position=P_turn` 严格重合。该手法与 B2-03-CLOSE-01 的 D-03 修复（几何 `from` 绑定权威起点）同源。

**已删除的方案（不再列为候选）**：原方案 B「保持 `return.from=(0,0)`，在 action 中不重置 `q.s`、保留 `-max_distance` 连续积分」需改事件 action 与 `src/model/**` 的 s 语义，超出纯 recipe 范围且与 D-2 的 `q.s` 重置约定冲突，**删除**。

**判据口径（R2-01 修订）**：不采用相邻帧位置差判定（正常运动相邻帧位移非零）。改用几何坐标关系断言：`P_turn_expected = up.from − max_distance×tangent`；TURN 帧位置、返回几何 `from` 均逐分量等于该顶点；返回阶段每一帧满足 `position = return.from + tangent×q.s`；终点 `return.to == up.from`、`q.s ≈ max_distance` 且触发 LINE_END 进入 bottom。全部位置向量比较沿用现有 epsilon `1e-6`，不放宽、不改 Golden/Benchmark。可直接转断言的 6 条清单见 `INC-02-test-plan.md` T14。本轮不实施；方案的机制已静态证实，**运行数值须待 B2-04-02 由 T14 实测**，实施前仍登记为阻断。

---

## 8. 错误处理规则汇总（`[TARGET]`）

| 场景 | reason | 当前 `[CURRENT]` |
|---|---|---|
| 缺 `givens`（mu/v0/g/sin_theta 等） | `missing_parameter` | `givenValue` 抛 missing_parameter（已符合） |
| 三角数值权威冲突：不满足单位圆 / 非法象限（非第一象限）/ 缺省派生后与显式值混合不相容 | `invalid_geometry` | 未校验（M4/M5），cos_theta 被静默忽略 |
| `sinθ≤μcosθ`（不返回） | `invalid_geometry`（保留当前 reason） | 已抛 invalid_geometry（M6） |
| 力缺失/重复/额外/未知 type | `unsupported_force` | 静默构建（M8/M9），与 INC-01 严格校验不一致 |
| 候选事件缺失/重复/未知 type | `unsupported_event` | 静默（M10/M11） |
| 未知/重复 target | `unsupported_target` | 静默跳过（M12/M13） |
| 几何 kind 不可翻译 | `invalid_geometry` | `inspectBridge` 已拒绝 |
| 位置不连续 | recipe 期按 G5 把 `return.from=P_turn` 消除；运行期由 T14 几何坐标关系断言校验（顶点/起点/逐帧 `position=from+tangent×q.s`/终点，eps=1e-6；不检查相邻帧位移） | 实测 5 m 跳变（`return.from` 错设为原点），recipe-only 方案待实施 |

---

## 9. 冻结结论

本映射契约给出唯一推荐方案；任何实施必须另立 B2-04-02 任务卡、取得人工批准，并保留 Golden/Benchmark 与容差不变。
经本轮修订，全部 `[TARGET]` 条目均**收敛到 recipe / mapping 层**：§7 位置连续性采用 recipe-only（返回几何 `from=P_turn`，不改内核），§3 Event ID 采用冻结 registry id + 显式 mapping 绑定（不改 `inclineEvents.ts`），§4 初速向量在 Assembly 阶段生成到权威字段（不改 `ProblemIR` 类型）。不存在仍需改 `src/model/**` 或事件适配层的条目；原方案 B 已删除。
