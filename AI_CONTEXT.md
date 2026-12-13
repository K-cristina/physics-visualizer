# AI_CONTEXT.md — AI 可读工程入口

> 本文是 AI 可读工程入口：工程实现状态以源码为准；产品方向与已批准使用场景以 `docs/product/northstar.md` 为准；当前代码能力与非目标以 `docs/product/current-mvp.md` 为准。
> 最后核验：2026-12-12。运行时能力以 `src/` 为事实源；测试状态引用时必须注明对应 PR/CI 或验收报告及日期，不得把历史报告写成当前重新实跑结果。

## 1. 仓库与分支

| 项 | 值 |
|---|---|
| 仓库 | `K-cristina/physics-visualizer` |
| 默认分支 | `main` |
| 文档更新基线 | `a0c74214d935beb0907e230e39bd2acdf1f17a2e`（PR #32 合并后 main） |
| 本次工作分支 | `docs/doc-001-current-product-context` |
| 工作目录 | `.`（仓库根目录；不记录本地绝对路径） |
| AI-001 任务性质（历史） | 仅新增工程文档与 schema；该任务的文档-only 限制不是全局规则 |

## 2. 推荐阅读顺序

1. `AI_CONTEXT.md`（本文）：先确认边界、命令与不变量。
2. `docs/product/northstar.md`：已批准的 Northstar 与产品战略（STR-001，长期方向与 Phase 0～4 路线图）。
3. `docs/product/current-mvp.md`：当前 MVP（已实现事实）与 Northstar（长期方向）的区分。
4. `docs/domain/domain-overview.md`：领域语言、类型与阶段/事件语义。
5. `docs/architecture/system-overview.md`：模块边界、执行管线、公共接口。
6. `docs/architecture/architecture-rules.md`：改动约束与验证门槛。
7. `docs/decisions/ADR-001-current-model-boundaries.md`：当前模型边界的决策记录。
8. `reports/ai-workflow/baseline-audit.md`：本次实跑结果、证据与未决问题。
9. `specs/task.schema.json`：后续 AI 任务的结构化规格。

## 3. 当前执行管线

旧版通用 PHYS-001 物理引擎的逻辑管线：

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

独立摩擦力案例链路（不经过上述通用引擎）：

```text
friction.html
  -> src/friction/casePage.ts::mountFrictionPage()
  -> DEFAULT_FRICTION_CONFIG
  -> generateResult() / friction solver / SLIP_START event
  -> FrictionPlaybackController.snapshot()
  -> selectTeachingViewModel()
  -> A 场景 + B/C HUD + D 五条曲线 + E 五步规范解题
  -> KaTeX 公式渲染与 ExactValue 数值格式化
```

两条链路当前是独立入口。PHYS-FRICTION-001 是独立案例实现，不代表通用物理引擎已支持任意摩擦/接触问题。

## 4. 实跑基线（不要引用历史报告替代）

| 验证项 | 证据来源 | 记录结果 |
|---|---:|---|
| `npm ci` | 已由 P2-004-004 分支实跑 | `added 14 packages`；`0 vulnerabilities` |
| `npm run validate:task-specs` | 已由 P2-004-004 分支实跑 | `20 valid`，2 个负向样例被拒 |
| `npm run typecheck` | 已由 P2-004-004 分支实跑 | 通过 |
| `npm run build` | 已由 P2-004-004 分支实跑 | 通过，包含本地 KaTeX 资源复制 |
| `npm test` | 已由 P2-004-004 分支实跑 | `199 / 199 pass` |
| 真实 Chrome E2E | 已由 P2-004-004 分支实跑 | `103 pass / 0 fail / 103 total` |

证据：`reports/friction/PHYS-FRICTION-P2-004-004-report.md`、`reports/friction/P2-004-004-e2e-output.txt`；PR #32。以上是 2026-12-12 的任务分支验收记录，不表示本次 DOC-001 重新执行了这些命令。

环境：Node `v22.23.4`，npm `10.9.9`。

Golden：`tests/golden/PHYS-001-baseline.json`，`schemaVersion=1`，3336 帧、4 事件、模拟时长 `3.3329735580801856 s`，`sha256=ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3`（哈希输入 `JSON.stringify({ frames, events })`；P2-004-004 报告记录本次变更未修改该 Golden）。

## 5. 模块地图

| 目录 | 职责 | 关键文件 |
|---|---|---|
| `src/scene/` | 场景参数、`PhysicsScene` 类型、几何一致性校验 | `sceneConfig.ts`、`types.ts`、`validate.ts` |
| `src/model/` | 领域模型、注册表中的运动/力/约束/事件、模型主循环、兼容适配 | `types.ts`、`simulator.ts`、`adapters.ts`、`motions.ts`、`forces.ts`、`constraints.ts`、`events.ts`、`eventSystem.ts`、`index.ts` |
| `src/physics/` | 公共仿真 API、共享类型、向量/RK4 数学工具 | `simulator.ts`、`types.ts`、`integrator.ts` |
| `src/render/` | 静态绘制计划、帧插值、回放控制、动态图层、展示配置、页面装配 | `pageRenderer.ts`、`staticScene.ts`、`dynamicScene.ts`、`frameInterpolation.ts`、`playback.ts`、`renderConfig.ts` |
| `src/explorer/` | PRODUCT-RESET-001 新增编排层：ProblemSpec / 能力注册表 / 教学模板 / ViewModel 契约，不含物理公式 | `contracts.ts`、`registry.ts`、`capabilities/`、`templates/` |
| `src/main.ts` | 仅调用 `mountPage()` | `main.ts` |
| `src/friction/` | PHYS-FRICTION-001 独立案例链路（解析求解/事件/帧/播放/教学 ViewModel/规范解题/曲线/公式与数值表达） | `casePage.ts`、`config.ts`、`solver.ts`、`events.ts`、`frames.ts`、`playback.ts`、`teachingViewModel.ts`、`solutionSteps.ts`、`solutionRenderer.ts`、`chartSeries.ts`、`chartRenderer.ts`、`mathRenderer.ts`、`exactValue.ts`、`numericFormatter.ts` |
| `tests/` | A/B/C 验收测试与 E3–E8 重构等价性测试、golden 基线 | `milestone*.test.ts`、`frictionThreshold.test.ts`、`golden/` |
| `docs/` | 已批准 Northstar 与产品战略 + 架构/领域/产品事实文档 + MAP-001 课程/机制地图 | `product/northstar.md`、`product/current-mvp.md`、`product/curriculum-knowledge-map.md`、`product/curriculum-mechanism-crosswalk.md`、`domain/physics-mechanism-map.md`、`architecture/*` |
| `research/` | 研究资产：PHYS-FRICTION-001 标准测试案例 | `friction-model/PHYS-FRICTION-001.md` |
| `reports/` | 历史里程碑报告 + 本次 AI 审计报告 | `reports/ai-workflow/baseline-audit.md`、`reports/friction/*` |
| `specs/` | AI 任务规格 schema 与任务卡 | `task.schema.json`、`tasks/MAP-001-high-school-physics-maps.json`（in_progress） |

## 6. 关键不变量

- 通用物理引擎当前仍以单场景 `PHYS-001`、单物体 `block_001` 为基线；页面调用 `buildScene()` 时无参数覆盖。
- `PHYS-FRICTION-001` 是 `src/friction/` 下的独立固定案例，默认参数集中于 `config.ts`，标准仿真窗口 0–4 s；不是通用引擎任意场景能力。
- 坐标系 `world-xy-y-up`，原点 `P0=(0,0)`，y 轴向上，SI 单位；Canvas 只做 `screenY = originY - scale*y` 的呈现翻转。
- 阶段共 5 个：`incline`、`circular`、`projectile`、`landed`、`settled`。终止阶段为 `landed`、`settled`。
- 事件共 5 类：`ENTER_CIRCULAR_TRACK`、`DETACH_TRACK`、`RECONTACT_TRACK`、`EXIT_TRACK_END`、`LANDING`。
- 脱离条件为圆弧支持力 `N <= 0`；撞回时投影掉法向速度（完全非弹性法向处理）；落地与滑回终点均终止。
- 求解标识 `RK4 + bisection + recontact`；默认 `dt=0.001`，`maxDuration=20`。
- Golden 基线受保护：任何 golden 变更均须遵循当前任务批准的 golden policy 并取得人工审批；AI-001 任务自身不允许改 golden。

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
| `mountFrictionPage()` | `src/friction/casePage.ts` | 装配 PHYS-FRICTION-001 独立教学工作台 |
| `FrictionPlaybackController` | `src/friction/playback.ts` | 摩擦力案例播放、暂停、逐帧、倍速与事件跳转 |
| `selectTeachingViewModel()` | `src/friction/teachingViewModel.ts` | 从唯一播放快照派生 A/B/C/D/E 共用教学状态 |
| `buildSolutionSteps()` / `renderSolutionHtmlFromModel()` | `src/friction/solutionSteps.ts` / `solutionRenderer.ts` | 五步规范解题模型与展示 |
| `renderFormula()` | `src/friction/mathRenderer.ts` | KaTeX 公式渲染、安全校验与可读降级 |
| `formatExactText()` / `formatExactLatex()` | `src/friction/numericFormatter.ts` | 精确值、近似值及公式格式化 |

## 8. AI Change Policy

### General Rules

- Changes to `src/`, `tests/`, and `tests/golden/` are allowed when explicitly included in an approved Task Specification.
- Runtime changes must include relevant tests and verification results.
- No unrelated refactoring is allowed.
- AI must not independently change product scope, public contracts, or approved architecture.
- Unknown information must be marked `TBD`; do not infer product decisions.
- New tasks should be written as JSON validated by `specs/task.schema.json` before implementation.

### Golden Baseline Protection

- Golden baselines are protected by default.
- Any golden baseline change requires explicit human approval.
- Approved changes must include physical reasoning, expected behavior changes, and regression evidence.
- Frozen behaviors, including the existing `~1.2e-6 m` entry-event offset, must not be “fixed” without approval.

### Task-Specific Restrictions

- Documentation-only tasks must not modify runtime source code or existing tests.
- Every task must obey its own approved scope.
- Task restrictions must not become permanent global engineering restrictions.
- AI-001 was documentation-only; that constraint does not apply to future DEV tasks unless approved again.

### Conflict resolution

Conflict handling follows the `Conflict Resolution Rules` in `docs/architecture/architecture-rules.md`: source code describes current runtime behavior, approved specifications describe intended behavior, and historical reports describe past states. Discrepancies must be reported with evidence and changed only within an approved task scope.

### Implementation notes (not policy)

- Do not treat declared-but-unregistered `spring / tension / drag` force kinds as implemented capabilities.
- Do not treat the `airResistance` configuration field as an active drag model.
- Do not use historical reports as evidence of current test success; re-run the verification commands.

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
| 产品 Northstar、目标用户、路线图 | **已批准**：`docs/product/northstar.md`（STR-001）；2026-12-12 补充错题优先场景：学生提交的是自己想不通的题目，首先验证讲解准确性、清晰度与信任，再开展迁移验证；通用题目提交/导入能力尚未实现 |
| 当前产品阶段 | Phase 0 技术可行性验证已完成；处于 Phase 1 学习价值验证准备/执行阶段。P2-004 是界面与数据流工程验收，不等于学习效果验证 |
| 是否开放参数编辑 / 多题目切换 UI | Phase 4 规划中（见 northstar.md）；当前 Phase 1 不实现 |
| CI / PR 模板 / 审批流 | CI 已实现（`.github/workflows/ci.yml`）；PR 模板 / 审批人 TBD |
| `specs/task.schema.json` 的版本治理策略 | TBD：本次只建立 v1 结构 |
