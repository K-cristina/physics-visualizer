# B2-03 独立复核 — 验收矩阵（任务卡 §5~§13）

| # | 验收项 | 判定 | 证据 |
|---|---|---|---|
| 1 | §3 独立检查真实生产代码（非照抄 Change Report） | ✅ | 独立读 incline.ts/bridge.ts/solve.ts/motions.ts/inclineEvents.ts 等，ir-to-model-trace.md 逐项附行号；探针由 Reviewer 自写 |
| 2 | §4 范围正确，禁改文件零改动 | ✅ | scope-and-diff-review.md；scope-review.log 全 CLEAN |
| 3 | §5.1 Geometry：ID/kind 来自 IR、经 Bridge、params 一致性、弧度转换、终点推导、引用统一 | ✅ | ir-to-model-trace §1；M-01/M-03/M-04 PASS；E-01~E-04 正确失败。起点项见 #8 |
| 4 | §5.2 Bodies：唯一 block、消费 id/初值、缺值失败、mass 校验/派生、同源、q.v 投影、法向拒绝 | ✅ | ir-to-model-trace §2；M-06/E-08/E-09/E-10 PASS |
| 5 | §5.3 Forces：唯一 gravity、IR id、Bridge 转换、forceIds 一致、无硬编码/误引入 | ✅ | ir-to-model-trace §3；M-02 PASS、E-05 PASS |
| 6 | §5.4 Events：唯一 reach_position、显式映射、适配器 ID、引用一致、release 语义、未知拒绝、可追溯 | ✅ | ir-to-model-trace §4；E-06/E-07/E-13、EXTRA-release PASS |
| 7 | §5.5 Constraints 空、surface_constraint 不映射、motionStages validation-only、stageGraph 派生 | ✅ | ir-to-model-trace §5；T1 deepEqual([]) |
| 8 | §5.6 Outputs 单一来源、1:1 保序、未知/重复失败、无重复定义、无静默 flatMap | ✅ | ir-to-model-trace §6；M-07、E-11/E-12、T7 PASS。起点项 D-03=P3 |
| 9 | §5.1 M-05 几何起点与 body.initial.position 一致 | ⚠️ P3 | 严格口径部分符合（config position 跟随 IR，geom.from 固定）；根因 B2-02 D-5 既定派生，非本轮引入，normal fixture 一致。见 D-03 |
| 10 | §6 M-01~M-07 输入扰动 | ✅（6 全符 + 1 P3） | mutation-test-review.md；mutation-review.log |
| 11 | §6 异常输入 13 类 | ✅ | E-01~E-13 全部抛合理 reason |
| 12 | §7 测试质量（真调用/具体值/关联ID/异常/无弱断言） | ✅ | test-quality-review.md；3 项 P3 覆盖建议 |
| 13 | §8 INC-01/02/03 物理 + 针对性/全量/typecheck/build/Golden | ✅ | regression-review.md；INC 三值 1e-6 内、268/268、Golden 数值 equal=true |
| 14 | §8 PHYS-001 SHA 漂移按历史事实处理、不误判回归 | ✅ | regression-review.log：4df2d202 vs ceeea14e 已知漂移、数值 equal=true、非本轮引入 |
| 15 | §9 命令全部执行并保存日志 | ✅ | 8 份日志齐全（review-baseline/diff-review/typecheck-review/targeted-test-review/full-test-review/build-review/mutation-review/scope-review） |
| 16 | §10 交付物 8 md + 8 log | ✅ | 见 review-report.md 交付清单 |
| 17 | §11 严重程度分级 | ✅ | 无 P0/P1/P2，5 项 P3 |
| 18 | §13 停止条件 | ✅ | 未改代码/测试/Golden/Benchmark、未启动 B2-04、未提交/推送/合并（HEAD 仍 ca33bc9） |

## 汇总

- 完全符合：16 项
- 部分符合（P3）：1 项（M-05 几何起点，D-03）
- 不符合（P0/P1/P2）：0 项

## 验收阶段补充（2026-12-10，追加，不改写上文）

- 人工验收：**APPROVED by ktn at 2026-12-10**，见 `review-report.md` §10。
- 新增 D-06（P3，复核报告行号引用偏差）后，P3 由 5 项变为 6 项；P0/P1/P2 仍为 0，上表 18 项验收判定不变。
- 6 项 P3 的可执行改进建议见 `improvement-suggestions.md`；验收命令原始输出见 `logs/acceptance.log`。
