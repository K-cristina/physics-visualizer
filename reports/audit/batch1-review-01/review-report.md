# B1-REVIEW-01：Batch 1 收尾与工程治理补齐 — 审计报告

- 任务文档：`B1-REVIEW-01-Batch 1 收尾与工程治理补齐.md`
- 执行日期：2026-12-10
- 分支：`batch1/project-context-audit`
- 任务开始时 HEAD：`30a1daabf8426b4c2a4a31946a5d3b60a091284b`
- 代码审计基线：`b41dff8d3990637380f1171033a26d1ae007cf9d`
- 模式：Work mode；**未执行** commit / merge / push
- 证据目录：`reports/audit/batch1-review-01/logs/`

## 一、四项任务完成情况

| 任务 | 状态 | 交付与证据 |
|---|---|---|
| B1-R01 版本追溯 | 完成 | 新增 `baseline-manifest.json`；版本链原始证据 `logs/version-chain.log`；更新 `AGENTS.md` §二第 5–8 条，要求每次任务读取当前 HEAD、核对审计基线差异、识别 Context 过时、冲突先记录。 |
| B1-R02 架构自动检查 | 完成 | 新增 `tests/architectureBoundary.test.ts`，用 TypeScript AST 覆盖 ARCH-001~005 与 import / import type / export-from / 动态 import / require / import-require；含 REV-1~REV-3 反向与误报用例、DOC-1 已知运行期环的**登记性观察**。定向日志 `logs/architecture-boundary-targeted.log`：9/9 pass，exit 0。 |
| B1-R03 测试可信边界 | 完成 | `docs/project-context/TESTING.md` 新增 §十，明确 251/251 的历史范围、本轮 260/260、DOM/浏览器/Canvas、LLM 失败、HTTP 边界、Benchmark 广度与 PHYS-001 SHA 漂移边界；未删除原缺口。 |
| B1-R04 AI 执行规范 | 完成 | 新增 `docs/project-context/TASK-TEMPLATE.md` 与 `REVIEW-CHECKLIST.md`；更新 `AGENTS.md` §二第 9–12 条，要求 Task Card、Coding Agent 变更/测试/风险报告、独立 Reviewer 审核、不得自批。 |

ARCH-006 不是自动测试项：已写入 `REVIEW-CHECKLIST.md` §三，要求 Reviewer 人工核查 render 展示职责，不由模块依赖测试代替。

## 二、具体修改文件

### 已跟踪修改（2 个）

| 文件 | 变更 |
|---|---|
| `AGENTS.md` | §二新增 8 条行为约束（版本追溯 4 条；Task Card / 独立 Review 4 条）。 |
| `docs/project-context/TESTING.md` | 新增 §十「测试结果的可信边界」，并回填本轮 `260/260` 与架构测试日志路径。 |

### 新增文件

| 文件 | 用途 |
|---|---|
| `docs/project-context/TASK-TEMPLATE.md` | 标准 Task Card：Task ID、Objective、Context、Scope、Out of Scope、Constraints、Acceptance Criteria、Verification、Deliverables、Risks、Rollback、Approval。 |
| `docs/project-context/REVIEW-CHECKLIST.md` | 独立 Review 八项检查 + ARCH-006 人工核查 + 结论模板。 |
| `tests/architectureBoundary.test.ts` | ARCH-001~005 AST 静态测试与反向用例；9 条测试。 |
| `reports/audit/batch1-review-01/baseline-manifest.json` | 版本追溯清单。 |
| `reports/audit/batch1-review-01/review-report.md` | 本报告。 |
| `reports/audit/batch1-review-01/review-record.md` | 独立 Reviewer 初审/复审结论记录。 |
| `reports/audit/batch1-review-01/logs/version-chain.log` | 版本链命令输出。 |
| `reports/audit/batch1-review-01/logs/architecture-boundary-targeted.log` | 架构测试定向执行输出。 |
| `reports/audit/batch1-review-01/logs/git-diff-check.log` | `git diff --check` 输出。 |
| `reports/audit/batch1-review-01/logs/typecheck.log` | `npm run typecheck` 输出。 |
| `reports/audit/batch1-review-01/logs/npm-test.log` | `npm test` 全量输出。 |
| `reports/audit/batch1-review-01/logs/build.log` | `npm run build` 输出。 |
| `reports/audit/batch1-review-01/logs/scope-check.log` | 改动范围与冻结证据校验输出。 |

`.ignore/`、`.workbuddy/`、`B1-REVIEW-01-*.md` 任务文档在任务开始时即为未跟踪文件（`logs/version-chain.log`），本任务未修改或删除它们。

## 三、审计版本追溯链

| 角色 | Commit | 说明 |
|---|---|---|
| 代码审计基线 | `b41dff8d3990637380f1171033a26d1ae007cf9d` | `AGENTS.md` 与 Context 文档登记的证据基线。 |
| Context 文档提交 | `bca0cdafaeb493db7d458a6c0d35845ec65f9dad` | 十份项目上下文文档。 |
| 审计报告提交 | `30a1daabf8426b4c2a4a31946a5d3b60a091284b` | B1-01~B1-05 报告与日志；任务开始时 HEAD。 |

`git diff --stat b41dff8..30a1daa`：`25 files changed, 8651 insertions(+)`；`src/**`、`tests/golden/**`、`tests/benchmark/**` 变更文件数为 0。结论：基线与 HEAD 之间只新增文档和审计材料，业务代码与冻结证据未变化。`baseline-manifest.json` 已明确：历史文档不能自动代表当前代码，冲突以 `src/**` 为准并写入 `DECISIONS.md`。

## 四、架构规则测试结果

规则定义与实现位于 `tests/architectureBoundary.test.ts:47-73`：

| 规则 | 内容 | 结果 |
|---|---|---|
| ARCH-001 | `model` 不依赖 `problem/scene/render/server/legacy` | PASS |
| ARCH-002 | `scene` 不依赖其他业务模块 | PASS |
| ARCH-003 | `problem` 不依赖 `render/scene/legacy/server` | PASS |
| ARCH-004 | `legacy` 不依赖 `render/problem/server` | PASS |
| ARCH-005 | `server` 不依赖 `render/legacy/model/scene` | PASS |
| ARCH-006 | render 展示职责人工核查 | 已列入 `REVIEW-CHECKLIST.md` §三，未由自动测试替代 |

反向用例：REV-1 对每条规则构造违规依赖并确认被识别；REV-2 验证六类依赖语法（含 `import = require`）均被识别；REV-3 验证注释中的伪 import 不产生依赖边。定向测试结果：`tests 9 / pass 9 / fail 0`，`exit_code=0`，见 `logs/architecture-boundary-targeted.log`。

**DOC-1 定位（R-03 修正）**：该用例是**登记性测试**，不是循环依赖检测或防护测试。它通过 `t.diagnostic` 仅记录 `answerFormat ↔ answerFormatters` 运行期环的可观测值（历史输出 `aToB=true, bToA=true`），断言只校验观测值为布尔类型，环状态以诊断输出为准；其 PASS **不得**作为「架构无环 / 环已被防护」的证据，也不修改任何业务模块。这与 `REVIEW-CHECKLIST.md §二.4`、`DEPENDENCY-RULES.md §三` 的登记口径一致。

与现有 `tests/legacyBoundary.test.ts` 的分工：LEG-1/2/3 继续守护内核不 import physics/legacy、legacy 目录结构与双入口仿真；新文件用 AST 做更广的模块级边界检查，未改写或删除原测试。

## 五、全量测试结果

- 命令：`npm test`（`node --import tsx --test tests/*.test.ts`）
- 结果：`tests 260 / pass 260 / fail 0 / skipped 0`，`duration_ms 8256.2354`
- 退出码：`0`
- 原始日志（历史轮次）：`reports/audit/batch1-review-01/logs/npm-test.log`
- 复核日志（R-03 DOC-1 措辞调整后重跑，当前代码状态）：`reports/audit/batch1-review-01/logs/npm-test-review.log`（`tests 260 / pass 260 / fail 0`，`exit_code=0`）
- 口径：260 = B1-05 历史 251 条断言 + 本次新增 9 条架构边界测试；只代表该命令、该环境、该代码状态，不代表完整产品质量。

## 六、Build 与 Typecheck 结果

| 命令 | 结果 | 退出码 | 日志 |
|---|---|---:|---|
| `npm run typecheck` | `tsc -p tsconfig.json` 无诊断输出 | 0 | 历史 `logs/typecheck.log`；复核 `logs/typecheck-review.log` |
| `npm run build` | `tsc -p tsconfig.build.json` 无诊断输出 | 0 | 历史 `logs/build.log`；复核 `logs/build-review.log` |
| `git diff --check` | 无 whitespace 错误；仅有 LF→CRLF 规范化 warning（非错误） | 0 | 历史 `logs/git-diff-check.log`；复核 `logs/git-diff-check-review.log` |

## 七、业务代码未修改的 Git Diff 证据

`logs/scope-check.log` 记录：

```text
git diff --name-only -- src tests/golden tests/benchmark   -> 空输出，exit_code=0
git diff --name-only -- package.json package-lock.json    -> 空输出，exit_code=0
git diff --stat                                            -> AGENTS.md + docs/project-context/TESTING.md
sha256sum -c reports/audit/batch0-baseline/artifacts.sha256 -> 4 项 OK，exit_code=0
```

冻结证据校验：`tests/golden/PHYS-001-baseline.json`、`PHYS-002-baseline.json`、`PhysicsSceneParser-Benchmark-V1.0.jsonl`、其 schema 均 `OK`。未新增第三方依赖；未改物理公式、模型参数、Parser、Builder、Renderer、API 业务实现；未改 epsilon 或 Golden 比较规则。

## 八、未解决的问题

1. PHYS-001 Canonical SHA 仍不匹配（`4df2d202…` vs `ceeea14e…`），数值容差比较通过不等于漂移已解决。
2. `answerFormat ↔ answerFormatters` 运行期环仍存在（DOC-1 `aToB=true, bToA=true`），本任务只登记。
3. 页面 DOM 行为、真实浏览器与 Canvas 像素、LLM 网络失败路径、HTTP 边界情况仍未充分验证，见 `TESTING.md §十`。
4. Benchmark 未对所有题目做数值端到端验证。
5. `dist/` 与两个 HTML 构建后运行一致性未在本任务验证（build 成功只证明编译通过）。
6. `DECISIONS.md` 的 `T-1`~`T-5` 与 UNKNOWN 条目保留，本任务未裁决。
7. 本任务新增两份 `docs/project-context/*.md`，未改写 `DECISIONS.md` 的“十份文档”历史索引：该索引专指 B1-06 产物，是否扩表留待人工决定。
8. 人工批准与独立 Reviewer 的 PASS 是两件事；本报告不代替人工批准。

## 九、下一阶段建议

- 先由人工按 `REVIEW-CHECKLIST.md` 独立复核，并决定是否批准；未批准前不提交/推送本次改动。
- 若决定纳入版本控制，提交前需确认 `.gitignore` 对 `*.log` 的规则，证据日志需按既有约定强制加入；本任务不执行 `git add`。
- 后续补测优先级：页面装配层 DOM、真实浏览器/Canvas、LLM 与 HTTP 失败路径、仿真器边界。
- 对 `T-3`（legacy 声明覆盖范围）、`T-4`（同一 Config 两次仿真）与 `T-5`（incline 硬编码）保持 `TO BE DECIDED`，需人工取舍后再改动业务代码。

## 十、独立 Review 记录

初审 Independent Reviewer（非 Coding Agent）发现唯一阻塞项：本报告尚未生成，因此初判 `FAIL`。本报告已生成并补齐交付清单；复审结论为 `PASS`，`Blocking issues: 无`，ARCH-006 四项人工核查无新越界。详见 `review-record.md`。人工批准仍为 `PENDING`，本任务不提交、不推送。

## 十一、B1-REVIEW-01-R 最终确认复核（Coding Agent 准备，非自评）

> 本节由 Coding Agent 按 `B1-REVIEW-01-R-独立 Review 最终确认.md` 执行 R-01~R-07 的准备性工作。**不包含**独立 Reviewer 结论、不代签；最终结论仍需 Independent Reviewer 填写 `review-record.md`。

- 任务文档：`B1-REVIEW-01-R-独立 Review 最终确认.md`；输入说明：`Independent Review Request-B1-REVIEW-01-R.md`
- Review Target Commit SHA：`22e74043eb3432111ae860d6836441850b066295`（冻结于任务起点；`origin/main=b41dff8` 本地跟踪引用原为 `e9e24eb`，经 SSH 显式 refspec 刷新，未改 remote 配置）
- 分支 HEAD 复核：任务终点再次校验（见下方复核日志）；若在审查中变化须重新审查。
- R-02 范围：`git diff --name-status/stat/完整 diff/--check origin/main...HEAD` 均执行；`src/**`、`tests/golden`、`tests/benchmark`、`package*.json` 变更为空，文件改动均为文档/B1 审计材料/一个测试文件。
- R-03 DOC-1：在 `tests/architectureBoundary.test.ts` 将其重命名为「登记性观察」并在注释与 `t.diagnostic` 明示「非循环依赖检测或防护测试；PASS 不代表无环/已防护」，同时同步本报告第四节与 `TESTING.md §十`。观察逻辑未变（`aToB/bToA` 仍以布尔记录，历史诊断 `aToB=true, bToA=true`）。
- R-06 路径：三份目标文件中 `logs/...` 引用已统一为可解析的完整/相对路径；`TESTING.md` 中 `logs/B1-05-*` 简写补全为 `reports/audit/batch1/logs/...`；历史文件未重命名。

### 本轮新证据日志（R-01~R-05，均不覆盖历史）

| 日志 | 用途 | 退出码 |
|---|---|---:|
| `logs/r01-baseline-freeze.log` | fetch（HTTPS 失败+SSH 替代）、HEAD/origin/main/领先数、Review Target | fetch HTTPS=128；SSH=0；其余=0 |
| `logs/r02-git-diff-review.log` | name-status/stat/完整 diff/--check 与范围守卫 | 0 |
| `logs/architecture-boundary-targeted-review.log` | R-03 后架构测试重跑，9/9，DOC-1 登记性诊断 | 0 |
| `logs/npm-test-review.log` | R-03 后全量测试重跑，260/260 | 0 |
| `logs/typecheck-review.log` | typecheck 复核 | 0 |
| `logs/build-review.log` | build 复核 | 0 |
| `logs/git-diff-check-review.log` | diff --check 复核 | 0 |

### R-07 独立 Review 输入包

- Task Card 与原始约束：`docs/project-context/TASK-TEMPLATE.md`、`.ignore/batch1/B1-REVIEW-01-Batch 1 收尾与工程治理补齐.md`（历史只读）、本任务文档。
- Review Target SHA：`22e74043eb3432111ae860d6836441850b066295`；完整 diff：`logs/r02-git-diff-review.log`。
- 验证日志：本轮 `*-review.log` 与历史日志（见上表与第五/六节）。
- 检查清单：`docs/project-context/REVIEW-CHECKLIST.md`（含 ARCH-006 人工核查四项）。
- ARCH-006 待读源码：`src/render/problemPage.ts:82,407,478,594`、`src/problem/builder.ts:19`、`src/model/simulator.ts:160,281`、`src/render/problemPage.ts:414,503-508`、`src/problem/solve.ts:192`、`src/render/geometryAdapters.ts:7-12`、`src/problem/scenarios/registry.ts:122-132`、`src/problem/scenarios/inclineEvents.ts:8`。
- DOC-1 实际代码：`tests/architectureBoundary.test.ts` 末个测试（登记性观察）。
- 独立性声明、Review Result、Human Approval 由 Independent Reviewer 直接填写 `review-record.md`；Coding Agent 不代签。
