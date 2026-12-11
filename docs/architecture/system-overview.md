# 系统总览（System overview）

> 本文描述当前源码的模块边界、执行管线、公共接口与构建/测试拓扑。与历史报告冲突时以本文所依据的 `src/` 为准。
>
> Approved specifications define intended behavior. Source code defines current implemented behavior. Neither automatically overrides the other when they conflict.

## 1. 系统形态

- 纯前端静态应用，无后端、无持久化、无登录。
- 入口 `index.html` 加载 `./dist/main.js`；`dist/` 由 `npm run build` 生成，已被 `.gitignore` 忽略。
- `src/main.ts` 只有一行：`mountPage()`。

## 2. 端到端执行序列

```text
浏览器加载 index.html
  -> main.ts: mountPage()
  -> pageRenderer.ts:
       1. buildScene()                         // scene/sceneConfig.ts, validate.ts
       2. simulate(scene, { dt: 0.001 })       // physics/simulator.ts
          -> simulateModel()                  // model/simulator.ts
             -> legacySceneToModelConfig()    // model/adapters.ts
             -> createMotionRegistry()
             -> createEventRegistry()
             -> 主循环：stageGraph + 注册表 + RK4 + 事件二分
             -> ModelSimulationResult
             -> toLegacyResult() -> SimulationResult
       3. buildStaticDrawPlan()                // render/staticScene.ts
       4. new PlaybackController(result)       // render/playback.ts
       5. 绑定控件 / 事件标记 / 图层开关
       6. requestAnimationFrame -> tick + render
```

## 3. 模块职责

| 模块     | 目录             | 实际职责                                                                         | 不负责                   |
| ------ | -------------- | ---------------------------------------------------------------------------- | --------------------- |
| 场景配置   | `src/scene/`   | `DEFAULT_PARAMETERS`、`buildScene()`、`validateScene()`、`PhysicsScene` 与绘制计划类型 | 不模拟、不绘图               |
| 领域模型   | `src/model/`   | 领域类型、motion/force/constraint/event 注册表、事件定位、模型主循环、legacy 适配                  | 不直接操作 DOM             |
| 公共仿真门面 | `src/physics/` | `simulate()` 公共入口、`PhysicsState/SimulationResult` 共享类型、向量/RK4 工具             | 不再实现阶段主循环（已迁移到 model） |
| 渲染与回放  | `src/render/`  | Canvas 静态/动态绘制、帧插值、播放控制、展示配置、页面装配                                            | 不重新计算物理               |
| 应用入口   | `src/main.ts`  | 调用 `mountPage()`                                                             | 无业务逻辑                 |
| 测试     | `tests/`       | A/B/C 验收、E3–E8 重构等价性、golden 回归                                               | 不生成运行时代码              |
| 报告     | `reports/`     | 历史里程碑记录 + AI 审计                                                              | 不作为当前测试证据             |

## 4. 依赖方向

源码 import 关系（类型引用也算）：

```text
main
  -> render/pageRenderer

render/*
  -> scene/types（类型）
  -> physics/types（类型）
  -> physics/simulator（simulate）
  -> render/*（内部）

physics/simulator
  -> scene/types（类型）
  -> physics/integrator
  -> model/simulator

model/simulator
  -> scene/types（类型）
  -> physics/types（类型）
  -> model/*（内部）

model/adapters
  -> scene/types（类型）
  -> physics/types（类型）   // 兼容桥，刻意保留

scene/*
  -> scene/types（内部）
```

规则：

- `render` 可以依赖 `physics` 与 `scene` 类型，但不得反过来被它们依赖。
- `physics/simulator.ts` 是门面，不承载主循环；主循环在 `model/simulator.ts`。
- `model/adapters.ts` 是唯一把 `PhysicsScene`/`PhysicsState` 与模型类型互转的桥。
- `src/model/index.ts` 是 model barrel；其他目录没有 barrel。

## 5. 数据形状在边界上的转换

| 边界         | 输入                              | 输出                                               | 转换点                                    |
| ---------- | ------------------------------- | ------------------------------------------------ | -------------------------------------- |
| 页面 → 场景    | 无（默认参数）                         | `PhysicsScene`                                   | `buildScene()`                         |
| 场景 → 模型    | `PhysicsScene`                  | `ModelSceneConfig`                               | `legacySceneToModelConfig()`           |
| 模型 → 帧     | `ModelPhysicsState`             | `ModelPhysicsState[]` + `ModelSimulationEvent[]` | `runModelSimulation()`                 |
| 模型 → 公共结果  | `ModelSimulationResult`         | `SimulationResult`                               | `toLegacyResult()`                     |
| 公共结果 → 渲染帧 | `SimulationResult` + 时间 t       | `RenderState`                                    | `frameAt()`                            |
| 渲染帧 → 画面   | `RenderState` + `ViewTransform` | Canvas 绘制 / 读数                                   | `drawDynamicScene()`、`updateReadout()` |

## 6. 主循环细节

`runModelSimulation()` 每次迭代：

1. `motions.forStage(state.stageId)` 取当前运动模型。
2. `events.forStage(state.stageId)` 取当前阶段可用事件。
3. 用 `estimateEventTime()` 限制步长 `h = min(dt, safeTime)`。
4. `motion.integrate(q, ctx, h)` 得到候选状态。
5. `eventShouldTrigger()` 判定事件；若无事件则提交帧。
6. 若有事件：按优先级选一个；`DETACH_TRACK` / `RECONTACT_TRACK` 使用二分定位。
7. `event.action(ctx)` 产生 `ModelStatePatch`，`applyPatch()` 应用。
8. 入弧/脱离/撞回时重建下一阶段 `q` 与状态。
9. 记录 `ModelSimulationEvent`，推进时间；遇到终止阶段退出。

迭代上限 1,000,000；20s 内未终止会抛错。

## 7. 注册表装配

| 注册表        | 工厂                               | 当前注册项                                                                                   |
| ---------- | -------------------------------- | --------------------------------------------------------------------------------------- |
| Motion     | `createMotionRegistry(config)`   | `motion.incline`、`motion.circular`、`motion.projectile`、`motion.none`                    |
| Force      | `createForceRegistry(defs)`      | `force.gravity`、`force.normal.incline`、`force.friction.incline`、`force.normal.circular` |
| Constraint | `createConstraintRegistry(defs)` | `constraint.incline`、`constraint.circular`、`constraint.ground`                          |
| Event      | `createEventRegistry()`          | 5 个事件定义，按 `fromStages` 过滤                                                               |

阶段 → 运动映射（`buildStageGraph()`）：

```text
incline    -> motion.incline
circular   -> motion.circular
projectile -> motion.projectile
landed     -> motion.none
settled    -> motion.none
```

## 8. 回放与渲染

- `PlaybackController` 维护 `time / playing / speed`，提供 `play/pause/toggle/reset/step/seek/seekToEvent/tick/snapshot`。
- `frameAt()` 用二分找帧索引并线性插值 `position/velocity/acceleration/forces`；`stage` 取当前帧。
- `buildStaticDrawPlan()` 由场景几何生成坐标轴、斜面、圆弧、地面、标签。
- `buildArrows()` 按图层开关生成 `v/a/mg/N/f` 箭头，长度受 `maxArrowPx=140` 限制。
- `RenderConfig` 可替换颜色、箭头样式、标签格式、倍速白名单、阶段/事件中文名。

## 9. 构建与测试拓扑

| 文件                    | 作用                                                                             |
| --------------------- | ------------------------------------------------------------------------------ |
| `package.json`        | scripts：`build`、`typecheck`、`test`；devDeps：`typescript`、`tsx`、`@types/node`    |
| `tsconfig.json`       | `strict=true`、`noEmit=true`、`moduleResolution=Bundler`、include `src` + `tests` |
| `tsconfig.build.json` | 继承上者，`noEmit=false`、`outDir=dist`、`rootDir=src`、只编译 `src`                      |
| `.gitignore`          | 忽略 `node_modules/`、`dist/`、`*.log`（放行三条 milestone raw log）、`.DS_Store`         |

测试分组：A（9）、B（10）、C（10）、E3（3）、E4（3）、E5（3）、E6（5）、E7（2）、E8（3），合计 48。

## 10. Golden 回归

- 文件：`tests/golden/PHYS-001-baseline.json`。
- 内容：3336 帧、4 事件、6 个 keyframes、坐标系元数据、参数元数据、容差与完整性哈希。
- 哈希输入：`JSON.stringify({ frames, events })`。
- 当前值：`ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3`。
- `tests/milestoneE-step7.test.ts::E7-1` 会重新模拟并逐字节比对；本任务实跑通过。
