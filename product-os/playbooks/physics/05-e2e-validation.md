# Playbook 05 — 端到端验证与证据收口

- 层级：5 / 5
- 主链路节点：全链路（题面 → IR → 配置 → 仿真 → 渲染）的证据收口
- 当前代码事实入口：`package.json` 的 `typecheck` / `test` / `build` 脚本、当前 `tests/**`；测试口径参考 `docs/project-context/TESTING.md`（`STALE_AFTER_BASELINE`）。
- 关联 Adapter：Test Runner（执行）、Reviewer（独立复核）
- 上下文：`AGENTS.md` 第五节验证要求、`docs/project-context/REVIEW-CHECKLIST.md`

## 输入

1. 任务卡中的验收条件与 Verification 表。
2. 前四层 Playbook 的产出与改动清单。
3. 冻结的 Golden / Benchmark 基线（只读）。
4. 运行环境与可用命令清单。

## 输出

1. 实际执行的命令、完整 stdout/stderr、退出码、时间戳。
2. 逐条验收判定：`PASS` / `FAIL` / `CAPTURED_WITH_FAILURES` / `BLOCKED` / `NOT_RUN`。
3. Golden / Benchmark 比较结果（Canonical SHA 与数值比较分开）。
4. 未解决风险报告与独立 Review 输入包。

## 执行步骤

1. 按任务卡 Verification 表逐条执行；未执行的行保持空白，不填 PASS。
2. 改 `src/**` 或 `tests/**` 时必须执行 `npm run typecheck` 与 `npm test`；有构建影响时执行 `npm run build`。
3. 保存原始输出到 `reports/.../logs/`，包含时间戳与退出码；失败日志不得删除。
4. Golden / Benchmark 只比较不修改；如 SHA 漂移但数值相等，分开陈述两项结果。
5. 把证据包交给 Independent Reviewer；Coding Agent 不自评、不批准自己的交付。
6. 生成变更报告，列出风险与待人工批准项。

## 验证标准

- 每条验收条件对应至少一条命令与一个日志路径。
- 测试结果写明 tests / pass / fail 数量与 duration；当前基线为 274/274（实测于 `main` @ `038ec8f`，见本 Bootstrap 之前验证），后续以当次输出为准。
- `git diff --check` exit 0（文档/配置任务也必须执行）。
- 失败如实写，不能用文字掩盖；不得把 CAPTURED_WITH_FAILURES 表述为 PASS。

## 停止条件

- 任一验证失败且无法在 Scope 内合法修复 → 停止，保留全部日志，写 `CAPTURED_WITH_FAILURES`。
- 任何要求改 Golden / Benchmark / epsilon / 物理公式来"变绿"→ 停止并上报审批。
- 独立 Review 或人工批准未完成 → 不得表述为"已获批准"。
- 超出任务卡 Scope → 停止。
