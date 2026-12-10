# B2-01 Independent Review — 验收矩阵

- 审查 SHA：`f65a4134318f443710f787bc33c5cadd55c4de2b`（branch `batch2`）
- 判定来源：Independent Review Task Card §9 Acceptance Criteria（9 项）
- 结论等级：PASS / PASS WITH CONDITIONS / REJECT

| # | 验收标准 | 判定 | 独立证据 |
|---:|---|---|---|
| 1 | ProblemIR 字段清单完整 | 满足 | 独立从 `types.ts:250-313` 提取 23 顶层字段，与原报告 §2.1 逐项一致；`independent-field-inventory.md` §1。无遗漏。 |
| 2 | 核心字段生产/校验/消费链可追溯 | 满足 | `scenario.kind→builder:20`、`givens→recipe.givenValue`、`geometry/kind→bridge:184`、`candidateEvents→projectile:271/connection:206`、`targets→outputsOf→solveTargets`、`outputSpec.answerFormat→answerFormat.ts:89`；见 `call-chain-verification.log`。 |
| 3 | 关键状态分类有代码证据 | 满足 | relations/motionStages 仅 validate（:506/:558）；initialConditions 仅 corrections+validate、build 不读；candidateEvents id/type 真实驱动 config.events。状态判定均附路径+行号。 |
| 4 | 无未解决 P0/P1 | 满足 | 差异清单 `discrepancy-list.md`：无 P0/P1/P2，仅 1 项 P3 可选（D-9 MD 反引号写法）。 |
| 5 | 不同 Recipe 差异正确识别 | 满足 | 六 recipe 差异逐项核对：projectile/spring/connection 真实消费 geometry/constraints/forces/candidateEvents；三 incline 经 bridge 校验后硬编码（incline.ts:223,249-250,327,331-332）。与原报告 §7 一致。 |
| 6 | 原报告和 JSON 数据一致 | 满足 | JSON 递归实算状态计数 42/4/78/11/0、135 条，与 `count` 与 MD §2 一致；23 顶层字段 MD/JSON 状态逐一对应；`sceneId` 默认值语义一致（D-9 仅反引号层数）。 |
| 7 | 重要日志支持审查结论 | 满足 | 5 份原始日志存在（84/347/964/1211/75 行），含时间戳/命令/退出码；`consumer-search.log:945-964` 关键阴性证据与报告引用行号一致。 |
| 8 | 未修改审查对象业务代码/测试/Golden/Benchmark | 满足 | `git diff f65a413 -- src` 空、`-- tests/golden tests/benchmark` 空、`-- package*.json` 空（scope-check.log）；工作区 4 个未跟踪项均非业务代码。 |
| 9 | 所有未确定问题明确记录 | 满足 | 原报告 §9 + `B2-01-open-questions.md` 登记 OQ-1~OQ-6，全部 TO BE DECIDED/UNKNOWN；本 Review 另记录 D-7/D-8 独立初判被原报告判据纠正的过程，透明可追溯。 |

## 重点问题专项核查（Task Card §4）

| 问题 | 原报告结论 | 独立核查结论 | 证据 |
|---|---|---|---|
| `ScenarioRecipe.outputs()` 真实运行时消费者 | 无 | 无（一致） | src 内 `.outputs(` 仅 capability.ts:86 注释；运行时 `config.outputs` 来自 build 内 outputsOf/outputsFor；problemPage.ts:506 消费 |
| Recipe 在 build() 内重复构造 outputs | incline 有重复 | 有（一致） | incline.ts:254/352/416（build）与 449/490/529（recipe.outputs）各一份；build 那份生效 |
| `ModelOutputSource.order` 参与排序 | 部分生效（4 分支传、3 分支不传） | 一致 | solve.ts:108,142,154,166 传 order；:112,127,137 不传 |
| 不同 Recipe 消费一致性 | 不一致（incline 硬编码） | 一致 | bridge.ts:181-204 + incline.ts 硬编码 ID |
| incline/projectile/connection/spring 差异 | 已逐项记录 | 一致 | 原报告 §7 表格 + 独立 `independent-field-inventory.md` §2.4 |

## 汇总

- 满足项：9 / 9
- P0：0，P1：0，P2：0，P3：1（非阻断，可选）
- 建议结论：**PASS**（详见 `review-report.md`）
