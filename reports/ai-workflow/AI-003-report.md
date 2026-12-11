# AI-003 — Unified Workflow Specification & Six Formal Workflows 报告

- Task ID：AI-003
- Primary Workflow：DES-001（执行阶段遵循 EXE-001 授权与验证约束）
- 日期：2026-12-11
- Repository：`K-cristina/physics-visualizer`
- Base：`main`
- Working branch：`spec/ai-workflow-v1`
- Baseline commit：`95b0a1086e636e5ad0604fe29bfe1993ef10ea66`（AI-002 合并提交）
- PR：https://github.com/K-cristina/physics-visualizer/pull/7
- PR 状态审计快照：`OPEN`、`isDraft=true`，未合并
- 人工批准：用户于 2026-12-11 批准六种 Workflow v1.0.0；批准仅覆盖当前版本
- CI 审计快照 Run：https://github.com/K-cristina/physics-visualizer/actions/runs/48707836374
- CI 审计快照 Head SHA：`fc03b2e0bbc3a39a7bd8b887e54e2a28179345ff`
- CI 审计快照结论：`success`

> Run/Head 是本报告写入时的真实审计快照；远端提交后若触发新的 PR Run，最终 PR checks 以 GitHub 页面为准。

## 1. 统一 Workflow Specification 结构

新增 `docs/ai-work-system/workflow-specification-standard.md`，规定 Workflow 是**流程控制规范**，不是 Prompt 集合；Task 是 Workflow 的一次具体执行实例；Playbook 是执行方法细节；Agent 是执行主体；Tool 是可调用能力；Artifact 是最终成果。

明确边界：

- 一个 Workflow 可跨项目复用。
- 每个 Task 必须声明一个明确的主要 Workflow；主要 Workflow 决定默认执行规则。
- 一个 Task 可经历多个 Workflow；其他 Workflow 作为补充阶段记录，不得改变主要归属，除非人类批准。
- Workflow 之间允许循环和返回，不强制单向执行。
- 所有批准权归人类所有；Agent 不能自行批准重大决策。

统一规格字段按十组组织，并全部进入 `specs/workflow.schema.json` 的必填项：

| 组 | 字段 |
|---|---|
| A Identity | `workflow_id`、`name`、`version`、`status`、`category` |
| B Purpose | `purpose`、`expected_outcome`、`responsibilities`、`boundaries` |
| C Activation | `trigger_conditions`、`when_to_use`、`when_not_to_use`、`prerequisites` |
| D Inputs | `required_inputs`、`optional_inputs`、`input_sources`、`input_validation` |
| E Interaction Policy | `user_interaction`、`question_strategy`、`evidence_policy`、`assumption_policy`、`human_approval_policy` |
| F Steps | 每个步骤含 `step_id`、`name`、`objective`、`actions`、`expected_outputs`、`completion_criteria` |
| G Decision Gates | 每个 Gate 含 `gate_id`、`condition`、`pass_condition`、`fail_action`、`requires_human_approval` |
| H Outputs | `artifact_type`、`output_format`、`required_fields`、`output_validation` |
| I Quality Gates | `quality_criteria`、`verification_method`、`failure_conditions` |
| J Handoff and Failure Handling | `next_workflow_ids`、`handoff_payload`、`reentry_conditions`、`blocking_conditions`、`escalation_policy`、`stop_conditions` |

## 2. 六种工作模式的定义

仓库中未发现与此不同的、已批准的既有 Workflow 命名或定义，因此 v1 直接采用任务书给定的六种候选。六份 v1.0.0 规格已由用户于 2026-12-11 人工批准为 `approved`。

| ID | Name | 关键输入 | 主要输出 | 特别约束 |
|---|---|---|---|---|
| `CON-001` | Idea Clarification | 原始想法、项目上下文、已知约束 | Problem Statement、Facts、Observations、Hypotheses、Goals、Constraints、Open Questions、Decision Log、Recommended Next Workflow | 问题未澄清时不得直接进入完整产品设计 |
| `RES-001` | Research & Evidence | 研究问题、背景与约束、研究范围 | Research Questions、Research Scope、Source Register、Evidence Table、Findings、Conflicting Evidence、Confidence Assessment、Knowledge Gaps、Recommended Next Workflow | 不以搜索结果数量证明研究质量，不虚构来源 |
| `ANA-001` | Analysis & Decision | 决策问题、可行选项、证据/事实、约束与假设 | Decision Question、Available Options、Evaluation Criteria、Trade-off Analysis、Risk Analysis、Recommendation、Rejected Alternatives、Decision Record、Review Trigger | AI 建议不得写成已批准决策 |
| `DES-001` | Solution Design | 已批准问题与决策、需求与约束、验收口径 | Design Objective、Requirements、Scope In / Out、User or System Flows、Architecture / Component Design、Data / Interface Contracts、Risks、Acceptance Criteria、Implementation Plan、Open Decisions | 未批准的产品/架构决策不得当作事实 |
| `EXE-001` | Execution & Delivery | Task Specification、项目状态、授权范围、验证命令 | Execution Plan、Changed Files、Implementation Summary、Verification Results、Known Issues、Risk Register、Commit / PR、Final Report | 规格冲突或需要扩大范围时必须停止并报告 |
| `REV-001` | Review & Learning | Task Specification、交付物、变更清单、验证证据 | Review Scope、Requirement Traceability、Changed File Audit、Verification Evidence、Defects、Risk Assessment、Review Verdict、Lessons Learned、Follow-up Tasks | 执行 Agent 不得为自身工作提供最终批准 |

每种规格均包含：触发条件、使用/不使用场景、前置条件、必需/可选输入、输入来源与校验、交互与提问策略、证据/假设/审批策略、结构化步骤、Decision Gates、输出校验、质量条件、失败条件、返回条件、阻塞条件、升级策略与停止条件。

## 3. 六种 Workflow 之间的交接关系

`specs/workflows/index.json` 定义目录、推荐默认流程和允许返回路径。

推荐默认流程：

```text
CON-001 -> RES-001 -> ANA-001 -> DES-001 -> EXE-001 -> REV-001
```

交接关系：

| From | next_workflow_ids |
|---|---|
| `CON-001` | `RES-001`、`ANA-001` |
| `RES-001` | `CON-001`、`ANA-001` |
| `ANA-001` | `CON-001`、`RES-001`、`DES-001` |
| `DES-001` | `CON-001`、`ANA-001`、`EXE-001` |
| `EXE-001` | `DES-001`、`REV-001` |
| `REV-001` | `CON-001`、`ANA-001`、`DES-001`、`EXE-001` |

这些是默认建议，不代表所有项目必须按该顺序执行。统一 Handoff Payload 固定为 10 个字段：

```text
project_context
current_objective
confirmed_facts
assumptions
decisions
constraints
artifacts
open_questions
approval_status
recommended_next_workflow
```

校验器确保交接不得丢失已确认事实、约束和决策，且 `next_workflow_ids` 不得指向不存在的 Workflow。

## 4. Workflow Schema 设计

新增 `specs/workflow.schema.json`：

- JSON Schema Draft 2020-12。
- `$id` 指向仓库内固定路径。
- `additionalProperties: false`，防止未定义字段进入正式规格。
- `workflow_id` 正则为 `^[A-Z]{3}-\d{3}$`。
- `version` 正则为语义化版本 `^\d+\.\d+\.\d+$`。
- `status` 枚举为 `draft` / `approved` / `deprecated`。
- `category` 枚举为 `clarification` / `research` / `analysis` / `design` / `execution` / `review`。
- Steps 与 Decision Gates 使用结构化对象，不允许用自由文本替代。
- `handoff_payload` 固定 10 项，顺序与统一 Handoff 合同一致。
- `next_workflow_ids` 使用 Workflow ID 格式并可校验跨文件引用。

所有六份规格均使用同一个 Schema，且当前状态均为 `approved`（用户于 2026-12-11 人工批准）。

## 5. 校验器的正向与负向结果

新增 `scripts/validate-workflow-specs.mjs` 与 `npm run validate:workflow-specs`，复用 AI-002 已安装的 Ajv 8.20.0 / Ajv2020，不改动 `package-lock.json`。

校验覆盖：

1. Schema 可成功编译。
2. `specs/workflows/index.json` 必填字段、状态、默认流程、Handoff 合同与目录格式有效。
3. 必须恰好存在六份正式 Workflow Specification。
4. 六个 ID 不重复。
5. 每份 JSON 均通过同一个 Schema。
6. 文件名前缀与 `workflow_id` 一致。
7. 每份规格状态合法且与 index 一致；当前批准状态为 `approved`。
8. 每个 `next_workflow_ids` 指向真实存在的 Workflow。
9. index 与文件的 ID、name、status、category、next workflow、file 映射一致。
10. 负向样例必须被拒绝。

实际输出：

```text
Workflow Schema: valid
Workflow index: valid
Workflow IDs: unique (6)
  - ANA-001: valid (ana-001-analysis-decision.json)
  - CON-001: valid (con-001-idea-clarification.json)
  - DES-001: valid (des-001-solution-design.json)
  - EXE-001: valid (exe-001-execution-delivery.json)
  - RES-001: valid (res-001-research-evidence.json)
  - REV-001: valid (rev-001-review-learning.json)
Workflow specifications: 6 valid
Workflow status: approved (6)
Handoff references: valid (all next_workflow_ids resolve)
Index consistency: valid
Negative validation: 3 invalid samples rejected
Result: PASS
```

负向样例：

- 删除必填字段 `status`：被 Schema 拒绝。
- `status` 改为非法枚举值 `reviewed`：被 Schema 拒绝。
- `next_workflow_ids` 改为不存在的 `ZZZ-999`：被跨文件引用校验拒绝。

## 6. CI 实际运行记录

在既有 `.github/workflows/ci.yml` 的 `quality-gate` Job 中新增一步，未新建第二条 CI Workflow：

```yaml
- name: Validate Workflow Specifications
  run: npm run validate:workflow-specs
```

审计快照：

| 项 | 值 |
|---|---|
| Workflow | CI quality gate |
| Workflow file | `.github/workflows/ci.yml` |
| Run ID | `48707836374` |
| Run URL | https://github.com/K-cristina/physics-visualizer/actions/runs/48707836374 |
| Event | `pull_request` |
| Head SHA | `fc03b2e0bbc3a39a7bd8b887e54e2a28179345ff` |
| Status | `completed` |
| Conclusion | `success` |
| Job | `quality-gate` |
| Steps | checkout、setup-node、npm ci、typecheck、build、test、validate:task-specs、validate:workflow-specs 全部通过 |

本地验证结果：

| 命令 | 退出码 | 结果摘要 |
|---|---:|---|
| `npm ci` | 0 | `added 12 packages`，`found 0 vulnerabilities` |
| `npm run typecheck` | 0 | 无诊断输出 |
| `npm run build` | 0 | 构建完成 |
| `npm test` | 0 | `tests 48`、`pass 48`、`fail 0`、`skipped 0` |
| `npm run validate:task-specs` | 0 | `Task specifications: 2 valid`，`Result: PASS` |
| `npm run validate:workflow-specs` | 0 | `6 valid`，`Negative validation: 3 invalid samples rejected`，`Result: PASS` |
| `git diff --check` | 0 | 无空白/冲突标记问题 |
| `git diff --name-only main...HEAD -- src tests tests/golden` | 0 | 空输出，未修改运行时、测试或 Golden |

Golden SHA-256 与批准的 macOS 基线一致：

```text
ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3
```

## 7. 所有变更文件

新增：

- `docs/ai-work-system/workflow-specification-standard.md`
- `specs/workflow.schema.json`
- `specs/workflows/index.json`
- `specs/workflows/con-001-idea-clarification.json`
- `specs/workflows/res-001-research-evidence.json`
- `specs/workflows/ana-001-analysis-decision.json`
- `specs/workflows/des-001-solution-design.json`
- `specs/workflows/exe-001-execution-delivery.json`
- `specs/workflows/rev-001-review-learning.json`
- `scripts/validate-workflow-specs.mjs`
- `specs/tasks/AI-003-workflow-specification.json`
- `reports/ai-workflow/AI-003-report.md`

修改：

- `AI_CONTEXT.md`：新增 AI Work System 入口、概念边界、六种 ID、状态/审批与交接规则；更新 CI 入口与复现命令。
- `package.json`：新增 `validate:workflow-specs` 脚本，保留所有既有脚本。
- `.github/workflows/ci.yml`：在既有 `quality-gate` Job 中新增 Workflow 规格校验步骤。

未修改：

- `package-lock.json`
- `src/**`
- `tests/**`
- `tests/golden/**`
- AI-002 既有验证逻辑
- PR #5 / PR #6

## 8. 当前 Workflow 状态

| 项 | 状态 |
|---|---|
| `CON-001` | `approved` |
| `RES-001` | `approved` |
| `ANA-001` | `approved` |
| `DES-001` | `approved` |
| `EXE-001` | `approved` |
| `REV-001` | `approved` |
| `specs/workflows/index.json` | `approved` |
| Task `AI-003` | `done`（primary workflow：`DES-001`） |
| PR #7 | `OPEN` / `isDraft=true` / 未合并 |

## 9. 人工批准记录与尚未批准事项

### 已批准

- 批准人：用户（会话人工批准）。
- 批准日期：2026-12-11。
- 批准范围：六种 Workflow v1.0.0 的职责划分、步骤、Decision Gates、完成条件、失败/暂停机制、交接关系、Handoff Payload 与 `index.json` 目录状态。
- 批准结果：六份 Workflow 与 index 状态从 `draft` 变更为 `approved`；Task `AI-003` 的人工批准结论为 `approved`，现有 task schema 的 `approval.status` 枚举不含 `approved`，因此按 schema 记为 `done`，并在 notes 中记录批准结论。
- 批准边界：仅覆盖当前 v1.0.0 内容，不自动批准未来版本、Playbook、Agent、自动路由或 PR 合并。

### 尚未批准 / 不在本次批准范围

1. 未来对职责边界、步骤、Gate、审批策略或交接结构的语义变更。
2. 详细 Playbook、Agent 实现、自动路由与调度引擎。
3. PR #7 从 Draft 转为 Ready for Review 或合并到 `main`。
4. AI-002 遗留的 `macos-latest` runner 偏差和 `enforce_admins=false` 是否接受。
5. Handoff Payload 未来扩展或其他项目级适配。

## 10. 未解决风险

1. **批准版本范围风险**：六份规格已批准，但批准只覆盖 v1.0.0；后续语义变更不得自动继承 `approved` 状态。
2. **规范漂移风险**：标准文档、Schema、index 与六份 JSON 是分层维护的。若未来只修改其中一层，自动校验能发现结构/引用问题，但不能替代人工语义审查。
3. **主要 Workflow 归属风险**：Task 的主要 Workflow 与补充 Workflow 必须在规格中明确区分；若后续 Task 未声明主要 Workflow，可能导致执行规则不明确。
4. **Handoff 固定字段风险**：10 个字段是 v1 合同，可能不足以覆盖所有项目；扩展前需要人工批准并同步修改 Schema、index、六份规格与校验器。
5. **平台与门禁遗留风险**：AI-002 的 `macos-latest` 平台敏感性和 `enforce_admins=false` 管理员绕过问题仍未关闭；本 PR 未改变这些配置。
6. **自动化边界风险**：校验器验证结构、数量、ID、引用和负向样例，但不验证 Workflow 语义是否适合真实团队；已批准内容仍应按版本治理维护。

## 11. 下一阶段建议

后续维护 PR #7 或其后续任务时，建议按以下顺序检查：

1. 先读 `docs/ai-work-system/workflow-specification-standard.md`，确认概念边界、统一结构和当前批准版本范围。
2. 再读 `specs/workflows/index.json`，确认六种模式的职责与返回路径。
3. 逐份抽查 Workflow JSON，重点看 `when_not_to_use`、`decision_gates`、`human_approval_policy`、`blocking_conditions` 与 `stop_conditions`。
4. 核对六种 Workflow 的关键输入和主要输出是否满足实际交接需要。
5. 运行 `npm run validate:workflow-specs`，确认 Schema、索引一致性、状态一致性和负向校验。
6. 若需修改已批准规格的语义，应创建新版本并重新取得人工批准；不得直接沿用 `approved` 状态。
7. 后续如需 Playbook 或 Agent 路由，应另开任务；不得把本任务的规范层直接当作执行引擎。

批准提交完成后停止，PR #7 保持 Draft；不得直接开始 AI-004。
