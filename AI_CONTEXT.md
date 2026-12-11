# AI_CONTEXT.md — AI 可读工程入口

> 工程入口由 AI-001 建立，AI-002 / AI-003 增补。本文只描述**当前已实现或已建立的事实**，不新增产品决策。
> 最后核验：2026-12-11。运行时事实的唯一来源是 `src/`；规格事实以已批准规格为准；历史报告仅作为历史记录，不作为当前测试通过的证据。

## 1. 仓库与分支

| 项 | 值 |
|---|---|
| 仓库 | `K-cristina/physics-visualizer` |
| 默认分支 | `main` |
| 基线提交 | `95b0a1086e636e5ad0604fe29bfe1993ef10ea66`（AI-002 合并提交） |
| 本次工作分支 | `spec/ai-workflow-v1` |
| 工作目录 | `.`（仓库根目录；不记录本地绝对路径） |
| AI-001 任务性质（历史） | 仅新增工程文档与 schema；该任务的文档-only 限制不是全局规则 |

## 2. 推荐阅读顺序

1. `AI_CONTEXT.md`（本文）：先确认边界、命令与不变量。
2. `docs/product/current-mvp.md`：当前 MVP 与 Northstar（TBD）的区分。
3. `docs/domain/domain-overview.md`：领域语言、类型与阶段/事件语义。
4. `docs/architecture/system-overview.md`：模块边界、执行管线、公共接口。
5. `docs/architecture/architecture-rules.md`：改动约束与验证门槛。
6. `docs/decisions/ADR-001-current-model-boundaries.md`：当前模型边界的决策记录。
7. `reports/ai-workflow/baseline-audit.md`：AI-001 实跑结果、证据与未决问题。
8. `specs/task.schema.json`：AI 任务规格的统一 Schema。
9. `reports/ai-workflow/AI-002-report.md`：CI 质量门禁、Golden 平台约束与分支保护证据。
10. `docs/ai-work-system/workflow-specification-standard.md`：AI Work System 规范层标准。
11. `specs/workflows/index.json`：六种 Workflow 的入口目录与交接关系。
12. `specs/workflow.schema.json`：Workflow Specification 的统一 Schema。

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
| `specs/` | AI 任务规格、Workflow 规格与目录 | `task.schema.json`、`workflow.schema.json`、`workflows/index.json`、`tasks/` |
| `scripts/` | 规格校验器 | `validate-task-specs.mjs`、`validate-workflow-specs.mjs` |
| `.github/workflows/` | CI 质量门禁 | `ci.yml` |

## 6. 关键不变量

- 单场景 `PHYS-001`、单物体 `block_001`；页面调用 `buildScene()` 时无参数覆盖。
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

## 9. AI Work System

### 入口与读取规则

- 规范层标准：`docs/ai-work-system/workflow-specification-standard.md`
- Workflow 目录：`specs/workflows/index.json`
- 统一 Schema：`specs/workflow.schema.json`
- 六份已批准规格：`specs/workflows/*.json`（不含 `index.json`），v1.0.0 于 2026-12-11 经用户人工批准
- 自动校验：`npm run validate:workflow-specs`
- Task 规格仍使用 `specs/task.schema.json` 与 `npm run validate:task-specs`

读取顺序：先看 Workflow 目录确定候选模式，再读取对应 JSON 规格的步骤、Gate、输入、输出与交接规则；最后按 Handoff Payload 传递事实、约束和决策。`AI_CONTEXT.md` 只是入口索引，不复制六份 Workflow 全文。

### 六种工作模式 ID

| ID | 名称 | 职责摘要 |
|---|---|---|
| `CON-001` | Idea Clarification | 澄清问题与目标 |
| `RES-001` | Research & Evidence | 研究并建立可追溯证据 |
| `ANA-001` | Analysis & Decision | 比较选项并形成建议 |
| `DES-001` | Solution Design | 产品、系统和方案设计 |
| `EXE-001` | Execution & Delivery | 执行批准的任务并交付 |
| `REV-001` | Review & Learning | 审查结果与沉淀经验 |

### 概念边界

- `Workflow Specification`：定义**一类工作应该如何执行**。
- `Task Specification`：定义**一次具体工作要完成什么**；每个 Task 必须声明一个明确的主要 Workflow，其他 Workflow 只能作为补充阶段记录。
- `Playbook`：定义具体操作方法、技巧和步骤细节。
- `Agent`：执行 Workflow 的智能主体；可调用 Tool 并产出 Artifact，但不能自我批准重大决策。
- `Tool`：Agent 可调用的具体能力，例如文件读取、测试执行或 API 调用。
- `Artifact`：Workflow 产出的成果，例如 Problem Statement、Design Spec、PR 或 Review Verdict。

Workflow 是流程控制规范，不是 Prompt 集合；Task 是 Workflow 的一次具体执行实例。一个 Workflow 可跨项目复用，一个 Task 可经历多个 Workflow，Workflow 之间允许循环和返回。

### 状态、审批与交接规则

- 六种 Workflow v1.0.0 当前均为 `approved`，已由用户于 2026-12-11 人工批准；只有人类可以把 `draft` 批准为 `approved`。
- 批准仅覆盖当前版本；职责边界、Gate、审批策略、交接结构和语义变更仍需单独人工批准。
- Agent 不得把自己的建议写成已批准决策；重大决策、Golden 变更和最终审查批准归人类所有。
- 变更职责边界、Decision Gate、审批策略或交接结构需要单独人工批准。
- 交接必须携带全部 10 个 Handoff Payload 字段：`project_context`、`current_objective`、`confirmed_facts`、`assumptions`、`decisions`、`constraints`、`artifacts`、`open_questions`、`approval_status`、`recommended_next_workflow`。
- 不允许交接时丢失已确认事实、约束和决策；缺少必要输入时应返回对应 Workflow，而不是猜测。

## 10. 复现命令

```bash
npm ci
npm run typecheck
npm run build
npm test
npm run validate:task-specs
npm run validate:workflow-specs
```

## 11. 未知 / TBD

| 项 | 状态 |
|---|---|
| 产品 Northstar、目标用户、路线图 | TBD：仓库内无证据 |
| 是否开放参数编辑 / 多题目切换 UI | TBD：需要产品决策 |
| PR 模板与人工审批流 | TBD：仓库内无 PR 模板；合并审批仍需人工复审 |
| `specs/task.schema.json` 的版本治理策略 | TBD：当前只建立 v1 结构 |
| 六种 Workflow 的正式批准 | 已完成：v1.0.0 于 2026-12-11 经用户人工批准；未来语义变更仍需重新批准 |
| `macos-latest` runner 偏差与 `enforce_admins=false` | TBD：见 `reports/ai-workflow/AI-002-report.md`，等待人工确认 |
