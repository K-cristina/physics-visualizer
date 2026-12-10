# B2-03 独立代码复核报告 — Incline Block Slide（INC-01）

## 1. 三个基线 SHA

| 项 | SHA | 说明 |
|---|---|---|
| Code Baseline（B2-01 起点） | `f65a4134318f443710f787bc33c5cadd55c4de2b` | 审计基线 |
| B2-02 Design SHA | `033634fd15c0bd95a89274327ee7d6683c189156` | 已批准数据契约 |
| B2-03 Expected Starting SHA | `41b18271f4b3e3cea161a655671c6fd9768b015c` | = B2-02 Review SHA（含 ktn 人工验收） |
| **B2-03 Final Review Target SHA** | `ca33bc977a447a8c1762fcab161c8f1b888706f2` | 任务卡占位符已填实际远端 batch2 HEAD；本地 HEAD = 远端 = origin/batch2 |

## 2. 审查范围

对象：`incline.block_slide`（INC-01）的 IR→ModelSceneConfig 契约实施。
Diff 范围：`41b1827..ca33bc9`，14 文件（业务代码 2 改 + 测试 1 新增 + implementation 11 产物）。
禁改文件（types/bridge/registry/其他 Recipe/model/\*\*/inclineEvents/Golden/Benchmark/package）全部 CLEAN。
工作区无未提交代码变更（3 项未跟踪均非代码），前置条件 READY。

## 3. 审查过程

严格独立：先读 `src/**` 生产代码逐条追踪转换（ir-to-model-trace.md 附行号），用 Reviewer 自写探针 `logs/mutation-probe.mts` 实际执行输入扰动（非执行 Agent 测试），独立重算 INC-01/02/03 答案与 Golden 数值，**完成独立判断后才对照**执行 Agent 的 Change Report。AGENTS.md §一已读 DECISIONS.md（T-1~T-5、UNKNOWN 口径保持）。

## 4. 主要发现与等级

- **P0/P1/P2：无。**
- **P3（5 项）**：D-01 `initial.q.v` 非零投影未写进契约测试（实现已由独立探针 M-06 验证）；D-02 法向初速拒绝未在契约测试显式覆盖（探针 E-10 验证）；D-03 position 扰动下几何起点 vs body.initial.position 口径张力（B2-02 D-5 既定派生，非本轮引入，normal fixture 一致）；D-04 执行 Agent 中间 typecheck 失败后重写日志（已如实披露）；D-05 观察项（扰动由 Reviewer 独立验证）。详见 discrepancy-list.md。

## 5. 每项关键结论的文件路径与行号

| 结论 | 位置 |
|---|---|
| geometry.kind/id 经 Bridge 转换 + 唯一性 | `src/problem/scenarios/incline.ts:252-266`；`src/problem/bridge.ts:84-88,146` |
| params 与 givens 一致性（容差 1e-9） | `incline.ts:239,275-291`（INCLINE_SLIDE_EPSILON、assertSiMatch） |
| 几何 from/to/tangent/normal | `src/problem/scenarios/inclineEvents.ts:114-134` |
| 物块 id/初值/q.v 投影/法向拒绝/mass 派生 | `incline.ts:291-333`（buildSmoothBody） |
| 重力 force IR 驱动 | `incline.ts:339-347`（buildSmoothForce） |
| 事件 reach_position→LINE_END 映射 | `incline.ts:220-221,352-370`（INCIDENT_EVENT_MAP / buildSmoothEvent） |
| outputs 单一来源 + 严格映射 | `incline.ts:373-389,449,456`（smoothOutputsOf） |
| reason 扩展 | `src/problem/buildError.ts:5-12` |
| constraints 空 + stageGraph 派生 | `incline.ts:439-448` |
| 契约测试 T1~T8 | `tests/inclineBlockSlideContract.test.ts:45-249` |

## 6. 输入扰动验证结果

- M-01/M-02/M-03/M-04/M-06/M-07：全部 PASS（ID 改名同步、角度/长度/切向基、初速投影、targets 保序）。
- M-05：Config position 跟随 IR（PASS），几何起点固定 (0,0)（严格口径部分符合，登记 D-03）。
- 异常输入 E-01~E-13：全部抛出合理 `ProblemBuildError.reason`，无静默通过。
- 原始证据：`logs/mutation-review.log`（67 行，含探针脚本自述与 position 仿真影响）。

## 7. 测试验证结果

| 命令 | 结果 |
|---|---|
| `npm run typecheck` | Exit 0 |
| `npm test` | 268/268 PASS，Exit 0（改造前 260/260） |
| `npm run build` | Exit 0 |
| 针对性三测试 | 18/18 PASS，Exit 0 |
| `git diff --check 41b1827..HEAD` | Exit 0 |

INC-01 答案：acceleration=4.999999999999999（diff 8.88e-16）、slide_time=0.894427293（diff 1.02e-7）、bottom_speed=4.472136465（diff 5.10e-7），均在 1e-6 内。INC-02/03 回归通过。Golden：PHYS-001 SHA 漂移 4df2d202 vs ceeea14e（已知历史事实、非本轮引入），帧 3336/事件 4 对齐、数值 equal=true maxAbsDiff=3.55e-15；PHYS-002 SHA 完全一致；GOLDEN-1/E7-1 PASS。未改 Golden/Benchmark。

## 8. 是否可以进入 B2-04

**可以。** 无 P0/P1/P2，INC-01 数据契约真正由 IR 驱动、物理结果正确、全量验证与 Golden 数值回归通过、范围精确。建议进入 B2-04 前处理 P3：补 `initial.q.v` 非零投影与法向拒绝的契约测试断言（D-01/D-02）；D-03 的起点口径建议在 B2-04 或后续任务中由人工作出取舍（是否要求几何 from 跟随 IR position），当前不阻断。

## 9. Review Result

**PASS**（无未解决 P0/P1/P2；改造范围正确；契约与物理验证通过；5 项 P3 不阻断当前实现正确性）。

- Reviewer：独立代码复核 Agent（未参与 B2-03 实施，未读 Change Report 前已完成独立判断）
- Review 日期：2026-12-10
- Human Approval：**APPROVED by ktn at 2026-12-10**（人工验收由项目负责人作出；依据用户本次「验收」指令，署名与时间沿用此前约定 ktn / 261210）

## 交付物（`reports/audit/batch2-implementation-review-01/`）

8 份 md：`review-report.md`、`scope-and-diff-review.md`、`ir-to-model-trace.md`、`mutation-test-review.md`、`regression-review.md`、`test-quality-review.md`、`discrepancy-list.md`、`acceptance-matrix.md`。
8 份 log：`review-baseline.log`、`diff-review.log`、`typecheck-review.log`、`targeted-test-review.log`、`full-test-review.log`、`build-review.log`、`mutation-review.log`、`scope-review.log`（另附独立探针脚本 `logs/mutation-probe.mts`）。

## 停止条件遵守

未修改业务代码/测试/Golden/Benchmark/设计稿；未替执行 Agent 改测试；未启动 B2-04；未提交/推送/合并。HEAD 仍为 `ca33bc9`。

## 10. 人工验收记录（验收阶段追加）

- 验收指令：用户「验收，把 P3 那几项整理成改进建议」。
- 验收人与时间：ktn，2026-12-10（沿用此前约定的署名/时间口径）。
- 验收结论：**接受 B2-03 独立复核 PASS 结论**。无 P0/P1/P2；当前 INC-01 契约与物理结果正确，全量 268/268、针对性 18/18、typecheck、build、Golden 数值回归证据有效。
- P3 处理：原 D-01~D-05 全部保留为后续改进项；验收阶段新增 D-06（复核报告行号引用偏差，P3，文档准确性），已追加至 `discrepancy-list.md`，不改变 PASS 结论。6 项 P3 的可执行建议见 `improvement-suggestions.md`。
- 交付物更新：本目录新增第 9 份 md `improvement-suggestions.md`（上文 §交付物 的「8 份 md」为验收前历史记录，保持不变）；新增验收证据日志 `logs/acceptance.log`，记录 HEAD/分支/代码一致性/工作区状态/交付物存在性与审批字段的真实命令输出，时间戳 2026-12-10T17:14:18+08:00。
- 范围声明：本次验收只落盘验收字段与改进建议文档；未修改业务代码、测试、Golden、Benchmark、设计稿；未启动 B2-04；未提交、推送或合并。HEAD 仍为 `ca33bc9`。是否启动 B2-04 需另行指令。
