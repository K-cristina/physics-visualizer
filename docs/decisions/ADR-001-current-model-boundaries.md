# ADR-001 — Current Model Boundaries

- Status: Documented / Observed
- Date: 2026-12-11
- Related task: AI-001

This document records observed architecture boundaries from the existing implementation.

It does not represent approval of a new architecture change or authorization for future refactoring.

Any modification to these boundaries requires a separately approved architecture task.

## Context

项目经过 Milestone E 7.2 的多步重构，把原先写在旧阶段模块与主循环里的物理逻辑迁移到模型层。历史报告 `reports/过渡层清理报告.md` 记录旧 `src/physics/stages/*` 与 `src/physics/eventSystem.ts` 已删除，`legacyScene` 桥接字段已移除。当前源码显示：

- `src/physics/simulator.ts::simulate()` 只调用 `model/simulator.ts::simulateModel()`；
- `src/model/simulator.ts::runModelSimulation()` 承载主循环；
- `src/model/adapters.ts` 负责 `PhysicsScene ↔ ModelSceneConfig` 与状态互转；
- `src/render/` 消费的是经 `toLegacyResult()` 转回的 `SimulationResult`；
- golden 基线通过位级一致性约束保证重构前后行为不变。

## Observed boundaries

以下边界是从当前源码观察到的架构事实，不是新批准的决策：

1. **`src/model/` 是仿真真相源**。运动、力、约束、事件与积分逻辑都在这里，通过注册表按 `ModelSceneConfig` 装配。
2. **`src/physics/` 保留为公共门面与共享类型层**。`simulate()` 是外部 API；`PhysicsState` / `SimulationResult` 仍是渲染层与测试使用的公共形状；`integrator.ts` 只保留数学工具。
3. **`src/scene/` 负责题目配置与校验**，不参与仿真。`buildScene(overrides?)` 构造 `PhysicsScene` 并调用 `validateScene()`。
4. **`src/render/` 只读回放**。它消费 `SimulationResult`，通过帧插值和展示配置绘制画面，不重新计算物理。
5. **兼容适配集中在 `src/model/adapters.ts`**。旧形状与新模型通过显式函数转换，不在其他模块散落桥接代码。
6. **golden 基线高于实现便利**。任何差异都必须由人类明确批准，不能为了代码整洁而“修正”既有数值。

## Consequences

### 正面

- 主循环不再依赖 `switch(stage)`，阶段路由由 `stageGraph` 数据驱动。
- 力/约束/事件/运动可独立测试；E3–E8 测试直接覆盖模型层。
- 渲染与物理解耦，页面只回放帧数据。
- 公共 API 形状稳定，页面和测试无需跟随模型内部改动。

### 负面 / 成本

- 存在两套状态形状：`PhysicsState` 与 `ModelPhysicsState`，需要适配层。
- `model/adapters.ts` 逆向依赖 `physics/types.ts` 的类型，属于有意保留的兼容桥，不是纯净分层。
- `line.slopeAngle` 等字段是为 golden 位级一致而保留的历史约束，不能按“更优雅”的方式重写。
- 未实现的 `airResistance`、弹簧/拉力/阻力类型仍在接口中，容易误读为已支持能力。

## Alternatives considered

| 备选方案 | 未采用原因 |
|---|---|
| 直接新建物理引擎并替换旧结果 | 会破坏 golden 基线，超出“记录上下文”的任务范围 |
| 删除 `physics/types.ts` 与 `PhysicsState`，全量改用模型类型 | 影响渲染层与公共 API，当前任务禁止改运行时代码 |
| 把事件分支留在 `physics/simulator.ts` | 与当前源码不符；当前主循环已在模型层 |
| 把渲染配置合并进模型 | 会造成领域层依赖展示层，违背依赖方向 |
| 用历史报告证明当前测试通过 | 任务明确禁止；本次已重新执行命令 |

## Compliance checklist

- [x] `src/physics/simulator.ts` 中 `simulate()` 委托 `simulateModel()`
- [x] `src/model/simulator.ts` 中存在 `runModelSimulation()` 与 `toLegacyResult()`
- [x] `src/model/index.ts` 导出 model 模块
- [x] `src/render/*` 不导入 `src/model/*`
- [x] `tests/milestoneE-step7.test.ts` 验证 golden 位级一致
- [x] 本次 AI-001 未修改以上任何运行时文件

## Open questions（TBD）

1. 是否最终删除公共旧类型、让渲染层直接消费 `ModelSimulationResult`？需要产品/工程负责人决策。
2. 是否给 `specs/task.schema.json` 增加版本字段或任务状态机？当前只用 `status` 枚举。
3. 是否把 golden 校验纳入 CI？仓库当前无 CI 配置。
