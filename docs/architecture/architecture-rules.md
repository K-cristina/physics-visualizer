# 架构规则（Architecture rules）

> 这些规则从当前源码与 golden 保护实践中提炼，用于约束后续 AI/人类改动。AI-001 自身也必须遵守。

## 1. 事实来源规则

1. `src/` 是运行时事实的唯一来源；文档、历史报告、README（当前不存在）都不能覆盖源码。
2. 历史 `reports/*.md` 只记录当时的状态，**不得**作为当前测试通过的证据；每次任务必须重新执行命令。
3. 信息缺失写 `TBD`，不根据常识补全产品决策。
4. 文档、规格与源码冲突时，按下方 `Conflict Resolution Rules` 处理，不自动修改任一侧。

## Conflict Resolution Rules

When source code conflicts with documentation or approved specifications:

1. Source code describes current runtime behavior.
2. Approved specifications describe intended behavior.
3. Historical reports describe past implementation states.
4. Identify the discrepancy as one of:
   - Documentation drift
   - Implementation defect
   - Unapproved requirement change
5. Do not automatically modify either side.
6. Report the discrepancy and evidence.
7. Request human decision when the intended behavior or approved scope is unclear.
8. Update source code or documentation only within the approved task scope.

## 2. 模块边界规则

| 规则 | 说明 |
|---|---|
| `scene` 只管配置 | 不模拟、不绘图；`buildScene()` 负责组装并调用 `validateScene()` |
| `model` 是仿真主体 | 主循环、注册表、事件、积分都在 `src/model/`；不在 `physics/simulator.ts` 重写 `switch(stage)` |
| `physics` 是公共门面 | 提供 `simulate()` 与共享类型；`simulate()` 委托 `simulateModel()` |
| `render` 只读回放 | 消费 `SimulationResult`，用 `frameAt()` 插值；不得在渲染层重算物理 |
| `main` 只装配 | `src/main.ts` 保持只有 `mountPage()` |
| 适配集中在 `adapters.ts` | `PhysicsScene ↔ ModelSceneConfig`、`ModelPhysicsState ↔ PhysicsState` 的转换只在这里 |
| 注册表优先 | 新力/约束/运动/事件先注册，再在场景定义中引用；未注册 id 必须抛错 |

## 3. 依赖方向规则

```text
main -> render -> physics -> model -> model/*
                     \-> scene/types (类型)
model/adapters -> scene/types + physics/types  (兼容桥例外)
```

- 上层可依赖下层；下层不得依赖上层。
- `model` 不依赖 `render`。
- `scene` 不依赖 `model`、`physics`、`render`。
- `physics/integrator.ts` 只依赖 `scene/types.Vector2`，保持数学工具属性。

## 4. Golden 与确定性规则

1. `tests/golden/PHYS-001-baseline.json` 是冻结行为，不允许为了“修好”数值而更新。
2. 验证门槛（不固定测试数量）：
   - `npm run typecheck` must exit with code 0.
   - `npm run build` must exit with code 0.
   - `npm test` must exit with code 0.
   - All discovered tests must pass.
   - Test count may increase as coverage grows.
   - Existing tests must not be removed or skipped merely to obtain a passing result.
   - Golden comparison must follow the approved golden policy of the current task.
3. 以下细节是 golden 的一部分，不得顺手修正：
   - `dt = 0.001`、`maxDuration = 20`；
   - `line.slopeAngle` 优先于切线反推角度；
   - 事件后重建状态的顺序；
   - `DETACH_TRACK` / `RECONTACT_TRACK` 的专用二分谓词；
   - 入弧帧约 `1.2e-6 m` 的既有误差。
4. 未在任务书中明确授权时，不改测试、不改 golden、不改参数默认值。

## 5. 领域规则

- 阶段由 `stageGraph` 路由，终止阶段固定为 `landed`、`settled`。
- 事件优先级用于同一步多事件竞争；不得依赖数组顺序隐式决定。
- 单侧约束的 `side` 必须与几何语义一致：圆弧为 `unilateral-inner`，斜面/地面为 `unilateral-outer`。
- `ModelStatePatch` 是事件改变状态的唯一方式；事件不得直接改全局状态。
- 抛体段使用解析积分，不用 RK4；斜面/圆弧使用 RK4。
- 类型中声明的 `spring/tension/drag`、`airResistance` 未实现，不能当作已支持能力写进产品文档。

## 6. 渲染规则

- 展示配置统一放 `RenderConfig`；不要在绘制函数里硬编码颜色、标签或倍速。
- 几何标签从场景坐标派生；`Pi / P0 / C` 的格式由 `config.labels` 提供。
- 帧插值只插值连续量；`stage` 取当前帧，不跨阶段插值。
- 图层开关只影响绘制，不影响仿真结果与 readout 的源数据。

## 7. 文档与任务规则

- 新任务优先写成 `specs/task.schema.json` 可校验的 JSON。
- 必填字段：`task_id`、`workflow_id`、`objective`、`background`、`scope`、`context`、`implementation_plan`、`constraints`、`acceptance_criteria`、`verification`、`approval`、`status`。
- `status` 使用 schema 定义的枚举，不发明新状态。
- AI 不得代替人类做 `approval`；schema 中审批信息只记录状态与 reviewer（TBD 时写 TBD）。
- 交付报告必须包含：changed file list、架构审计、实际测试输出、未决问题、风险、建议下一步。

## 8. 本任务（AI-001）专属禁止项

- 禁止修改 `src/**`。
- 禁止修改 `tests/**` 与 `tests/golden/**`。
- 禁止改产品范围、禁止重构、禁止新建物理引擎。
- 禁止把历史报告中的通过数当作本次结果。
- 禁止 merge；只开 draft PR 供人工检查。
