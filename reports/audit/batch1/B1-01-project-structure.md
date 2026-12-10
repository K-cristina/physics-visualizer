# B1-01：项目结构与入口审计

- 审计日期：2026-12-10
- 审计范围：`E:/Github/physics-visualizer`，只读
- 证据日志：`reports/audit/batch1/logs/B1-01-evidence.log`（含命令输出、退出码与时间戳；`git status --short`、`git ls-files` 与静态导入/导出扫描均在其中）
- 方法：基于工作区实际文件、逐文件读取与全量 `import`/`export` 静态扫描；**未**修改 `src/**`、`tests/**`、`package.json`、`package-lock.json`，**未**安装依赖，**未**执行 npm scripts。所有职责描述均绑定到文件路径与符号名；无法由代码直接确认的内容列入“尚未确认的问题”。

## 一、项目目录树

以下结构来自 `git ls-files` 与工作区实际枚举；`batch1/`、`.workbuddy/`、根目录 `baseline-*.json/md` 及若干评审文档当前为未跟踪文件（证据日志第 5–12 行）。

```text
physics-visualizer/
├── .env.example                    # LLM 代理与端口示例配置
├── .gitignore                      # 忽略 node_modules/、dist/、*.log、.env*
├── index.html                      # PHYS-001 场景页；<script src="./dist/main.js">
├── problem.html                    # 题目解析页；<script src="./dist/problemMain.js">
├── package.json                    # 脚本与 devDependencies
├── package-lock.json               # lockfileVersion 3；含依赖锁定版本
├── tsconfig.json                   # typecheck：noEmit，含 src + tests
├── tsconfig.build.json             # build：outDir=dist，rootDir=src，排除 server
├── src/
│   ├── main.ts                     # 浏览器入口 → mountPage()
│   ├── problemMain.ts              # 浏览器入口 → mountProblemPage()
│   ├── model/        (11 个 .ts)   # 物理内核：类型、力/约束/运动/事件、仿真器
│   ├── problem/      (15 个 .ts)   # ProblemIR、解析、校验、构建、求解、答案格式化
│   │   ├── parser/   (8 个 .ts)    # 规则/LLM 解析、单位、组装、链式回退
│   │   └── scenarios/(6 个 .ts)    # 场景 recipe 注册表与实现
│   ├── scene/        (3 个 .ts)    # 旧 PhysicsScene 类型、默认场景、校验
│   ├── render/       (14 个 .ts)   # 两条页面渲染链路与可复用绘图组件
│   │   └── adapters/ (6 个 .ts)    # 内置几何绘制 adapter
│   ├── server/       (1 个 .ts)    # HTTP 静态托管 + /api/chat 代理
│   └── legacy/       (5 个 .ts)    # 旧状态/场景兼容层与到模型层的适配器
├── tests/
│   ├── *.test.ts                   # 39 个 node:test 测试入口
│   ├── benchmarkSupport.ts         # 测试数据辅助
│   ├── goldenCompare.ts            # Golden 比较辅助
│   ├── goldenScenarios.ts          # Golden 场景与哈希辅助
│   ├── fixtures/extensionPrimitives.ts
│   ├── golden/PHYS-001-baseline.json、PHYS-002-baseline.json
│   ├── benchmark/PhysicsSceneParser-Benchmark-V1.0.{jsonl,schema.json}
│   └── milestone-*-raw.log         # 3 个已跟踪原始日志
├── reports/                        # 既有审计报告与批次审计产物
│   ├── audit/batch0-baseline/      # 基线冻结/复核证据（既有）
│   └── audit/batch1/               # 本报告及证据日志
└── batch1/                         # 本批次任务文档（未跟踪）
    ├── B1-0-项目结构与入口审计.md
    ├── B1-02-核心数据流审计.md
    └── 新建 文本文档.txt
```

## 二、模块清单

| 模块路径 | 主要文件 | 关键导出（符号与行号） | 主要调用者（静态 import 证据） | 主要依赖 | 有证据支持的职责 |
| --- | --- | --- | --- | --- | --- |
| `src/model/` | `types.ts`、`simulator.ts`、`forces.ts`、`constraints.ts`、`motions.ts`、`events.ts`、`energy.ts`、`primitiveExtensions.ts`、`index.ts` | `ModelSceneConfig` 等类型（`types.ts:1-360`）；`simulateConfig`（`simulator.ts:160`）、`runModelConfigSimulation`（`:281`）、`applyModelPatch`（`:87`）；`registerForceFactory`（`forces.ts:433`）、`registerConstraintFactory`（`constraints.ts:430`）、`registerMotionModel`（`motions.ts:1038`）、`registerEventModel`（`events.ts:807`）；`analyzeEnergy`（`energy.ts:45`）；`checkPrimitiveExtensions`（`primitiveExtensions.ts:25`） | `src/problem/builder.ts:7`、`src/problem/solve.ts:12-16`、`src/problem/scenarios/*.ts`、`src/legacy/simulator.ts:9-11,94-95`、`src/render/problemPage.ts:7,414`、`src/render/modelScene.ts:8-13`；大量 `tests/*.test.ts` | 仅模块内相对导入：`./types.js`、`./eventSystem.js`、`./forces.js`、`./constraints.js`、`./contact.js`、`./energy.js`、`./events.js`、`./motions.js`、`./primitiveExtensions.js`、`./simulator.js`（证据日志“src import edges”） | 物理内核。`simulateConfig` 在 `simulator.ts:182-275` 按 stage 取运动模型、估计事件时刻、推进积分、按优先级处理事件并产出 `frames/events/meta`；`runModelConfigSimulation`（`:281-284`）为不依赖斜面几何的配置级入口。 |
| `src/problem/` | `types.ts`、`validate.ts`、`builder.ts`、`solve.ts`、`answerFormat.ts`、`corrections.ts`、`unknowns.ts`、`index.ts`、`parser/`、`scenarios/` | `ProblemIR`（`types.ts:250`）、`validateProblemIR`（`validate.ts:685`）、`buildSceneConfig`（`builder.ts:19`）、`solveTargets`（`solve.ts:192`）、`applyUserCorrections`（`corrections.ts:44`）、`registerScenario`（`scenarios/registry.ts:71`）、`ParserChain`（`parser/chain.ts:25`）、`RuleProblemParser`（`parser/rule.ts:123`）、`LlmProblemParser`（`parser/llm.ts:514`）、`createFetchTransport`（`parser/llm.ts:75`） | `src/render/problemPage.ts:11-31`、`src/render/eventTable.ts:10-15`、`src/server/api.ts:15`（`buildUserContent`）；`tests/benchmark.test.ts`、`tests/bridgeContract.test.ts`、`tests/scenarioContract.test.ts` 等 | `../model/types.js`（`bridge.ts:11-15`、`builder.ts:7`、`capability.ts:15`、`scenarios/registry.ts:13` 等场景文件、`solve.ts:12-16`）；内部 `parser/`、`scenarios/`；未发现对 `legacy/`、`scene/`、`render/`、`server/` 的导入 | 题面结构化层。`problemPage.ts:437-509` 显示其典型链路：题面文本 → `ProblemIR` → `buildSceneConfig` → `runModelConfigSimulation` → `solveTargets`。`index.ts:1-12` 是该层公共出口并再导出 `parser/index.js`。 |
| `src/scene/` | `types.ts`、`sceneConfig.ts`、`validate.ts` | `PhysicsScene`（`types.ts:33`）、`Vector2`（`:1`）、`DEFAULT_PARAMETERS`（`sceneConfig.ts:4`）、`buildScene`（`:28`）、`validateScene`（`validate.ts:27`） | `src/legacy/adapters.ts:1`、`legacy/simulator.ts:8`、`legacy/types.ts:1`；`src/render/pageRenderer.ts:1,12`、`problemPage.ts:9`、`staticScene.ts:1`、`renderConfig.ts:2`；`tests/milestoneA.test.ts` 等 | 仅 `./types.js` 与 `./validate.js`；未导入 `model/`、`problem/`、`render/` | 旧场景形状与 PHYS-001 默认场景构造。`sceneConfig.ts:28-85` 从默认参数生成 `PhysicsScene`；`validate.ts:27` 提供校验。 |
| `src/render/` | `pageRenderer.ts`、`problemPage.ts`、`modelScene.ts`、`modelFrame.ts`、`modelPlayback.ts`、`geometryAdapter.ts`、`geometryAdapters.ts`、`eventTable.ts`、`staticScene.ts`、`dynamicScene.ts`、`playback.ts`、`frameInterpolation.ts`、`labels.ts`、`renderConfig.ts`、`adapters/` | `mountPage`（`pageRenderer.ts:102`）、`mountProblemPage`（`problemPage.ts:82`）、`drawModelScene`（`modelScene.ts:305`）、`ModelPlaybackController`（`modelPlayback.ts:25`）、`drawGeometry`/`geometryAdapterFor`（`geometryAdapter.ts:57,52`）、`renderEventTableHtml`（`eventTable.ts:99`）、`buildStaticDrawPlan`（`staticScene.ts:71`） | `src/main.ts:1`、`src/problemMain.ts:1`；`tests/geometryAdapter.test.ts`、`milestoneA/C.test.ts`、`milestoneE-step8.test.ts`、`milestoneP-step3.test.ts` | `../model/types.js`、`../model/simulator.js`、`../problem/index.js`、`../scene/types.js`、`../scene/sceneConfig.js`、`../legacy/{types,simulator,adapters}.js`、内部渲染模块；浏览器 DOM/Canvas | 展示与交互层。`problemPage.ts:1-6` 明确链路为“题面文本 → ProblemIR → ModelSceneConfig → 引擎 → 答案 + 事件表”；`pageRenderer.ts:109-110` 则走 `buildScene()` + `simulate()` 的旧链路。 |
| `src/server/` | `api.ts` | `ProxyEnv`、`ChatPayload`（`api.ts:17,23`）、`buildProxyRequest`（`:40`）、`handleChat`（`:87`）、`createApiServer`（`:153`）；直接运行保护在 `:183-199` | `tests/milestoneP-step5-proxy.test.ts`；`npm run serve` 直接启动 `src/server/api.ts` | `node:http`、`node:fs/promises`、`node:path`、`../problem/parser/llm.js`（`buildUserContent`） | 最小后端代理与静态托管。`api.ts:164-178` 将 `POST /api/chat` 路由到 `handleChat`，其余路径走 `serveStatic`；`:183-199` 在直接运行时读取 `PORT`/`LLM_*` 环境变量并监听端口。 |
| `src/legacy/` | `types.ts`、`integrator.ts`、`adapters.ts`、`simulator.ts`、`index.ts` | `PhysicsState`（`types.ts:17`）、`SimulationResult`（`:42`）、`rk4Step`（`integrator.ts:5`）、`legacySceneToModelConfig`（`adapters.ts:252`）、`legacyStateToModelState`（`:313`）、`modelStateToLegacyState`（`:340`）、`runModelSimulation`（`simulator.ts:90`）、`simulate`（`:126`） | `src/render/pageRenderer.ts:2,11`、`problemPage.ts:8`；`tests/batch0.test.ts`、`goldenScenarios.ts`、`legacyBoundary.test.ts`、`milestoneE-*.test.ts`、`milestoneP-step3.test.ts` | `../scene/types.js`、`../model/types.js`、`../model/simulator.js`、`./integrator.js`、`./types.js`、`./adapters.js` | 兼容尾。`index.ts:1` 注明“旧 PhysicsScene 链路与 golden 回归专用”；`simulator.ts:94-95` 先把旧场景适配为 `ModelSceneConfig`，再调用内核 `simulateConfig` 并注入 legacy 专用初始状态；`simulator.ts:98-130` 把模型结果转回旧形状。 |

## 三、程序入口

### 1. 前端入口（实际存在 2 个）

| HTML | 脚本引用 | TypeScript 入口 | 入口函数与证据 |
| --- | --- | --- | --- |
| `index.html:108` | `./dist/main.js` | `src/main.ts` | `src/main.ts:1-3` 导入 `mountPage` 并调用；`src/render/pageRenderer.ts:102-244` 定义 `mountPage`，用 `buildScene()` + `simulate()` 生成 PHYS-001 仿真并绑定 `index.html:77-105` 的 DOM 控件。 |
| `problem.html:226` | `./dist/problemMain.js` | `src/problemMain.ts` | `src/problemMain.ts:1-3` 导入 `mountProblemPage` 并调用；`src/render/problemPage.ts:82-769` 定义 `mountProblemPage`，绑定题面输入、解析器选择、补参、答案表、事件表与回放控件。 |

两处 HTML 都引用 `dist/*.js`，而 `tsconfig.build.json:4-10` 规定 `noEmit:false`、`outDir:"dist"`、`rootDir:"src"`、`include:["src/**/*.ts"]`；当前工作区未发现 `dist/`（见“尚未确认的问题”）。

### 2. Server 入口

`src/server/api.ts:183-199` 在直接执行时读取 `PORT`（默认 `8140`）、`LLM_ENDPOINT`、`LLM_API_KEY`、`LLM_MODEL`，调用 `createApiServer(...).listen(port)`，并打印 `http://localhost:<port>/problem.html`。`package.json:10` 的 `serve` 脚本即 `node --import tsx src/server/api.ts`。`api.ts:164-178` 定义路由：`POST /api/chat` 交给 `handleChat`，其余交给静态文件服务（根目录为 `process.cwd()`，见 `:185`）。

### 3. 测试入口

`package.json:9`：`node --import tsx --test tests/*.test.ts`。当前 `tests/` 下有 **39 个 `*.test.ts`**，均使用 `node:test` 与 `node:assert/strict`（证据日志“test entry files”与各测试导入清单）。`benchmarkSupport.ts`、`goldenCompare.ts`、`goldenScenarios.ts`、`fixtures/extensionPrimitives.ts` 是被测试文件导入的辅助模块，不匹配 `*.test.ts` 通配。

### 4. CLI

在 `package.json:6-11` 的四个脚本与 `src/**` 导入关系中，**未发现独立应用 CLI 入口**；`build`/`typecheck`/`test` 是开发命令，`serve` 是 HTTP 服务入口。是否存在仓库外的调用方式无法从当前代码确认。

### 5. 库级计算入口（非程序入口）

- `src/model/simulator.ts:160` `simulateConfig(config, options, makeInitial)`：内核通用仿真入口。
- `src/model/simulator.ts:281` `runModelConfigSimulation(config, options)`：配置级入口，被 `problemPage.ts:414,507` 使用。
- `src/legacy/simulator.ts:126` `simulate(scene, options)`：旧 `PhysicsScene` 兼容入口，被 `pageRenderer.ts:110` 使用。
- `src/problem/builder.ts:19` `buildSceneConfig(ir)` 与 `src/problem/solve.ts:192` `solveTargets(...)`：题面到仿真/答案的桥接入口。

## 四、核心文件清单

| 文件路径 | 关键符号 | 证据支持的职责 |
| --- | --- | --- |
| `src/main.ts` | `mountPage` 调用 | PHYS-001 页面装配入口。 |
| `src/problemMain.ts` | `mountProblemPage` 调用 | 题目解析页面装配入口。 |
| `src/render/pageRenderer.ts` | `mountPage`（`:102`） | 旧链路页面装配：`buildScene()` + `simulate()` + `PlaybackController`，绑定 `index.html` 控件。 |
| `src/render/problemPage.ts` | `mountProblemPage`（`:82`）、`buildParser`（`:172`）、`applyParsed`（`:478`）、`loadPhys001`（`:594`） | 题面解析、缺参补参、构建/求解、答案与事件渲染；`proxy` 模式通过 `/api/chat` 走后端代理（`:175-185`）。 |
| `src/model/simulator.ts` | `simulateConfig`（`:160`）、`runModelConfigSimulation`（`:281`） | 核心积分与事件处理循环。 |
| `src/model/types.ts` | `ModelSceneConfig`（`:219`）、`ModelContext`（`:245`）、`ModelSimulationResult`（`:340`）等 | 内核公共数据契约。 |
| `src/model/forces.ts` / `constraints.ts` / `motions.ts` / `events.ts` | 各 `*Registry`/`register*`（`:468`/`:458`/`:1030`/`:795` 起） | 力、约束、运动、事件模型注册表与内置实现。 |
| `src/problem/types.ts` | `ProblemIR`（`:250`）、`ProblemIRValidationError`（`:315`） | 题面结构化 IR 契约。 |
| `src/problem/validate.ts` | `validateProblemIR`（`:685`）、`assessProblemIR`（`:709`） | IR 校验与完整性评估。 |
| `src/problem/builder.ts` | `buildSceneConfig`（`:19`） | 把 `ProblemIR` 构建为 `ModelSceneConfig`。 |
| `src/problem/solve.ts` | `solveTargets`（`:192`）、`ProblemSolveError`（`:31`） | 从仿真结果提取问项答案。 |
| `src/problem/parser/{rule,llm,chain}.ts` | `RuleProblemParser`（`rule.ts:123`）、`LlmProblemParser`（`llm.ts:514`）、`ParserChain`（`chain.ts:25`） | 规则解析、LLM 解析及链式回退。 |
| `src/problem/scenarios/registry.ts` | `registerScenario`（`:71`）、`supportedScenarioIds`（`:101`） | 场景 recipe 注册表；`registry.ts:122-132` 静态导入并注册六个场景 recipe。 |
| `src/scene/sceneConfig.ts` | `DEFAULT_PARAMETERS`（`:4`）、`buildScene`（`:28`） | 构造 PHYS-001 默认 `PhysicsScene`。 |
| `src/legacy/adapters.ts` | `legacySceneToModelConfig`（`:252`）、`modelStateToLegacyState`（`:340`） | 旧场景/状态与内核配置/状态之间转换。 |
| `src/server/api.ts` | `buildProxyRequest`（`:40`）、`handleChat`（`:87`）、`createApiServer`（`:153`） | LLM 代理与静态文件服务。 |
| `src/render/modelScene.ts` | `drawModelScene`（`:305`）、`buildModelViewTransform`（`:56`） | 新管线的 Canvas 绘制。 |
| `src/render/geometryAdapter.ts` + `geometryAdapters.ts` | `drawGeometry`（`:57`）、`registerGeometryAdapter`（`:41`） | 几何适配器注册表；`problemPage.ts:41` 通过副作用导入完成内置 adapter 注册。 |
| `src/render/eventTable.ts` | `formatEventRow`（`:51`）、`renderEventTableHtml`（`:99`） | 事件表格式化与 HTML 渲染。 |

## 五、npm scripts 清单

| 脚本 | 命令（`package.json`） | 实际作用与依据 |
| --- | --- | --- |
| `build` | `tsc -p tsconfig.build.json` | TypeScript 编译。`tsconfig.build.json:4-10`：`noEmit:false`、`outDir:"dist"`、`rootDir:"src"`、`types:[]`、`include:["src/**/*.ts"]`、`exclude:["src/server/**/*.ts"]`；即产出浏览器端 `dist/main.js`、`dist/problemMain.js` 等，不包含 server。 |
| `typecheck` | `tsc -p tsconfig.json` | 仅类型检查。`tsconfig.json:2-12`：`noEmit:true`、`strict:true`、`types:["node"]`、`include:["src/**/*.ts","tests/**/*.ts"]`。 |
| `test` | `node --import tsx --test tests/*.test.ts` | 用 Node 内建测试运行器 + `tsx` TS 加载器执行 39 个测试入口；测试文件导入 `node:test`/`node:assert/strict`（证据日志导入清单）。 |
| `serve` | `node --import tsx src/server/api.ts` | 直接运行 HTTP 服务；`api.ts:183-199` 启动监听，默认端口 `8140`，静态根目录为 `process.cwd()`，并提供 `POST /api/chat` 代理。 |

> 本审计未执行上述脚本，因此不对编译/测试/服务运行结果作任何通过性结论。

## 六、主要外部依赖

`package.json:12-16` 只声明 `devDependencies`，没有 `dependencies` 字段：

| 包 | 声明范围 | `package-lock.json` 锁定版本 | 用途证据 |
| --- | --- | --- | --- |
| `typescript` | `^5.7.2` | `5.9.3`（`package-lock.json:544-547`） | `build`/`typecheck` 脚本使用的 `tsc`。 |
| `tsx` | `^4.19.2` | `4.23.15`（`package-lock.json:525-528`） | `test`/`serve` 的 `--import tsx` 加载器；lock 中经 esbuild 相关包传递。 |
| `@types/node` | `^22.10.0` | `22.20.7`（`package-lock.json:458-461`） | `tsconfig.json:10` 的 `types:["node"]` 与 server 的 Node 内建模块类型。 |

运行时依赖：未在 `package.json` 声明第三方运行时包。`src/server/api.ts:12-14` 使用 `node:http`、`node:fs/promises`、`node:path`；测试使用 `node:test`、`node:assert/strict`、`node:crypto`、`node:fs`、`node:net`；浏览器侧代码使用 DOM/Canvas 与 ES modules。`api.ts:10` 注明“零新依赖：只用 node:http / node:fs 与 Node 内建 fetch”。

## 七、初步架构关系

### 7.1 模块间依赖方向（静态 import）

| 被引用模块 | 引用它的 `src/` 文件（节选，完整列表见证据日志） | 方向说明 |
| --- | --- | --- |
| `model` | `problem/{bridge,builder,capability,solve}.ts`、`problem/scenarios/*.ts`、`legacy/{adapters,simulator}.ts`、`render/{problemPage,modelScene,modelFrame,modelPlayback,geometryAdapter,labels,adapters/*}.ts` | `model` 自身只导入 `./`，不依赖其他业务目录，是内核。 |
| `problem` | `render/problemPage.ts`、`render/eventTable.ts`、`server/api.ts`、`tests/*.test.ts` | `problem` 依赖 `model/types`，不依赖 `scene`/`legacy`/`render`/`server`。 |
| `scene` | `legacy/*`、`render/{pageRenderer,problemPage,staticScene,renderConfig,dynamicScene,frameInterpolation}.ts` | `scene` 只依赖自身 `types`/`validate`，提供旧场景形状。 |
| `legacy` | `render/{pageRenderer,problemPage,dynamicScene,frameInterpolation,playback,renderConfig}.ts`、`tests/*.test.ts` | `legacy` 依赖 `scene` + `model`；无 `model` → `legacy` 反向依赖（`legacy/simulator.ts:5` 亦明确说明）。 |
| `render` | `main.ts`、`problemMain.ts`、渲染模块之间、`tests/*.test.ts` | 展示层位于依赖链末端，不要求 `problem`/`model` 反向依赖它。 |
| `server` | 仅 `tests/milestoneP-step5-proxy.test.ts`；`src/` 内无其他调用者 | `server` 单向复用 `problem/parser/llm.ts` 的 `buildUserContent`。 |

### 7.2 两条渲染链路

```text
旧链路（index.html）
  index.html:108 → dist/main.js ← src/main.ts
    → render/pageRenderer.ts:102 mountPage
      → scene/sceneConfig.ts:28 buildScene() → PhysicsScene
      → legacy/simulator.ts:126 simulate() → legacy/simulator.ts:90 runModelSimulation()
      → legacy/adapters.ts:252 legacySceneToModelConfig() → model/simulator.ts:160 simulateConfig()
      → render/staticScene.ts + dynamicScene.ts + playback.ts

新链路（problem.html）
  problem.html:226 → dist/problemMain.js ← src/problemMain.ts
    → render/problemPage.ts:82 mountProblemPage
      → parser/{rule,llm,chain}.ts → ProblemIR (problem/types.ts:250)
      → problem/builder.ts:19 buildSceneConfig() → ModelSceneConfig
      → model/simulator.ts:281 runModelConfigSimulation()
      → problem/solve.ts:192 solveTargets() + render/eventTable.ts:99 renderEventTableHtml()
      → render/modelScene.ts:305 drawModelScene() + modelPlayback.ts:25 ModelPlaybackController
```

两条链路在 `problemPage.ts:594-605` 的 `loadPhys001()` 处有显式交汇：它通过 `legacySceneToModelConfig(buildScene())` 把旧 PHYS-001 场景送入新渲染管线；源码注释（`:590-592`）称两者共用 `runModelConfigSimulation` 内核。旧页面 `pageRenderer.ts:110` 则调用 legacy 的 `simulate()`。

### 7.3 观察到的边界与局部回环

- `src/model/**` 的全部 import 都指向模块内 `./`，没有对 `problem`/`scene`/`render`/`legacy`/`server` 的依赖（证据日志“src import edges”）。
- `src/server/api.ts:15` 只导入 `problem/parser/llm.js` 的 `buildUserContent`，不导入整套 `problem` barrel，也不被 `src/**` 反向导入。
- `src/problem/parser/rule.ts:1-7` 从 `../index.js`（即 `src/problem/index.ts`）导入，而 `src/problem/index.ts:12` 又再导出 `parser/index.js`；这是包内 barrel 回环的静态事实，其运行期影响未在本审计中验证。
- `render/frameInterpolation.ts`、`dynamicScene.ts`、`playback.ts`、`renderConfig.ts` 仍以 `legacy/types.ts` 与 `scene/types.ts` 为数据形状；新管线的对应组件是 `modelFrame.ts`、`modelScene.ts`、`modelPlayback.ts`。

## 八、测试目录组织

`tests/` 没有按模块建子目录，而是采用“按阶段/关注点命名的扁平测试文件 + 少量数据/辅助子目录”：

| 类别 | 文件（节选） | 依赖证据 |
| --- | --- | --- |
| 基线/Golden | `golden.test.ts`、`goldenCompare.test.ts`、`goldenScenarios.ts`、`goldenCompare.ts`、`tests/golden/PHYS-001-baseline.json`、`PHYS-002-baseline.json` | `goldenScenarios.ts` 导入 `legacy/simulator`、`model/simulator`、`scene/sceneConfig` 与 `node:crypto`/`node:fs`。 |
| 批次/契约 | `batch0.test.ts`、`benchmark.test.ts`、`benchmarkSupport.ts`、`bridgeContract.test.ts`、`capabilityContract.test.ts`、`generatedContracts.test.ts`、`scenarioContract.test.ts`、`primitiveRegistry.test.ts` | 分别导入 `model/*`、`problem/builder/bridge/capability/scenarios/registry`；`benchmarkSupport.ts` 导入 `problem/bridge.js` 并读取 `node:fs`。 |
| 里程碑 A/B/C、E、P | `milestoneA.test.ts`、`milestoneB.test.ts`、`milestoneC.test.ts`、`milestoneE-step3..8.test.ts`、`milestoneP-step0..5*.test.ts` | `milestoneA/C` 导入 `render/*`；`milestoneB/E` 导入 `legacy/*` 与 `model/*`；`milestoneP-*` 导入 `problem/index` 或 `server/api`。 |
| 端到端/专项 | `inclineEndToEnd.test.ts`、`scenarioEndToEnd.test.ts`、`legacyBoundary.test.ts`、`p1a.test.ts`、`p1b-*.test.ts`、`llmTwoStage.test.ts`、`answerValues.test.ts`、`outputSources.test.ts`、`geometryAdapter.test.ts` | 覆盖 `problem` + `model`、`legacy` 边界、几何 adapter 等。 |
| 数据/日志 | `tests/benchmark/*.jsonl`、`*.schema.json`、`tests/milestone-A/B/C-raw.log` | 由相应测试或历史执行使用；本审计未读取其内容作结论。 |

测试入口由 `tests/*.test.ts` 通配选择；辅助文件不带 `.test.ts` 后缀，不会被直接当作测试入口执行。`tests/` 下的三个 `*-raw.log` 是已跟踪的既有原始日志；本审计生成的证据日志另存于 `reports/audit/batch1/logs/`。

## 九、配置文件与构建配置

| 文件 | 关键内容 | 证据 |
| --- | --- | --- |
| `package.json` | 工具链 ESM 项目；4 个脚本；3 个 devDependencies；无 `dependencies` | `package.json:2-16` |
| `tsconfig.json` | `target ES2022`、`module ESNext`、`moduleResolution Bundler`、`strict true`、`noEmit true`、`lib ES2022+DOM`、`types node`；含 `src`、`tests` | `tsconfig.json:2-12` |
| `tsconfig.build.json` | 继承上者；`noEmit false`、`outDir dist`、`rootDir src`、`types []`；排除 `src/server/**/*.ts` | `tsconfig.build.json:2-10` |
| `.env.example` | `LLM_ENDPOINT`、`LLM_MODEL`、`LLM_API_KEY`、`PORT=8140`；注释要求复制为 `.env` 后在 shell 中 `source` | `.env.example:1-8`；`api.ts:187-190` 从 `process.env` 读取 |
| `.gitignore` | 忽略 `node_modules/`、`dist/`、`*.log`，但保留三份 `tests/milestone-*-raw.log`；忽略 `.env`/`.env.local` | `.gitignore:1-9` |
| `index.html` / `problem.html` | 静态页面与控件；分别加载 `dist/main.js`、`dist/problemMain.js` | `index.html:77-108`、`problem.html:191-226` |

## 十、尚未确认的问题

1. **脚本运行结果未确认**：本审计按“只读、禁止安装依赖”的限制未执行 `npm ci`/`build`/`typecheck`/`test`/`serve`；工作区当前未发现 `node_modules/` 与 `dist/`，因此编译产物、测试通过与服务可用性均未验证。
2. **独立 CLI 是否存在未确认**：仅在 `package.json` 与 `src/**` 中发现开发脚本、HTTP 服务与浏览器入口，未发现应用 CLI；是否依赖仓库外调用方式无法判断。
3. **`problem/parser/rule.ts` 的 barrel 回环运行期影响未确认**：静态导入 `../index.js` 与 `problem/index.ts` 再导出 `parser/index.js` 同时存在；本报告只记录静态事实。
4. **`.env` 注入方式未确认**：`.env.example:1` 要求手动 `source .env`，`api.ts:187-190` 直接读 `process.env`，仓库未声明 dotenv 类依赖；实际部署如何注入变量未验证。
5. **本批次文件归属未确认**：`batch1/` 及根目录 `baseline-manifest.json`、`baseline-report.md`、评审文档当前为未跟踪文件；是否应纳入版本控制不在本审计判断范围。
6. **`dist/` 与 HTML 的构建后一致性未确认**：路径对应关系已由 `tsconfig.build.json` 与两处 `<script>` 标签确认，但未实际构建验证产物是否齐全。
