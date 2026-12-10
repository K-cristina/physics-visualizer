# TASK-TEMPLATE.md — AI Coding Agent 标准任务输入

- 生成依据：`B1-REVIEW-01-Batch 1 收尾与工程治理补齐.md` / B1-R04
- 适用范围：本仓库中所有由 AI Coding Agent 执行的开发、审计、文档与验证任务
- 关联约束：`AGENTS.md`、`DECISIONS.md`、`REVIEW-CHECKLIST.md`

## 使用方式

每个任务在动手前必须填写一份 Task Card；字段缺失时不得开始实施。Task Card 随任务证据一起归档，不混入业务代码提交。

## Task Card 模板

```markdown
# Task Card: <Task ID>

## Task ID
<唯一编号，例如 B1-REVIEW-01、PSP-B2-01；不得复用或留空>

## Objective
<一句话目标：要交付什么、解决什么问题。不写“优化一下”这类模糊表述。>

## Context
- 当前 HEAD / 分支：<git rev-parse HEAD / git rev-parse --abbrev-ref HEAD>
- 审计基线：<commit SHA；来自 AGENTS.md 或 baseline-manifest.json>
- 相关文档：<需要阅读的 docs/project-context/*.md 与 reports/audit/**>
- 已知冲突 / UNKNOWN：<引用 DECISIONS.md 的 T-n 或 UNKNOWN 条目；无则写“无”>
- 证据来源：<文件路径 + 符号名，或日志路径>

## Scope
- 允许修改：<逐个列出文件路径或明确的目录模式>
- 允许新增：<逐个列出文件路径>
- 允许执行的命令：<验证命令清单>

## Out of Scope
<明确列出禁止触碰的文件、模块、行为与操作；至少包含 src/**、Golden/Benchmark、提交/推送（若本任务不适用也写明）。>

## Constraints
- 不得修改未列入 Scope 的文件。
- 不得为通过测试而修改 Golden、Benchmark、epsilon、比较规则或现有测试断言。
- 不得新增第三方依赖。
- 不得把推测写成已验证事实；区分【证实】【假设】【UNKNOWN】。
- 不得自动 commit / merge / push。
- 其他领域约束：<填写本任务特有约束>

## Acceptance Criteria
1. <可逐条检查的完成条件，引用具体文件、符号或行为>
2. <验证命令的预期结果；不得只写“测试通过”，应写命令 + 关键输出 + 退出码>
3. <文档与代码一致性检查项>
4. <未解决风险必须显式列出，不得隐藏>

## Verification
| 命令 | 预期结果 | 证据日志路径 | 实际退出码 |
|---|---|---|---|
| `git diff --check` | 无 whitespace 错误 | | |
| `npm run typecheck` | exit 0 | | |
| `npm test` | exit 0；记录 tests/pass/fail 数量 | | |
| `npm run build` | exit 0 | | |
| <其他最小覆盖命令> | | | |

> 命令执行后回填实际退出码与日志路径；未执行的命令保持空白，不得填“PASS”。

## Deliverables
- <文件 1：路径 + 内容摘要>
- <证据日志：路径>
- <报告 / JSON：路径>

## Risks
| 风险 | 类型 | 证据 / 假设 | 处理 |
|---|---|---|---|
| <风险描述> | 【证实】/【假设】/【UNKNOWN】 | <路径+符号或日志> | 保留 / 升级人工决策 / 本任务不处理 |

## Rollback
<说明如何撤销本任务改动：涉及文件清单、是否可逐文件还原、哪些证据日志必须保留、回滚后需重跑哪些验证。>

## Approval
- Coding Agent：<执行者标识，不得作为批准人>
- Independent Reviewer：<待填写；不得与 Coding Agent 相同>
- Review Result：`PENDING` / `PASS` / `FAIL` + 证据路径
- Human Approval：`PENDING` / `APPROVED` + 批准人 + 时间
```

## 填写纪律

1. `Scope` 与 `Out of Scope` 冲突时，以更严格的限制为准，并向用户澄清后再动手。
2. `Acceptance Criteria` 中任何“通过”都必须能对应到 `Verification` 的一行命令与日志。
3. `Risks` 不得为空；确实无风险时写“无已识别风险”，不得删除该节。
4. `Approval` 中 Coding Agent 不能填写 `PASS`；独立 Reviewer 的 PASS 与人工批准是两个独立字段。
