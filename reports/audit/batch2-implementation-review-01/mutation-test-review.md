# B2-03 独立复核 — 输入扰动验证结果

- 方法：Reviewer 独立编写探针 `logs/mutation-probe.mts`（非执行 Agent 测试），直接用生产代码 `RuleProblemParser` + `buildSceneConfig` 构造受控 IR 扰动，实际运行，原始输出见 `logs/mutation-review.log`。
- Final SHA：`ca33bc9...`

## 1. 主扰动 M-01~M-07

| ID | 输入扰动 | 任务卡预期 | 实测结果 |
|---|---|---|---|
| M-01 | geometry.id 改名 incline-custom | Config geometry ID 与所有关联引用同步 | ✅ PASS：geom.id=geometry.incline-custom，stageRefs=1，eventRefs=1 |
| M-02 | gravity force.id 改名 gravity-custom | Config force ID 与 stageGraph.forceIds 同步 | ✅ PASS：force.id=force.gravity-custom，stageRefs 同步 |
| M-03 | theta 30→45 | slopeAngle/tangent/normal 正确变化 | ✅ PASS：slope=0.785398，tangent=(0.7071,-0.7071)，normal=(0.7071,0.7071) |
| M-04 | L 2→3 | 几何长度和终点正确变化 | ✅ PASS：length=3.000000，to=(2.5981,-1.5) |
| M-05 | body.initial.position 改 (5,7) | Config 初始位置和几何起点保持一致 | ⚠️ 部分：Config position 跟随 IR（PASS），但几何起点仍 (0,0)（见 D-03） |
| M-06 | body.initial.velocity 改为 2 m/s 沿切向 | Config 初速度和 initial.q.v 保持一致 | ✅ PASS：config.velocity=(1.7321,-1.0)，initial.q.v=2.000000 |
| M-07 | targets 倒序 | outputs 顺序同步改变 | ✅ PASS：outputs 顺序与 targets 一致，build===recipe.outputs |

## 2. 异常输入 E-01~E-13

| ID | 异常输入 | 预期 reason | 实测 reason | 结果 |
|---|---|---|---|---|
| E-01 | angle 与 givens.theta 不一致 (31 vs 30) | invalid_geometry | invalid_geometry（列出两侧值） | ✅ |
| E-02 | length 与 givens.L 不一致 (3 vs 2) | invalid_geometry | invalid_geometry（列出两侧值） | ✅ |
| E-03 | angleUnit 非 degree (rad) | invalid_geometry | invalid_geometry | ✅ |
| E-04 | 缺 incline geometry | invalid_geometry | invalid_geometry（找到 0 个） | ✅ |
| E-05 | 缺 gravity force | unsupported_force | unsupported_force（找到 0 个） | ✅ |
| E-06 | 缺 reach_position | unsupported_event | unsupported_event（找到 0 个） | ✅ |
| E-07 | reach_position 重复 | unsupported_event | unsupported_event（找到 2 个） | ✅ |
| E-08 | body.initial.position 缺失 | missing_parameter | missing_parameter | ✅ |
| E-09 | body.initial.velocity 缺失 | missing_parameter | missing_parameter | ✅ |
| E-10 | 初速度带法向分量 | 合理错误 | invalid_geometry（法向分量=1） | ✅ |
| E-11 | 未知 target | unsupported_target | unsupported_target | ✅ |
| E-12 | 重复 target ID | unsupported_target | unsupported_target | ✅ |
| E-13 | 混入 landing 候选事件 | unsupported_event | unsupported_event | ✅ |

全部 13 项异常均抛出合理错误类型与明确 reason，无静默通过、无篡改测试预期。

## 3. 补充扰动

- EXTRA-release：config.events 仅 1 个 LINE_END，release 未产生额外事件 ✅
- EXTRA-outputs：build.outputs 与 recipe.outputs 深度相等 ✅

## 4. M-05 深度核查（唯一非完全符合项）

实测：position=(5,7) 时，`config.initial.body.position=(5,7)`、`geom.from=(0,0)`、`q={s:0,v:0}`；仿真 `frame[0].body.position=(0,0)`、`frame[1]≈(2.2e-6,-1.25e-6)`（沿 line.from+tangent·s）。即仿真世界坐标起点由几何 from 决定，与 config.body.position 的 IR 初值脱钩。

根因：`inclineGeometry()`（inclineEvents.ts:128，禁改文件，本任务未改）固定 `from={0,0}`，incline motion 用 `position=line.from+tangent·s`（motions.ts:233）。这是 B2-02 D-5 已登记的既定派生（`from/to` 权威来自 givens.theta/L，非 IR position），非本次改造引入。

影响评估：
- normal fixture（position=(0,0)）下几何起点与初值一致，INC-01 物理结果正确（acceleration=5 等）；
- 仅当 IR 的 block.initial.position 非 (0,0) 时出现口径张力；INC-01 题面语义为"从斜面顶端释放"，rule parser 产出 position=(0,0)，实际输入路径不会触发。

定级：P3（潜在数据口径张力，非本轮引入、不影响当前 INC-01 正确性），登记于 discrepancy-list D-03。不作为 REJECT 依据。

## 5. 结论

M-01~M-07 中 6 项完全符合、1 项（M-05）部分符合并已定位为 B2-02 既定派生口径；13 项异常输入全部正确失败。输入扰动验证通过，无静默覆盖/丢失 IR 数据（在任务卡授权的 INC-01 范围内）。
