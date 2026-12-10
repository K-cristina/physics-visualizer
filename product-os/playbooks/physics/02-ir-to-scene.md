# Playbook 02 — IR 到场景配置（ProblemIR → ModelSceneConfig）

- 层级：2 / 5
- 主链路节点：`ProblemIR` → `ModelSceneConfig`
- 当前代码事实入口：`src/problem/scenarios/incline.ts`（batch2 INC-02 改动点）、`src/problem/` 类型定义。
- 冻结契约入口：`reports/audit/batch2-04/INC-02-ir-to-model-mapping.md`、`reports/audit/batch2/design/B2-02-ir-to-model-mapping.md`（只读）。
- 关联 Adapter：Coding Agent（执行）、Reviewer（契约独立复核）、Test Runner（验证）
- 上下文：`docs/project-context/CONTRACTS.md`（`STALE_AFTER_BASELINE`，仅作线索）；冲突以 `src/**` 为准。

## 输入

1. Playbook 01 产出的 `ProblemIR` 与字段来源清单。
2. 冻结的 IR → ModelSceneConfig 映射契约（含 recipe-only 字段与硬编码声明）。
3. 当前 `src/**` 中的实际映射代码与 `inspectBridge()` 一类校验入口。
4. 任务卡 Scope、基线与验收条件。

## 输出

1. `ModelSceneConfig`（或当前等价配置对象）及逐字段映射记录：源字段、目标字段、转换规则、默认值来源。
2. 明确区分"全链路真实消费的字段"与"仅 recipe 声明/硬编码的字段"。
3. 契约一致性结果：哪些字段与冻结契约一致、哪些偏离及原因。
4. 契约测试与验证日志路径。

## 执行步骤

1. 读取冻结契约，建立字段级映射表；契约与当前代码冲突时，**同时保留两者**，按 AGENTS.md 第六节登记，不自行统一。
2. 在当前 `src/**` 定位映射函数与校验入口，记录文件路径 + 符号名。
3. 按映射表实现或调整配置构造；不扩大到题面解析或仿真层。
4. 对 recipe-only 字段显式标注来源，不写成"通用契约已支持"。
5. 运行 `npm run typecheck` 与改动点最小测试（当前已有 `tests/inclineBlockSlideContract.test.ts`）。
6. 生成字段覆盖矩阵与未解决项清单，作为 Reviewer 输入。

## 验证标准

- 每个目标字段可追溯到源字段或明确的默认值/recipe 声明。
- 契约测试 exit 0；`npm run typecheck` exit 0；日志含命令、原始输出、退出码、时间戳。
- 不把 T-5（ProblemIR 契约覆盖口径）或任何 T-n 矛盾裁决为已解决。
- 若数值层出现末位差异，不在本层归因为映射错误，转 Playbook 03/05。

## 停止条件

- 冻结契约与当前代码结论冲突且无人工判定 → 保持代码现状并登记 DECISIONS，停止改映射。
- 需要修改 Golden / Benchmark / epsilon / 物理公式 → 停止并上报审批。
- 映射字段无来源且契约未覆盖 → 写 `UNKNOWN`，停止补造。
- 超出任务卡 Scope → 停止。
