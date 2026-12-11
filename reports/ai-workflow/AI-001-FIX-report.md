# AI-001-FIX — PR #5 修订报告

- 任务：AI-001-FIX（Documentation Correction）
- 日期：2026-12-11
- PR：https://github.com/K-cristina/physics-visualizer/pull/5 （保持 draft，未合并，未新建 PR）
- 分支：`chore/ai-engineering-context-v1`
- 本地验证提交 SHA：`009b1d9bf551e0d69fb6914bf9d698f72ada62ad`（供审计追踪）
- PR head SHA：以 GitHub PR #5 页面为准。由于报告和修复内容在同一个远程提交中，自引用 SHA 不在正文中重复；最终 head 由推送后的 PR 页面确认。

## 1. 执行前检查

在现有工作分支上实际执行了 `git fetch origin`、`git checkout chore/ai-engineering-context-v1`、`git status`、`git log -5 --oneline`。结果：

- 当前分支：`chore/ai-engineering-context-v1`
- 本地 HEAD：`b0a59cf85f1c4861f4215980690430aebf7fb4ac`
- 远端分支 HEAD：同上，与任务卡给出的当前 PR head 一致
- 工作区 `git status --porcelain`：空，无未提交用户修改
- PR #5：`OPEN`、`isDraft=true`、`base=main`、`head=chore/ai-engineering-context-v1`

未新建分支，未切换 main，未覆盖任何文件。

## 2. 五项修正结果

| 编号 | 问题 | 结果 |
|---|---|---|
| FIX-001 | `AI_CONTEXT.md` 把任务专属禁令写成全局规则 | 已改为 `AI Change Policy`，区分全局规则、Golden 保护、任务专属限制 |
| FIX-002 | `architecture-rules.md` 把 48/48 写成永久门槛 | 已改为“不固定测试数量”的验证门槛；历史 48/48 仅保留为实测事实 |
| FIX-003 | 文档与源码冲突时“先改文档” | 已新增 `Conflict Resolution Rules`，不自动改任一侧，要求报告证据并在批准范围内修改 |
| FIX-004 | 本地绝对路径与个人环境信息 | 已清除；工作目录统一为 `.`；Node/npm 版本保留 |
| FIX-005 | ADR-001 状态为 `Accepted` | 已改为 `Documented / Observed`，并声明不代表批准新架构变更或授权重构 |

## 3. 修改文件清单

本次任务的实际增量修改：

1. `AI_CONTEXT.md`（修改）
2. `docs/architecture/architecture-rules.md`（修改）
3. `docs/decisions/ADR-001-current-model-boundaries.md`（修改）
4. `reports/ai-workflow/baseline-audit.md`（修改）
5. `reports/ai-workflow/AI-001-FIX-report.md`（新增，本文件）

未修改：`src/**`、`tests/**`、`tests/golden/**`、`package.json`、`package-lock.json`、历史 `reports/*.md`、`specs/task.schema.json`。

## 4. 每项规则修改前后区别

### FIX-001

- 修改前：全局要求“不改 `src/`、不改现有测试、不改 `tests/golden/`”，并把“冲突以源码为准”写成禁令。
- 修改后：明确 `src/`、`tests/`、`tests/golden/` 在**已批准 Task Specification 明确包含时允许修改**；运行时改动必须带测试与验证；金基线默认保护、变更需人工审批；文档-only 任务限制只在任务自身范围内生效；冲突按架构规则处理。

### FIX-002

- 修改前：`npm test` 退出 0 且 **48/48**。
- 修改后：typecheck/build/test 均须退出 0；所有发现的测试必须通过；测试数量可随覆盖增长；不得为通过而移除或跳过既有测试；Golden 比较遵循当前任务批准策略。

### FIX-003

- 修改前：文档与代码冲突时先改文档，除非任务明确允许才改代码。
- 修改后：源码=当前运行时行为，已批准规格=预期行为，历史报告=过去状态；先识别文档漂移/实现缺陷/未批准需求变更，报告证据，意图不明时请求人工决定，只在批准范围内改源码或文档。

### FIX-004

- 修改前：`AI_CONTEXT.md` 与审计报告含本地绝对路径；审计报告含临时样例文件路径。
- 修改后：工作目录统一写作 `.`；临时样例改为“临时样例文件”；移除本地用户名与机器路径；保留 Node `v22.23.4`、npm `10.9.9`、仓库名、分支与 commit SHA。

### FIX-005

- 修改前：`Status: Accepted`，并写有“采用以下边界作为当前架构事实”。
- 修改后：`Status: Documented / Observed`；明确本文记录观察到的现有实现边界，不代表批准新架构变更或授权未来重构；章节改为 `Observed boundaries`。

## 5. 全局一致性检查

| 检查项 | 结果 |
|---|---|
| 当前能力与 Northstar 是否区分 | 是，`docs/product/current-mvp.md` 中 Northstar 为 TBD |
| 代码事实与产品决策是否区分 | 是；源码描述当前行为，产品决策未发明 |
| Task Schema 是否仍一致 | 是；后续提交把内嵌示例的 `48 tests pass` 改为中性表述，12 个必填字段与文档中的任务规范一致 |
| Golden Policy 是否一致 | 是：默认保护、人工审批、当前 task policy 优先 |
| 是否仍有全局禁止正常开发的规则 | 否；剩余“禁止修改 src/tests”语句位于明确标注的 AI-001 专属章节 |
| 是否把临时约束写成永久规范 | 否；`AI_CONTEXT.md` 已明确 AI-001 文档-only 限制不沿用于 DEV 任务 |
| AI_CONTEXT 是否仍可作为统一入口 | 是，阅读顺序、基线、入口、策略均保留 |

后续修订（已纳入同一 PR）：

- `specs/task.schema.json`：内嵌示例的 `expected_results` 已改为 `All discovered tests pass` 与 `Golden comparison follows the task's approved golden policy`，不再出现固定测试数量；schema 必填字段与结构未变。
- `docs/architecture/system-overview.md`：补充说明 `Approved specifications define intended behavior. Source code defines current implemented behavior. Neither automatically overrides the other when they conflict.`，与 `Conflict Resolution Rules` 一致。

## 6. Runtime 文件未修改证据

- `git diff --name-only main...HEAD -- src tests`：空
- `git diff --name-only -- src tests`：空
- 提交前 `git status --porcelain`：仅 4 个允许修改的文档文件
- 修复提交增量：`git diff --name-only HEAD~1 HEAD` 仅 4 个文档文件

未改 golden，未改物理计算，未新增功能或重构。

## 7. Git Diff 检查结果

- `git diff --check`：退出 0，无空白/冲突标记问题。
- `git diff --name-only`（提交前）：`AI_CONTEXT.md`、`docs/architecture/architecture-rules.md`、`docs/decisions/ADR-001-current-model-boundaries.md`、`reports/ai-workflow/baseline-audit.md`。
- PR 级 diff `main...HEAD`：仅文档与 schema；无 `src/`、`tests/`、`tests/golden/`。
- 后续一致性修订增量：`docs/architecture/system-overview.md`、`specs/task.schema.json`、`reports/ai-workflow/AI-001-FIX-report.md`。

## 8. 验证执行结果

环境：Node `v22.23.4`，npm `10.9.9`。

| 命令 | 退出码 | 实际结果 |
|---|---:|---|
| `npm ci` | 0 | `added 7 packages, and audited 8 packages in 2s`；`found 0 vulnerabilities` |
| `npm run typecheck` | 0 | 无诊断输出 |
| `npm run build` | 0 | 构建完成 |
| `npm test` | 0 | `tests 48`、`pass 48`、`fail 0`、`skipped 0`、`duration_ms 649.890208` |

测试数量与 AI-001 基线一致，但本报告不将其写成永久门槛。

## 9. 未解决问题

1. 产品 Northstar、目标用户、CI、审批人仍为 TBD。
2. 本地 Git 传输层出现 HTTP/2 与 CONNECT 502 错误，远程提交改由 GitHub API 写入同一分支；内容等价，最终 PR head 以 GitHub 页面为准。

## 10. 建议下一步

建议由人工审查本 PR 的五项策略修订及后续两项一致性修订。确认后，下一任务可聚焦于 Northstar 与 CI/审批流的产品决策；不应在未批准的情况下扩大到运行时重构。
