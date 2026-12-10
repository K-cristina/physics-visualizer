# MODULE-RESPONSIBILITY.md — 模块职责

- 生成日期：2026-12-10
- 主要证据：`reports/audit/batch1/B1-04-module-dependencies.md`（含 `logs/B1-04-evidence.log`，230 条 import 边）、`B1-01-project-structure.md`、`B1-03-contracts.md`
- 代码基线：`b41dff8d3990637380f1171033a26d1ae007cf9d`

## 适用范围

按模块列出**当前代码中由导出与调用点支撑**的职责、上游/下游与重复职责。用于改动前确认改动落在哪一层。职责描述「代码实际在做什么」，不表达「应该做什么」。

不适用：逐字段契约（`CONTRACTS.md`）、依赖规则细则（`DEPENDENCY-RULES.md`）、测试覆盖（`TESTING.md`）。

## 一、职责矩阵

标记：【证实】= 静态扫描 + 调用点可直接确认；【风险】= 结构事实成立但后果未证实；【假设】= 需运行/构建确认，当前不作结论。

| 模块 | 文件数 | 有证据支持的职责 | 关键导出与证据位置 | 上游（谁用它） | 下游（它依赖谁） |
|---|---:|---|---|---|---|
| `src/model/` | 11 | 物理内核：注册表构建、stage 路由、RK4 积分、事件定位、状态补丁、结果产出（`simulator.ts:173-275`） | `ModelSceneConfig`/`ModelSimulationResult`（`types.ts:219,340`）；`simulateConfig`（`simulator.ts:160`）、`runModelConfigSimulation`（`:281`）、`applyModelPatch`（`:87`）；注册函数 `forces.ts:433`、`constraints.ts:430`、`motions.ts:1038`、`events.ts:807` | `problem/{bridge,builder,capability,solve,scenarios/*}`、`legacy/{adapters,simulator}`、`render/{problemPage,modelScene,modelFrame,modelPlayback,geometryAdapter,adapters/*}`、测试 | 仅模块内 `./`（35 条边）；**跨业务模块 0 条**【证实】 |
| `src/problem/` | 29（parser 8、scenarios 6） | 题面结构化：题面 → IR → 校验/补参 → Config → 引擎结果 → 答案/事件格式化（`builder.ts:4-5` 注释定义薄入口） | `ProblemIR`（`types.ts:250`）、`validateProblemIR`（`validate.ts:685`）、`buildSceneConfig`（`builder.ts:19`）、`solveTargets`（`solve.ts:192`）、`formatAnswers`（`answerFormat.ts:258`）、`ParserChain`（`parser/chain.ts:25`）、`registerScenario`（`scenarios/registry.ts:71`） | `render/{problemPage,eventTable}`、`server/api.ts`、测试 | `model/types`（10 条 type-only）、`model/events`（1 条 runtime，`scenarios/inclineEvents.ts:8`）；98 条内部边；无 `scene/legacy/render/server` 依赖【证实】 |
| `src/scene/` | 3 | 旧 `PhysicsScene` 形状与 PHYS-001 默认场景构造（`sceneConfig.ts:28-85`） | `PhysicsScene`（`types.ts:33`）、`buildScene`（`sceneConfig.ts:28`）、`validateScene`（`validate.ts:27`） | `legacy/*`、`render/{pageRenderer,problemPage,staticScene,renderConfig,dynamicScene,frameInterpolation}`、测试 | 仅 `./types.js`、`./validate.js`（3 条边）；无跨模块出边【证实】 |
| `src/render/` | 20（adapters 6） | 展示/页面装配：容纳旧链路（`pageRenderer` 等）与新链路（`problemPage` + `model*`）；几何绘制经 adapter 注册 | `mountPage`（`pageRenderer.ts:102`）、`mountProblemPage`（`problemPage.ts:82`）、`drawModelScene`（`modelScene.ts:305`）、`ModelPlaybackController`（`modelPlayback.ts:25`）、`drawGeometry`/`registerGeometryAdapter`（`geometryAdapter.ts:57,41`）、`renderEventTableHtml`（`eventTable.ts:99`） | `src/main.ts:1`、`src/problemMain.ts:1`、测试 | `model`（1 runtime/12 type）、`problem`（2 runtime）、`legacy`（2 runtime/5 type）、`scene`（2 runtime/6 type）；31 条内部边；浏览器 DOM/Canvas【证实】 |
| `src/server/` | 1 | 最小 HTTP 后端：静态托管 + `POST /api/chat` 代理；复用题面消息组装函数（`api.ts:71` → `parser/llm.ts:67 buildUserContent`） | `ProxyEnv`/`ChatPayload`（`api.ts:17,23`）、`buildProxyRequest`（`:40`）、`handleChat`（`:87`）、`createApiServer`（`:153`） | `npm run serve` 直接执行、`tests/milestoneP-step5-proxy.test.ts` | `node:http`/`node:fs/promises`/`node:path` + `problem/parser/llm` 单文件；无 `src/` 文件反向依赖它【证实】 |
| `src/legacy/` | 5 | 兼容尾：旧场景/状态与内核配置/状态双向适配；PHYS-001 golden 回归入口 | `PhysicsState`（`types.ts:17`）、`SimulationResult`（`:42`）、`rk4Step`（`integrator.ts:5`）、`legacySceneToModelConfig`（`adapters.ts:252`）、`modelStateToLegacyState`（`:340`）、`runModelSimulation`（`simulator.ts:90`）、`simulate`（`:126`） | `render/{pageRenderer,problemPage,dynamicScene,frameInterpolation,playback,renderConfig}`、测试 | `scene/types`（4 type）、`model/simulator`（1 runtime）、`model/types`（3 type）；8 条内部边【证实】 |

根入口：`src/main.ts`、`src/problemMain.ts` 只装配页面（`B1-01 §三`）；`src/server/api.ts:183-199` 在直接运行时读 `PORT` / `LLM_*` 环境变量并监听。

## 二、关键调用链

| 调用链 | 代码证据 | 责任分配 |
|---|---|---|
| 旧页面主流程 | `main.ts:1` → `pageRenderer.ts:102 mountPage` → `:109 buildScene()` → `:110 simulate()` → `:118 simulateModel` → `:90 runModelSimulation` → `:94 legacySceneToModelConfig` → `model/simulator.ts:160 simulateConfig` → `render/playback.ts` + `dynamicScene.ts` | 页面装配由 render；场景由 scene；兼容适配由 legacy；物理由 model【证实】 |
| 新页面主流程 | `problemMain.ts:1` → `problemPage.ts:82` → `parser/*` → `problem/index.ts` → `:503 buildSceneConfig` → `scenarios/registry.ts:87 getScenarioRecipe` → `recipe.build()` → `:414/:507 runModelConfigSimulation` → `:504 solveTargets` → `:232 formatAnswers` / `:286 renderEventTableHtml` / `:371 drawModelScene` | 题面/答案由 problem；物理由 model；展示由 render【证实】 |
| PHYS-001 交汇 | `problemPage.ts:594 loadPhys001` → `:597 legacySceneToModelConfig(buildScene())` → `:598 applyConfig()` → 同一内核 `runModelConfigSimulation` | legacy 适配只在显式旁路使用【证实】 |
| 后端代理 | `api.ts:153 createApiServer` → `:87 handleChat` → `:40 buildProxyRequest`（`:71` 调 `buildUserContent`）→ `upstreamFetch` | server 不进入解析/仿真链【证实】 |
| 注册副作用 | `registry.ts:122-129` 导入并 `registerScenario(...)`；`inclineEvents.ts:8` 调 `model/events.ts:807 registerEventModel()`；`problemPage.ts:41` → `geometryAdapters.ts:7-12` → `geometryAdapter.ts:41` | 模块初始化期改变全局注册表；时机与重复行为【假设】 |

## 三、跨模块重复职责（登记，不裁决）

`B1-04 §六` 的记录：

1. **状态/帧/事件形状**：`legacy/types.ts:17,30,32,42` 与 `model/types.ts:37,8,330,340` 两套形状，由 `legacy/adapters.ts:313,340` 显式转换【证实】。
2. **帧快照/定位/回放/绘制**：`render/frameInterpolation.ts:44,61,79`、`playback.ts:1`、`dynamicScene.ts:158`、`staticScene.ts:71` 与 `render/modelFrame.ts:44,58,76`、`modelPlayback.ts:25`、`modelScene.ts:305` 两套并行组件【证实】。
3. **RK4 积分器**：`legacy/integrator.ts:5 rk4Step` 与 `model/motions.ts:47 rk4Step` 两份；仓库内未见前者作为积分器被调用（`legacy/simulator.ts:20` 只用其 `scale, vec`）【证实】；是否为外部 API【假设】。
4. **答案格式化**：`answerFormat.ts:189,212,258` 与 `answerFormatters.ts:31,96` 职责交叠且互为运行期环【证实】；是否造成规则双入口【风险】。
5. **类型再导出**：`parser/catalog.ts:14` 与 `scenarios/registry.ts:24` 都再导出 `TargetSpec`【证实】，不构成运行期重复计算。
6. **问项映射双实现**：`registry.ts:66 ScenarioRecipe.outputs(ir)` 与各 `build()` 内 `outputs: outputsOf/outputsFor(ir)`；B1-03 F-06 记运行时只走后者【证实】。
7. **同一 Config 两次仿真**：`problemPage.ts:507` 与 `:414`【证实】，后果分级差异见 `T-4`。
8. **事件类型词表与出口断言**：IR 词表、`bridge.ts:39,128` 映射、`legacy/types.ts:10` 联合、`legacy/simulator.ts:103 as EventType`【证实】；运行期合法性【风险】。

明确**不**判定为重复：`scene/validate.ts:27 validateScene` 与 `problem/validate.ts:685 validateProblemIR` 校验对象不同；`parser/assemble.ts:24 assembleProblemIR` 产出 IR，`builder.ts:19 buildSceneConfig` 产出 Config（`builder.ts:1-5` 已区分）。

## 四、Legacy 的实际引用状态

结论：legacy 被两个浏览器入口在运行期引用，不只是测试残留（`B1-04 §七`）。

| 入口 | runtime 引用 | 调用位置 | 用途 |
|---|---|---|---|
| `index.html` → `src/main.ts` → `render/pageRenderer.ts` | `pageRenderer.ts:2 import { simulate } from "../legacy/simulator.js"` | `pageRenderer.ts:110 simulate(scene,{dt:0.001})` | 旧页面完整仿真入口 |
| `problem.html` → `src/problemMain.ts` → `render/problemPage.ts` | `problemPage.ts:8 import { legacySceneToModelConfig }` | `problemPage.ts:597`，由 `:616 #loadPhys001` 触发 | 把旧场景转成新管线 Config |

补充：`src/legacy/index.ts:1` 自称「old PhysicsScene 链路与 golden 回归专用」，但这个 barrel 在 `src/` 与 `tests/` 中均无人 import；测试直接引用具体文件（如 `tests/goldenScenarios.ts:4`、`tests/legacyBoundary.test.ts:11-12`）。声明范围与实际用途不一致登记为 `T-3`，待人工判定，本文件不修改 `legacy/index.ts`。

## 五、UNKNOWN / TO BE DECIDED

- 【假设】`answerFormat.ts ↔ answerFormatters.ts` 运行期环的实际初始化顺序（`B1-04 §九.1`）。
- 【假设】两个 type-only SCC 是否被编译/打包擦除（未执行 build）。
- 【假设】`legacy/index.ts:1` 的用途声明是否应覆盖两个页面的引用（`T-3`）。
- 【假设】`legacy/integrator.ts:5 rk4Step` 是否为需保留的外部 API。
- 【假设】render 内旧/新两套 frame/playback/scene 组件的并存期边界。
- TO BE DECIDED：`T-4` 是否合并两次仿真；`T-5` incline 硬编码是否改为消费 IR 声明。

本文件不执行任何上述改动，也不把假设写成事实。
