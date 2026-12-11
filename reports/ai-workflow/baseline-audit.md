# AI-001 baseline audit

- 日期：2026-12-11
- 执行者：WorkBuddy AI
- 任务：AI-001 — Establish AI-Readable Engineering Baseline
- 仓库：`K-cristina/physics-visualizer`
- 基线提交：`3b72c7e110387180e3ae6033788fd3f55d86fe94`（远端 `main`）
- 工作分支：`chore/ai-engineering-context-v1`
- PR：https://github.com/K-cristina/physics-visualizer/pull/5 （draft，未合并）

## 1. 审计方法

本次没有把历史报告当作当前验证证据。实际动作：

1. 检查本地工作区 `/Users/tinakuang/physics-visualizer`：目录存在，但**不是 Git 仓库**。
2. 从 GitHub 克隆 `main` 到临时目录 `/tmp/physics-visualizer-ai001`，与本地工作区逐文件比对。
3. 差异仅为本地多出的 `.DS_Store`；`src/`、`tests/`、`reports/`、`package*.json`、`tsconfig*.json`、`index.html` 完全一致。
4. 在本地工作区按任务书顺序实际执行四条命令，并记录退出码与关键输出。
5. 阅读 `src/scene/`、`src/model/`、`src/physics/`、`src/render/`、`tests/`、`reports/`、`package.json`、`tsconfig.json`、`tsconfig.build.json` 与 golden 元数据。
6. 新增文档与 schema；PR 在远端克隆中从 `main` 切分支提交。

本地工作区因 `npm ci` / `npm run build` 生成 `node_modules/` 与 `dist/`，两者均被 `.gitignore` 忽略，不是交付变更。

## 2. 实际命令结果

环境：Node `v22.23.4`，npm `10.9.9`。

| 命令 | 退出码 | 实际输出摘要 |
|---|---:|---|
| `npm ci` | 0 | `added 7 packages, and audited 8 packages in 2s`；`found 0 vulnerabilities` |
| `npm run typecheck` | 0 | `tsc -p tsconfig.json`；无诊断输出 |
| `npm run build` | 0 | `tsc -p tsconfig.build.json`；生成 `dist/` |
| `npm test` | 0 | `tests 48`、`suites 0`、`pass 48`、`fail 0`、`cancelled 0`、`skipped 0`、`todo 0`、`duration_ms 758.157542` |

结论：四条基线命令本次均实际通过。历史报告中的数字与本次一致，但不作为本次证明。

## 3. Golden 基线核对

从 `tests/golden/PHYS-001-baseline.json` 读取并重新计算：

| 项 | 值 |
|---|---|
| `schemaVersion` | 1 |
| `sceneId` | `PHYS-001` |
| 帧数 | 3336 |
| 事件数 | 4 |
| 模拟时长 | `3.3329735580801856 s` |
| `dt` | `0.001` |
| solver | `RK4 + bisection + recontact` |
| 哈希输入 | `JSON.stringify({ frames, events })` |
| 文件记录 sha256 | `ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3` |
| 本次计算 sha256 | `ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3` |
| 是否一致 | 是 |

容差元数据：`frameTimeEpsilon=1e-12`、`goldenNumericEpsilon=1e-6`、`energyMaxError=1e-5`。

## 4. 架构审计

### 4.1 执行管线（源码事实）

```text
index.html
  -> src/main.ts
  -> render/pageRenderer.ts::mountPage()
  -> scene/sceneConfig.ts::buildScene() + validateScene()
  -> physics/simulator.ts::simulate()
  -> model/simulator.ts::simulateModel()
  -> model/adapters.ts::legacySceneToModelConfig()
  -> ModelSceneConfig.stageGraph
  -> motion / force / constraint / event registries
  -> runModelSimulation() -> ModelSimulationResult
  -> toLegacyResult() -> SimulationResult
  -> render/staticScene.ts + playback.ts + dynamicScene.ts
```

任务书给出的管线与源码一致，唯一需要补充的是：`Renderer` 实际消费 `toLegacyResult()` 转回的 `SimulationResult`，而不是直接消费 `ModelSimulationResult`。

### 4.2 模块边界

| 模块 | 文件数 | 审计结论 |
|---|---:|---|
| `src/scene/` | 3 | 只做配置构造与校验；导出 `PhysicsScene`、`DerivedGeometry`、`ViewTransform`、`StaticDrawPlan` |
| `src/model/` | 9 | 仿真真相源；主循环、四类注册表、事件系统、适配器都在此 |
| `src/physics/` | 3 | 公共门面 + 共享类型 + 数学工具；`simulate()` 已委托模型层 |
| `src/render/` | 6 | 回放、插值、绘制、展示配置、页面装配；不导入 `model` |
| `src/main.ts` | 1 | 只有 `mountPage()` |

源码 import 检查确认：`render/*` 不依赖 `src/model/*`；`model` 不依赖 `render`；`model/adapters.ts` 依赖 `scene/types` 与 `physics/types` 是有意保留的兼容桥。

### 4.3 关键实现事实

- `stageGraph` 5 个阶段：`incline`、`circular`、`projectile`、`landed`、`settled`；终止阶段为 `landed`、`settled`。
- 运动模型 4 个：斜面 RK4、圆弧 RK4、抛体解析积分、静止 `motion.none`。
- 力模型 4 个：重力、斜面支持力、斜面摩擦、圆弧支持力。未注册 `spring/tension/drag`。
- 约束模型 3 个：直线、圆弧、地面。
- 事件 5 个；`DETACH_TRACK` 与 `RECONTACT_TRACK` 在主循环里使用专用二分谓词以保持 golden。
- `airResistance` 仅存在于配置与类型中，未接入抛体方程。
- `line.slopeAngle` 是为 golden 位级一致保留的字段，不能改成只从切线反推。

## 5. 测试覆盖审计

| 测试文件 | 数量 | 覆盖 |
|---|---:|---|
| `milestoneA.test.ts` | 9 | 几何、坐标、参数校验、静态绘制计划 |
| `milestoneB.test.ts` | 10 | 斜面/圆弧/抛体解析对照、事件连续性、能量、dt 收敛 |
| `milestoneC.test.ts` | 10 | 时间轴、插值、事件跳转、倍速、图层、读数 |
| `milestoneE-step3.test.ts` | 3 | 二分定位、事件记录、guard/condition |
| `milestoneE-step4.test.ts` | 3 | 力模型公式与注册表 |
| `milestoneE-step5.test.ts` | 3 | 约束模型与圆残差 |
| `milestoneE-step6.test.ts` | 5 | 事件判定、约束切换、冲量与终止 |
| `milestoneE-step7.test.ts` | 2 | golden 位级一致、stageGraph 路由 |
| `milestoneE-step8.test.ts` | 3 | 静态标签、箭头配置、倍速配置 |
| **合计** | **48** | 本次实测 48/48 通过 |

## 6. Schema 验证结果

Schema：`specs/task.schema.json`，Draft 2020-12。
验证器：`npx --yes ajv-cli@5 validate --spec=draft2020`。

| 样例 | 期望 | 退出码 | 结果 |
|---|---|---:|---|
| `/tmp/task-valid.json`（代表性完整任务） | valid | 0 | `valid` |
| schema 内嵌 `examples[0]` 提取后 | valid | 0 | `valid` |
| `/tmp/task-invalid.json`（缺 `status`） | invalid | 1 | `must have required property 'status'` |
| `/tmp/task-invalid-enum.json`（枚举非法） | invalid | 1 | `source_of_truth` 枚举校验失败 |

`ajv-cli` 依赖安装时输出了弃用警告（`inflight`、`glob`），不影响校验结论。

## 7. 交付文件清单

新增 8 个文件，均为文档或 schema：

1. `AI_CONTEXT.md`
2. `docs/product/current-mvp.md`
3. `docs/domain/domain-overview.md`
4. `docs/architecture/system-overview.md`
5. `docs/architecture/architecture-rules.md`
6. `docs/decisions/ADR-001-current-model-boundaries.md`
7. `reports/ai-workflow/baseline-audit.md`（本文件）
8. `specs/task.schema.json`

未修改：`src/**`、`tests/**`、`tests/golden/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`index.html`、历史 `reports/*.md`。

## 8. 未决问题（TBD）

| # | 问题 | 原因 |
|---:|---|---|
| 1 | 产品 Northstar、目标用户、路线图 | 仓库内无产品文档；不得发明决策 |
| 2 | 是否开放 UI 参数编辑 / 多题目切换 | 当前仅代码层可覆盖参数 |
| 3 | 是否最终移除 `PhysicsState` 等公共旧类型 | 需要人类决定兼容范围 |
| 4 | 是否把 golden 校验纳入 CI | 仓库内无 `.github/` 配置 |
| 5 | `status` 状态机与 schema 版本治理 | 本次只建立 v1 最小枚举 |
| 6 | PR reviewer / 审批人 | 任务只要求 draft PR 供人工审查 |

## 9. 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| 本地工作区没有 `.git` | 无法直接在原地开 PR | 从远端 `main` 克隆、比对一致后在克隆中建分支提交；文档同步回工作区 |
| 文档与源码未来漂移 | AI 入口失真 | 规则要求源码优先；每次任务重跑四条命令 |
| 未实现能力被误读为已支持 | 产品范围被错误扩大 | `current-mvp.md` 明确列出 Not in MVP；`domain-overview.md` 标注未注册模型 |
| golden 被“顺手修正” | 行为回归不可见 | 规则明确禁止；任何差异需人工批准 |
| `ajv-cli` 弃用警告 | 验证工具链噪音 | 记录结论；后续可替换为项目内固定验证器 |

## 10. 建议下一步

建议任务 `AI-002`：添加 CI 基线门禁。

```text
objective: Add a CI workflow that runs npm ci, typecheck, build, test and golden comparison on pull requests.
scope.in: .github/workflows/baseline.yml
scope.out: src/**, tests/golden/**, product scope changes
verification.golden_policy: must_match
approval.required: true
```

这能在不碰运行时的前提下，把本次人工执行的四条命令固化为每次 PR 的自动门槛，并防止 golden 被无意改动。
