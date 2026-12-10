# B2-03 独立复核 — P3 改进建议清单

- 适用对象：`incline.block_slide`（INC-01）B2-03 实施与独立复核产物
- 基准代码：`ca33bc977a447a8c1762fcab161c8f1b888706f2`（`batch2`；工作区业务代码与该 SHA 一致）
- 人工验收：**APPROVED by ktn at 2026-12-10**（见 `review-report.md` §10）
- 来源：`discrepancy-list.md` D-01~D-05；验收阶段新增校准项 D-06
- 性质：**非阻断建议**。本文件不改变 B2-03 的 PASS 结论，不构成对 Golden / Benchmark / 物理公式 / 容差的修改授权。

## 1. 总览

| ID | 等级 | 主题 | 建议时机 | 是否需人工审批 |
|---|---|---|---|---|
| D-01 | P3 | 补 `initial.q.v` 非零切向投影断言 | 下次涉及 `tests/` 的任务 | 否 |
| D-02 | P3 | 补法向初速拒绝的契约测试 | 与 D-01 合并处理 | 否 |
| D-03 | P3 | `position` 非原点时几何起点口径 | **先人工取舍**，再决定是否立项 | 是（若选方案 B） |
| D-04 | P3 | 中间失败日志保留原始文件 | 后续任务流程改进 | 否 |
| D-05 | P3（观察） | 扰动验证独立性 | 无需动作 | 否 |
| D-06 | P3（新增） | 复核报告行号引用偏差 | 引用时按本文件校准 | 否 |

结论口径：无 P0/P1/P2；6 项 P3 全部可在后续任务中处理，不要求回退当前交付。

---

## 2. D-01 — 补 `initial.q.v` 非零切向投影断言

**现状**：`tests/inclineBlockSlideContract.test.ts` T1 的 fixture 是静止释放（`velocity=(0,0)`），且只断言 `config.initial.body` 与 `config.bodies[0]` 相等（:69-71），没有直接断言 `config.initial.q.v`。因此"投影正确"与"恒为 0"在该测试中不可区分。独立探针 M-06 已实测非零切向初速下 `q.v=2.000000`（`logs/mutation-review.log`），实现正确。

**建议动作**：
1. 在 `tests/inclineBlockSlideContract.test.ts` 新增一条受控扰动测试（可命名 T9），基于 `clone(await parseInc01())`。
2. 将 `bodies[type=block].initial.velocity` 改为沿切向的 2 m/s：30° 时取 `{ x: 2*Math.cos(Math.PI/6), y: -2*Math.sin(Math.PI/6) }`（≈ `{x:1.73205, y:-1}`）。
3. 调用 `build(ir)`，断言 `config.initial.q.v` 在 `INCLINE_SLIDE_EPSILON` 内等于 2；同时断言 `config.bodies[0].velocity` 仍与 IR 原值 deepEqual（防止实现用投影覆盖原始 velocity）。
4. 可选加强：把角度改为 45° 并用同样方式构造沿切向初速，再断言 `q.v≈2`，以证明是投影计算而非硬编码。

**目标文件**：`tests/inclineBlockSlideContract.test.ts`（实现代码 `src/problem/scenarios/incline.ts:339-356` 无需改动）。

**验收口径**：`npm run typecheck` Exit 0；`npm test` 全量 PASS（测试数由 268 增至 269 或 270）；针对性测试 Exit 0，日志按任务约定保存完整 stdout/stderr 与退出码。

**风险**：低。`buildSmoothBody` 仅检查 `initial.position/velocity` 存在性与法向分量，不校验 velocity 与 givens 的数值一致性，扰动不会触发 `assertSiMatch`。

---

## 3. D-02 — 补法向初速拒绝的契约测试

**现状**：实现已在 `src/problem/scenarios/incline.ts:341-347` 对法向分量超过 `INCLINE_SLIDE_EPSILON` 的初速抛 `ProblemBuildError("invalid_geometry")`，独立探针 E-10 实测通过；但 `tests/inclineBlockSlideContract.test.ts` 未显式覆盖该分支。

**建议动作**：
1. 在同一新增测试（或 T5 扩展）中构造纯法向初速 `{ x: Math.sin(Math.PI/6), y: Math.cos(Math.PI/6) }`（30° 法向 1 m/s）。
2. 用现有 `assertThrowsReason(ir, "invalid_geometry", "法向初速拒绝")` 断言。
3. 可选边界用例：切向 2 m/s + 法向 1e-3 m/s（大于 1e-6 容差）应被拒绝；法向 1e-9（小于容差）应通过且 `q.v` 只取切向分量。边界用例可锁定容差语义，避免后续误改为严格相等。

**目标文件**：`tests/inclineBlockSlideContract.test.ts`。

**验收口径**：同 D-01；断言必须检查 `reason` 分类，不接受只断言 `throws`。

**风险**：低。若未来调整 `INCLINE_SLIDE_EPSILON`，边界用例需同步复核，建议直接引用实现导出的常量而非另写数值。

---

## 4. D-03 — `position` 非原点时的几何起点口径（需人工取舍）

**现状**：独立探针 M-05 实测：IR `block.initial.position=(5,7)` 时 `config.initial.body.position=(5,7)`，但 `geom.from=(0,0)`，仿真首帧回到 `(0,0)`。根因是 `src/problem/scenarios/inclineEvents.ts:115-133` 的 `inclineGeometry()` 固定 `from={0,0}`，而 `src/model/motions.ts:233` 以 `line.from + tangent*s` 计算世界坐标。这是 B2-02 D-5 已登记的既定派生口径，**非 B2-03 引入**；INC-01 题面语义为"从斜面顶端释放"，rule parser 实际产出 `position=(0,0)`，当前输入路径不触发该张力。

**建议动作（先决策，后实施）**：
- **方案 A（推荐，保持现状）**：在 `docs/project-context/DECISIONS.md` 登记口径——"INC-01 几何 `from` 固定为原点，`body.initial.position` 为 IR 声明携带值；仿真世界坐标以几何 `from` 为准"，并在 T1 增加一条锁定断言（`geom.from` 深等于 `{x:0,y:0}`），防止后续被误改。改动仅限测试与文档。
- **方案 B（改几何起点跟随 IR）**：需独立审批。涉及禁改文件 `inclineEvents.ts` 与 `src/model/motions.ts` 的语义，且会改变仿真世界坐标，必须评估对 Golden、其他场景与物理结果的影响，重新走基线冻结与回归流程。**不得在 B2-04 中顺手合并**。

**目标文件**：方案 A → `docs/project-context/DECISIONS.md` + `tests/inclineBlockSlideContract.test.ts`；方案 B → 另行立项的任务卡与审批记录。

**验收口径**：方案 A 只需文档核对 + 测试 PASS；方案 B 需完整审批记录、全量测试、Golden 数值回归与范围 diff。

**风险**：方案 B 高（触碰冻结证据与跨场景语义）；方案 A 低。

---

## 5. D-04 — 中间失败日志保留原始文件（流程改进）

**现状**：执行 Agent 首次 `typecheck` 因 `geom.slopeAngle` 可选类型 TS18048 失败，随后在测试文件内用 `typeof` 收窄修复并重跑 Exit 0。失败已在 `reports/audit/batch2/implementation/` 的 Change Report §5/§6 与 `final-typecheck.log` 的 NOTE 中如实披露，独立复跑亦 Exit 0。此项**不是缺陷**。

**建议动作**：后续任务遇到同类"先失败、后修复"时，保留原始失败日志（例如 `typecheck.attempt1.log`），最终日志中引用其路径与退出码，而不是覆盖后仅留 NOTE。这样能让审计链条从"文字披露"升级为"原始输出可追溯"，符合项目"报告/JSON/日志各司其职"的约定。

**目标文件**：无（流程约定，写入后续任务卡验收条款即可）。

**验收口径**：后续任务的证据目录中同时存在失败与成功两份原始日志。

**风险**：无。

---

## 6. D-05 — 扰动验证独立性（观察项，无需动作）

**现状**：任务卡 §6 的 M-01~M-07 与 E-01~E-13 全部由 Reviewer 自写探针 `logs/mutation-probe.mts` 实际执行，契约测试 T4~T7 覆盖其中 12 类。审查独立性本身是所要求的，不是缺陷。

**建议动作**：无需改动。若希望把探针固化为长期回归资产，可在后续独立任务中把 `logs/mutation-probe.mts` 转为 `tests/` 下的正式测试，但需单独审批与验收，不应在 B2-04 顺手迁移。

**风险**：无（当前探针已随 Review 产物归档）。

---

## 7. D-06 — 复核报告行号引用偏差（验收阶段新增，P3）

**发现方式**：整理本清单时按 `git diff --quiet ca33bc9 -- src/problem/scenarios/incline.ts` 确认工作区代码与 Review Target 一致（输出 `incline.ts SAME_AS_TARGET`），再按符号名核对实际行号。

**证据**：

| 复核产物引用 | 实际位置（`ca33bc9`，工作区一致） | 符号 |
|---|---|---|
| `incline.ts:291-333`（review-report §5） | `incline.ts:309-357` | `buildSmoothBody` |
| `incline.ts:322-327`（discrepancy D-02） | `incline.ts:341-347` | 法向分量拒绝分支 |
| `incline.ts:339-347`（review-report §5） | `incline.ts:359-370` | `buildSmoothForce` |
| `incline.ts:352-370`（review-report §5） | `incline.ts:373-398` | `buildSmoothEvent` |
| `inclineEvents.ts:128` | `inclineEvents.ts:128` | `from: {x:0,y:0}`（准确） |
| `motions.ts:233` | `src/model/motions.ts:233` | `position = add(line.from, scale(line.tangent, s))`（准确） |
| `tests/inclineBlockSlideContract.test.ts:45-249` | 同（准确） | T1~T8 |

**影响**：不影响代码行为、测试结果或 B2-03 的 PASS 结论；但降低证据可追溯性，且与 AGENTS.md §七"未取得对应证据不得写为事实"的要求有张力。

**建议动作**：
1. 不修改已有复核报告原文（保留历史结论），仅在 `discrepancy-list.md` 追加本节记录的校准信息。
2. 后续引用符号位置时，以 `git show ca33bc9:<path>` 或本文件的校准表为准。
3. 后续 Review 产物在写入行号前，用工具按符号名核对后再落盘，避免估算。

**风险**：无。

---

## 8. 执行前置条件与边界

- 本清单只提供建议；任何实施都必须有独立任务卡、明确范围与验收标准。
- 不得为消化这些 P3 而修改 Golden、Benchmark、物理公式、容差或既有测试断言。
- D-03 方案 B 属于跨模块语义变更，必须先取得人工审批并更新冻结证据流程。
- 验收结果的原始日志必须来自真实命令执行，保存完整 stdout/stderr、退出码与时间戳；不得只写"测试通过"。
