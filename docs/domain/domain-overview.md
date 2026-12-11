# 领域总览（Domain overview）

> 本文描述 `src/scene/`、`src/physics/`、`src/model/`、`src/render/` 中实际出现的领域概念与接口。类型名与字段名保持源码原样。

## 1. 领域语言

| 术语 | 含义 |
|---|---|
| Scene | 一道物理题的静态配置；源码旧侧为 `PhysicsScene`，模型侧为 `ModelSceneConfig` |
| Body | 被模拟的物体；当前只有一个 `block_001` |
| Geometry | 直线斜面 `line`、圆弧 `circle`、地面 `ground` |
| Constraint | 接触约束；当前支持 `line`、`circle`、`ground`，并区分单侧内外接触 |
| Force | 可注册计算的力；已实现重力、斜面支持力、斜面摩擦、圆弧支持力 |
| Motion | 某阶段的积分方式；已实现 `incline`、`circular`、`projectile`、`none` |
| Stage | 运行时阶段；`stageGraph` 把阶段路由到 motion |
| Event | 阶段边界；带 `guard`、`condition`、`locate`、`action`、优先级 |
| Frame | 某一时刻的完整物理状态快照 |
| Golden baseline | 冻结的帧/事件集合，用 SHA-256 保护行为等价性 |
| RenderState | 渲染层从 `SimulationFrame` 派生的只读快照 |

## 2. 坐标系与单位

来源：`tests/golden/PHYS-001-baseline.json.coordinateSystem` 与 `src/model/adapters.ts::buildFrame()`。

| 项 | 值 |
|---|---|
| id | `world-xy-y-up` |
| 维度 | 2 |
| 原点 | `P0`，圆弧入口，世界坐标 `(0, 0)` |
| x 轴 | `(1, 0)`，向右 |
| y 轴 | `(0, 1)`，向上 |
| 角度 | 逆时针为正，绕圆心从 +x 轴量起，单位 rad |
| 单位 | 长度 m、质量 kg、时间 s、力 N、能量 J |
| 重力 | `(0, -9.8)` |
| 地面 | `y = 0` |
| Canvas 变换 | `screenX = originX + scale*x`；`screenY = originY - scale*y` |

注意：`groundY = 0` 与 `P0` 同高，圆弧最低点在地面以下，这是既有设定，不能“顺手修正”。

## 3. 阶段与事件

| 阶段 | 含义 | 进入事件 | 退出事件 / 终态 |
|---|---|---|---|
| `incline` | 斜面下滑 | 初始阶段 | `ENTER_CIRCULAR_TRACK` |
| `circular` | 圆弧运动 | `ENTER_CIRCULAR_TRACK` / `RECONTACT_TRACK` | `DETACH_TRACK` / `EXIT_TRACK_END` |
| `projectile` | 抛体飞行 | `DETACH_TRACK` | `RECONTACT_TRACK` / `LANDING` |
| `landed` | 已落地 | `LANDING` | 终止 |
| `settled` | 已沿轨道滑回 | `EXIT_TRACK_END` | 终止 |

事件语义：

| 事件 | 触发条件 | 动作 |
|---|---|---|
| `ENTER_CIRCULAR_TRACK` | 斜面弧长 `s >= length` | 激活圆弧约束、停用斜面约束，切到 `circular` |
| `DETACH_TRACK` | 圆弧支持力 `N <= 0` 且 `sin(theta)>0` 且上一帧沿正向运动 | 解除圆弧约束，`N=0`、法向力清零，切到 `projectile` |
| `RECONTACT_TRACK` | 抛体圆残差由负变非负且角度在轨道区间 | 投影掉法向速度，激活圆弧约束，切回 `circular` |
| `EXIT_TRACK_END` | 正向到 `endAngle` 或反向到 `startAngle` | 切到 `settled` 并终止 |
| `LANDING` | 抛体时间达到落地解 | 把 y 钳到 `groundY`，切到 `landed` 并终止 |

事件定位：`estimateTime()` 给出安全步长上界；`locateEventTime()` 用二分（默认 48 次）定位；`DETACH_TRACK` 与 `RECONTACT_TRACK` 在模型主循环中使用专门的定位谓词以保持 golden 行为。

## 4. 默认场景参数

来源：`src/scene/sceneConfig.ts::DEFAULT_PARAMETERS`。

| 参数 | 默认值 |
|---|---|
| `gravity` | `9.8` |
| `mass` | `1` |
| `inclineLength` | `4` |
| `inclineAngleDeg` | `30` |
| `friction` | `0` |
| `radius` | `2` |
| `centerX` / `centerY` | `1` / `Math.sqrt(3)` |
| `startAngleDeg` / `endAngleDeg` | `-120` / `30` |
| `direction` | `1` |
| `airResistance` | `false`（声明存在，未接入动力学） |
| `groundY` | `0` |
| `initialSpeed` | `0` |
| `displayEndAngleDeg` | `30`（仅影响绘制圆弧显示范围） |

## 5. 场景与展示接口（`src/scene/types.ts`）

| 接口 | 关键字段 / 说明 |
|---|---|
| `Vector2` | `{ x, y }` |
| `InclineConfig` | `length`、`angle`（rad）、`friction` |
| `CircularTrackConfig` | `radius`、`center`、`startAngle`、`direction: 1 | -1`、可选 `endAngle` |
| `EnvironmentConfig` | `airResistance`、`groundY` |
| `DerivedGeometry` | `inclineStart`、`inclineEnd`、`entryTangent`、`slopeNormal`、`displayEndAngle` |
| `PhysicsScene` | `id`、`gravity`、`object`、`incline`、`circularTrack`、`environment`、`initial`、`derived` |
| `ViewTransform` | `scale`、`origin`、`toScreen(point)` |
| `StaticDrawPlan` | `view`、`incline`、`arc`、`groundScreenY`、`objectStart`、`axes`、`labels` |

## 6. 公共仿真接口（`src/physics/types.ts`）

| 接口 / 类型 | 关键字段 / 说明 |
|---|---|
| `StageName` | `incline | circular | projectile | landed | settled` |
| `EventType` | `ENTER_CIRCULAR_TRACK | DETACH_TRACK | RECONTACT_TRACK | EXIT_TRACK_END | LANDING` |
| `PhysicsState` | `time`、`position`、`velocity`、`acceleration`、`stage`、`forces` |
| `SimulationFrame` | 继承 `PhysicsState`，表示一帧 |
| `SimulationEvent` | `id`、`type`、`time`、`position`、`velocity`、`previousStage`、`nextStage` |
| `SimulationResult` | `frames`、`events`、`meta:{ dt, duration, solver }` |
| `InclineVars` | `{ s, v }` |
| `CircularVars` | `{ theta, v, dir, N }` |
| `ProjectileVars` | `{ t, x0, y0, vx0, vy0 }` |
| `StageVars` | 上述三者的联合 |
| `StepResult` | `{ vars, state }` |
| `SimulationOptions` | `dt?`、`maxDuration?` |

`PhysicsState.forces` 为 `{ gravity, normal?, friction? }`；缺失字段表示该阶段不施加该力。

## 7. 模型领域接口（`src/model/types.ts`）

### 7.1 状态与场景

| 接口 | 关键字段 / 说明 |
|---|---|
| `ModelVec2` | `{ x, y }` |
| `ModelUnitSystem` | 当前仅 `"SI"` |
| `ModelFrame` | `id`、`origin`、`basis`、`gravityDirection`、`units`、`anchorReason`、`ambiguous`、可选 `candidates` |
| `ModelBody` | `id`、`mass`、`position`、`velocity`、`acceleration` |
| `ModelPhysicsState` | `time`、`body`、`stageId`、`q`、`activeConstraints`、`forces`、`scalars` |
| `ModelGeometryDef` | `line` / `circle` / `ground` 三种变体；`line` 含可选 `slopeAngle` 用于 golden 位级一致 |
| `ModelForceDef` | `id`、`kind`、`dependsOn`、可选 `coefficient`、`description` |
| `ModelConstraintDef` | `id`、`kind`、`side`、`geometryId`；`side` 为 `unilateral-inner` / `unilateral-outer` / `bilateral` |
| `ModelStageDef` | `id`、`motionId`、`forceIds`、`constraintIds`、`eventIds` |
| `ModelEventDef` | `id`、`type`、`priority`、`fromStages`、可选 `description` |
| `ModelSceneConfig` | `id`、`units`、`frame`、`environment`、`bodies`、`geometry`、`forces`、`constraints`、`initial`、`stageGraph`、`events` |
| `ModelContext` | `time`、`state`、`scene`、`q`、`geometry`、可选 `previous` |
| `ModelPreviousContext` | `{ state, q }`，用于检测跨步事件 |
| `ModelStepResult` | `{ q, state }` |

### 7.2 领域模型契约

| 接口 | 契约 |
|---|---|
| `ModelForceModel` | `id`、`kind`、`dependsOn`、`evaluate(ctx)`、可选 `potentialEnergy(ctx)` |
| `ModelConstraintModel` | `toWorld(q,ctx)`、`tangentAt`、`normalAt`、`reaction`、`residual`、`isWithinDomain` |
| `ModelMotionModel` | `coords`、`initialize`、`derivative`、`integrate(q,ctx,h)`、`toWorld` |
| `ModelEventProbe` | `integrate(h)`、`hasEvent(result)`，供二分定位 |
| `ModelStatePatch` | 可选 `position`、`velocity`、`activeConstraints`、`stageId`、`scalars`、`forces`、`terminate` |
| `ModelEventModel` | `guard(ctx)`、`condition(ctx)`、`locate(probe,h,iterations?)`、`action(ctx)`、可选 `estimateTime(ctx)` |
| `ModelSimulationEvent` | `id`、`type`、`time`、`position`、`velocity`、`previousStage`、`nextStage` |
| `ModelSimulationResult` | `frames`、`events`、`meta:{ dt, duration, solver, tolerance }` |

## 8. 渲染接口（`src/render/`）

| 接口 | 关键字段 / 说明 |
|---|---|
| `RenderState` | `time`、`position`、`velocity`、`acceleration`、`stage`、`forces`；由 `frameAt()` 插值得到 |
| `LayerOptions` | `trail`、`velocity`、`acceleration`、`forces` |
| `ArrowSpec` | `from`、`to`、`color`、`label`、`magnitude` |
| `PlaybackSnapshot` | `time`、`playing`、`speed`、`frame`、`frameIndex` |
| `ArrowStyle` | `scale`、`color`、`label` |
| `RenderConfig` | `labels`、`colors`、`arrowStyles`、`maxArrowPx`、`allowedSpeeds`、`stageLabels`、`eventLabels` |

## 9. 领域不变量

- 模型层是仿真的执行主体；`src/physics/` 保留公共 API 与共享类型。
- `stageGraph` 决定阶段到 motion 的路由，不在主循环里 `switch(stage)`。
- 力与约束通过注册表按 `ModelSceneConfig` 装配；未注册的 id 必须抛错。
- `line.slopeAngle` 优先于从切线反推角度，以保持 golden 位级一致。
- 当前已注册：`force.gravity`、`force.normal.incline`、`force.friction.incline`、`force.normal.circular`；未注册弹簧/拉力/阻力。
- 当前已注册约束：`constraint.incline`、`constraint.circular`、`constraint.ground`。
- 终止阶段集合：`landed`、`settled`；模拟 20s 未终止会抛错。
- Golden 容差：`frameTimeEpsilon=1e-12`、`goldenNumericEpsilon=1e-6`、`energyMaxError=1e-5`。
