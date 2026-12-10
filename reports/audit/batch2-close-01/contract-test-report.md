# B2-03-CLOSE-01 契约测试报告

- Review Target SHA：`d64f32979cab493af0e1f312f44266151274ca38`
- 测试文件：`tests/inclineBlockSlideContract.test.ts`（T1~T8 既有 + T9~T14 新增）
- 原始证据：`logs/baseline-test.log`（改造前 268/268）、`logs/final-targeted-test.log`（14/14）、`logs/final-test.log`（274/274）

## 1. 测试清单与结果

| 测试 | 覆盖点 | 结果 |
|---|---|---|
| T1 | INC-01 正常映射（geometry/body/force/event/outputs） | PASS |
| T2 | Geometry ID 变化同步 | PASS |
| T3 | Force ID 变化同步 | PASS |
| T4 | Geometry 数值/单位冲突 → invalid_geometry | PASS |
| T5 | 必需字段缺失（含缺 gravity → unsupported_force）无静默 fallback | PASS |
| T6 | 事件候选异常 → unsupported_event | PASS |
| T7 | outputs 单一来源 & 严格 target | PASS |
| T8 | 完整引用关系可达 | PASS |
| **T9（新增）** | 非原点 position=(5,7)：三处 Config 一致 + to=from+length×tangent + 真实仿真首帧 =(5,7) | PASS |
| **T10（新增）** | 非零切向初速：q.v=2，body.velocity 保留原始向量（不被投影替换） | PASS |
| **T11（新增）** | 法向初速拒绝：纯法向 + 1e-3 小法向分量 → invalid_geometry | PASS |
| **T12（新增）** | gravity+friction → unsupported_force | PASS |
| **T13（新增）** | gravity+external_force(applied) → unsupported_force | PASS |
| **T14（新增）** | 重复 gravity → unsupported_force | PASS |

T1~T8 旧断言未删改（diff numstat 104/0，纯新增）。

## 2. 全量回归

| 命令 | 结果 |
|---|---|
| `npm test` | 274/274 PASS，Exit 0（基线 268/268） |
| `npm run typecheck` | Exit 0 |
| `npm run build` | Exit 0 |
| `git diff --check` | Exit 0 |

INC-01/INC-02/INC-03 端到端测试（INC-E2E-1~4）全部 PASS。

## 3. INC-01 物理结果（benchmark 数值回归，容差 1e-6）

| 量 | 实测 | benchmark 期望 | 差值 |
|---|---|---|---|
| acceleration | 4.999999999999999 | 5 | 8.88e-16 |
| slide_time | 0.8944272930648832 | 0.894427191（2√5/5） | ≈1.02e-7 |
| bottom_speed | 4.47213646532434 | 4.472135955（2√5） | ≈5.10e-7 |

全部在 1e-6 内；INC-02（max_distance=5、returns=true、bottom_speed=4.472135957）、INC-03（acceleration=5）无回归。

## 4. Golden / Benchmark

- `tests/golden/**`、`tests/benchmark/**` diff 为空（`scope-check.log` 的 GOLDEN_BENCHMARK_UNCHANGED_EXIT=0）。
- PHYS-001 Canonical SHA 漂移（`4df2d202…` vs `ceeea14e…`）是 DECISIONS.md 登记的历史事实，本任务未触碰、未表述为已一致；本次只做数值回归，equal=true。

## 5. 中间失败

无。改造后首次 targeted / 全量测试 / typecheck / build 均一次通过，未覆盖或删除任何失败日志。

## 6. 结论

任务卡 §9 完成标准的测试相关项全部满足：T9~T14 通过、全量测试/typecheck/build 通过、INC-01/02/03 物理无回归、Golden/Benchmark 未改。本结论为执行方自查，独立复核与人工验收由后续流程另行启动。
