# Playbook 01 — 题面解析（Problem → ProblemIR）

- 层级：1 / 5
- 主链路节点：题面文本 → `ProblemIR`
- 当前代码事实入口：`src/problem/`（含 `buildError.ts`、`scenarios/incline.ts`）；具体符号以当前 `src/**` 为准。
- 关联 Adapter：Coding Agent（执行）、Test Runner（验证）
- 上下文：`product-os/context/index.md`；`docs/project-context/DATA-FLOW.md`（`STALE_AFTER_BASELINE`，仅作线索）

## 输入

1. 题面原文与场景标识（scene id / recipe 名）。
2. 该场景的字段声明或硬编码 recipe（以当前代码为准）。
3. 任务卡中的 Scope 与禁止事项。
4. 基线 commit 与已知 Context 新鲜度。

## 输出

1. 解析得到的 `ProblemIR`（或等价内部结构），逐字段标注来源：题面直出 / recipe 声明 / 默认值 / UNKNOWN。
2. 解析失败时的结构化错误（经 `src/problem/buildError.ts` 或当前等价路径构造）。
3. 字段覆盖清单：哪些字段被消费、哪些仅有声明无消费者。
4. 原始命令/测试日志路径（若执行过）。

## 执行步骤

1. 读取任务卡，确认允许修改的文件与验收条件；Scope 不清时停止并询问。
2. 从当前 `src/**` 定位解析入口与 recipe 声明，记录文件路径与符号名；不引用过时文档作为事实。
3. 逐字段建立"题面 → IR 字段"映射；无法从题面或 recipe 确定的字段写 `UNKNOWN`，不补造。
4. 实现或改动解析逻辑，仅落在任务卡列出的文件内。
5. 为改动点补最小测试或复用现有测试；不修改既有断言来换取通过。
6. 执行 `npm run typecheck` 与覆盖改动点的测试，保存原始输出与退出码。

## 验证标准

- 解析结果字段与当前代码声明一致；每个字段能指出来源。
- 错误路径使用当前错误构造方式，不新造平行错误类型。
- `npm run typecheck` exit 0；目标测试 exit 0；日志记录 tests/pass/fail。
- 若发现 Golden / Benchmark 相关异常，只记录，不在本层处理。

## 停止条件

- 题面缺少必要信息且 recipe 未声明 → 标 `UNKNOWN` 并停下，不猜测。
- 需要修改 `tests/golden/**`、`tests/benchmark/**`、epsilon 或物理公式 → 停止并作为待审批事项上报。
- 发现与 `docs/project-context/DECISIONS.md` 登记的 T-n 冲突 → 保持代码现状，按 AGENTS.md 第六节记录，不自行裁决。
- 超出任务卡 Scope → 停止。
