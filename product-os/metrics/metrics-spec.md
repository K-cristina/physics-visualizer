# Metrics Spec — Product OS v1.0

六项核心指标的统计口径。所有指标只从**真实命令输出、任务实例字段与证据日志**计算；未执行的项目写 `NOT_RUN`，不计入 PASS。

## M1 — Scope 纯度（Scope Adherence）

- 公式：合规变更文件数 / 总变更文件数。
- 合规定义：文件路径在 `task.scope.allow_modify` 或 `allow_create` 中，且不在 `forbidden` 中。
- 数据来源：`git status --short`、`git diff --name-status`、任务实例 `scope`。
- 统计时点：交付时与 Review 时各一次；两者不同须列出差异。
- 禁止：把审计材料、内部记忆文件、未跟踪历史产物算作合规交付物。

## M2 — 验收条件满足率（Acceptance Pass Rate）

- 公式：`PASS` 条数 / `task.acceptance` 总条数。
- 口径：`NOT_RUN`、`BLOCKED` 计入分母但不计 PASS；`CAPTURED_WITH_FAILURES` 单列，不得折算为 PASS。
- 数据来源：`acceptance-matrix.md` + 对应日志路径。
- 禁止：用文字描述代替判定；Reviewer 未完成时 Human Approval 不得填 APPROVED。

## M3 — 证据完整率（Evidence Completeness）

- 公式：具备四项要素的验证项数 / 已执行验证项总数。
- 四项要素：命令、完整 stdout/stderr、退出码、时间戳。
- 数据来源：`verification[].log_path` 指向的日志文件。
- 禁止：把对话中的转述、上一轮报告或截断输出当作原始日志；失败日志不得删除。

## M4 — Context 新鲜度覆盖率（Context Freshness Coverage）

- 公式：同时标注 `freshness` 与 `baseline_commit` 的上下文来源数 / 任务引用来源总数。
- 口径：`CURRENT`、`STALE_AFTER_BASELINE`、`FROZEN_EVIDENCE` 均为"已标注"；`STALE_AFTER_BASELINE` 不计为 CURRENT。
- 数据来源：`product-os/context/context-manifest.json`、`task.context_refs`。
- 禁止：把 `STALE_AFTER_BASELINE` 文档的具体结论直接当作当前代码事实；把 UNKNOWN 写成事实。

## M5 — Review 独立性（Review Independence）

- 记录项：Reviewer 是否与 Coding Agent 为同一角色（必须不同）、独立探针数量、检出问题数量与严重级别。
- 口径：零检出不等于 PASS；须有独立复核命令或探针脚本与日志才可判定 `PASS`。
- 数据来源：`adapters/reviewer.md`、`reports/.../review-report.md`、`discrepancy-list.md`、独立探针日志。
- 禁止：复用 Coding Agent 自评作为 Review 结果；Coding Agent 批准自己的交付。

## M6 — 人工批准与返工（Approval & Rework）

- 记录项：从 `REVIEWED` 到 `HUMAN_ACCEPTED` 的耗时（有时间戳时）；返工次数 = 出现 `FAIL` / `CAPTURED_WITH_FAILURES` 后重新进入 `IN_PROGRESS` 的次数。
- 口径：无人工批准时间时写 `PENDING`，不推算耗时。
- 数据来源：任务实例 `status`、`approval` 字段与运行记录时间戳。
- 禁止：把 Reviewer PASS 当作 Human Approval；把 `MERGED` 写成已批准但未记录批准人。

## 真实任务记录模板

路径约定：`reports/product-os/runs/<run-id>/metrics.json`。字段留空处写 `null` 或 `PENDING`/`NOT_RUN`，不得填推测值。

```json
{
  "run_id": "<run-id>",
  "task_id": "<task_id>",
  "recorded_at": "<YYYY-MM-DD HH:MM:SS TZ; 实际写入时间>",
  "head": "<git rev-parse HEAD 原值>",
  "branch": "<git rev-parse --abbrev-ref HEAD 原值>",
  "M1_scope_adherence": {
    "total_changed_files": null,
    "compliant_files": null,
    "value": null,
    "evidence": ["reports/.../scope-check.log"]
  },
  "M2_acceptance_pass_rate": {
    "pass": null,
    "total": null,
    "captured_with_failures": null,
    "not_run": null,
    "value": null,
    "evidence": ["reports/.../acceptance-matrix.md"]
  },
  "M3_evidence_completeness": {
    "executed_items": null,
    "items_with_four_elements": null,
    "value": null,
    "evidence": ["reports/.../logs/"]
  },
  "M4_context_freshness_coverage": {
    "referenced_sources": null,
    "annotated_sources": null,
    "stale_sources": null,
    "value": null,
    "evidence": ["product-os/context/context-manifest.json"]
  },
  "M5_review_independence": {
    "reviewer_distinct_from_coding_agent": null,
    "independent_probes": null,
    "discrepancies": null,
    "review_result": "PENDING",
    "evidence": []
  },
  "M6_approval_and_rework": {
    "reviewed_at": null,
    "human_approved_at": null,
    "elapsed": null,
    "rework_count": null,
    "human_approval": "PENDING",
    "evidence": []
  },
  "unresolved_risks": []
}
```

## 使用纪律

1. 指标值只能由当次运行数据计算；引用历史日志必须写明轮次与路径。
2. 指标为观察工具，不是验收替代品；验收仍以任务卡与 Review 结果为准。
3. 任一指标数据缺失时写 `UNKNOWN`，不得用 0 或 100% 填充。
