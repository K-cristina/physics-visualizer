# Task Card: PSP-BOOT-01

## Task ID
`PSP-BOOT-01`

## Objective
在 `physics-visualizer` 仓库建立第一版可执行 Product OS：以索引方式复用现有项目上下文，提供统一 Task Schema、五层 Physics Playbooks、三个角色适配器与指标口径，并能生成一个符合 Schema 的 INC-02 任务实例与完整运行记录。

## Context
- 当前 HEAD / 分支：`038ec8fbf6a36e9e683330d8997698ba59931620` / `main`（基线日志 `runs/psp-boot-01/baseline.log`）
- 审计基线：`b41dff8d3990637380f1171033a26d1ae007cf9d`（`AGENTS.md` 顶部登记）
- 任务来源：根目录 `Product OS v1.0 — Bootstrap 实施任务.md`（用户提供，明确授权实施）
- 相关文档：`AGENTS.md`、`docs/project-context/DECISIONS.md`、`docs/project-context/TASK-TEMPLATE.md`、`docs/project-context/REVIEW-CHECKLIST.md`
- 已知冲突 / UNKNOWN：`DECISIONS.md` 的 T-1~T-5 与第三节 UNKNOWN 全部保持原状；本任务不裁决、不改写。
- 证据来源：
  - `reports/product-os/runs/psp-boot-01/baseline.log`（HEAD、分支、基线差异）
  - `src/problem/buildError.ts`、`src/problem/scenarios/incline.ts`（相对审计基线的两处已提交业务代码变更，来自 batch2 INC-02）
  - `reports/audit/batch2/`、`reports/audit/batch2-04/`（INC-02 设计与契约事实来源）
- Context 新鲜度判定：相对审计基线 `b41dff8`，`src/**` 有 2 处变更，batch1 生成的 `docs/project-context/*.md` 标记为**过时/待刷新**；本任务只把它们作为索引来源，不作为当前代码事实的直接断言。

## Scope
- 允许修改：
  - `AGENTS.md`（仅新增 Product OS 入口一节，不改写原有八条约束）
- 允许新增：
  - `product-os/README.md`
  - `product-os/context/index.md`
  - `product-os/context/context-manifest.json`
  - `product-os/context/routing-map.json`
  - `product-os/schema/task.schema.json`
  - `product-os/schema/validate-task.mjs`
  - `product-os/templates/task.template.json`
  - `product-os/templates/decision.template.md`
  - `product-os/playbooks/physics/01-problem-parsing.md` ~ `05-e2e-validation.md`
  - `product-os/adapters/coding-agent.md`
  - `product-os/adapters/reviewer.md`
  - `product-os/adapters/test-runner.md`
  - `product-os/metrics/metrics-spec.md`
  - `product-os/examples/inc02-task.json`
  - `reports/product-os/runs/psp-boot-01/**`（Task Card、基线日志、Schema 校验、路由示例、Scope Check、运行记录）
  - `reports/product-os/psp-boot-01-change-report.md`
- 允许执行的命令：
  - `git rev-parse`、`git status`、`git diff --check`、`git diff --name-status`
  - `node --check`、`node product-os/schema/validate-task.mjs ...`（仅使用 Node 内置模块）
  - 目录与文件只读查看命令（`ls`、`find`、`sha256sum`）

## Out of Scope
- 不修改 `src/**` 任何文件。
- 不修改 `tests/**`、`tests/golden/*`、`tests/benchmark/*`。
- 不修改 epsilon、物理公式、积分顺序或任何容差。
- 不修改历史审计证据（`reports/audit/**` 全部只读）。
- 不添加任何第三方依赖；校验脚本只用 Node 内置模块。
- 不自动执行 `git add` / `git commit` / `git merge` / `git push`。
- 不把 UNKNOWN / ASSUMPTION 写成已确认事实；不裁决 `DECISIONS.md` 中的 T-n。
- 不把纯文档任务表述为"业务测试通过"。

## Constraints
- 不得修改未列入 Scope 的文件。
- 不得为通过校验而放宽 Schema、降低校验规则或删除负例断言。
- Context 更新采用提案机制：本任务只新增提案模板，不静默修改已确认的产品决策。
- Independent Reviewer 不得复用 Coding Agent 自评作为 Review 结果。
- 所有"通过"结论必须对应实际执行命令、原始输出与退出码。

## Acceptance Criteria
1. `product-os/` 规定目录与文件齐备，`context/index.md` 通过索引指向现有文档而非复制项目事实。
2. `context-manifest.json` 对每条来源记录 `source_path`、关联代码基线、最后验证版本与新鲜度；历史文档标注为 `STALE_AFTER_BASELINE`。
3. `schema/task.schema.json` 为合法 JSON Schema（draft-07），`task.template.json` 为符合 Schema 的空模板；状态枚举包含全部 9 项。
4. `node product-os/schema/validate-task.mjs <valid>` 退出码 0；对缺字段/非法状态的负例退出码非 0；原始输出与退出码写入 `schema-validation.log`。
  - 验收命令：`node product-os/schema/validate-task.mjs product-os/examples/inc02-task.json && node product-os/schema/validate-task.mjs reports/product-os/runs/psp-boot-01/invalid-task.negative.json`，预期前者 exit 0、后者 exit 1。
  - 路由示例命令：`node product-os/schema/validate-task.mjs --route product-os/examples/inc02-task.json`，预期输出 `02-ir-to-scene.md` 且 exit 0。
  - `git diff --check` 退出码 0，原始输出写入 Scope Check 日志。
5. 五个 Playbooks 均具备"输入 / 输出 / 执行步骤 / 验证标准 / 停止条件"五段统一结构，并明确对应主链路节点。
6. 三个 adapters 均使用同一 Task Schema，Reviewer 明确不得复用 Coding Agent 自评。
  - `metrics-spec.md` 规定六项核心指标口径并提供真实任务记录模板；不虚构已运行数据。
  - 能生成 INC-02 任务实例（`product-os/examples/inc02-task.json`）并通过 Schema 校验。
  - `routing-map.json` 能把 INC-02 任务路由到 IR-to-Scene Playbook，并有实际命令输出证据。
  - 能保存一次完整任务运行记录（`reports/product-os/runs/psp-boot-01/`）。
  - `git diff --check` 退出码 0。
  - 纯文档与配置任务不声称执行过业务测试；如未执行 `npm test` 则在报告中明确写"未执行"。

## Verification
| 命令 | 预期结果 | 证据日志路径 | 实际退出码 |
|---|---|---|---|
| `git diff --check` | 无 whitespace 错误 | `runs/psp-boot-01/scope-check.log` | 0 |
| `node product-os/schema/validate-task.mjs product-os/templates/task.template.json` | `VALID:`，exit 0 | `runs/psp-boot-01/schema-validation.log` | 0 |
| `node product-os/schema/validate-task.mjs product-os/examples/inc02-task.json` | `VALID:`，exit 0 | `runs/psp-boot-01/schema-validation.log` | 0 |
| `node product-os/schema/validate-task.mjs runs/psp-boot-01/invalid-task.negative.json` | `INVALID ... (17 error(s))`，exit 1（预期负例） | `runs/psp-boot-01/schema-validation.log` | 1 |
| `node product-os/schema/validate-task.mjs --route product-os/examples/inc02-task.json` | `R-INC02` → `02-ir-to-scene.md`，exit 0 | `runs/psp-boot-01/route-example.log` | 0 |
| `node --check product-os/schema/validate-task.mjs` | 无输出，exit 0 | `runs/psp-boot-01/schema-validation.log` | 0 |
| `git status --short` | 已跟踪改动仅 `AGENTS.md`；其余为本任务新增及既有未跟踪项 | `runs/psp-boot-01/scope-check.log` | 0 |
| JSON × 6 / Playbook 五段 × 5 / AGENTS.md 入口 / 文件计数 | `JSON_OK`×6；`5`×5；`77:## Product OS 入口`；`5` playbooks / `3` adapters | `runs/psp-boot-01/verification-extra.log` | 0 |

> 已按 2026-12-10 20:59 +0800 的实际命令输出回填。本任务为纯文档/配置任务，`npm run typecheck` / `npm test` / `npm run build` **未执行**，不声称业务测试通过。

## Deliverables
- `product-os/` 全部规定文件（含 `examples/` 与 `schema/validate-task.mjs`）
- `reports/product-os/psp-boot-01-change-report.md`
- `product-os/examples/inc02-task.json`（Schema 样例/任务实例）与其校验日志
- `reports/product-os/runs/psp-boot-01/route-example.log`（Playbook 路由示例）
- `reports/product-os/runs/psp-boot-01/scope-check.log`（Scope Check）
- 本 Task Card 与基线日志

## Risks
| 风险 | 类型 | 证据 / 假设 | 处理 |
|---|---|---|---|
| batch1 `docs/project-context/*.md` 相对当前 `src/**` 已过时 | 【证实】 | `baseline.log` 显示相对 `b41dff8` 有 2 处 src 变更 | 仅作索引，不复制为当前事实；在 manifest 标注 `stale_since` |
| INC-02 具体契约细节可能被后续任务修改 | 【假设】 | `reports/audit/batch2-04/` 为冻结审计材料 | 样例实例标注 `baseline_commit`，不把设计结论写成已实现 |
| 校验脚本使用 Node 内置模块，跨 Node 版本行为差异 | 【UNKNOWN】 | 未指定目标 Node 版本 | 记录实际运行 Node 版本与输出，不外推 |
| 新增目录与既有 `.workbuddy/`、未跟踪审计材料并存 | 【证实】 | `baseline.log` 的 status 段 | 不纳入、不删除、不提交 |

## Rollback
逐文件删除本任务新增的 `product-os/**` 与 `reports/product-os/**`，并还原 `AGENTS.md` 中新增的 Product OS 入口节（`git checkout -- AGENTS.md` 仅限该节未与其他改动混合时）。证据日志应保留；回滚后无需重跑业务测试（本任务未改 `src/**` 或 `tests/**`）。

## Approval
- Coding Agent：WorkBuddy（本任务执行者，不作为批准人）
- Independent Reviewer：`PENDING`
- Review Result：`PENDING`
- Human Approval：`PENDING`
