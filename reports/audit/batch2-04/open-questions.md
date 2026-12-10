# B2-04-01 — Open Questions（INC-02 契约冻结未决项）

- 任务 ID：`B2-04-01-INC02-CONTRACT-FREEZE`
- 性质：未决问题登记；每项注明证据与建议决策，均**未自行裁决**，交人工批准。
- 标记：`[证实]` 本轮有代码/日志证据；`[假设]` 设计推断；`[UNKNOWN]` 证据不足。

---

## OQ-A（阻断）— 返回阶段世界坐标 5 m 跳变

- **证据（证实）**：`logs/event-transition-evidence.log`：TURN_AT_REST 帧 `position=(-4.000000,3.000000)`，返回首帧 `position≈(0,0)`，`turn→post distance=5.000001 m`；根因链 `inclineEvents.ts:94-103`（action 重置 q.s、velocity，未处理 position）→ `simulator.ts:229-256`（applyModelPatch 不重算位置）→ `motions.ts:233`（返回几何 from=(0,0)，s 从 0 重算 position）。
- **性质**：命中任务卡 §12 Stop Condition 1（位置连续性无法从当前代码证明）。修复需改 `inclineEvents.ts` 或 `src/model/**`，超出 B2-04-02 纯 recipe 映射范围。
- **建议决策**：人工二选一——方案 A（action 写 position=上滑顶点，返回几何 from 设为该顶点）或方案 B（不重置 q.s，保留 -max_distance 连续积分）。两者都需另立任务、全量回归、Golden/Benchmark 不变。
- **状态**：`TO BE DECIDED`；不实施、不放宽容差、不改测试判据。

## OQ-B — `bodies[].initial` 与 `givens.v0` 的权威关系

- **证据（证实）**：`logs/initial-state-evidence.log`：改 IR `bodies[0].initial.position=(3,7)`、velocity=(0,0) 后，Config 与首帧仍为 `(0,0)`、速度 `(-8,6)`；`buildFriction:535-542` 由 givens 硬编码 body。违反 B2-02 D-2（运行时初值权威应为 `bodies[].initial`）。
- **建议决策**：批准 D-2 落地——以 `bodies[].initial` 为运行时权威，`givens.v0` 为数值事实；不一致时 `invalid_geometry` 显式失败（R-2）；`initialConditions[]` 保留为兼容投影。注意这会影响 T7 变异点。
- **状态**：`TO BE DECIDED`。

## OQ-C — 一对多 force 的 ID 规则

- **证据（证实）**：`logs/call-chain-evidence.log`/`mutation-evidence.log` M2/M3：改 IR force id 不影响 Config；`force.friction.return` 为硬编码派生。当前无显式派生登记。
- **建议决策**：采用映射文档 F1/F2/F3 唯一方案：gravity/friction id 经 `toModelId` 来自 IR，返回摩擦=`frictionId+".return"` 并显式登记；力集合严格校验 `unsupported_force`（对齐 INC-01）。
- **状态**：`TO BE DECIDED`（设计已冻结方案，待 B2-04-02 实施批准）。

## OQ-D — `turning_point`/`reach_position` 与 `TURN_AT_REST`/`LINE_END` 语义桥接

- **证据（证实）**：`bridge.ts:128-138` 通用映射为 `TURNING_POINT`/`REACH_SURFACE`，运行时自定义事件为 `TURN_AT_REST`/`LINE_END`（`inclineEvents.ts:30,74`）；`turnAtRestEvent.action:95` 与 `lineEndEvent:13,24,59` 硬编码固定 id。IR 骨架只有 release（`:494-497`）。
- **建议决策**：采用显式 event mapping table（映射文档 E1~E8），`assembleFriction` 声明 turning_point/reach_position；运行时 id 绑定需适配 `inclineEvents.ts`（属范围外，关联 OQ-A）。
- **状态**：`TO BE DECIDED`。

## OQ-E — `cos_theta` 一致性

- **证据（证实）**：`logs/mutation-evidence.log` M4/M5：改 sin_theta/cos_theta 后 slopeAngle 直接 `asin` 或忽略 cos，无冲突失败；`buildFriction:502-505` 从不读 cos_theta，而 capability `requiredGivens` 含 cos_theta（`incline.ts:688`）。
- **建议决策**：批准映射 G6 三角一致性门控（三者并存时校验，冲突 `invalid_geometry`）。
- **状态**：`TO BE DECIDED`。

## OQ-F — outputs 单一来源与 target 严格性

- **证据（证实）**：`logs/mutation-evidence.log` M12/M13：未知 target 被 `outputsFor` flatMap 静默跳过，重复 target 产出两个同名 output；`buildFriction:582-586` 与 `frictionInclineRecipe.outputs:717-721` 双份定义。
- **建议决策**：批准 O1~O5（唯一来源、一一对应、未知/重复显式错误）。
- **状态**：`TO BE DECIDED`。

## OQ-G — `mark:"returns"` 接口外扩展

- **证据（证实）**：`incline.ts:557` 用 `as ModelEventDef` 注入 `mark`，`ModelEventDef`（`types.ts:155-165`）无该字段；`inclineEvents.ts:23-25,56-65` 读取 mark 写 scalar。
- **建议决策**：是否把 `mark?` 正式加入 `ModelEventDef` 类型（触及 `src/model/types.ts`）还是保留断言式扩展并登记为“有意的接口外约定”。
- **状态**：`TO BE DECIDED`（两种方案均需人工取舍）。

## OQ-H — sin_theta 与 theta 精度优先

- **证据（证实）**：`buildFriction:502-505` 当 `sin_theta∈(0,1)` 时优先 `asin`，忽略 theta 的精确度数；benchmark 给出 sin37=0.6（近似），`asin(0.6)≈36.87°` 而非 37°。
- **说明**：当前答案正确依赖“sinθ/cosθ 题面给定值优先”，与 D-1 数值权威一致；但 G6 一致性校验若严格按 `sin(theta°)` 比对会把默认样例判为冲突（sin37°≈0.6018 vs 0.6）。
- **建议决策**：一致性校验对“题面显式给定三角函数值”设优先豁免，仅校验 `sin²+cos²≈1` 与题面给定三角函数值之间的接近度（容差需人工定）。
- **状态**：`TO BE DECIDED`（与 OQ-E 关联）。

## OQ-I — 工作区未跟踪项的处置

- **证据（证实）**：`logs/baseline.log`：`.ignore/`、`.workbuddy/`、任务卡未跟踪；用户已确认视为历史审计材料、不触碰。
- **状态**：已澄清，非阻断；本轮未纳入任何提交。

---

## 本轮不产生的 UNKNOWN

任务卡 §13 要求“没有未披露的关键 UNKNOWN”。本轮所有无法从代码/日志确认的事项均已登记为 OQ-A~OQ-H（`TO BE DECIDED`），没有静默假设。PHYS-001 SHA 漂移沿用既有登记，不属于本任务新 UNKNOWN。
