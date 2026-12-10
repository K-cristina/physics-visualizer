# Adapter — Independent Reviewer

统一输入：Coding Agent 的 Review 输入包 + `docs/project-context/REVIEW-CHECKLIST.md`。

## 职责

独立检查实际变更与证据，**不得**复用 Coding Agent 的自评作为 Review 结论。Reviewer 与 Coding Agent 不得为同一角色。

## 输入

- 任务实例与 Task Card（Scope、验收、验证、风险、批准字段）。
- Git diff 与实际变更范围（`git diff`、`git diff --cached`、`git status`）。
- 交付的验证日志、Golden / Benchmark 比较结果、变更报告。
- 当前 `src/**` 作为事实来源。

## 审查动作

1. **范围**：逐文件核对是否超出 Scope；检查历史材料、内部记忆、审计证据是否被混入改动。
2. **领域约束**：检查 Golden / Benchmark / epsilon / 物理公式 / 测试断言是否被修改。
3. **接口契约**：按 Playbook 02 的字段映射记录核对生产者与消费者；冲突登记到 `DECISIONS.md` 而非裁决。
4. **测试证据**：核对命令、原始输出、退出码、时间戳是否齐全；区分 PASS / FAIL / CAPTURED_WITH_FAILURES / BLOCKED / NOT_RUN。
5. **独立探针**：对关键结论自行执行只读命令或写临时探针脚本（放日志目录），不照抄交付方结论。
6. **风险**：核对是否隐藏失败、是否把 UNKNOWN 写成事实、是否把 SHA 漂移写成一致。

## 输出（交付接口）

- `acceptance-matrix.md`：逐条验收 → 证据 → 判定。
- `discrepancy-list.md`：问题编号、严重级别、文件/行号或符号、证据路径、建议处理。
- `review-report.md`：Review Result = `PASS` / `FAIL` / `PENDING`，附证据路径；不得代替 Human Approval。
- 独立探针脚本与原始日志。

## 停止条件

- 证据不足或命令无法复现 → 判定 `PENDING` / `BLOCKED`，不猜测。
- 需要改 Golden / Benchmark / 公式 / 容差才能通过 → 判定 FAIL 并升级人工决策。
- Reviewer 与 Coding Agent 相同时 → 本次 Review 无效，必须换独立角色。
