# B2-04-01 — INC-02 当前状态审计（Current State）

- 任务 ID：`B2-04-01-INC02-CONTRACT-FREEZE`
- 任务性质：**只读代码审计 + 数据映射契约设计**；本轮未修改任何 `src/**`、`tests/**`、Golden、Benchmark、项目文档
- 起始 HEAD：`61017083817e6d110b7230420fa0fe6a6c312c90`（分支 `batch2`，与任务卡 Expected Starting HEAD 一致）
- 审计基线：`b41dff8d3990637380f1171033a26d1ae007cf9d`
- 审计时点：2026-12-10 18:00~18:06（+08:00）
- 证据日志：`logs/baseline.log`、`logs/typecheck-baseline.log`、`logs/test-baseline.log`、`logs/ir-capture.log`、`logs/call-chain-evidence.log`、`logs/event-transition-evidence.log`、`logs/initial-state-evidence.log`、`logs/mutation-evidence.log`
- 探针脚本（只读）：`logs/inc02-probe.mts`、`logs/inc02-mutation.mts`

> 状态标记：`[证实]` = 本轮真实 Parser/Builder/仿真或静态源码读取证实；`[UNKNOWN]` = 本轮证据不足；`[设计目标]` = 本设计提出的冻结目标，当前代码尚未实现。
> 所有行号均来自本轮实际读取的当前 `6101708` 源码，未沿用历史报告行号。

---

## 1. 基线与验证

| 项 | 事实 | 证据 |
|---|---|---|
| HEAD / 分支 | `6101708` / `batch2` | `logs/baseline.log` |
| 审计基线 → HEAD 差异 | `M src/problem/buildError.ts`、`M src/problem/scenarios/incline.ts`（B2-03 / B2-03-CLOSE-01 已提交内容） | `logs/baseline.log` |
| 工作区 | 无已跟踪改动；未跟踪项为 `.ignore/`、`.workbuddy/`、任务卡与本次审计产物（用户已确认可接受） | `logs/baseline.log` |
| `npm run typecheck` | Exit 0 | `logs/typecheck-baseline.log` |
| `npm test` | **274/274 PASS**，fail 0，Exit 0 | `logs/test-baseline.log` |
| 定向测试 `inclineEndToEnd` + `scenarioContract` | **10/10 PASS**，Exit 0 | `logs/test-baseline.log` |

Golden / Benchmark 未修改、未重新生成；PHYS-001 Canonical SHA 漂移按既有登记处理，本任务不改写结论（见 `docs/project-context/AGENTS.md`第四节、`DECISIONS.md` T-1~T-5）。

---

## 2. 真实 IR（RuleProblemParser 完整输出）

题面采用任务卡 §6.1 指定文本（不含 benchmark 中“题目附注称物块到达最高点后静止不动”一句）。两种文本经 RuleParser 得到的核心字段一致（见 `logs/ir-capture.log` 的 `IR-EQUALITY` 段：givens/bodies/geometry/forces/candidateEvents/targets 均 `SAME`），附注句不改变规则解析结果。

`questionId="INC-02"`，`scenario.kind="incline.block_slide_with_friction_reversal"`，`status="ready_for_simulation"`。

| 字段 | 数量 | 真实内容（value / unit） |
|---|---|---|
| `givens` | 6 | `theta=37 degree`、`sin_theta=0.6 dimensionless`、`cos_theta=0.8 dimensionless`、`mu=0.5 dimensionless`、`v0=10 m/s`、`g=10 m/s²` |
| `bodies` | 1 | `id=block, type=block, mass=null, initial.position={0,0}, initial.velocity={0,0}` |
| `geometry` | 1 | `id=incline, kind=incline, params.angle=37, params.angleUnit=degree` |
| `forces` | 2 | `force.gravity/gravity/targetObject=block`；`force.friction/friction/targetObject=block` |
| `constraints` | 1 | `constraint.incline/surface_constraint/objectId=block/geometryId=incline/contactSide=unilateral-outer` |
| `relations` | 1 | `rel_block_incline/lies_on/sourceId=block/targetId=incline` |
| `candidateEvents` | 1 | `event.release/release/verification=pending_physics` |
| `motionStages` | 1 | `slide_down/uniform_acceleration/objectId=block` |
| `initialConditions` | 1 | `objectId=block, position={0,0}, velocity={0,0}` |
| `targets` | 3 | `max_distance(m)`、`returns(boolean)`、`bottom_speed(m/s)` |

关键差异（与任务卡 §6.1 的确认项）：
- IR 的 `bodies[].initial.velocity` 是 `{0,0}`，但初速来自 `givens.v0=10`；二者并非同一事实。
- IR `candidateEvents` **只有 release**，没有 `turning_point`、没有 `reach_position`。
- IR `geometry` 只有 1 条 incline，没有返回几何；IR `forces` 没有 normal、没有 `friction.return`。
- IR `motionStages` 只有 `slide_down`，没有上滑/返回/终止阶段。

证据：`logs/ir-capture.log`（完整 JSON + 摘要）。

---

## 3. 生产代码与运行时调用链

主链路（当前真实代码）：

```
RuleProblemParser.parse()  [src/problem/parser/rule.ts]
  → assembleProblemIR()    [parser/assemble.ts] 经 recipe.assemble()=makeSkeleton() 生成骨架
  → assessProblemIR()      [validate.ts] 产出 unknowns/status
  → buildSceneConfig(ir)   [builder.ts:19-35]
       ├ getScenarioRecipe(ir.scenario.kind)  [builder.ts:20]
       ├ inspectBridge(ir)                    [builder.ts:27；bridge.ts:181-204]
       └ recipe.build(ir)=buildFriction(ir)   [incline.ts:499-588]
  → runModelConfigSimulation(config,{dt:0.001})  [simulator.ts:281-324 → simulateConfig:160-275]
  → solveTargets(ir, config.outputs, result)     [solve.ts:192-205]
```

`inclineEvents.ts` 的 `lineEndEvent` / `turnAtRestEvent` 通过模块顶层 `registerEventModel()`（`inclineEvents.ts:106-107`）注册；`incline.ts:31-37` 导入该文件产生注册副作用，经 `registry.ts:126` 导入 `incline.ts` 进入运行时。事件模型定义：`inclineEvents.ts:28-66`（LINE_END）、`:72-104`（TURN_AT_REST）。

### 3.1 任务卡要求逐项核查的符号（当前行号）

| 文件 | 符号 | 当前行号 | 事实摘录 |
|---|---|---|---|
| `src/problem/scenarios/incline.ts` | `makeSkeleton` | 110-185 | INC-02 由 `assembleFriction` 调用（`:494-497`，`withLength=false, withFriction=true`）：1 geometry、1 body、2 forces、1 candidateEvent(release)、1 motionStage |
| 同上 | `assembleFriction` | 494-497 | 只把 givens/targets 交给骨架；未声明 turning_point / reach_position |
| 同上 | `buildFriction` | 499-588 | 全部 Config 实体在此构造（详见 §4） |
| 同上 | `outputsFor` | 201-209 | `flatMap` 对未知 target.id 返回 `[]`，静默丢弃 |
| 同上 | `frictionInclineRecipe` | 683-722 | `assemble=assembleFriction`、`build=buildFriction`；`outputs()` 在 `:717-721` **另写一份**映射，与 `buildFriction` 内 `:582-586` 重复 |
| `src/problem/scenarios/inclineEvents.ts` | `turnAtRestEvent` | 72-104 | 自定义事件 `TURN_AT_REST`；action `:94-103` 重置 `q={v:0,s:0}`、`velocity={0,0}`、写 `scalars.max_distance=-(q.s)` |
| 同上 | `lineEndEvent` | 28-66 | `LINE_END`；guard 用 `ctx.scene.events.find(id="event.lineEnd")` `:13,:24,:59` **硬编码 ID**；action 写 `scalars[mark]=1`（`:56-65`） |
| 同上 | `inclineGeometry` | 115-134 | `from={0,0}`、`to=length×tangent`、`tangent={cosθ,-sinθ}`、`normal={sinθ,cosθ}`、`slopeAngle=θ` |
| `src/problem/bridge.ts` | `toModelId` | 171-173 | 幂等前缀：`geometry.incline` 保持，`incline` → `geometry.incline` |
| 同上 | `toModelGeometryKind` | 146-148 | `incline → line` |
| 同上 | `toModelForceKind` | 154-156 | `gravity/friction → gravity/friction` |
| 同上 | `toModelEventType` | 158-160 | `release → RELEASE`；`turning_point → TURNING_POINT`（`:128-138`） |
| 同上 | `inspectBridge` | 181-204 | 只做词表可翻译性静态校验；本 IR 返回 `{ok:true, issues:[]}` |
| `src/problem/builder.ts` | `buildSceneConfig` | 19-35 | recipe 查表 → bridge 校验 → `recipe.build(ir)`；不做字段注入 |
| `src/problem/solve.ts` | `solveTargets` / `answerOf` | 192-205 / 100-189 | `scalar` `:153-164`、`event_speed` `:126-135`；`order` 在 scalar 生效（`:154`） |
| `src/model/motions.ts` | `inclineMotionModel` | 207-270 | `initialize` `:210-216`（s=0、v=velocity·tangent）；`integrate` `:224-270` 中 `position=line.from+tangent×s`（`:233`） |
| 同上 | `inclineAcceleration` | 164-177 | `a=g(sinθ − μcosθ·direction) + applied切向`；`direction = q.v≥0?1:-1` |
| 同上 | `frictionCoefficient` | 130-141 | 按 `stageGraph[stageId].geometryId` 找 friction force 的 coefficient |
| `src/model/simulator.ts` | `simulateConfig` / 事件切换 | 160-275 | 事件帧于 `:229-256` 生成：`patch=event.action(atCtx)` → `applyModelPatch`（`:87-136`）→ q/velocity/stageId/scalars 更新 |
| 同上 | `runModelConfigSimulation` | 281-324 | 初始状态取 `config.initial`（`:287-298`），首帧由 `motion.integrate(...,0)` 补齐受力 |
| `src/model/types.ts` | `ModelGeometryDef` | 49-104 | line 含 `from/to/tangent/normal/slopeAngle?` |
| 同上 | `ModelForceDef` | 106-127 | 含 `coefficient/geometryId/directionMode` 等 |
| 同上 | `ModelEventDef` | 155-165 | 无 `mark` 字段；`mark:"returns"` 是接口外扩展（`incline.ts:557` 断言） |
| 同上 | `ModelStageDef` | 143-153 | `geometryId?/terminal?` |
| 同上 | `ModelOutputDef` | 212-217 | `{id,label,unit,source}` |

---

## 4. 当前 IR → Config 实际映射（buildFriction，`:499-588`）

| IR 来源 | 实际 Model 目标 | 当前转换规则 | 是否由 IR 字段驱动 |
|---|---|---|---|
| `givens.sin_theta=0.6` | 上滑/返回几何 `slopeAngle/tangent/normal` | `angle=asin(0.6)`（`:502-505`），再 `inclineGeometry` | 是（givens） |
| `givens.theta=37` | 仅在 sin_theta 缺失时作为 fallback | `slopeRadians()`（`:100-107,503-505`） | 条件性 |
| `givens.cos_theta=0.8` | 无 | build 从不读取；内核自行 `Math.cos(slopeAngle)` | **否（静默忽略）** |
| `givens.mu=0.5` | `force.friction.coefficient` 与 `force.friction.return.coefficient` | 两处都写 `mu`（`:575-576`） | 是（givens） |
| `givens.v0=10` | `initial.q.v=-v0`、body 世界速度 `-v0×tangent` | `:535-542,579` | 是（givens） |
| `givens.g=10` | `environment.gravity` | `:511-513,570` | 是（givens） |
| `geometry[incline].id` | 无实质影响 | 硬编码 `geometry.incline`（`:522`） | **否** |
| `geometry` 形状 | 上滑 line `from=(0,0), to=(1e6·cosθ,-1e6·sinθ)` | `inclineGeometry("geometry.incline",angle,1e6)`（`:521-522`） | 否（1e6 为哨兵值） |
| 派生 `max_distance` | 返回 line `to=maxDistance×tangent` | `v0²/(2g(sinθ+μcosθ))=5`（`:523,525-533`） | 派生，非 IR 字段 |
| `bodies[].initial.position/velocity` | 无 | body 硬编码 `position=(0,0)`、速度由 givens 派生（`:536-542`） | **否（违反 D-2）** |
| `forces[gravity].id` | 无 | 硬编码 `force.gravity`（`:561-562,574`） | 否 |
| `forces[friction].id` | 无 | 硬编码 `force.friction`；返回力 `force.friction.return` 为派生（`:575-576`） | 否 |
| `constraints[0]` | 无 | `constraints=[]`（`:578`） | 否（显式不映射） |
| `candidateEvents[release]` | 无 | 运行时事件硬编码 `event.turnAtRest`/`event.lineEnd`（`:543-558`） | 否 |
| `targets[3]` | `outputs[3]` | `outputsFor()`（`:582-586`）：`max_distance`→scalar@TURN_AT_REST、`returns`→scalar@LINE_END cast boolean、`bottom_speed`→event_speed@LINE_END | 是（但未知 target 静默丢弃） |

真实 Config 实测（`logs/call-chain-evidence.log`）：
- `geometry ids=["geometry.incline","geometry.incline_return"]`
- `forces ids=["force.gravity","force.friction","force.friction.return"]`
- `events=[event.turnAtRest(TURN_AT_REST), event.lineEnd(LINE_END)]`
- `stageGraph=[incline→slide_down_return→bottom(terminal)]`
- `initial={stageId:"incline", body.position=(0,0), velocity=(-8,6), q={s:0,v:-10}}`

---

## 5. 字段消费状态（本任务口径）

沿用 B2-01 分类（`USED_DIRECTLY` 需证明影响下游配置/仿真/答案）：

| IR 字段 | INC-02 当前状态 | 说明 |
|---|---|---|
| `givens.theta/sin_theta/mu/v0/g` | USED_DIRECTLY | 数值权威，驱动几何/力/初值/答案 |
| `givens.cos_theta` | VALIDATED_ONLY | capability 必填且 validate 校验，但 build 从不读取；一致性未校验 |
| `bodies[].initial.*` | VALIDATED_ONLY | 骨架给出 `{0,0}`；build 用 givens 硬编码覆盖，IR 值不进入 Config |
| `geometry[].id/kind/params` | VALIDATED_ONLY | 仅经 `inspectBridge` 词表校验；id 经 `toModelId` 可见但 build 未用于 Config（mutation M1 证实） |
| `forces[].id/type` | VALIDATED_ONLY | 仅 bridge 校验；ID 被硬编码同值替代（M2/M3 证实） |
| `constraints[].*` | VALIDATED_ONLY | build 写 `constraints=[]`，显式不映射 |
| `candidateEvents[].*` | VALIDATED_ONLY | 仅 release 一条；运行时事件与其无映射关系（M10/M11 证实） |
| `motionStages/relations/initialConditions` | VALIDATED_ONLY / DECLARED_ONLY | 仅校验，不驱动 build |
| `targets[]` | USED_DIRECTLY | 决定 outputs 数量/顺序，但未知 target 静默丢弃（M12 证实） |

---

## 6. 关键运行时证据（真实仿真）

### 6.1 答案正确（不代表 IR 已驱动）

`logs/event-transition-evidence.log` + answers 探针：
- `max_distance = 5.000000000000102 m`（期望 5，误差 1.02e-13）
- `returns = true`（typed boolean）
- `bottom_speed = 4.472135957065993 m/s`（期望 2√5≈4.472135955，误差 2.1e-9）
- 事件：`TURN_AT_REST@t≈1.0`、`LINE_END@t≈3.236`；末帧 `q.v=4.472135957`、`scalars={max_distance:5, returns:1}`

结论：当前数值正确，但由硬编码 Config 产出，IR 声明未真正驱动。

### 6.2 事件切换与位置连续性（阻断问题）

事件序列（真实仿真，`dt=0.001`）：
1. 上滑末帧（index 999，t≈0.999）：`position=(-3.999996, 2.999997)`，`q.s=-4.999995`
2. TURN_AT_REST 帧（index 1000，t≈1.0）：`position=(-4.000000, 3.000000)`，`q={s:0,v:0}`，`stageId=slide_down_return`，`scalars.max_distance=5`
3. 返回首帧（index 1001，t≈1.001）：`position=(7.99e-7, -5.99e-7)`，`q={s:1e-6,v:0.002}`，`stageId=slide_down_return`
4. 返回终点（index 3237，t≈3.236）：`position=(4.0000000037, -3.0000000028)`，`q.s=5.0000000046`

连续性实测：
- `pre→turn distance = 0.000005 m`（连续）
- **`turn→post distance = 5.000001 m`（瞬间跳变）**

根因（代码证实，未修改）：
- `turnAtRestEvent.action`（`inclineEvents.ts:94-103`）重置 `q.s=0`，但 `body.position` 仍保留在上滑顶点 `(-4,3)`；
- `simulateConfig` 事件帧生成（`:229-256`）用 `applyModelPatch`（`:87-136`）只更新 patch 中声明的字段，不重算位置；
- 返回阶段 `inclineMotionModel.integrate`（`motions.ts:224-270`）按 `position = line.from + tangent×s` 重算，返回几何 `from=(0,0)`、`s` 从 0 开始，于是首帧落回原点；
- 真正根因是**返回几何的 `from` 被 recipe 设为世界原点**，而 `position = from + tangent×q.s` 完全由几何起点与广义坐标决定（`motions.ts:233`）。

**修订后的定性（本轮收敛）**：该跳变不是物理内核缺陷，而是 recipe 派生几何起点的错误；把返回几何 `from` 设为上滑顶点 `P_turn`（映射 G5）即可在纯 recipe 层消除，不需改 `inclineEvents.ts` 或 `src/model/**`（详见 `INC-02-ir-to-model-mapping.md` §7、`open-questions.md` OQ-A）。原“属于模型内核/事件适配层问题”的定性已撤销。

这仍命中任务卡 §12 Stop Condition 1：**返回阶段位置连续性在当前代码中尚未被证明**（方案的机制已静态证实，运行值待实施后 T14 实测）。本任务按约束停止在实施层面前，不修改代码，将该问题作为阻断项登记；方案已收敛为 recipe-only，交 B2-04-02 实施。

### 6.3 初值权威（违反 B2-02 D-2）

`logs/initial-state-evidence.log`：把 IR `bodies[0].initial.position` 改为 `(3,7)` 后，Config `bodies[0].position=(0,0)`、`initial.body.position=(0,0)`、首帧 `position=(0,0)` 全部不变。INC-02 当前**完全不消费** `bodies[].initial`，由 givens 硬编码重建。

### 6.4 Mutation 结论（`logs/mutation-evidence.log`）

| 变异 | 结果 |
|---|---|
| 改 `geometry.id` → rampX | Config 几何/阶段/力/事件 geometryId 全部仍为 `geometry.incline*`；**未同步** |
| 改 gravity id | Config forceIds 不变；未同步 |
| 改 friction id | Config forceIds 不变；未同步 |
| 改 `sin_theta=0.5`（与 theta/sin/cos 冲突） | 直接 `asin(0.5)`；无一致性校验 |
| 改 `cos_theta=0.9` | 被忽略（slopeAngle 不变）；无冲突失败 |
| `mu=1.0`（`sinθ≤μcosθ`） | `ProblemBuildError reason=invalid_geometry`（当前实现，任务卡 T16 期望显式失败——已满足但 reason 待定） |
| 改 `v0=5` | q.v=-5、velocity=(-4,3)，派生的确跟随 |
| 额外 friction force | 静默保留原 3 力，无 `unsupported_force` |
| 缺失 gravity force | 静默构建原 3 力，无 `unsupported_force` |
| 追加 turning_point / reach_position 候选事件 | Config events 不变，无错误 |
| 追加未知 target | `outputsFor` 静默跳过，`config.outputs` 不含该项 |
| 重复 target | 未拒绝，出现两个同名 output |

---

## 7. 未解决项摘要

详见 `open-questions.md`。关键阻断：
1. **返回阶段 5 m 位置跳变**（§6.2）——方案已收敛为 recipe-only（返回几何 `from=P_turn`），不需内核/事件层改造；运行判据待 B2-04-02 的 T14 实测。
2. 一对多 force/event 的 ID 派生规则，当前无任何显式登记。
3. `bodies[].initial` 权威被 givens 硬编码覆盖（违反 D-2）。
4. `cos_theta` 与 `theta/sin_theta` 多重声明无一致性校验。
5. `outputs` 双份定义、未知/重复 target 静默处理（违反 D-3/R-6/R-5）。

本轮结论：`CAPTURED_WITH_BLOCKER` —— 审计与设计已完整捕获，实施层因位置连续性阻断与 Stop Condition 1 停止，不启动 B2-04-02。
