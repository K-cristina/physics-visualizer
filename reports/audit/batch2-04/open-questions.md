# B2-04-01 — Open Questions（INC-02 契约冻结未决项）

- 任务 ID：`B2-04-01-INC02-CONTRACT-FREEZE`
- 性质：未决问题登记；每项注明证据与建议决策，均**未自行裁决**，交人工批准。
- 标记：`[证实]` 本轮有代码/日志证据；`[假设]` 设计推断；`[UNKNOWN]` 证据不足。

---

## OQ-A（阻断，已收敛为 recipe-only 方案）— 返回阶段世界坐标 5 m 跳变

- **证据（证实）**：`logs/event-transition-evidence.log`：TURN_AT_REST 帧 `position=(-4.000000,3.000000)`，返回首帧 `position≈(0,0)`，`turn→post distance=5.000001 m`；根因链 `inclineEvents.ts:94-103`（action 重置 q.s、velocity，未处理 position）→ `simulator.ts:229-256`（applyModelPatch 不重算位置）→ `motions.ts:233`（返回几何 from=(0,0)，s 从 0 重算 position）。
- **性质**：命中任务卡 §12 Stop Condition 1（位置连续性无法从当前代码证明）；但根因是**返回几何的 `from` 被 recipe 设为世界原点**，而非物理内核缺陷。
- **论证（recipe-only，可在 B2-04-02 纯 recipe 映射范围内闭合）**：
  1. 运行时位置公式是 `position = geometry.from + tangent × q.s`（`motions.ts:233`，`[证实]`）：世界位置完全由「几何起点 + 广义坐标」决定。
  2. TURN_AT_REST.action 已把 `q.s` 重置为 0（`inclineEvents.ts:95-99`，`[证实]`）；返回阶段首帧的 `q.s` 从 0 开始。
  3. 因此只要把返回几何的 `from` 从世界原点改为**上滑顶点世界坐标** `P_turn = up.from + tangent × q.s_at_turn`，其中上滑初速 `q.v=-v0` 沿 `−tangent`，故 `q.s` 由 0 递减至 `q.s_at_turn = −L_max`（`L_max=max_distance`），即 `P_turn = up.from − L_max × tangent`（标准样例 `up.from=(0,0), L_max=5, tangent=(0.8,−0.6)` → `P_turn=(−4,3)`，与实测 TURN 帧一致 `[证实]`）。返回首帧 `q.s=0` → `position = return.from + tangent×0 = P_turn`，与 TURN 帧的 `body.position` 严格重合，跳变消除。
  4. 上述改动只在 `buildFriction` 构造返回 line 时赋值 `from/to`（映射 G5 已是 `[TARGET]`），**不需要**改 `inclineEvents.ts` 的 action、**不需要**改 `src/model/**`、不需要改 q/s 语义或任何物理公式；action 继续只重置 q/velocity，位置连续性由几何起点承担。
  5. 与 B2-03-CLOSE-01 D-03 修复范式一致：那里把 `geometry.from = body.initial.position` 解决 INC-01 的起点一致性；这里是同一手法作用于返回几何（把 `from` 绑定到上滑顶点而非硬编码原点）。
- **删除的方案（不可行 / 不必要）**：原方案 B「不重置 q.s、保留 -max_distance 连续积分」需修改事件 action 与 `src/model/**` 的 s 语义，超出纯 recipe 范围且破坏 D-2 的 `q.s` 重置约定，**删除，不再列为候选**。
- **建议决策**：批准 recipe-only 方案（返回几何 `from = P_turn`），纳入 B2-04-02 的 T14；验收改用**几何坐标关系断言**（顶点理论位置、TURN 帧与返回几何 `from` 均等于 `P_turn`、返回各帧 `position=from+tangent×q.s`、终点 `to=up.from` 且触发 LINE_END），逐分量沿用 eps=1e-6，不再检查相邻帧位移（正常运动相邻帧位移非零）；实施后须全量回归，Golden/Benchmark 不变。可直接转断言的 6 条见 `INC-02-test-plan.md` T14。
- **状态**：`DESIGN RESOLVED（recipe-only）`；本轮不实施。注意：上述连续性的**机制**由代码静态证实（步骤 1~4），**运行数值**须待 B2-04-02 实施后由 T14 实测，不提前宣称“已修复”。

## OQ-B — `bodies[].initial` 初值生成（权威归属已由 D-2 冻结，不再讨论）

- **证据（证实）**：`logs/initial-state-evidence.log`：改 IR `bodies[0].initial.position=(3,7)`、velocity=(0,0) 后，Config 与首帧仍为 `(0,0)`、速度 `(-8,6)`；`buildFriction:535-542` 由 givens 硬编码 body。
- **权威归属（非本 OQ 议题）**：B2-02 D-2 已冻结 `DECIDED`：运行时初值权威 = `bodies[].initial`，`initialConditions[]` 为兼容投影。本 OQ 不再重新讨论该归属，只解决“**合法初速向量由谁、在哪个阶段生成**”。
- **建议决策（生成路径）**：在 Parser/Assembly 阶段（`assembleProblemIR` → `recipe.assemble({request, extraction})`，`assemble.ts:24-99`）从 `givens.v0`（数值权威，D-1）+ `theta/sin_theta/cos_theta` 生成世界系初速向量并写入 `bodies[].initial.velocity`，使 `buildFriction` 可直接消费 B1/B2 而不再另算：
  - 上滑初速方向沿斜面向上，取 `tangent=(cosθ,−sinθ)`（`inclineGeometry:115-134`），故 `velocity = −v0 × tangent = (−v0·cosθ, v0·sinθ)`；标准样例 `v0=10, sinθ=0.6, cosθ=0.8` → `velocity=(−8, 6)`（与当前 Config 实测速度一致，`[证实]`）。
  - 同步写 `initialConditions[].velocity`（兼容投影，D-2 目标契约 1）；`q.v=velocity·tangent=−v0`（B3）由 recipe 从权威投影派生，不与权威双声明冲突。
  - 骨架 `makeSkeleton`（`incline.ts:110-185`）当前把 `bodies[].initial.velocity` 与 `initialConditions[].velocity` 写死 `{0,0}`（`:135,:172`），这是生成缺口而非权威冲突；改造点在 recipe 的 `assemble`，不触及 `ProblemIR` 类型。
- **状态**：`DESIGN RESOLVED`；生成阶段改造纳入 B2-04-02，不实施。

## OQ-C — 一对多 force 的 ID 规则

- **证据（证实）**：`logs/call-chain-evidence.log`/`mutation-evidence.log` M2/M3：改 IR force id 不影响 Config；`force.friction.return` 为硬编码派生。当前无显式派生登记。
- **建议决策**：采用映射文档 F1/F2/F3 唯一方案：gravity/friction id 经 `toModelId` 来自 IR，返回摩擦=`frictionId+".return"` 并显式登记；力集合严格校验 `unsupported_force`（对齐 INC-01）。
- **状态**：`TO BE DECIDED`（设计已冻结方案，待 B2-04-02 实施批准）。

## OQ-D — Event ID 契约统一（R2-03 冻结）

- **证据（证实）**：`bridge.ts:128-138` 通用映射为 `TURNING_POINT`/`REACH_SURFACE`，运行时自定义事件为 `TURN_AT_REST`/`LINE_END`（`inclineEvents.ts:30,74`）；`turnAtRestEvent.action:95` 与 `lineEndEvent:13,24,59` 按 registry id 命中。IR 骨架只有 release（`:494-497`）。
- **统一契约（R2-03，唯一口径）**：

  | IR CandidateEvent | Runtime Type | Runtime Registry ID |
  |---|---|---|
  | `release` | 不映射 | 不生成 |
  | `turning_point` | `TURN_AT_REST` | `event.turnAtRest` |
  | `reach_position` | `LINE_END` | `event.lineEnd` |

- **三层定义（不得混用）**：
  - **IR ID** = `candidateEvents[].id`，**语义来源**，仅存在于 IR。
  - **Runtime Type** = `TURN_AT_REST` / `LINE_END`，事件模型类型。
  - **Runtime Registry ID** = `ModelSceneConfig.events[].id` 的**实际值** `event.turnAtRest` / `event.lineEnd`（`inclineEvents.ts:109-112` 注册常量），仿真器据此查注册表并触发 guard/action。
  - `toModelId("event", …)` 派生 ID **不得冒充** Registry ID；`sourceEventId` 仅为映射审计/追溯信息，**不得声称它已存在于 ModelSceneConfig**。
- **范围边界**：不改 `inclineEvents.ts`、不改 `src/model/events.ts`、不改 `src/model/types.ts`（Registry 机制冻结）；实施仅在 mapping 层绑定，不构成内核阻断。
- **建议决策**：采用映射文档 E1~E8 的显式 mapping table（含冻结的 registryId 列），`assembleFriction` 声明 turning_point/reach_position，registry id 由常量绑定，IR id 改名不影响运行时查找。
- **状态**：`DESIGN RESOLVED（R2-03 统一契约）`；实施纳入 B2-04-02，不触及 `src/model/**`。

## OQ-E — 三角函数数值权威与校验（R2-02 冻结，与 OQ-H 同一规则）

- **证据（证实）**：`logs/mutation-evidence.log` M4/M5：改 sin_theta/cos_theta 后 slopeAngle 直接 `asin` 或忽略 cos，无冲突失败；`buildFriction:502-505` 从不读 cos_theta，而 capability `requiredGivens` 含 cos_theta（`incline.ts:688`）。
- **冻结口径（R2-02，`eps=1e-6` 不放宽、不新增比较规则、不改 Golden）**：
  1. **数值权威**：题面同时显式提供 `sin_theta` 与 `cos_theta` 时，**两者即几何数值权威**，`theta` 退化为名义角度信息（沿用 D-1「数值权威来自 givens」）。
  2. **单位圆校验（必须有）**：`abs(sinθ² + cosθ² − 1) ≤ eps`。标准样例 `0.6²+0.8²=1.0` 通过；M5 的 `sin=0.6, cos=0.9` → `1.17` 超差 → `invalid_geometry`。
  3. **角度范围与方向校验（必须有）**：校验斜面场景允许的角度范围与方向——第一象限 `sinθ>0`、`cosθ>0`（θ∈(0,π/2)）。**禁止只检查平方和而忽略象限**：如 `sin=−0.6, cos=0.8` 平方和=1 但 `sin<0` 仍须失败。内核 `slopeAngle` 由 tangent 派生（`motions.ts:120` `atan2(−t.y,t.x)`），该校验只在构建期门禁，不改类型/契约。
  4. **theta 不参与精度比对**：两三角值均存在时，**不再**用 `sin(theta°)/cos(theta°)` 与近似三角值做 `1e-6` 比较；sin37°≈0.6018 vs 给定 0.6 按题意不判冲突。
  5. **缺值派生规则**：缺少三角值时按明确规则从 `theta` 派生（`sinθ=sin(theta°)`、`cosθ=cos(theta°)`，度数转换口径 `slopeRadians:100-107`），再走第 2、3 条；不得静默混合不相容的显式值与派生值。
- **建议决策**：批准映射 G6 按上述五项口径落地（权威 → 单位圆 → 象限 → theta 名义 → 派生）；T5 覆盖五种输入。
- **状态**：`DESIGN RESOLVED（R2-02 口径已冻结）`；实施纳入 B2-04-02，不实施。

## OQ-F — outputs 单一来源与 target 严格性（D-3 已冻结，本项为实施对齐）

- **证据（证实）**：`logs/mutation-evidence.log` M12/M13：未知 target 被 `outputsFor` flatMap 静默跳过，重复 target 产出两个同名 output；`buildFriction:582-586` 与 `frictionInclineRecipe.outputs:717-721` 双份定义。
- **规则来源**：`outputs()` 单一来源与目标一一对应是 **B2-02 D-3 `DECIDED`（既有冻结规则）**，本轮不重新审批该规则，只登记 INC-02 当前实现与冻结规则的差距（`build` 与 `outputs` 双份定义、未知/重复 target 静默）。
- **建议决策**：实施对齐 O1~O5（复用 `recipe.outputs(ir)` 唯一映射、一一对应、未知/重复 `unsupported_target`）；属于执行既有 D-3，非新增待批事项。
- **状态**：`ALIGNED WITH FROZEN D-3`；实施纳入 B2-04-02，不实施。

## OQ-G — `mark:"returns"` 接口外扩展（R2-04 关闭：保留现有扩展）

- **证据（证实）**：`incline.ts:557` 用 `as ModelEventDef` 注入 `mark`，`ModelEventDef`（`types.ts:155-165`）无该字段；`inclineEvents.ts:23-25,56-65` 读取 mark 写 scalar。
- **当前实现方式（登记，不新增类型）**：采用最小范围方案——保留 `incline.ts:557` 的 `as ModelEventDef` 断言式接口外扩展及 `INC-02-test-plan.md` 已有断言，**不新增** `ModelEventDef.mark` 字段，不改 `src/model/types.ts`。
- **为何暂不扩展 Model 公共类型**：`mark` 是本场景 boolean 答案的派生标记，仅由 INC-02 的 LINE_END 读取；将其提升为公共 `ModelEventDef` 字段会扩大 Model 类型契约并触及内核，超出 B2-04-01/02 的 recipe 映射范围。保留断言式扩展把影响面限制在场景层，符合最小变更原则。
- **哪个事件读取该扩展**：`LINE_END`（runtime registry id `event.lineEnd`）的 `markOf()`（`inclineEvents.ts:23-25`）用断言 `as {mark?:string}` 读取 `config.events[].mark`。
- **`returns` 输出如何经 scalar 转 boolean**：`LINE_END.action`（`inclineEvents.ts:56-65`）在到达端点时按 mark 写 `scalars.returns=1`；`ModelOutputDef` 的 `{kind:"scalar", key:"returns", eventType:"LINE_END", cast:"boolean"}`（映射 O2）经 `solve.ts:153-164` + `castAnswerValue` 把该 scalar 转为 boolean 答案。
- **状态**：`DESIGN RESOLVED — retain existing extension`；不再列为实施阻断，不修改 Model 类型。

## OQ-H — sin_theta 与 theta 的权威关系（R2-02 冻结，与 OQ-E 同一规则）

- **证据（证实）**：`buildFriction:502-505` 当 `sin_theta∈(0,1)` 时优先 `asin`，忽略 theta 的精确度数；benchmark 给出 sin37=0.6（近似），`asin(0.6)≈36.87°` 而非 37°。
- **冻结口径（消除“容差需人工定”，R2-02）**：与 OQ-E 共用同一 `eps=1e-6` 与同一五项规则，不另设豁免：
  1. **权威**：`sin_theta` 与 `cos_theta` 并存时两者是几何数值权威，`theta` 仅为名义角度信息；tangent/normal 的两个分量直接取给定三角值（不再由 `asin` 反算 cos）。
  2. **单位圆**：`abs(sinθ²+cosθ²−1)≤1e-6` 恒校验。
  3. **象限/角度范围**：`sinθ>0, cosθ>0`（θ∈(0,π/2)），平方和=1 但落在非第一象限仍失败。
  4. **theta 不参与比对**：两值并存时不再用 `sin(theta°)/cos(theta°)` 与近似三角值做 1e-6 比较——sin37°≈0.6018 vs 给定 0.6 的约 1.8e-3 差异**不判冲突**。标准样例 `tangent=(0.8,−0.6)`、`slopeAngle=atan2(0.6,0.8)≈0.6435`。
  5. **缺值派生**：只给 theta 时按 `sin/cos(theta°)` 派生，再过 2、3 条，不与显式值混合。
- **建议决策**：按上述口径落地 G6；给定三角值直接构造 tangent（比 R1 的 `asin` 反算更保真），标准样例答案不变（T5/T15 覆盖）。
- **状态**：`DESIGN RESOLVED（R2-02 口径已冻结）`；与 OQ-E 合并实施，不实施。

## OQ-I — 工作区未跟踪项的处置

- **证据（证实）**：`logs/baseline.log`：`.ignore/`、`.workbuddy/`、任务卡未跟踪；用户已确认视为历史审计材料、不触碰。
- **状态**：已澄清，非阻断；本轮未纳入任何提交。

---

## 本轮不产生的 UNKNOWN

任务卡 §13 要求“没有未披露的关键 UNKNOWN”。本轮所有无法从代码/日志确认的事项均已登记为 OQ-A~OQ-I。经本次修订后状态收敛为：
- `DESIGN RESOLVED`：OQ-A（recipe-only 连续性）、OQ-B（Assembly 生成初速向量）、OQ-D（Event ID 分层）、OQ-E/OQ-H（R2-02 三角数值权威五项口径冻结）。
- `ALIGNED WITH FROZEN D-3`：OQ-F（执行既有 D-3，非新增待批项）。
- `DESIGN RESOLVED — retain existing extension`：OQ-G（R2-04 关闭，保留 `mark:"returns"` 断言式扩展，不扩展 Model 类型）。
- 仍 `TO BE DECIDED`（人工取舍，不属数据契约阻断点）：OQ-C（一对多 force ID，设计已冻结方案待实施批准）、OQ-I（已澄清）。
- OQ-A 的运行数值仍待 B2-04-02 的 T14 实测，不提前宣称已修复；PHYS-001 SHA 漂移沿用既有登记，不属于本任务新 UNKNOWN。没有静默假设。
