# MVP-A-001 实施报告：摩擦力求解闭环

- Task: `MVP-A-001`
- Workflow: `MVP-001`
- Task-card status: `in_review`
- Task-card pinned baseline: `bfb5dc061f03132326339b52b1cb0d98f78e0204`
- Actual implementation base (`main` at task start): `5035163db32d6feeea4477cfd2eb719d169e3559`
- Implementation branch: `feat/mvp-a-001-friction-solver-closure`
- Implementation HEAD: `802a9d267f23197c39cb6be0e1b8e4401c7487e1`
- Merge authorization: **无**。必须经独立 Reviewer 审查，并由产品负责人完成验收。
- Result status: `solved_pending_verification`，**不是** `solved_verified`。

## 1. 执行摘要

MVP-A-001 已打通 WQ-01 到现有摩擦力求解器的闭环：已确认且通过 `validateFrictionConfig` 的窄语法输入现在可以生成可追溯的 `ProblemSolvingCase`，其中包含 solving stage、`solutionPlan`、`derivation`、`computedResult`、evidence 引用和显式 artifact dependencies。

实现严格复用现有 solver API：

- `generateResult(config)`；
- `stateAt(config, t)`；
- `slipRightState(config)`（仅在事件帧缺失右极限时作为受控回退）。

没有复制摩擦公式到新求解器，没有修改摩擦 solver、PHYS-001、Golden 或无关 UI。没有实现 MVP-B/C/D 的内容。

## 2. 基线说明

任务卡的 `baseline_commit` 为 `bfb5dc0`，但用户要求同步最新库代码后，实际 `main` 已为 `5035163`（Merge PR #52）。实施从 `5035163` 创建分支。

报告同时记录并使用 `5035163` 与任务卡 pinned baseline `bfb5dc0` 执行 Golden 与禁改路径 diff 检查，结果均为 0。差异仅来自已合入的 DEV-02、课程/研究/设计文档和 MVP 任务卡，不属于 MVP-A 改动。

## 3. 审计发现与适配缺口

审计确认：

- `buildFrictionAdapterPreview()` 只在所有字段和固定假设确认后生成 `FrictionThresholdConfig`，并调用 `validateFrictionConfig`；WQ-01 本身不调用 solver。
- `generateResult()` 位于 `src/friction/frames.ts`，返回 config、derived、frames、events 与 meta。
- `stateAt()`、`slipRightState()`、`deriveFriction()` 位于 `src/friction/solver.ts`；`t=tc` 已定义为 static 侧，右极限由事件帧 `slipRightLimit` 或 `slipRightState()` 表达。
- `locateSlipStart()` 解析定位 `SLIP_START`，不靠帧遍历近似。
- DEV-02 已提供 `appendEvidence()`、`registerArtifactDependency()`、`invalidateDependents()` 和 `restoreCurrent()`。
- 原契约缺少 `solved_pending_verification` 状态，无法表达“已求解但待独立核验”。
- 原 `WQ-ADAPTER-08` 扫描整个 `src/problem-solving`，会与 MVP-A 授权 solver boundary 冲突；已把断言精确限定到 WQ-01 模块，并明确排除唯一授权 closure 文件。

## 4. 契约与状态模型

新增 `solved_pending_verification` 到：

- `src/problem-solving/contracts/types.ts` 的 `CaseStatus`；
- `specs/problem-solving-case.schema.json` 的 status enum；
- domain validator 的阶段、artifact 与 stale 规则。

该状态要求：

- `solutionPlan`、`derivation`、`computedResult` 必须存在；
- `intake` 到 `solving` 阶段均 completed；
- `verification` 与 `presentation` 阶段必须 `not_started`；
- 不允许存在 verification report 或 presentation artifact；
- stale terminal solving/stage artifact 不能与 pending-verification 状态共存。

因此求解结果不会被误标为 `solved_verified` 或 `solved_with_caveats`。

## 5. 标准 fixture

新增 `fixtures/problem-solving/friction-solver-closure.json`，包含：

- 标准 `WQ-FRICTION-001`：m=1.0 kg、μs=0.40、μk=0.30、F(t)=2t N、g=9.8 m/s²、0–4 s；
- 一个参数变体：m=2 kg、μs=0.50、μk=0.40、F(t)=3t N、g=10 m/s²；
- 负向样本：未确认、不支持表面、μs=μk、临界时刻不在窗口内。

标准期望值：

- N=9.8 N；
- fs,max=3.92 N；
- tc=1.96 s；
- fk=2.94 N；
- t=4 s：a=5.06 m/s²、v=6.1608 m/s、x=4.869072 m；
- 242 帧、1 个 SLIP_START 事件。

变体的 `tc=10/3 s` 落在采样网格上，因此精确事件帧替换采样帧，帧数为 241；fixture 明确记录该边界语义。

## 6. Solver adapter

新增 `src/problem-solving/solving/frictionSolverClosure.ts`，导出：

```ts
export type FrictionSolverClosureStatus =
  | "solved_pending_verification"
  | "needs_confirmation"
  | "unsupported"
  | "invalid_input"
  | "solver_failed";

export function solveFrictionClosure(
  input: FrictionSolverClosureInput,
): FrictionSolverClosureResult;
```

关键行为：

1. 始终从 `FrictionPilotUnderstanding` 重新调用 `buildFrictionAdapterPreview()`；
2. 调用方传入的 preview 只有在 status 与 config 完全匹配时才被接受，外部伪造 config 返回 `invalid_input / CONFIG_MISMATCH`；
3. 只接受 `understanding.status === "ready_for_adapter"` 且所有字段/假设 confirmed 的输入；
4. 验证传入 case 与 understanding 属于同一次输入；
5. 交叉校验 `understanding.fields` / `assumptions` 与 `case.statement.knownConditions` / `constraints` 的值和 evidence 来源，拒绝伪造 understanding；
6. 再次调用 `validateFrictionConfig()`；
7. 调用现有 solver API；solver 异常返回 `solver_failed`，不生成 solved artifacts；
8. 输入 case 始终通过 `cloneCase()` 复制，不被修改；
9. 提供 `solverApi` 注入点，仅用于确定性失败测试，生产默认调用现有 solver。

## 7. ProblemSolvingCase 填充

求解成功后写入：

- `knowledgeMapping`：机制 `friction-threshold-static-kinetic-v1`，明确适用与排除条件；
- `solutionPlan`：三段计划，引用 evidence IDs；
- `derivation`：五步最小推导，公式与 substitutions 均取自 solver 结果和 config；
- `computedResult`：N、fs,max、fk、tc、临界静止侧、滑动右极限、终点 a/v/x、帧数与事件数；
- `extensions.frictionSolverClosure`：supported scope、pendingVerification、criticalBoundary 与 evidence IDs；
- stage 状态：`intake` 至 `solving` completed，`verification` / `presentation` not_started。

新增 solver evidence：

- `evidence-friction-solver-result`
- `evidence-friction-critical-event`

二者 `sourceType` 均为 `deterministic_solver`，并声明从输入条件 evidence 派生。重复求解会复用相同确定性 ID，不产生重复证据。

## 8. Artifact dependencies

使用 DEV-02 helper 注册：

- `artifact-knowledge-mapping`
- `artifact-solution-plan`
- `artifact-derivation`
- `artifact-computed-result`
- `stage-knowledge`
- `stage-solving`
- 以及 WQ-01 已注册的 `artifact-statement`、`stage-understanding`

依赖内容包括所有输入条件/假设 evidence 与 solver evidence。测试 `MVP-A-08` 验证：

- 修改 `evidence-question` 后 solving artifacts 与 `stage-solving` 变 stale；
- stale 状态被 domain validator 拒绝；
- adapter 拒绝继续消费 stale case；
- `restoreCurrent()` 后重新求解可恢复 current，但 verification/presentation 仍保持 pending。

## 9. 测试

新增 `tests/frictionSolverClosure.test.ts`，共 8 项：

1. `MVP-A-01` 标准 WQ-FRICTION-001 闭环；
2. `MVP-A-02` 临界边界 static 当前值与 sliding 右极限分离；
3. `MVP-A-03` aggregate schema/domain 合法且 pending verification；
4. `MVP-A-04` 参数变体结果匹配；
5. `MVP-A-05` needs_confirmation / unsupported 不进入 solved；
6. `MVP-A-06` 伪造 preview、mismatch case、dangling evidence 与伪造 understanding 输入拒绝；
7. `MVP-A-07` solver failure 通过注入验证；
8. `MVP-A-08` 上游修正导致 stale，拒绝消费并重处理恢复。

同时调整 `WQ-ADAPTER-08`：仅排除授权 solver closure 文件，WQ-01 其他模块仍被断言不得导入或调用 solver。

全量测试从 268 增至 276，既有断言未删除或放宽。

## 10. 质量门禁记录

所有命令均在 `/tmp/pv-p2-001`、代码 HEAD `802a9d267f23197c39cb6be0e1b8e4401c7487e1` 上实际执行；随后只追加本报告提交，不包含运行时代码变更。

| 命令 | 退出码 | 实际输出摘要 |
| --- | ---: | --- |
| `npm ci` | 0 | `added 14 packages, and audited 15 packages in 4s`；`found 0 vulnerabilities` |
| `npm run validate:task-specs` | 0 | `Task Schema: valid`；`Task specifications: 27 valid`；`Negative validation: 2 invalid samples rejected`；`Result: PASS` |
| `npm run validate:problem-solving-case` | 0 | `ProblemSolvingCase Schema: Draft 2020-12 compilation passed` |
| `npm run typecheck` | 0 | 无错误输出 |
| `npm test` | 0 | `# tests 276`；`# pass 276`；`# fail 0`；`# skipped 0`；`duration_ms 1234.479833` |
| `npm run build` | 0 | `copy-katex-assets: 已复制 3 个运行时文件与字体到 dist/vendor/katex` |
| `git diff --check` | 0 | 无输出 |
| Golden diff vs `5035163` | 0 | `tests/golden fixtures/friction` 无差异 |
| 禁改运行时 diff vs `5035163` | 0 | `src/model src/physics src/render` 无差异 |
| `src/friction` diff vs `5035163` | 0 | 无差异 |
| 依赖清单 diff vs `5035163` | 0 | `package.json package-lock.json` 无差异 |
| Golden diff vs pinned `bfb5dc0` | 0 | 无差异 |
| 禁改运行时 diff vs pinned `bfb5dc0` | 0 | 无差异 |
| `src/friction` diff vs pinned `bfb5dc0` | 0 | 无差异 |

`unknown format "date-time" ignored` 是 Ajv 8 的既有提示，schema 编译与验证仍通过。

独立 Reviewer 首轮对 `d33968d` 给出 `VERDICT: APPROVED`、`BLOCKING: none`、`MAJOR: none`，并提出非阻塞 minor。其中最关键的“伪造 `FrictionPilotUnderstanding` 可能绕过 WQ-01 一致性”已在 `802a9d2` 加固：新增 `UNDERSTANDING_MISMATCH` 拒绝伪造 understanding，并加入 `MVP-A-06` 回归。加固后上表所有门禁在最终代码 HEAD 上重新执行且全部通过。

## 11. 已知限制

- 结果是 `solved_pending_verification`，未经过 MVP-B 的独立物理核验，不得展示为已验证答案。
- 没有实现 MVP-C 的五步学生展示，derivation 只保留 aggregate 所需的最小结构化推导数据。
- 没有实现 MVP-D 页面入口或端到端用户流程。
- 没有扩展 WQ-01 支持语法；斜面、多物体、非线性和非零截距力仍返回 unsupported。
- `restoreCurrent()` 是 DEV-02 的通用 helper；若一次性恢复所有 stale stage，会把 verification/presentation 也置为 completed。MVP-A 的重处理语义要求保持这两阶段 pending。

## 12. Reviewer 交接

交付 PR：https://github.com/K-cristina/physics-visualizer/pull/53 （Draft，保持打开，不合并）。

Reviewer 应 checkout 代码 HEAD `802a9d267f23197c39cb6be0e1b8e4401c7487e1` 或 PR #53 最新 head，重点复核：

1. adapter 是否只接受 WQ-01 确定性产生的 config；
2. 是否真实调用现有 solver，且未复制或改动摩擦公式；
3. `solved_pending_verification` 是否严格阻止 verified/solved 表达；
4. artifact dependencies 与 stale 规则是否覆盖所有 solving outputs；
5. 临界 static 当前值与 sliding right-limit 是否分离；
6. `WQ-ADAPTER-08` 范围调整是否只排除授权 closure 文件；
7. `UNDERSTANDING_MISMATCH` 是否阻止伪造 understanding 绕过 WQ-01 一致性；
8. fixture、报告与实际命令输出是否一致。

复现命令：

```bash
npm ci
npm run validate:task-specs
npm run validate:problem-solving-case
npm run typecheck
npm test
npm run build
git diff --check
git diff --exit-code 5035163...HEAD -- tests/golden fixtures/friction
git diff --exit-code 5035163...HEAD -- src/model src/physics src/render src/friction
```

独立 Reviewer 通过前不得合并；本任务也不授权宣称用户测试完成。
