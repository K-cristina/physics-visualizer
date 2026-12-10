# B2-03-CLOSE-01 变更报告 — INC-01 数据契约阻断问题修复

- 任务：关闭 B2-03 独立复核的两个阻断问题 D-03（几何起点）与 F-01（力集合严格校验）
- 分支：`batch2`（用户决定直接在 batch2 修复；任务卡字面的 `batch2/b2-03-close-01` 与已存在的 `batch2` ref 冲突，无法创建，见 baseline.log）
- Review Target SHA：`d64f32979cab493af0e1f312f44266151274ca38`
- 关联实现：`ca33bc977a447a8c1762fcab161c8f1b888706f2`
- 执行日期：2026-12-10

## 1. 变更清单

| 文件 | 类型 | 说明 |
|---|---|---|
| `src/problem/scenarios/incline.ts` | 修改（+35/-8） | D-03：几何起点取 block 初值；F-01：力集合严格校验 |
| `tests/inclineBlockSlideContract.test.ts` | 修改（+104/-0） | 新增 T9~T14，无删改旧断言 |
| `reports/audit/batch2-close-01/` | 新增 | 本报告 + 3 份证据 md + 8 份原始日志 |

禁改清单（`types.ts`/`bridge.ts`/`registry.ts`/其他 recipe/`inclineEvents.ts`/`src/model/**`/`tests/golden/**`/`tests/benchmark/**`/`package*.json`）diff 为空，见 `logs/scope-check.log`。

## 2. D-03 修复：几何起点与物块初始位置统一

**根因**（Reviewer M-05 探针）：`inclineGeometry()` 固定 `from={0,0}`，而 `motions.ts:233` 用 `position = line.from + tangent × s` 计算世界坐标，因此只改 `config.initial.body.position` 无效——旧实现仿真首帧仍落在 (0,0)。

**改动**（仅 INC-01 专用 helper，不影响 INC-02/03）：

- `buildSmoothGeometry(ir, angle, length, origin: ModelVec2)` 新增起点参数；返回 line 几何时以 `from = origin`、`to = origin + length × tangent` 平移线段，`tangent/normal/slopeAngle` 仍由 `inclineGeometry()` 按角度派生（规则不变）。
- `buildSmooth()` 调整顺序：先 `buildSmoothBody()` 取得唯一 block body 的 IR 初值（position/velocity/mass），把同一个 `body.position` 作为 `origin` 传给几何构建。这样 `config.bodies[0].position`、`config.initial.body.position`、`config.geometry[0].from` 三者来自同一份 IR 初值，不存在两份位置权威。
- 缺失位置仍走 `buildSmoothBody()` 的 `missing_parameter`，无静默默认值。
- `initial.q.s=0`、`initial.q.v=切向投影` 逻辑未改。

**验证**：`logs/position-simulation-probe.log` 用生产入口实测 position=(5,7)：三处 Config 位置与 `frame[0].body.position` 均为 `{x:5,y:7}`，`to=(6.732050808, 6)=from+2×tangent`。T9 正式测试覆盖同一断言。

## 3. F-01 修复：INC-01 力集合严格校验

**根因**：原 `buildSmoothForce()` 只用 `findUnique(ir.forces, f => f.type==="gravity")` 过滤，额外的 friction/applied（IR 真实类型 `external_force`）被静默丢弃，仅输出 gravity。

**改动**（`buildSmoothForce()`，仅 INC-01）：

- 构建前先校验整个力集合：`ir.forces.length === 1` 且 gravity 数量 === 1，否则抛 `ProblemBuildError(reason="unsupported_force")`。
- 错误信息含实际力数量与类型清单（如「实际 2 个力：gravity、friction，其中 gravity 1 个」），便于诊断。
- 由此覆盖：gravity+friction、gravity+external_force(applied)、重复 gravity、缺失 gravity 四类，全部显式失败，不再静默输出 gravity。
- 未修改通用 Bridge 或其他 Recipe 的力处理。

**验证**：T12/T13/T14 + 既有 T5（缺 gravity）覆盖；`logs/final-targeted-test.log` 14/14。

## 4. 错误分类使用

- `unsupported_force` 已在 B2-03 加入 `buildError.ts` reason 联合；本任务直接使用，未修改 `buildError.ts`（不在授权清单内）。

## 5. 测试与回归

| 命令 | 改造前（baseline） | 改造后（final） |
|---|---|---|
| `node --import tsx --test tests/inclineBlockSlideContract.test.ts` | 8/8 | 14/14 |
| `npm test` | 268/268 | 274/274 |
| `npm run typecheck` | Exit 0 | Exit 0 |
| `npm run build` | Exit 0 | Exit 0 |
| `git diff --check` | Exit 0 | Exit 0 |

INC-01/02/03 端到端全部通过；物理结果与 benchmark 期望差在 1e-6 内（详见 contract-test-report.md）。Golden/Benchmark 未修改；PHYS-001 历史 SHA 漂移按 DECISIONS 记录保留，本轮数值回归 equal=true。

## 6. 未解决的中间失败

本任务无中间失败：改造后首次 typecheck/targeted/test/build 即全部通过，日志均为一次成型的原始记录，未覆盖任何失败日志。

## 7. 已知边界（不扩大范围）

- `LINE_END_EVENT_ID` 仍为固定字符串（与 `inclineEvents.ts` 适配器硬编码 `"event.lineEnd"` 兼容）；从 IR `candidateEvent.id` 派生需改适配器，本任务禁止触碰，故不改。
- 力校验只针对 INC-01；INC-02 允许 friction、INC-03 允许 applied，其逻辑未动。
- 位置权威修复仅作用于INC-01；INC-02/03 仍用各自原有的位置构造，不在本任务范围。

## 8. 提交与状态

见本报告交付时的最终 commit SHA（写入 memory 与最终回复）。未合并 main、未启动 B2-04。独立复核与人工验收由后续流程另行启动，本任务不自称已获批准。
