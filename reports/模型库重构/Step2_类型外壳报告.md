# Milestone E 7.2 第 2 步 — 类型外壳报告

> 状态：**待检查**。本次只加接口与适配器，未接入主循环，未改任何物理计算。

## 1. 做了什么

新增 `src/model/`：

| 文件 | 内容 |
|---|---|
| `types.ts` | 定义 `ModelVec2`、`ModelFrame`、`ModelBody`、`ModelPhysicsState`、`ModelSceneConfig`、`ForceModel`、`ConstraintModel`、`MotionModel`、`EventModel`、`StatePatch`、`SimulationResult` 等统一接口 |
| `adapters.ts` | `legacySceneToModelConfig()`、`legacyStateToModelState()`、`modelStateToLegacyState()` |
| `index.ts` | 统一导出 |

这些文件目前**没有被 `main.ts` 或 `simulator.ts` 引用**，因此不会改变页面行为。

## 2. 适配器映射

| 旧结构 | 新结构 | 说明 |
|---|---|---|
| `PhysicsScene.derived.inclineEnd` | `frame.origin` | 从几何派生 P0，不写死 `(0,0)`；实测为 `(4.44e−16, −2.22e−16)` |
| `gravity` | `frame.gravityDirection = (0,−1)` | y 轴指向重力反方向 |
| `object.mass/id` | `bodies[0]` | 单物体扁平结构，符合已确认的 Q1 |
| `incline` 几何 | `geometry.incline`（line） | 含 from/to/tangent/normal |
| `circularTrack` | `geometry.circularTrack`（circle） | 含 center/radius/startAngle/endAngle/direction |
| `groundY` | `geometry.ground` | 地面高度约束 |
| 三个 stage 的力 | 4 个 `ForceDef` | gravity / normal.incline / friction.incline / normal.circular |
| 隐含约束 | 3 个 `ConstraintDef` | 斜面 unilateral-outer、圆弧 unilateral-inner、地面 unilateral-outer |
| `StageName` | 5 个 `ModelStageDef` | incline / circular / projectile / landed / settled |
| `EventType` | 5 个 `ModelEventDef` | 含 priority、fromStages、说明 |

适配器明确保留当前符号约定：斜面法向沿用 `slopeNormal`，圆弧法向指向圆心。这一步只做映射，不修正这些约定。

## 3. 验证结果

| 检查项 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `npm run build` | 通过 |
| `npm test` | **29/29 通过，0 失败** |
| 当前代码重新模拟的 frames/events SHA-256 | `ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3` |
| 与第 1 步基线一致 | 是 |
| 旧状态 → 新状态 → 旧状态往返 | 3,336 帧，**0 失败** |

## 4. 当前工作区状态

- 新增：`src/model/`（未跟踪）
- 新增：`tests/golden/`（未跟踪，第 1 步产物）
- 新增：`reports/模型库重构/基线冻结报告.md`、`reports/模型库重构/Step2_类型外壳报告.md`（未跟踪）
- 更新：`tests/milestone-C-raw.log`（重跑测试刷新）
- 未提交 Git

## 5. 下一步

等你检查通过后，才进入第 3 步：`eventSystem` 参数化。本步不动主循环，不为接口调整任何物理结果。
