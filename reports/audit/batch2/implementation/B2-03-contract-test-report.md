# B2-03 — Contract Test Report（INC-01）

## 1. 测试文件与命令

- 新增：`tests/inclineBlockSlideContract.test.ts`（T1~T8，8 个测试）
- 单测命令：`node --import tsx --test tests/inclineBlockSlideContract.test.ts` → 8/8 PASS，Exit 0
- 全量命令：`npm run typecheck` / `npm test` / `npm run build`，原始输出见 `logs/final-*.log`
- 改造前基线：`logs/baseline-typecheck.log`（PASS）/ `logs/baseline-test.log`（260/260 PASS）/ `logs/baseline-build.log`（PASS）

## 2. T1~T8 结果

| 测试 | 覆盖点 | 结果 |
|---|---|---|
| T1 | 正常映射：geometry.kind/id/slopeAngle/长度；bodies 与 initial.body 来自 IR；gravity id/type 来自 IR；stageGraph.forceIds；LINE_END 的 geometry/stage 引用；outputs 与 recipe.outputs 一致；constraints 为空 | PASS |
| T2 | 修改 IR geometry.id → config.geometry[0].id、stageGraph.geometryId、events.geometryId 同步变化 | PASS |
| T3 | 修改 IR gravity force.id → config.forces[0].id 与 stageGraph.forceIds 同步变化 | PASS |
| T4 | params.angle / length / angleUnit 与 givens 冲突 → `ProblemBuildError(reason=invalid_geometry)` | PASS |
| T5 | 分别移除 incline geometry / gravity force / reach_position / body.initial.position / body.initial.velocity → 显式抛错，无静默 fallback | PASS |
| T6 | reach_position 缺失/重复/仅 release/混入不支持事件 → 显式抛 `unsupported_event` | PASS |
| T7 | `recipe.outputs(ir)` 与 `buildSceneConfig(ir).outputs` 深度相等；正常三目标、未知 target、重复 target、顺序变化 | PASS |
| T8 | initial.stageId ∈ stageGraph；forceIds/eventIds/geometryId 引用有效；events.geometryId/nextStageId 有效；terminal 可达 | PASS |

## 3. 全量验证摘要

| 项 | 改造前 | 改造后 |
|---|---|---|
| `npm run typecheck` | Exit 0 | Exit 0 |
| `npm test` | 260 tests / 260 pass / 0 fail | 268 tests / 268 pass / 0 fail |
| `npm run build` | Exit 0 | Exit 0 |
| `git diff --check` | — | Exit 0 |
| Golden / Benchmark git diff | 空 | 空 |

新增测试 8 个（260 → 268），无既存测试被删除或跳过。

## 4. End-to-End（任务卡 §6）

从 `final-test.log` 原始输出：

- INC-01：`acceleration=4.999999999999999`、`slide_time=0.8944272930648832`、`bottom_speed=4.47213646532434`
  - 期望：`5`、`2√5/5≈0.894427191`、`2√5≈4.472135955`；`INC-E2E-1` 内部以 `1e-6` 断言精确形式，PASS
- INC-02：`max_distance≈5`、`returns=true`、`bottom_speed≈4.472135957` → PASS
- INC-03：`acceleration≈5`（沿斜面向上）→ PASS
- SC-6：能力清单声明与真实 Config/outputs 逐项一致 → PASS
- Golden 测试：随 `npm test` 全量通过（无独立失败项）

未修改 Golden/Benchmark 文件（`git diff --quiet -- tests/golden tests/benchmark` Exit 0）。

## 5. 中间失败与修复（如实记录）

首次运行 `npm run typecheck`（改造后）因新增 T1 中 `geom.slopeAngle` 为 `ModelGeometryDef` 联合类型的可选字段，触发 `TS18048`（Exit 2）。这是本任务新引入的问题，已在同一测试文件内以 `typeof` 断言 + 类型收窄修复，重跑 Exit 0。首次失败而非掩盖：该事实记录于 `logs/final-typecheck.log` 的 NOTE 行；原始失败输出未作为独立文件保留（因日志被覆盖重写），此处如实披露。

## 6. 结论

INC-01 的数据契约改造在 Contract Test（T1~T8）与全量验证（typecheck/test/build）层面均通过；INC-01 端到端数值符合 benchmark 容差 `1e-6`，INC-02/INC-03/SC-6/Golden 无回归。范围检查确认禁改文件与 Golden/Benchmark 未被修改。
