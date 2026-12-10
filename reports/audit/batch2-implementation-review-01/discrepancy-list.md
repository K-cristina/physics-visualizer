# B2-03 独立复核 — 差异与问题清单

- 定级（任务卡 §11）：P0 物理核心错误/契约整体失效；P1 关键 IR 字段未消费/静默丢失/错误映射；P2 INC-01 边界/测试/回归实质缺陷；P3 非阻断文档/引用/格式。

| ID | 问题 | 等级 | 代码证据 | 影响与判定 |
|---|---|---|---|---|
| D-01 | `initial.q.v` 无测试直接断言非零切向投影 | P3 | 测试 T1 静止 fixture q.v=0（test.ts:69-71）；独立探针 M-06 实测 q.v=2.000000 | 实现正确（buildSmoothBody:318），仅测试覆盖可加强；非阻断 |
| D-02 | 法向初速拒绝（E-10）仅在独立探针验证，契约测试未显式覆盖 | P3 | 测试 T1 无该项；探针 E-10 抛 invalid_geometry | 实现正确（incline.ts:322-327）；非阻断 |
| D-03 | position 扰动下几何起点与 body.initial.position 不一致 | P3 | 探针 M-05：position=(5,7) 时 config.position=(5,7) 但 geom.from=(0,0)、frame[0]=(0,0)；inclineEvents.ts:128 from={0,0}，motions.ts:233 以 line.from 覆盖 | 任务卡 §5.1/M-05 严格口径期望一致；根因是 B2-02 D-5 既定派生（from 权威来自 givens）+ incline motion 用 line.from，非本轮引入；normal fixture position=(0,0) 一致、INC-01 物理结果正确；实际输入路径（rule parser）产出 position=(0,0)，不触发。登记为潜在数据口径张力，非 REJECT 依据 |
| D-04 | 执行 Agent 首次 typecheck 因 TS18048 失败后重写日志 | P3 | Change Report §5/§6 如实披露；final-typecheck.log NOTE 记录；独立复跑 typecheck Exit 0 | 中间失败已披露、修复合理（typeof 收窄），符合"不掩盖失败"约定；非阻断 |
| D-05 | 任务卡 §6 异常输入 13 类的验证方式 | P3（观察，非缺陷） | 独立探针 E-01~E-13 全部由 Reviewer 自写代码验证，未依赖执行 Agent 测试；契约测试 T4~T7 覆盖其中 12 类 | 无缺陷，仅说明验证独立性 |

## 无 P0 / P1 / P2 问题

- 五类 IR 声明（geometry/body/force/event/target）均真正消费，无静默丢失（D-03 为既定派生口径，非本轮数据丢失）。
- INC-01 物理结果（acceleration=5、slide_time≈0.8944、bottom_speed≈4.4721）在 1e-6 内，无物理核心错误。
- 全量 268/268、针对性 18/18、Golden 数值回归、typecheck、build 全 PASS，无回归。

## 与执行 Agent Change Report 的对照

独立核查结论与 Change Report §2~§7 的映射声明一致；差异仅在 D-01~D-03 的测试覆盖粒度与 M-05 口径，均为 P3。Change Report 如实披露中间 typecheck 失败（D-04）与 LINE_END 固定 ID 兼容约束，未发现其声明与实际代码不符之处。

## 判定影响

全部问题为 P3，按任务卡 §12 对应 **PASS WITH CONDITIONS**（若要求 P3 全清零）或 **PASS**（若 P3 不阻断）。因 D-01~D-03 不影响当前 INC-01 实现正确性与物理结果，且无 P0/P1/P2，本 Reviewer 判定见 review-report.md（结论 PASS，附 P3 建议）。

## 验收阶段补充发现（2026-12-10，追加，不改写上文）

| ID | 问题 | 等级 | 代码证据 | 影响与判定 |
|---|---|---|---|---|
| D-06 | 复核报告内 `incline.ts` 多处行号引用与实际位置有偏差 | P3 | `git diff --quiet ca33bc9 -- src/problem/scenarios/incline.ts` 输出 `SAME_AS_TARGET`；实际 `buildSmoothBody` 在 `:309-357`（报告 §5 写 `:291-333`），法向拒绝在 `:341-347`（D-02 写 `:322-327`），`buildSmoothForce` 在 `:359-370`（报告写 `:339-347`），`buildSmoothEvent` 在 `:373-398`（报告写 `:352-370`）；`inclineEvents.ts:128`、`motions.ts:233`、测试 `:45-249` 准确 | 文档引用准确性问题；不影响代码行为、测试结果或 PASS 结论。按 AGENTS.md §七记录证据，不改写历史判定；校准表与后续建议见 `improvement-suggestions.md` §7 |

补充后 P3 共 6 项，仍无 P0/P1/P2；B2-03 的 PASS 结论不变。
