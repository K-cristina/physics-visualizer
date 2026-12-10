# Product OS v1.0 — Bootstrap

本目录是 `physics-visualizer` 的第一版可执行 Product OS。它**复用**仓库已有的 `AGENTS.md`、`docs/project-context/`、Task Card 与 npm 测试体系，不新增 Agent 平台，不新增第三方依赖。

## 与 AGENTS.md 的关系

`AGENTS.md` 是工程协作约束的唯一入口（八条强制约束）。本目录只提供任务组织与执行接口，**不重复、不改写、不豁免**其中任何一条。冲突时以 `AGENTS.md` 为准。

## 目录

```text
product-os/
  README.md                     本文件：入口与使用流程
  context/
    index.md                    上下文索引（只索引，不复制项目事实）
    context-manifest.json       来源、基线、最后验证版本、新鲜度
    routing-map.json            任务类型 → Playbook 路由规则
  schema/
    task.schema.json            统一 Task Schema（JSON Schema draft-07）
    validate-task.mjs           仅用 Node 内置模块的必要字段校验与路由
  templates/
    task.template.json          符合 Schema 的空任务模板
    decision.template.md        Context 更新提案模板
  playbooks/physics/01..05      主链路五层 Playbook
  adapters/                     Coding Agent / Reviewer / Test Runner 接口
  metrics/metrics-spec.md       六项核心指标口径与记录模板
  examples/inc02-task.json      符合 Schema 的 INC-02 任务实例
```

证据与运行记录不放在本目录，统一放 `reports/product-os/runs/<run-id>/`。

## 使用流程

1. **选上下文**：在 `context/index.md` 定位文档；用 `context-manifest.json` 判断新鲜度。标注 `STALE_AFTER_BASELINE` 的历史文档只能作索引线索，不能直接当作当前代码事实，须回看 `src/**`。
2. **建任务**：复制 `templates/task.template.json`，按 `schema/task.schema.json` 填写；每个执行任务同时按 `docs/project-context/TASK-TEMPLATE.md` 另建 Task Card 并归档到运行目录。
3. **校验**：`node product-os/schema/validate-task.mjs <task.json>`；退出码 0 表示必要字段与枚举通过。这不是 JSON Schema 全量实现，只覆盖 `validate-task.mjs` 中显式列出的规则。
4. **路由**：`node product-os/schema/validate-task.mjs --route <task.json>`；输出主 Playbook 路径。规则见 `context/routing-map.json`。
5. **执行**：Coding Agent 按选中的 Playbook 与 `adapters/coding-agent.md` 交付；Reviewer 按 `adapters/reviewer.md` 独立审查；Test Runner 按 `adapters/test-runner.md` 执行命令并留存原始日志。
6. **记录**：把命令、原始输出、退出码写进 `reports/product-os/runs/<run-id>/`；用 `metrics/metrics-spec.md` 的模板记录指标。
7. **Context 更新**：任务完成后只生成 `decision.template.md` 提案，不静默修改已确认的产品决策。

## 边界

- 本目录及其运行记录不进入业务代码提交，除非用户明确授权。
- 不自动 `git add` / `commit` / `merge` / `push`。
- 不把 UNKNOWN / ASSUMPTION 写成已确认事实；不裁决 `docs/project-context/DECISIONS.md` 的 T-n。
- 纯文档与配置活动不产生"业务测试通过"的结论。
