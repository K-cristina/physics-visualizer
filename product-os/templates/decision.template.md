# Context Update Proposal: <PROPOSAL-ID>

> 本模板用于任务完成后的**经验更新提案**。Agent 只生成提案，不静默修改已确认的产品决策、架构文档或 Golden 基线。

## 1. 提案状态
- 状态：`DRAFT` / `SUBMITTED` / `ACCEPTED` / `REJECTED`
- 提出者：<Coding Agent / Reviewer / 人>
- 提出时间：<YYYY-MM-DD HH:MM TZ>
- 关联任务：<task_id>
- 关联运行记录：`reports/product-os/runs/<run-id>/`

## 2. 背景与证据
- 触发原因：<哪条命令输出、哪个文件或哪次审查发现>
- 证据路径：<原始日志 / 代码路径 + 符号名 / 审计文档>
- 证据类型：【证实】/【假设】/【UNKNOWN】（三选一，不得混写）

## 3. 当前已确认状态
- 引用文档与章节：<路径 + 章节 / 行号>
- 当前表述：<原文摘录，不改写>
- 是否受 `DECISIONS.md` T-n 或 UNKNOWN 约束：<是 / 否；是则列出编号>

## 4. 提案内容
- 建议新增或更新：<目标文件 + 章节 + 拟改文本>
- 为什么需要更新：<可追溯理由>
- 不改的部分：<明确列出本次提案**不**触碰的文件与决策>

## 5. 影响范围
- 受影响文档：
- 受影响 Playbook / Adapter / Schema 字段：
- 是否涉及 Golden / Benchmark / epsilon / 物理公式：<是则停止，需独立审批>
- 是否涉及 `src/**` 或 `tests/**`：<是则说明为何不是本提案范围>

## 6. 验证
- 提案自身不需要业务测试；如引用运行结果，写出命令 + 原始日志路径 + 退出码。
- 未执行命令一律写"未执行"，不得写"通过"。

## 7. 批准
- Independent Reviewer：<姓名 / PENDING>
- Review Result：`PENDING` / `PASS` / `FAIL` + 证据路径
- Human Approval：`PENDING` / `APPROVED` / `REJECTED` + 批准人 + 时间
- 批准后由谁落盘：<人 / 明确授权的 Agent>

## 8. 落盘记录（批准后填写）
- 实际修改文件：
- 修改时间：
- 复核命令与结果：
