# Adapter — Coding Agent

统一输入：符合 `product-os/schema/task.schema.json` 的任务实例 + `docs/project-context/TASK-TEMPLATE.md` 的 Task Card。

## 职责

1. 在任务卡 Scope 内实现改动，遵守 `AGENTS.md` 八条约束。
2. 按任务选中的 Playbook 逐步执行，并保留可追溯证据。
3. 交付时可核查的产物，而不是自评结论。

## 输入

- `task.json`：目标、类型、领域、上下文引用、Playbooks、基线、Scope、验收、验证、证据、风险、批准。
- `task-card.md`：任务 ID、范围、禁止事项、验证、交付物、风险、回滚、批准。
- 当前 `src/**` 与只读审计证据。

## 输出（交付接口）

1. **变更清单**：文件路径 + 符号名 + 行为变化；逐项对应 Scope。
2. **验证日志**：命令 + 完整 stdout/stderr + 退出码 + 时间戳；路径写进任务实例 `verification[].log_path`。
3. **未解决风险报告**：区分【证实】【假设】【UNKNOWN】，不得隐藏失败。
4. **Context 更新提案**（如需要）：用 `templates/decision.template.md`，不静默改文档。
5. **Review 输入包**：上述四项 + 基线差异 + 实际 diff。

## 约束

- 不改 Golden / Benchmark / epsilon / 物理公式 / 既有测试断言来换取通过。
- 不把推测写成事实；未执行命令不写 PASS。
- 不执行 `git add` / `commit` / `merge` / `push`，除非用户在任务中明确授权。
- 不填写自己的 Review PASS；Approval 字段保持 PENDING。
- 发现冲突按 `AGENTS.md` 第六节登记，不自行裁决。

## 交接

交付后把 Review 输入包交给 `adapters/reviewer.md`；Reviewer 必须独立复核，不得把本交付的自评当作 Review 结果。
