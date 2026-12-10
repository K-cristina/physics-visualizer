# Context Index — physics-visualizer

本文件只做**索引**。项目事实以当前 `src/**` 与 `tests/**` 为准；历史文档只代表其生成时点。新鲜度字段与基线信息在 [`context-manifest.json`](context-manifest.json) 中逐条登记。

## 一、行为约束入口

| 文档 | 角色 | 新鲜度 |
|---|---|---|
| `AGENTS.md` | 八条强制协作约束、Golden 审批制、验证与提交边界 | `CURRENT`（本任务起点已读） |
| `docs/project-context/DECISIONS.md` | 矛盾登记 T-1~T-5、UNKNOWN 汇总、十份文档关联 | `STALE_AFTER_BASELINE`（仅作索引，不裁决） |
| `docs/project-context/TASK-TEMPLATE.md` | Task Card 必填字段模板 | `CURRENT`（结构未随 src 变更） |
| `docs/project-context/REVIEW-CHECKLIST.md` | Independent Reviewer 独立检查清单 | `CURRENT`（结构未随 src 变更） |

## 二、项目上下文（batch1 生成，需刷新）

| 文档 | 回答什么问题 | 备注 |
|---|---|---|
| `docs/project-context/PRODUCT.md` | 用户可见能力、已注册场景、不支持项 | 交付物范围参考 |
| `docs/project-context/ARCHITECTURE.md` | 模块、入口、两条主链路与交汇点 | Playbook 01/04 的链路参考 |
| `docs/project-context/DOMAIN.md` | 领域对象符号、命名陷阱、单位与默认值 | Playbook 02/03 的字段口径参考 |
| `docs/project-context/DATA-FLOW.md` | 题面驱动九节点、分支旁路、Scene JSON 不存在 | Playbook 01→02 边界依据 |
| `docs/project-context/MODULE-RESPONSIBILITY.md` | 六模块职责与调用链 | Scope 划分参考 |
| `docs/project-context/CONTRACTS.md` | 类型生产者/消费者、IR 字段、Golden 形状 | Playbook 02 契约参考 |
| `docs/project-context/DEPENDENCY-RULES.md` | 模块依赖边、SCC、应维持边界 | 改动边界参考 |
| `docs/project-context/TESTING.md` | 测试分类、覆盖矩阵、缺口与 Golden 口径 | Playbook 05 与 Test Runner 参考 |

> 上述八份文档相对审计基线 `b41dff8d3990637380f1171033a26d1ae007cf9d` 生成；当前 HEAD `038ec8fbf6a36e9e683330d8997698ba59931620` 的 `src/**` 已有 2 处变更。引用其具体符号、字段或结论前，必须回看当前代码。

## 三、当前代码事实（优先于历史文档）

| 路径 | 角色 | 备注 |
|---|---|---|
| `src/problem/scenarios/incline.ts` | incline 场景 recipe 与配置构造 | batch2 INC-02 改动点 |
| `src/problem/buildError.ts` | 题面解析错误构造 | batch2 INC-02 改动点 |
| `tests/inclineBlockSlideContract.test.ts` | INC-02 契约测试 | batch2 新增 |
| `src/**`、`tests/**` 其余文件 | 事实来源 | 与文档冲突时以代码为准 |

## 四、审计证据（只读）

| 路径 | 角色 |
|---|---|
| `reports/audit/batch1/` | batch1 项目上下文五份审计材料与日志 |
| `reports/audit/batch2/`、`reports/audit/batch2-04/` | INC-02 设计、实现与契约冻结审计 |
| `reports/audit/batch2-04-r2-review/` | INC-02 R2 独立复核 |
| `reports/audit/batch0-baseline/` | PHYS-001 Canonical SHA 漂移原始证据 |

> Golden / Benchmark / 历史审计日志均为冻结证据，只读；本 Product OS 不重定向、不改写、不重新生成。

## 五、使用纪律

1. 先读 `AGENTS.md` 与 `DECISIONS.md`，再按改动对象读本索引中的对应文档。
2. 标注 `STALE_AFTER_BASELINE` 的文档只提供查找线索；不把其中结论直接作为当前事实。
3. 找不到对应事实时写 `UNKNOWN`，不推测、不补写。
4. Context 更新通过 `templates/decision.template.md` 提案，不静默改文档。
