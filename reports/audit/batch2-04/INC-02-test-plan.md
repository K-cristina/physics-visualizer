# B2-04-01 — INC-02 测试设计（T1~T16）

- 任务 ID：`B2-04-01-INC02-CONTRACT-FREEZE`
- 性质：**只设计测试，不增加或修改测试代码**（任务卡 §7）。本轮未改动 `tests/**`。
- 目标执行者：B2-04-02 实施任务（需人工批准）
- 基准文件：`tests/benchmark/PhysicsSceneParser-Benchmark-V1.0.jsonl` 的 `INC-02`（不修改）
- 容差：`1e-6`（沿用现有 goldenNumericEpsilon，不修改）
- 标准样例：`v0=10, sinθ=0.6, cosθ=0.8, μ=0.5, g=10` → `max_distance=5, returns=true, bottom_speed=2√5≈4.472135955`
- 预期实现位置：`tests/inclineBlockSlideContract.test.ts` 同级新增或扩展 INC-02 契约测试文件

## 通用测试夹具

```ts
const TEXT = "物块以10 m/s的初速度沿倾角37°的粗糙斜面向上滑动，已知sin37°=0.6、cos37°=0.8，动摩擦因数μ=0.5，g取10 m/s²。求最大上滑距离并判断物块是否返回，若返回求滑回底端时的速度。";
async function parseInc02() {
  const ir = await new RuleProblemParser().parse({ questionId: "INC-02", text: TEXT });
  return JSON.parse(JSON.stringify(ir)) as ProblemIR; // 深拷贝用于变异
}
function build(ir: ProblemIR) { return buildSceneConfig(ir); }
```

真实现状基线（本轮探针实测）：
- IR：6 givens / 1 geometry / 2 forces / 1 candidateEvent(release) / 3 targets
- Config：`geometry=[geometry.incline, geometry.incline_return]`；`forces=[force.gravity, force.friction, force.friction.return]`；`events=[event.turnAtRest(TURN_AT_REST), event.lineEnd(LINE_END)]`；`initial.q={s:0,v:-10}`
- 答案：`max_distance≈5.000000000000102`、`returns=true`、`bottom_speed≈4.472135957065993`

---

## T1 — INC-02 正常 IR 到 ModelSceneConfig

- **输入**：`parseInc02()` 原样 IR。
- **验证**：
  - `ir.scenario.kind === "incline.block_slide_with_friction_reversal"`、`status=ready_for_simulation`
  - `config.geometry` 恰 2 条：上滑 line + 返回 line；ids 符合映射 G1/G2（`geometry.incline`、`geometry.incline.return`，或从 `toModelId` 派生）
  - `config.forces` 恰 3 条：gravity + friction + friction.return，id 符合 F1/F2/F3
  - `config.stageGraph` 恰 3 阶段 `[incline, slide_down_return, bottom]`，`bottom.terminal=true`
  - `config.events` 恰 2 条：`TURN_AT_REST`（fromStages=["incline"]）、`LINE_END`（fromStages=["slide_down_return"]）
  - `config.outputs[].id` 顺序 == `ir.targets[].id` 顺序 == `["max_distance","returns","bottom_speed"]`
  - `inspectBridge(ir).ok === true`
- **当前状态**：部分满足（结构与数值对，但 ID 非 IR 驱动、两 friction coefficient 同源正确）。

## T2 — 改 incline geometry ID，所有引用同步

- **输入变异**：`clone(ir); ir.geometry[0].id = "rampX";`
- **预期 Config**：
  - `geometry ids=["geometry.rampX","geometry.rampX.return"]`
  - `stageGeometry=["geometry.rampX","geometry.rampX.return",null]`
  - `forces[friction].geometryId="geometry.rampX"`、`forces[friction.return].geometryId="geometry.rampX.return"`
  - `events[lineEnd].geometryId="geometry.rampX.return"`
  - `events[turn].geometryId`（若声明）=`geometry.rampX`
- **当前实测**：全部仍为 `geometry.incline*`（日志 `mutation-evidence.log` M1）→ **FAIL（设计缺口）**
- **非阻断说明（R2-03）**：`inclineEvents.ts:13,24,59` 用冻结的 runtime registry id `event.lineEnd` 查事件再取 `geometryId`；该 registry id 不随 IR id 改名而变，IR→Runtime 由显式 mapping table 绑定（映射 §3、R2-03）。因此改 IR geometry/event id 时只需在 mapping 输出中同步 geometryId（recipe 层），**不需 id 绑定改造、不改 `inclineEvents.ts`**。

## T3 — 改 gravity ID，两个阶段引用同步

- **输入变异**：gravity force `id="myGravity"`。
- **预期**：`config.forces` 中 gravity id=`toModelId("force","myGravity")`（即 `force.myGravity`）；`stageGraph[incline].forceIds` 与 `[slide_down_return].forceIds` 都含该 id。
- **当前实测**：forceIds 仍 `force.gravity`（M2）→ **FAIL（设计缺口）**。

## T4 — 改 friction ID，两个阶段派生引用同步

- **输入变异**：friction force `id="myFriction"`。
- **预期**：上滑 force id=`force.myFriction`，返回派生=`force.myFriction.return`，`coefficient` 均为 `mu`；`stage[incline].forceIds` 含上滑 id，`stage[slide_down_return].forceIds` 含派生 id。
- **当前实测**：forceIds 不变（M3）→ **FAIL（设计缺口）**。

## T5 — 三角函数数值权威与校验（R2-02 冻结口径，eps=1e-6）

- **口径（映射 G6 / OQ-E / OQ-H / DD-7 冻结）**：①sin/cos 并存即为几何数值权威、theta 退化为名义；②单位圆校验 `abs(sinθ²+cosθ²−1)≤eps`；③角度范围与方向校验（第一象限 `sinθ>0, cosθ>0`，θ∈(0,π/2)），不得只看平方和忽略象限；④两值并存时**不做** `sin(theta°)/cos(theta°)` 与近似三角值的 1e-6 比对；⑤缺值时从 theta 派生且不与显式值静默混合。
- **输入 1（标准样例，通过）**：`theta=37, sin=0.6, cos=0.8`。`0.6²+0.8²=1.0` 过②；`sin>0,cos>0` 过③；theta 仅名义，sin37°≈0.6018 vs 0.6 按④不判冲突。预期构建通过，`tangent=(0.8,−0.6)`、`slopeAngle=atan2(0.6,0.8)≈0.6435`。
- **输入 2（不满足单位圆，失败）**：`sin_theta=0.5, cos_theta=0.8` → `0.25+0.64=0.89`，`|0.89−1|=0.11>1e-6` → ②失败。另一个：`sin=0.6, cos=0.9` → `1.17`，超差（原 M5）→ ②失败。
- **输入 3（满足单位圆、名义 theta 与近似三角值不同，必须通过）**：`theta=37, sin=0.6, cos=0.8`（即输入 1 的重申断言）——`sin37°≈0.6018≠0.6`，但按④不因该差异失败；显式断言"不产生 `invalid_geometry`"。
- **输入 4（非法象限 / 超出斜面角度范围，失败）**：（a）`sin=−0.6, cos=0.8`（`0.36+0.64=1` 过②但 `sin<0` 违③）；（b）`sin=0.6, cos=−0.8`（`cos<0` 违③）；（c）`theta=120`（派生后 `sin≈0.866, cos≈−0.5`，`cos<0` 违③）。三者均 `ProblemBuildError("invalid_geometry")`，信息说明角度范围/方向违规，**不得**因平方和=1 而通过。
- **输入 5（只提供 theta，按派生规则生成）**：删 `sin_theta/cos_theta`，仅 `theta=37`。预期按⑤派生 `sinθ=sin(37°)≈0.6018`、`cosθ=cos(37°)≈0.7986`，再过②（`≈1.0`）、③（均>0）；`tangent≈(0.7986,−0.6018)`，`slopeAngle≈0.6458`。不得静默混合派生值与任何残留显式值。
- **预期错误**：输入 2/4 均 `ProblemBuildError(reason="invalid_geometry")`，信息含冲突/违规字段与 eps=1e-6；输入 1/3/5 通过。
- **当前实测**：冲突被静默接受（M4/M5）、无象限校验 → **FAIL（设计缺口）**。

## T6 — 改 mu，两个摩擦力 coefficient 同步

- **输入变异**：`mu=0.3`（仍满足 `sinθ>μcosθ`：0.6>0.24）。
- **预期**：`forces[friction].coefficient=0.3` 且 `forces[friction.return].coefficient=0.3`（同一 givens 权威，R-1）；数值答案随之变化（`max_distance=100/(20*(0.6+0.3*0.8))≈5.88`）。
- **当前状态**：同步逻辑已正确（两处同源 mu），建议作为 PASS 回归锁定。

## T7 — Assembly 生成合法初速向量，权威消费与 q.v / 最大距离联动

- **数据权威口径（D-2 已冻结，不再讨论归属）**：运行时速度权威 = `bodies[].initial.velocity`，由 Parser/Assembly 阶段从 `givens.v0` + 三角给定值生成合法世界向量（`velocity = −v0×tangent`，见映射 §4.1）；`q.v = velocity·tangent` 为派生投影，`initialConditions[].velocity` 为兼容投影。`buildFriction` 直接消费权威，不自行按 givens 硬编码。
- **输入变异**：`v0=5`（其余不变，**在 givens 上变异，经 parse 走 Assembly 生成**）。
- **预期**：
  - `ir.bodies[0].initial.velocity = (−4, 3)`（`5×(−0.8, 0.6)`），`ir.initialConditions[0].velocity` 同步；
  - `config.initial.q.v = −5`、`config.initial.body.velocity = (−4, 3)` 逐分量等于权威向量；`|velocity·normal| ≤ 1e-6`（零法向）；
  - 仿真 `max_distance = 25/(20×1.0) = 1.25`。
- **当前实测**：`q.v=-5`、`velocity=(-4,3)`（M7）→ 数值 PASS，但当前由 build 阶段硬编码产出，非 Assembly 写入权威 → 结构断言 FAIL（实施目标）。
- **验证方法**：断言“权威字段由 parse 产出且 build 不再重算”——可直接对 `parseInc02()` 变异 givens 后检查 IR 的 `bodies[].initial.velocity`，而不只检查 Config。

## T8 — 缺失 / 重复 / 额外 Force 显式失败

- **输入变异**：（a）删 gravity；（b）删 friction；（c）加第二个 friction；（d）加 external_force；（e）加 normal_force；（f）重复 gravity。
- **预期**：每种都 `ProblemBuildError(reason="unsupported_force")`，错误信息含实际力数量与类型清单；不得静默构建。
- **当前实测**：（a）（c）静默构建原 3 力（M8/M9）→ **FAIL（设计缺口）**。INC-01 已有严格校验范式 `buildSmoothForce:376-396` 可对齐。

## T9 — 缺失 / 重复 / 未知 CandidateEvent 显式失败

- **输入变异**：（a）骨架改为无 turning_point；（b）无 reach_position；（c）重复 turning_point；（d）未知 type（如 `stop`）；（e）`release` 保留。
- **预期**：（a）~（d）`ProblemBuildError(reason="unsupported_event")`；`release` 不生成 Runtime Event，登记为不映射（E1）。
- **当前实测**：追加 turning_point/reach_position 不报错也不生成事件（M10/M11）→ **FAIL（设计缺口）**。

## T10 — release 不生成额外 Runtime Event

- **输入**：默认 IR（仅 release 候选）。
- **预期**：`config.events` 恰 2 条（TURN_AT_REST、LINE_END），无 `RELEASE` 类型事件；`eventOf(result,"RELEASE")` 不存在。
- **当前状态**：PASS（现状 events 无 RELEASE）；作为冻结回归锁定。

## T11 — outputs 单一来源，targets 一一对应

- **输入**：默认 IR。
- **验证**：`recipe.outputs(ir)` 与 `config.outputs` 深度相等；`outputs[].id` 顺序 == `targets[].id`；`solveTargets` 三答案齐全；每条 source 符合 O2 表（TURN_AT_REST scalar / LINE_END boolean scalar / LINE_END event_speed）。
- **当前状态**：两者内容当前相同但**定义重复**（`buildFriction:582-586` vs `outputs():717-721`），需改为复用同一函数（R-6）。

## T12 — 未知和重复 target 显式失败

- **输入变异**：（a）追加 `target.id="unknown_xyz"`；（b）追加 `target.id="max_distance"`（重复）。
- **预期**：（a）`ProblemBuildError("unsupported_target")`；（b）显式拒绝重复 target（同 reason 或 `invalid_geometry`，需人工统一）。
- **当前实测**：（a）`outputsFor` flatMap 静默跳过；（b）产出两个同名 output（M12/M13）→ **FAIL（设计缺口）**。

## T13 — 引用完整性、terminal 可达性

- **输入**：默认 IR 及 T2/T3/T4 变异后的 Config。
- **验证**：
  - `stageGraph[].geometryId` 都在 `config.geometry` 中（terminal 阶段可空）
  - `stageGraph[].forceIds` ⊆ `config.forces[].id`
  - `stageGraph[].eventIds` ⊆ `config.events[].id`
  - `events[].fromStages` 都指向存在的非 terminal 阶段，`nextStageId` 指向存在的阶段
  - `bottom.terminal=true`，仿真在 maxDuration 内终止且 `result.frames` 末帧 `stageId="bottom"`
- **当前状态**：默认 IR PASS；T2/T3/T4 变异因 ID 硬编码不会破坏引用完整性（但 ID 未同步本身失败）→ 需在实施后重跑。

## T14 — 两阶段几何坐标关系与终点事件（recipe-only 方案）

- **输入**：默认 IR，`runModelConfigSimulation(config,{dt:0.001})`。
- **判据形式**：全部采用**位置/坐标与几何公式的等值断言**，逐分量比较沿用现有 epsilon `1e-6`（不放宽）。**不检查相邻帧位置差**——正常运动中相邻帧本来就位移非零，故不得出现 `|pos(frame[i]) − pos(frame[i-1])| ≤ eps` 一类判据。
- **理论顶点**：`P_turn_expected = upGeometry.from − max_distance × tangent`（映射 G5；标准样例 `(0,0)−5×(0.8,−0.6)=(−4,3)`）。`upGeometry = config.geometry[upId]`，`tangent` 取上滑几何切向（与返回几何同一条斜面、同一切向）。

- **验证（找到 TURN_AT_REST 事件帧 `i`，逐条可直接转断言）**：
  1. **顶点理论位置**：按上式算出 `P_turn_expected`（`max_distance` 取 `frame[i].scalars.max_distance`）。
  2. **转折点帧位置**：`frame[i].body.position` 逐分量 `== P_turn_expected`（eps=1e-6）。依据：`turnAtRestEvent.action`（`inclineEvents.ts:94-103`）不改写 position，事件帧保留触发前上滑末位置 `= up.from + tangent×q.s_at_turn = up.from − max_distance×tangent`。
  3. **返回几何起点**：`config.geometry[returnId].from` 逐分量 `== P_turn_expected`（eps=1e-6）——这是 recipe-only 方案的修复落点，不得为世界原点。
  4. **返回首帧**：`frame[i+1].body.position` 逐分量 `== returnGeometry.from + tangent × frame[i+1].q.s`（eps=1e-6）。依据：`motions.ts:233` 的 `position = line.from + tangent×q.s`，`frame[i+1].q.s=0` 时退化为 `returnGeometry.from`。
  5. **返回阶段后续帧**：对返回阶段每一帧 `k ≥ i+1`，`frame[k].body.position` 逐分量 `== returnGeometry.from + tangent × frame[k].q.s`（eps=1e-6）——持续满足同一几何关系，而非仅首帧。
  6. **终点与阶段切换**：`returnGeometry.to` 逐分量 `== upGeometry.from`（eps=1e-6）；末帧 `q.s ≈ max_distance`（`|Δ|≤1e-6`）；`LINE_END` 事件在末帧触发，`result.frames` 末帧 `stageId="bottom"`、`terminate`。依据：`lineEndEvent.condition`（`inclineEvents.ts:34-37`）以 `q.s ≥ |to−from|−1e-9` 判定，action（`:56-65`）写 `stageId=bottom`。

- **事件状态断言（保持不变）**：`frame[i].q = {s:0, v:0}` 且 `frame[i].body.velocity=(0,0)`（action 只重置 q/velocity，不写 position）；`frame[i].scalars.max_distance ≈ 5`；`frame[i+1].stageId = "slide_down_return"`。
- **方案边界**：不改 `inclineEvents.ts` / `src/model/**`；若实现试图改 action 写 position 或改 `q.s` 语义，判为偏离冻结方案。
- **当前实测（阻断，仅作根因证据，不再作为判据）**：`event-transition-evidence.log` 记录 `pre→turn=0.000005`、`turn→post=5.000001`，且 TURN 帧 `position=(-4,3)`、返回首帧 `≈(0,0)`。该实测说明当前 `return.from=(0,0)` 违反上述第 3/4 条（首帧不等于 `P_turn_expected`）；实施 recipe-only 后应以 1~6 条重新判定，而非复用相邻帧位移。
- **阻断说明**：实施路径已收敛为 recipe-only（§7/OQ-A），在 B2-04-02 的纯 mapping 范围内闭合，不需内核改造；机制已静态证实，**运行判据待实施后实测**。实施前本测试标记 `CAPTURED_WITH_BLOCKER`，不得为通过而放宽判据、改物理或改 Golden/Benchmark。

## T15 — 正常 INC-02 端到端答案

- **输入**：默认 IR → build → simulate → solveTargets。
- **预期**（benchmark gold）：`max_distance≈5 (|Δ|<1e-6)`；`returns.typed===true`；`bottom_speed≈4.472135955 (|Δ|<1e-6)`；三答案 unit 分别 `m/boolean/m/s`；`basis` 引用 TURN_AT_REST / LINE_END。
- **当前实测**：`5.000000000000102`、`true`、`4.472135957065993` → PASS（延用现有 `inclineEndToEnd.test.ts` INC-E2E-2 口径）。

## T16 — `sinθ ≤ μcosθ` 边界输入显式失败

- **输入变异**：`mu=1.0`（`0.6 ≤ 1.0×0.8=0.8`），其余默认。
- **预期**：`ProblemBuildError(reason="invalid_geometry")`，信息说明物块不会返回。
- **当前实测**：M6 已抛 `invalid_geometry`（`"sinθ≤μcosθ，物块不会返回"`）→ PASS（reason 与边界行为符合任务卡“显式失败”，无需改 reason）。
- **边界补充建议**：另测 `mu` 恰使 `sinθ=μcosθ`（`μ=0.75`）与略小（`μ=0.749`），锁定 `≤` 边界语义。

---

## 测试优先级与阻断登记

| 类别 | 测试 | 当前结果 |
|---|---|---|
| 已 PASS（可作回归锁定） | T1(结构/数值部分)、T6、T10、T15、T16 | 保持 |
| 设计缺口（B2-04-02 实施目标） | T2、T3、T4、T5、T8、T9、T11、T12、T7（结构断言：权威由 Assembly 生成） | 需实施后转 PASS |
| **阻断（方案已定，待实施后实测）** | **T14** | 5 m 位置跳变；修复收敛为 recipe-only（返回几何 `from=P_turn`），不触及 `inclineEvents.ts`/`src/model/**`；机制静态证实、运行判据待 T14 实测 |

不得为通过 T14 而修改 Golden/Benchmark、物理公式、容差或放宽判据。
