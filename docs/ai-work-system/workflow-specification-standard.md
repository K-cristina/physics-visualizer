# Workflow Specification Standard（AI Work System v1）

> 本文定义规范层，不集成具体 Agent、不实现自动路由、不编写 Playbook。
> 当前六种 Workflow v1.0.0 已由用户于 2026-12-11 人工批准，状态为 `approved`。该批准只覆盖当前版本；职责边界、Gate、审批策略或交接结构的后续变更仍需单独批准。

## 1. 目的

建立一套 AI 可读、项目可复用、可自动校验的工作模式定义，使 AI 系统能够：

1. 判断当前任务属于哪种 Workflow。
2. 按统一结构读取执行流程。
3. 明确每一步的输入、动作、输出和完成条件。
4. 明确何时继续、何时暂停、何时请求人工决策。
5. 明确交付物、交接内容与完成判定。
6. 在 Workflow 之间安全切换而不丢失事实、约束和决策。

## 2. 核心概念边界

| 概念 | 定义 |
|---|---|
| Workflow Specification | 定义**一类工作应该如何执行**的流程控制规范；回答“进入这种模式后按什么步骤走” |
| Task Specification | 定义**一次具体工作要完成什么**；回答“这次任务的目标、范围、验收和验证是什么” |
| Playbook | 定义具体操作方法、技巧、模板和步骤细节；属于执行参考，不是流程控制规范 |
| Agent | 执行 Workflow 的智能执行主体；可以读取规范、调用工具、产出 Artifact，但不能自我批准重大决策 |
| Tool | Agent 可调用的具体能力；例如文件读取、搜索、测试执行、API 调用 |
| Artifact | Workflow 最终产生的成果；例如 Problem Statement、Research Report、Decision Record、Design Spec、PR、Review Verdict |

重要边界：

- **Workflow 是流程控制规范，不是 Prompt 集合。**
- **Task 是 Workflow 的一次具体执行实例。**
- 一个 Workflow 可以被不同项目重复使用。
- 一个 Task 可以根据需要经历多个 Workflow。
- Workflow 之间允许循环和返回，不强制单向执行。
- 所有批准权归人类所有；Agent 不能自行批准自己的重大决策。

## 3. 统一 Workflow 文件结构

每份 Workflow Specification 必须是 JSON，并通过 `specs/workflow.schema.json` 校验。Schema 使用 `additionalProperties: false`，未定义字段不得进入正式规格。

### A. Identity

- `workflow_id`：格式 `XXX-001`
- `name`
- `version`：语义化版本 `x.y.z`
- `status`：`draft` / `approved` / `deprecated`
- `category`：`clarification` / `research` / `analysis` / `design` / `execution` / `review`

### B. Purpose

- `purpose`
- `expected_outcome`
- `responsibilities`
- `boundaries`

### C. Activation

- `trigger_conditions`
- `when_to_use`
- `when_not_to_use`
- `prerequisites`

### D. Inputs

- `required_inputs`
- `optional_inputs`
- `input_sources`
- `input_validation`

### E. Interaction Policy

- `user_interaction`
- `question_strategy`
- `evidence_policy`
- `assumption_policy`
- `human_approval_policy`

### F. Steps

每个步骤必须是结构化对象，包含：

- `step_id`
- `name`
- `objective`
- `actions`
- `expected_outputs`
- `completion_criteria`

### G. Decision Gates

每个 Gate 必须是结构化对象，包含：

- `gate_id`
- `condition`
- `pass_condition`
- `fail_action`
- `requires_human_approval`

### H. Outputs

- `artifact_type`
- `output_format`
- `required_fields`
- `output_validation`

### I. Quality Gates

- `quality_criteria`
- `verification_method`
- `failure_conditions`

### J. Handoff and Failure Handling

- `next_workflow_ids`
- `handoff_payload`
- `reentry_conditions`
- `blocking_conditions`
- `escalation_policy`
- `stop_conditions`

不允许任何 Workflow 缺少上述必填部分。

## 4. 六种 v1 Workflow

| workflow_id | name | 主要职责 |
|---|---|---|
| `CON-001` | Idea Clarification | 将模糊想法澄清为可研究的问题定义 |
| `RES-001` | Research & Evidence | 围绕明确问题收集可追溯证据 |
| `ANA-001` | Analysis & Decision | 比较选项、暴露风险并形成建议 |
| `DES-001` | Solution Design | 将已批准问题和决策转为可执行设计 |
| `EXE-001` | Execution & Delivery | 在批准范围内实施并交付 |
| `REV-001` | Review & Learning | 独立审查并沉淀经验 |

当前仓库中没有发现与此不同的、已批准的既有 Workflow 命名或定义；因此 v1 直接采用上述分类。若未来出现冲突，不得静默覆盖，必须在报告中说明差异并请求人工决策。

## 5. 默认关系与返回路径

推荐默认流程：

```text
CON-001 -> RES-001 -> ANA-001 -> DES-001 -> EXE-001 -> REV-001
```

允许的返回路径：

- `CON-001` → `ANA-001`
- `RES-001` → `CON-001` / `ANA-001`
- `ANA-001` → `CON-001` / `RES-001` / `DES-001`
- `DES-001` → `CON-001` / `ANA-001` / `EXE-001`
- `EXE-001` → `DES-001` / `REV-001`
- `REV-001` → `CON-001` / `ANA-001` / `DES-001` / `EXE-001`

这些只是默认建议，不代表所有项目必须按顺序执行。实际交接必须写入 Handoff Payload。

## 6. 统一 Handoff Payload

Workflow 交接时必须携带以下字段，不得丢失已确认事实、约束和决策：

- `project_context`
- `current_objective`
- `confirmed_facts`
- `assumptions`
- `decisions`
- `constraints`
- `artifacts`
- `open_questions`
- `approval_status`
- `recommended_next_workflow`

## 7. 状态与审批规则

| 状态 | 含义 |
|---|---|
| `draft` | 已建立但尚未获得人工批准；不得作为强制流程依据 |
| `approved` | 人工审核通过，可作为正式流程依据 |
| `deprecated` | 已被替代；不应新开任务使用 |

规则：

- 新建 Workflow 一律为 `draft`。
- 只有人类可以批准 `draft -> approved`。
- 当前六种 v1.0.0 Workflow 已获人工批准，可作为正式流程依据；批准记录见 `reports/ai-workflow/AI-003-report.md`。
- Agent 不得把自己的建议写成已批准决策。
- 变更 Workflow 职责边界、Gate、审批策略或交接结构需要单独批准。
- 已批准规格的小版本修改（措辞、示例、非语义澄清）可以采用 minor/patch 版本，但仍须记录变更原因；语义变更必须重新审批。
- `approved` 状态不得自动扩展到同一 Workflow 的未来版本。

## 8. Task 与 Workflow 的关系

- Task Specification 描述一次具体任务的目标、范围、约束、验收和验证。
- Workflow Specification 描述该类任务应按什么流程推进。
- 每个 Task 必须属于一个明确的主要 Workflow（primary workflow）；主要 Workflow 决定默认执行规则。
- 一个 Task 可以先后经历多个 Workflow；其他 Workflow 作为补充阶段记录，不得改变主要归属，除非人类批准。
- 当 Task 进入某个 Workflow 时，必须携带 Handoff Payload。
- 当 Workflow 发现缺少必要输入时，应暂停并回到提供该输入的 Workflow，而不是猜测。

## 9. 完成判定

一个 Workflow 只有在以下条件全部满足时才算完成：

1. 所有 Steps 的 `completion_criteria` 已满足。
2. 所有 Decision Gates 已有明确结果。
3. `required_fields` 中定义的 Artifact 已生成。
4. `quality_criteria` 已通过 `verification_method` 验证。
5. `approval_status` 已如实记录；需要人工批准的事项不得自动通过。
6. Handoff Payload 已填充完整。
7. 若存在 `next_workflow_ids`，必须明确推荐下一个 Workflow 或说明终止原因。

## 10. 入口索引

- 标准全文：本文。
- 机器可读目录：`specs/workflows/index.json`
- 统一 Schema：`specs/workflow.schema.json`
- 六份规格：`specs/workflows/*.json`
- 校验器：`scripts/validate-workflow-specs.mjs`
- 项目级 AI 入口：`AI_CONTEXT.md`

`AI_CONTEXT.md` 只提供入口和读取规则，不复制六份 Workflow 全文。
