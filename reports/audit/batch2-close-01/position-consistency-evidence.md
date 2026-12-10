# B2-03-CLOSE-01 位置一致性证据（D-03）

- Review Target SHA：`d64f32979cab493af0e1f312f44266151274ca38`
- 原始证据：`logs/position-simulation-probe.log`、`logs/final-targeted-test.log`（T9）

## 1. 修复前（Reviewer M-05 探针，记录在 batch2-implementation-review-01/logs/mutation-review.log）

position 扰动为 `{x:5,y:7}` 时：

| 观测项 | 修复前值 |
|---|---|
| `config.bodies[0].position` | `{x:5,y:7}` |
| `config.initial.body.position` | `{x:5,y:7}` |
| `config.geometry[0].from` | `{x:0,y:0}` ← 不一致 |
| `frame[0].body.position`（仿真首帧） | `{x:0,y:0}` ← 不一致 |

根因：`inclineEvents.ts:128` 的 `inclineGeometry()` 固定 `from={0,0}`；`motions.ts:233` 以 `line.from + tangent × s` 覆盖世界坐标，故 body 初值不影响实际仿真起点。

## 2. 修复后（本任务生产入口实测）

同一扰动 `{x:5,y:7}`，用 `RuleProblemParser → buildSceneConfig → runModelConfigSimulation({dt:0.001})` 真实链路（非伪造 frame）：

| 观测项 | 修复后值 | 期望 | 结论 |
|---|---|---|---|
| `config.bodies[0].position` | `{x:5,y:7}` | `{x:5,y:7}` | PASS |
| `config.initial.body.position` | `{x:5,y:7}` | `{x:5,y:7}` | PASS |
| `config.geometry[0].from` | `{x:5,y:7}` | `{x:5,y:7}` | PASS |
| `config.geometry[0].to` | `{x:6.732050807568878,y:6}` | `from + 2×tangent` = `(5+2×0.866025404, 7+2×(-0.5))` = `(6.732050808, 6)` | PASS |
| `frame[0].body.position` | `{x:5,y:7}` | `{x:5,y:7}` | PASS |
| frame / event 数 | 896 / 1 | >0 | PASS |

## 3. 实现要点与不变量

- 唯一位置权威：`buildSmoothBody()` 从唯一 `bodies[type=block]` 读取 `initial.position`；`buildSmooth()` 把该 `body.position` 作为 `origin` 传给 `buildSmoothGeometry()`；三者（body / initial.body / geometry.from）同源。
- `tangent`、`normal`、`slopeAngle` 仍由 `inclineGeometry()` 按角度派生，规则未改；仅线段整体平移到 origin。
- `initial.q.s=0`、`initial.q.v=初速切向投影` 未改。
- 缺失 position 仍抛 `missing_parameter`，无静默默认。
- 原点起步（正常 INC-01 fixture，position=(0,0)）时 `from` 仍为 (0,0)，物理答案不变（见 contract-test-report.md）。

## 4. 正式测试断言（T9）

`tests/inclineBlockSlideContract.test.ts` 的 T9 覆盖：三处位置一致、`to = from + length×tangent`、长度=2、tangent 与 30° 派生一致、真实仿真 `result.frames[0].body.position = {x:5,y:7}`。`final-targeted-test.log` 记录 14/14 PASS。
