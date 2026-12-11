# AI_CONTEXT.md — AI 可读工程入口

> 任务：AI-001。本文只描述**当前已实现的事实**，不新增产品决策，不修改运行时代码。
> 最后核验：2026-12-11。唯一事实来源是 `src/`；历史报告仅作为历史记录，不作为当前测试通过的证据。

## 1. 仓库与分支

| 项 | 值 |
|---|---|
| 仓库 | `K-cristina/physics-visualizer` |
| 默认分支 | `main` |
| 基线提交 | `3b72c7e110387180e3ae6033788fd3f55d86fe94` |
| 本次工作分支 | `chore/ai-engineering-context-v1` |
| 本地工作区 | `/Users/tinakuang/physics-visualizer`（原本无 `.git`，审计时从远端 `main` 克隆对照，内容一致，仅多 `.DS_Store`） |
| 本任务性质 | 仅新增工程文档与 schema；不改 `src/`、不改测试、不改 golden |

## 2. 推荐阅读顺序

1. `AI_CONTEXT.md`（本文）：先确认边界、命令与不变量。
2. `docs/product/current-mvp.md`：当前 MVP 与 Northstar（TBD）的区分。
3. `docs/domain/domain-overview.md`：领域语言、类型与阶段/事件语义。
4. `docs/architecture/system-overview.md`：模块边界、执行管线、公共接口。
5. `docs/architecture/architecture-rules.md`：改动约束与验证门槛。
6. `docs/decisions/ADR-001-current-model-boundaries.md`：当前模型边界的决策记录。
7. `reports/ai-workflow/baseline-audit.md`：本次实跑结果、证据与未决问题。
8. `specs/task.schema.json`：后续 AI 任务的结构化规格。

## 3. 当前执行管线

任务书给出的逻辑管线：

```text
PhysicsScene
  -> legacySceneToModelConfig
  -> ModelSceneConfig
  -> stageGraph
  -> motion / force / constraint / event models
  -> ModelSimulationResult
  -> Renderer
```

源码中的精确边界需要额外注意：`runModelSimulation()` 产出 `ModelSimulationResult`，`simulateModel()` 通过 `toLegacyResult()` 转成 `SimulationResult`，公共 `simulate()` 与渲染层实际消费的是后者。

```text
index.html
  -> src/main.ts
  -> render/pageRenderer.ts::mountPage()
  -> scene/sceneConfig.ts::buildScene() -> PhysicsScene（含 validateScene）
  -> physics/simulator.ts::simulate()
  -> model/simulator.ts::simulateModel()
  -> model/adapters.ts::legacySceneToModelConfig() -> ModelSceneConfig
  -> stageGraph -> motions / forces / constraints / events registries
  -> ModelSimulationResult
  -> toLegacyResult() -> SimulationResult
  -> staticScene.ts / playback.ts / dynamicScene.ts -> Canvas
```

## 4. 实跑基线（不要引用历史报告替代）

| 命令 | 退出码 | 实际结果 |
|---|---:|---|
| `npm ci` | 0 | `added 7 packages, and audited 8 packages in 2s`；`found 0 vulnerabilities` |
| `npm run typecheck` | 0 | `tsc -p tsconfig.json`，无错误 |
| `npm run build` | 0 | `tsc -p tsconfig.build.json`，输出 `dist/` |
| `npm test` | 0 | `tests 48`、`pass 48`、`fail 0`、`skipped 0`、`duration_ms 758.157542` |

环境：Node `v22.23.4`，npm `10.9.9`。

Golden：`tests/golden/PHYS-001-baseline.json`，`schemaVersion=1`，3336 帧、4 事件、模拟时长 `3.3329735580801856 s`，`sha256=ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3`（哈希输入 `JSON.stringify({ frames, events })`，本次重新计算一致）。

## 5. 模块地图

| 目录 | 职责 | 关键文件 |
|---|---|---|
| `src/scene/` | 场景参数、`PhysicsScene` 类型、几何一致性校验 | `sceneConfig.ts`、`types.ts`、`validate.ts` |
| `src/model/` | 领域模型、注册表中的运动/力/约束/事件、模型主循环、兼容适配 | `types.ts`、`simulator.ts`、`adapters.ts`、`motions.ts`、`forces.ts`、`constraints.ts`、`events.ts`、`eventSystem.ts`、`index.ts` |
| `src/physics/` | 公共仿真 API、共享类型、向量/RK4 数学工具 | `simulator.ts`、`types.ts`、`integrator.ts` |
| `src/render/` | 静态绘制计划、帧插值、回放控制、动态图层、展示配置、页面装配 | `pageRenderer.ts`、`staticScene.ts`、`dynamicScene.ts`、`frameInterpolation.ts`、`playback.ts`、`renderConfig.ts` |
| `src/main.ts` | 仅调用 `mountPage()` | `main.ts` |
| `tests/` | A/B/C 验收测试与 E3–E8 重构等价性测试、golden 基线 | `milestone*.test.ts`、`golden/` |
| `reports/` | 历史里程碑报告 + 本次 AI 审计报告 | `reports/ai-workflow/baseline-audit.md` |
| `specs/` | AI 任务规格 schema | `task.schema.json` |

## 6. 关键不变量

- 单场景 `PHYS-001`、单物体 `block_001`；页面调用 `buildScene()` 时无参数覆盖。
- 坐标系 `world-xy-y-up`，原点 `P0=(0,0)`，y 轴向上，SI 单位；Canvas 只做 `screenY = originY - scale*y` 的呈现翻转。
- 阶段共 5 个：`incline`、`circular`、`projectile`、`landed`、`settled`。终止阶段为 `landed`、`settled`。
- 事件共 5 类：`ENTER_CIRCULAR_TRACK`、`DETACH_TRACK`、`RECONTACT_TRACK`、`EXIT_TRACK_END`、`LANDING`。
- 脱离条件为圆弧支持力 `N <= 0`；撞回时投影掉法向速度（完全非弹性法向处理）；落地与滑回终点均终止。
- 求解标识 `RK4 + bisection + recontact`；默认 `dt=0.001`，`maxDuration=20`。
- Golden 基线受保护：任何运行时改动都必须重新计算哈希并解释差异；本任务不允许改 golden。

## 7. 公共入口

| 入口 | 文件 | 用途 |
|---|---|---|
| `buildScene(overrides?)` | `src/scene/sceneConfig.ts` | 构造并校验 `PhysicsScene` |
| `simulate(scene, options?)` | `src/physics/simulator.ts` | 公共仿真 API，委托模型层 |
| `runModelSimulation(scene, options?)` | `src/model/simulator.ts` | 模型主循环，返回 `ModelSimulationResult` |
| `simulateModel(scene, options?)` | `src/model/simulator.ts` | 转回旧 `SimulationResult` 的兼容入口 |
| `createMotionRegistry` / `createForceRegistry` / `createConstraintRegistry` / `createEventRegistry` | `src/model/*.ts` | 按场景装配领域模型 |
| `mountPage(config?)` | `src/render/pageRenderer.ts` | 页面装配与动画循环 |
| `PlaybackController` | `src/render/playback.ts` | 播放、暂停、倍速、逐帧、事件跳转 |
| `DEFAULT_RENDER_CONFIG` | `src/render/renderConfig.ts` | 颜色、箭头、标签、倍速白名单 |

## 8. AI 改动约束

必须遵守：

- 不改 `src/` 下任何文件；不改现有测试；不改 `tests/golden/`。
- 不新增物理引擎；不把 Historical report 当作当前验证结果。
- 文档与源码冲突时，以源码为准；未知信息写 `TBD`，不要推测产品决策。
- 新增任务应优先写 `specs/task.schema.json` 定义的 JSON，并经校验后再实施。

禁止：

- 顺手修 golden 中的 `1.2e-6 m` 入弧误差；这是冻结行为。
- 把类型中声明但未注册的 `spring / tension / drag` 当成已实现能力。
- 把 `airResistance` 配置字段当成已生效的阻力模型。

## 9. 复现命令

```bash
npm ci
npm run typecheck
npm run build
npm test
```

## 10. 未知 / TBD

| 项 | 状态 |
|---|---|
| 产品 Northstar、目标用户、路线图 | TBD：仓库内无证据 |
| 是否开放参数编辑 / 多题目切换 UI | TBD：需要产品决策 |
| CI / PR 模板 / 审批流 | TBD：仓库内无 `.github/` 配置 |
| `specs/task.schema.json` 的版本治理策略 | TBD：本次只建立 v1 结构 |
