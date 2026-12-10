# Playbook 03 — 物理仿真（ModelSceneConfig → 帧与事件）

- 层级：3 / 5
- 主链路节点：`ModelSceneConfig` → `ModelFrame[]` + 事件
- 当前代码事实入口：`src/physics/` 与 `src/legacy/`；已知门面链路 `simulateModel → runModelSimulation → simulateConfig`（以当前 `src/**` 为准）。
- 关联 Adapter：Coding Agent（执行）、Test Runner（验证）
- 上下文：`docs/project-context/DOMAIN.md`（`STALE_AFTER_BASELINE`，仅作线索）

## 输入

1. Playbook 02 产出的 `ModelSceneConfig`。
2. 仿真参数（如 dt）与停止条件。
3. Golden / Benchmark 基线及其完整性记录（只读）。

## 输出

1. 帧序列与事件序列（结构以当前代码为准）。
2. 数值边界记录：帧数、事件数、极值与量级。
3. 与 Golden 的比较结果，区分"数值相等"与"Canonical SHA 一致"。
4. 原始运行日志与退出码。

## 执行步骤

1. 确认仿真入口与参数来源；不在本层改配置字段（属 Playbook 02）。
2. 运行仿真并捕获帧数、事件数、首尾状态。
3. 与 Golden / Benchmark 做数值比较；若 SHA 不一致但数值在 epsilon 内，如实记为"漂移但数值相等"。
4. 仅在任务卡明确授权且改动落在 Scope 内时修改仿真代码；不得为通过 Golden 调整公式、epsilon 或比较规则。
5. 执行 `npm run typecheck`、最小覆盖测试与必要的全量测试。

## 验证标准

- 帧数/事件数可复现；数值比较给出 `equal`、`maxAbsDiff`、`epsilon` 原值。
- Canonical SHA 与数值比较分开陈述；当前事实为 PHYS-001 SHA 漂移（实测 `4df2d202…` vs 基线 `ceeea14e…`），不得写成一致。
- 不修改 `tests/golden/**`、`tests/benchmark/**` 与容差；如需修改，作为独立审批事项上报。
- 所有结论有命令输出与日志路径支撑。

## 停止条件

- 数值差异超出 epsilon 且无法通过 Scope 内的合法改动解决 → 停止，保留失败日志。
- 任何要求改基线、公式、epsilon 的压力 → 停止并上报，不执行。
- 仿真行为 UI 侧表现未在浏览器验证 → 写 UNKNOWN，不外推为已验证。
- 超出任务卡 Scope → 停止。
