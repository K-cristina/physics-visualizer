# MVP-B-001 实施报告：摩擦力独立物理核验

- Task: `MVP-B-001`
- Workflow: `MVP-001`
- Task-card status: `in_review`
- Repository: `K-cristina/physics-visualizer`
- Base branch: `main`
- Baseline: `49d0c6655a95a96b36a05bd7618f43f5cba7eb4b`（Merge PR #53，MVP-A-001 已合入）
- Working branch: `feat/mvp-b-001-friction-verification`
- Pre-existing remote task-card start commit: `541c297bff92e686812720ec1675a9cfe6b19915`
- Implementation / final code HEAD: `7b36fb196034cb335828b247fd04fdf4867d4335`
- Merge authorization: **无**。PR 必须保持打开，等待独立 Reviewer 与产品负责人验收。

## 1. 执行摘要

MVP-B-001 已为 MVP-A-001 的摩擦力求解结果建立独立物理核验通道。核验模块不调用生产摩擦力 Solver，不导入 `src/friction/solver.ts` 或 `src/friction/frames.ts`，也不把 Solver 输出当作 expected oracle。

独立路径从证据支持的 `ProblemSolvingCase.statement` 重建物理模型，然后：

1. 用竖直方向受力平衡独立得到 `N=mg`；
2. 用临界拉力等于最大静摩擦力的阈值条件独立得到 `tc=f_s,max/k`；
3. 用牛顿第二定律核对滑动阶段 `a(t)`；
4. 从滑动右极限边界积分 `a(t)`、`v(t)` 独立得到 `v(t)`、`x(t)`；
5. 检查静止阶段、边界两侧、连续性、跳变、单位、符号与物理不变量。

标准案例 WQ-FRICTION-001 全部关键结果通过核验；错误数值、错误单位、符号错误、缺失 evidence、stale artifact、不支持条件、缺少 solver 观察数据均被阻断，且绝不标记 `solved_verified`。

## 2. 基线审计

已审计：

- MVP-A 输出契约：`ProblemSolvingCase`、`VerificationReport`、`computedResult`、`artifactDependencies`；
- MVP-A fixture：`fixtures/problem-solving/friction-solver-closure.json`；
- MVP-A solver closure：`src/problem-solving/solving/frictionSolverClosure.ts`；
- 生产 solver 边界语义：`src/friction/solver.ts`、`src/friction/types.ts`；
- DEV-02 evidence/invalidation helpers。

审计结论：

- MVP-A 只产出 `solved_pending_verification`，没有 verification/presentation artifact。
- MVP-A 已注册 solving artifacts 与 evidence dependencies，可作为核验绑定对象。
- 临界 `t=tc` 当前值取 static 侧；sliding right-limit 单独表达，核验必须保留两侧语义。
- `t=tc` 位置、速度连续；摩擦力与加速度发生跳变。
- 原 solver 公式不能换文件名复用作为“独立核验”，因此本次核验模块完全独立于 solver 执行路径。

任务卡原 `baseline_commit` 为占位文本；已按用户指定基线改为 `49d0c66...`，状态改为 `in_review`。

## 3. 契约与状态模型

兼容性扩展 `specs/problem-solving-case.schema.json` 与 `src/problem-solving/contracts/types.ts`：

- `VerificationReport.checks[]` 可选择性携带：
  - `category`
  - `expected`
  - `observed`
  - `unit`
  - `tolerance`
  - `method`
  - `sourceEvidenceIds`
- 新增 friction verification binding：
  - `mechanismId`
  - `independentMethod`
  - `binding`
  - `bindings`
  - `reasonCode`
- `ArtifactDependency` 新增可选 `outputVersion`，用于绑定核验输出版本。

新增状态：

```ts
| "verified_pending_presentation"
```

原因：MVP-B 不得开发 MVP-C 的学生题解展示；核验通过后如果 case 尚无 `presentation`，不能被误标为 `solved_verified`。因此通过核验后状态为 `verified_pending_presentation`，presentation 阶段保持 `not_started`。若调用方已提供合法 presentation，则核验通过可进入 `solved_verified`。

`failed` 或 `inconclusive` 一律保持 `solved_pending_verification`，不会进入 `verified_pending_presentation` 或 `solved_verified`。

## 4. 独立核验算法

新增目录 `src/problem-solving/verification/`：

- `frictionVerificationMath.ts`
  - 完全不依赖生产 solver。
  - 从 evidence-backed 输入模型构造独立期望值。
  - `N=m·g`。
  - `f_s,max=μs·N`。
  - `f_k=μk·N`。
  - 临界条件 `k·tc=f_s,max`。
  - 滑动阶段由牛顿第二定律 `a(t)=(k·t−f_k)/m`。
  - `v(t)` 为从 `tc+` 积分 `a(t)` 的结果。
  - `x(t)` 为再次积分 `v(t)` 的结果。
- `frictionClosureVerifier.ts`
  - 从 `statement.knownConditions` 与 `statement.constraints` 重建模型。
  - 把 solver 结果仅作为“观察事实”传入，不用于推导 expected。
  - 生成结构化 `FrictionVerificationReport`。
  - 写入 verification evidence、artifact dependencies 与 verification stage 状态。

显式禁止：

- 不导入 `../../friction/solver.js`；
- 不导入 `../../friction/frames.js`；
- 不调用 `generateResult()`、`stateAt()`、`slipRightState()`、`deriveFriction()`；
- 不新增依赖、OCR、LLM、外部 CAS 或持久化。

`MVP-B-11` 会扫描核验模块源码并断言上述调用不存在。

## 5. VerificationReport 检查项

标准案例通过 27 项检查：

| Check ID | 内容 |
| --- | --- |
| `FV-01` | 输入条件与固定假设具备完整、已确认 evidence |
| `FV-02` | solving artifact 存在且均为 current |
| `FV-03` | solving stage、输出版本、MVP-A 机制标记一致 |
| `FV-04` | solver evidence 与 critical evidence 存在 |
| `FV-05` | `N=mg` |
| `FV-06` | `f_s,max=μsN` |
| `FV-07` | `f_k=μkN` |
| `FV-08` | `k·tc=f_s,max` |
| `FV-09` | 临界拉力等于最大静摩擦力 |
| `FV-10` | 临界静止侧摩擦力为 `f_s,max` |
| `FV-11` | 临界静止侧加速度为 0 |
| `FV-12` | 滑动右极限摩擦力为 `f_k` |
| `FV-13` | 滑动右极限加速度由牛顿第二定律给出 |
| `FV-14` | 终点拉力等于 `k·t_end` |
| `FV-15` | 终点加速度 |
| `FV-16` | 终点速度（积分路径） |
| `FV-17` | 终点位置（二次积分路径） |
| `FV-18` | 摩擦力临界正向跳变 |
| `FV-19` | 加速度临界向右跳变 |
| `FV-20` | 单位一致性 |
| `FV-21` | SLIP_START 事件数量为 1 |
| `FV-22` | 静止阶段 `a=0`、`v=0`、`f=kt`、`f≤f_s,max` |
| `FV-23` | `t=tc` 当前帧为静止侧 |
| `FV-24` | 临界位置连续 |
| `FV-25` | 临界速度连续 |
| `FV-26` | 力方向与符号正确 |
| `FV-27` | 输入 case 通过 domain validation |

数值容差为 `1e-6`，使用绝对容差加极小相对项，避免 IEEE-754 末尾误差造成误判。

## 6. 标准案例结果

标准 WQ-FRICTION-001 结果与独立期望一致：

- `N = 9.8 N`
- `f_s,max = 3.92 N`
- `tc = 1.96 s`
- `f_k = 2.94 N`
- 临界静止侧：`f=3.92 N`、`a=0`
- 滑动右极限：`f=2.94 N`、`a=0.98 m/s²`
- `a(4) = 5.06 m/s²`
- `v(4) = 6.1608 m/s`
- `x(4) = 4.869072 m`
- `eventCount = 1`

核验通过后：

- `case.status = verified_pending_presentation`
- `verification.status = passed`
- verification stage = `completed`，输出版本 `friction-newton-integration-v1`
- presentation stage 保持 `not_started`
- 新增 `evidence-friction-verification`
- 新增 `artifact-verification` 与 `stage-verification` dependencies

## 7. 阻断机制

以下情况均阻断通过：

- 输入条件/假设不是 confirmed，或 evidence 缺失：`MISSING_EVIDENCE` / `UNSUPPORTED_CONDITION`，结果 `inconclusive`。
- solving artifact 缺失或 stale：`STALE_SOLVING_ARTIFACT`，结果 `inconclusive` 或 `failed`。
- solving stage 未完成、版本或机制标记不匹配：artifact binding check 失败。
- 数值超出容差：`NUMERIC_MISMATCH`，结果 `failed`。
- 单位、符号或方向错误：`UNIT_OR_SIGN_MISMATCH`，结果 `failed`。
- 未提供 solver 观察数据：observation-dependent checks 为 `inconclusive`。
- 不支持条件：不生成 passed report，不进入 verified 状态。

verification evidence 与 artifact dependencies 均指向输入条件 evidence 与 solver evidence；上游证据修订后，DEV-02 `invalidateDependents()` 会使 verification artifact/stage 变 stale，旧核验结果不可继续消费。

## 8. 测试

新增 `tests/frictionClosureVerifier.test.ts`，共 11 项：

1. `MVP-B-01` 标准案例通过独立核验，且输入求解输出未被修改；
2. `MVP-B-02` 标准期望值逐项匹配；
3. `MVP-B-03` 临界两侧、跳变和连续性检查；
4. `MVP-B-04` 参数变体通过；
5. `MVP-B-05` 数值 mutation 阻断；
6. `MVP-B-06` 单位与符号 mutation 阻断；
7. `MVP-B-07` 缺失 solver evidence 阻断；
8. `MVP-B-08` stale solving artifact 阻断；
9. `MVP-B-09` 不支持条件阻断；
10. `MVP-B-10` 缺少 solver 观察数据时 inconclusive；
11. `MVP-B-11` 核验模块不导入/调用生产 solver。

全量测试由 276 增至 287；既有断言未删除或放宽。

## 9. 质量门禁记录

所有命令均在 `/tmp/pv-p2-001`、实现 HEAD `7b36fb196034cb335828b247fd04fdf4867d4335` 上实际执行。该实现 HEAD 已 rebase 到远端预置任务卡提交 `541c297` 之上。

| 命令 | 退出码 | 实际输出摘要 |
| --- | ---: | --- |
| `npm ci` | 0 | `added 14 packages, and audited 15 packages in 3s`；`found 0 vulnerabilities` |
| `npm run validate:task-specs` | 0 | `Task specifications: 27 valid`；`Negative validation: 2 invalid samples rejected`；`Result: PASS` |
| `npm run validate:problem-solving-case` | 0 | `ProblemSolvingCase Schema: Draft 2020-12 compilation passed` |
| `npm run typecheck` | 0 | 无错误输出 |
| `npm test` | 0 | `# tests 287`；`# pass 287`；`# fail 0`；`# skipped 0`；`duration_ms 1544.440375` |
| `npm run build` | 0 | `copy-katex-assets: 已复制 3 个运行时文件与字体到 dist/vendor/katex` |
| `git diff --check` | 0 | 无输出 |
| Golden diff vs `49d0c66` | 0 | `tests/golden fixtures/friction` 无差异 |
| 禁改运行时 diff vs `49d0c66` | 0 | `src/model src/physics src/render src/friction` 无差异 |
| 依赖清单 diff vs `49d0c66` | 0 | `package.json package-lock.json` 无差异 |

`unknown format "date-time" ignored` 是 Ajv 8 的既有提示，schema 编译与验证仍通过。

## 10. 已知限制

- 只支持 MVP-A 已覆盖的 friction-threshold-static-kinetic 机制；斜面、多物体、非零截距/非线性拉力等仍不支持。
- observation-dependent 检查需要调用方传入 solver 输出作为观察数据；缺失时结果只能是 `inconclusive`。这不是把 solver 当 oracle，而是为了避免无观察数据时误报 passed。
- 未实现 MVP-C 的学生题解展示，因此标准通过后状态为 `verified_pending_presentation`，不是 `solved_verified`。
- 未实现 MVP-D 页面入口或用户测试。
- 数值容差固定为 `1e-6`，未引入按物理量级自动缩放的通用误差模型。
- 未接入持久化、账号、OCR、LLM 或外部 CAS。

## 11. Reviewer 交接

交付 PR 应保持 Draft / Open，不得合并。独立 Reviewer 应 checkout 实现 HEAD `7b36fb196034cb335828b247fd04fdf4867d4335`，重点复核：

1. `frictionVerificationMath.ts` 是否确实独立于生产 solver 执行路径；
2. expected 值是否只来自 evidence-backed 输入模型，而非 solver 输出；
3. 临界 static 当前值与 sliding right-limit 是否分离，位置/速度连续与摩擦力/加速度跳变是否都覆盖；
4. failed/inconclusive/stale/missing evidence 是否无法进入 verified 状态；
5. `verified_pending_presentation` 是否避免 MVP-B 越界生成或假标记 presentation；
6. 核验报告是否绑定到 solving artifact、输出版本与 evidence；
7. 测试是否覆盖数值、单位、符号、stale、缺失证据和 mutation；
8. 报告中的门禁记录是否与真实命令输出一致。

复现命令：

```bash
npm ci
npm run validate:task-specs
npm run validate:problem-solving-case
npm run typecheck
npm test
npm run build
git diff --check
git diff --exit-code 49d0c66...HEAD -- tests/golden fixtures/friction
git diff --exit-code 49d0c66...HEAD -- src/model src/physics src/render src/friction
git diff --exit-code 49d0c66...HEAD -- package.json package-lock.json
```

独立 Reviewer 通过前不得合并；本任务不授权宣称用户测试完成。
