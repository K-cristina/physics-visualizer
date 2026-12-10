# B1-04：模块职责与依赖审计

- 审计日期：2026-12-10
- 审计范围：`src/model`、`src/problem`、`src/scene`、`src/render`、`src/server`、`src/legacy`（只读）
- 证据日志：`reports/audit/batch1/logs/B1-04-evidence.log`（含命令输出、时间戳、退出码 `scan_exit_code=0`、全量 230 条 `src` import 边、SCC 检测、Legacy 引用扫描）
- 机器可读数据：`reports/audit/batch1/B1-04-module-dependencies.json`
- 方法：逐文件静态扫描 `import` / `export ... from` / side-effect import / dynamic import，解析相对路径到真实 `.ts` 文件，构建文件级与模块级有向图并用 Tarjan 求强连通分量；再逐文件读取关键调用点核对职责。**未**修改 `src/**`、`tests/**`、`package.json`、`package-lock.json`，未安装依赖，未执行构建/测试/服务脚本。
- 结论分级：本文所有判断均带标签——**【已证实】**=可直接由上述代码/扫描证据确认；**【风险】**=结构事实成立但后果尚未被证实；**【假设】**=需要进一步运行/构建/约定确认，当前不作结论。

---

## 一、模块职责矩阵

职责描述只取代码中有导出、有调用点支撑的事实，不按目录名推断。

| 模块 | 文件数 | 关键导出（证据位置） | 有证据支持的职责 | 主要上游（谁用它） | 主要下游（它依赖谁） |
| --- | --- | --- | --- | --- | --- |
| `src/model/` | 11 | `ModelSceneConfig`/`ModelSimulationResult` 等类型（`types.ts:219,340`）；`simulateConfig`（`simulator.ts:160`）、`runModelConfigSimulation`（`:281`）、`applyModelPatch`（`:87`）；`registerForceFactory`（`forces.ts:433`）、`registerConstraintFactory`（`constraints.ts:430`）、`registerMotionModel`（`motions.ts:1038`）、`registerEventModel`（`events.ts:807`）；`checkPrimitiveExtensions`（`primitiveExtensions.ts:25`） | 物理内核。`:173-174` 建立 motion/event 注册表，`:191-193` 按 stage 取模型与事件，`:182-275` 推进积分并产出 `frames/events/meta`。 | `problem/{bridge,builder,capability,solve,scenarios/*}`、`legacy/{adapters,simulator}`、`render/{problemPage,modelScene,modelFrame,modelPlayback,geometryAdapter,adapters/*}`、测试 | 仅模块内 `./`：35 条内部边；**0 条跨业务模块边**（证据日志 A/C 段） |
| `src/problem/` | 29（含 `parser/` 8、`scenarios/` 6） | `ProblemIR`（`types.ts:250`）、`validateProblemIR`（`validate.ts:685`）、`buildSceneConfig`（`builder.ts:19`）、`solveTargets`（`solve.ts:192`）、`formatAnswers`（`answerFormat.ts:258`）、`RuleProblemParser`/`LlmProblemParser`/`ParserChain`（`parser/{rule,llm,chain}.ts`）、`registerScenario`（`scenarios/registry.ts:71`） | 题面结构化层：题面 → IR → 校验/补参 → SceneConfig → 引擎结果 → 答案/事件格式化。`builder.ts:4-5` 注释明确 Builder 为薄入口，按 `scenario.kind` 委托 recipe。 | `render/{problemPage,eventTable}`、`server/api.ts`、测试 | `model/types`（10 条 type-only）、`model/events`（1 条 runtime，`scenarios/inclineEvents.ts:8`）；98 条内部边；无 `scene/legacy/render/server` 依赖 |
| `src/scene/` | 3 | `PhysicsScene`（`types.ts:33`）、`buildScene`（`sceneConfig.ts:28`）、`validateScene`（`validate.ts:27`） | 旧 `PhysicsScene` 形状与 PHYS-001 默认场景构造。`sceneConfig.ts:28-85` 由默认参数生成场景。 | `legacy/*`、`render/{pageRenderer,problemPage,staticScene,renderConfig,dynamicScene,frameInterpolation}`、测试 | 仅 `./types.js`、`./validate.js`（3 条内部边）；无跨模块出边 |
| `src/render/` | 20（含 `adapters/` 6） | `mountPage`（`pageRenderer.ts:102`）、`mountProblemPage`（`problemPage.ts:82`）、`drawModelScene`（`modelScene.ts:305`）、`ModelPlaybackController`（`modelPlayback.ts:25`）、`drawGeometry`/`registerGeometryAdapter`（`geometryAdapter.ts:57,41`）、`renderEventTableHtml`（`eventTable.ts:99`） | 展示/页面装配层，同时容纳旧链路（`pageRenderer` 等）与新链路（`problemPage` + `model*`）。`problemPage.ts:1-5` 注释给出新链路。 | `src/main.ts:1`、`src/problemMain.ts:1`、测试 | `model`（1 runtime / 12 type）、`problem`（2 runtime）、`legacy`（2 runtime / 5 type）、`scene`（2 runtime / 6 type）；31 条内部边；浏览器 DOM/Canvas |
| `src/server/` | 1 | `buildProxyRequest`（`api.ts:40`）、`handleChat`（`:87`）、`createApiServer`（`:153`） | 最小 HTTP 后端：静态托管 + `POST /api/chat` 代理；`:71` 复用 `problem/parser/llm.ts:67` 的 `buildUserContent` 组装用户消息。 | `npm run serve` 直接执行、`tests/milestoneP-step5-proxy.test.ts` | `node:http`/`node:fs/promises`/`node:path` + `problem/parser/llm` 单文件；无 `src/` 文件反向依赖它 |
| `src/legacy/` | 5 | `PhysicsState`/`SimulationResult`（`types.ts:17,42`）、`rk4Step`（`integrator.ts:5`）、`legacySceneToModelConfig`（`adapters.ts:252`）、`modelStateToLegacyState`（`:340`）、`runModelSimulation`（`simulator.ts:90`）、`simulate`（`:126`） | 兼容尾。`simulator.ts:94-95` 先适配旧场景为 `ModelSceneConfig` 再调内核，`:98-115` 把结果转回旧形状。`index.ts:1` 自述“旧 PhysicsScene 链路与 golden 回归专用”。 | `render/{pageRenderer,problemPage,dynamicScene,frameInterpolation,playback,renderConfig}`、测试 | `scene/types`（4 type）、`model/simulator`（1 runtime）、`model/types`（3 type）；8 条内部边 |

**【已证实】** 六个模块加两个根入口共 71 个 `.ts` 文件；`src` 内扫描到 230 条 import 边，其中跨业务模块边 39 条、内部边 175 条、Node 内建 3 条、根入口→render 2 条（证据日志 A/B/C 段）。

---

## 二、实际 import 依赖

### 2.1 模块级有向边（相对路径已解析到真实文件）

| 起点 | 终点 | 总边 | 运行期边 | 仅类型边 | 证据示例 |
| --- | --- | ---: | ---: | ---: | --- |
| `(src-root)` | `render` | 2 | 2 | 0 | `main.ts:1`、`problemMain.ts:1` |
| `problem` | `model` | 11 | 1 | 10 | `bridge.ts:11`、`builder.ts:7`、`solve.ts:12`、`scenarios/inclineEvents.ts:8`（runtime） |
| `legacy` | `model` | 4 | 1 | 3 | `simulator.ts:9`（runtime `simulateConfig`）、`adapters.ts:9`、`simulator.ts:12,25` |
| `legacy` | `scene` | 4 | 0 | 4 | `adapters.ts:1`、`integrator.ts:1`、`simulator.ts:8`、`types.ts:1` |
| `render` | `model` | 13 | 1 | 12 | `problemPage.ts:7`（runtime `runModelConfigSimulation`）、`modelScene.ts:8`、`adapters/*.ts:1` |
| `render` | `problem` | 2 | 2 | 0 | `problemPage.ts:11`、`eventTable.ts:10`（均经 `problem/index.js` barrel） |
| `render` | `legacy` | 7 | 2 | 5 | `pageRenderer.ts:2`（runtime `simulate`）、`problemPage.ts:8`（runtime `legacySceneToModelConfig`）、`playback.ts:1` 等 |
| `render` | `scene` | 8 | 2 | 6 | `pageRenderer.ts:1`、`problemPage.ts:9`（runtime `buildScene`）、`staticScene.ts:1` 等 |
| `server` | `problem` | 1 | 1 | 0 | `api.ts:15` → `problem/parser/llm.js:67` |
| `server` | （Node 内建） | 3 | 3 | 0 | `api.ts:12-14`：`node:http`、`node:fs/promises`、`node:path` |

**【已证实】** `model → 任何其他业务模块`、`scene → 其他业务模块`、`problem → scene/legacy/render/server`、`legacy → problem/render/server`、`server → render/legacy` 均为 0 条边。

```mermaid
flowchart LR
  root["src/main.ts<br/>src/problemMain.ts"] -->|2 runtime| render
  render -->|2 runtime · 5 type| legacy
  render -->|1 runtime · 12 type| model
  render -->|2 runtime| problem
  render -->|2 runtime · 6 type| scene
  legacy -->|1 runtime · 3 type| model
  legacy -->|4 type| scene
  problem -->|1 runtime · 10 type| model
  server -->|1 runtime| problem
```

### 2.2 非静态绑定与副作用边

**【已证实】** 未发现 `import(...)` 动态导入或 `require(...)`；共 7 条 side-effect import，全部用于注册：

- `render/geometryAdapters.ts:7-12` 依次加载 `adapters/{line,circle,ground,spring,pulley,wedge}.ts`；
- `render/problemPage.ts:41` 加载 `./geometryAdapters.js` 触发上述注册；
- 各 adapter 内 `registerGeometryAdapter(...)`（如 `adapters/line.ts:2` → `geometryAdapter.ts:41`）。

### 2.3 测试侧依赖

**【已证实】** 测试直接导入六个目标模块：`model`（最多）、`problem`、`legacy`（23 条，见证据日志 F/J 段）、`scene`、`render`、`server`；`server` 仅被 `tests/milestoneP-step5-proxy.test.ts:5` 导入。测试不属于 `src` 运行链，不计入上面的模块级边。

---

## 三、关键调用关系

| 调用链 | 代码证据 | 跨模块依赖含义 |
| --- | --- | --- |
| 旧页面主流程 | `main.ts:1` → `pageRenderer.ts:102 mountPage` → `:109 buildScene()`（`sceneConfig.ts:28`）→ `:110 simulate()`（`legacy/simulator.ts:126`）→ `:118 simulateModel` → `:90 runModelSimulation` → `:94 legacySceneToModelConfig`（`legacy/adapters.ts:252`）→ `model/simulator.ts:160 simulateConfig` → `render/playback.ts` + `dynamicScene.ts` | `render → scene → legacy → model` 单向贯穿；旧入口实际依赖 legacy |
| 新页面主流程 | `problemMain.ts:1` → `problemPage.ts:82 mountProblemPage` → `parser/{rule,llm,chain}` → `problem/index.ts` → `:503 buildSceneConfig`（`builder.ts:19`）→ `scenarios/registry.ts:87 getScenarioRecipe` → `recipe.build` → `problemPage.ts:414/:507 runModelConfigSimulation`（`model/simulator.ts:281`）→ `:504 solveTargets`（`solve.ts:192`）→ `:232 formatAnswers` / `:286 renderEventTableHtml` / `:371 drawModelScene` | `render → problem → model`；`model` 不回调上层 |
| PHYS-001 交汇点 | `problemPage.ts:594 loadPhys001` → `:597 legacySceneToModelConfig(buildScene())` → `:598 applyConfig` → 同一内核 `runModelConfigSimulation` | 新页面保留一条显式 legacy 桥接；源码注释 `:590-592` 声明两条管线共用内核 |
| 后端代理 | `api.ts:153 createApiServer` → `:87 handleChat` → `buildProxyRequest`（`:40`，其中 `:71` 调 `problem/parser/llm.ts:67 buildUserContent`）→ `upstreamFetch` | `server` 只复用题面消息组装函数，不进入解析/仿真链 |
| 内核内部编排 | `model/simulator.ts:173 createMotionRegistry`、`:174 createEventRegistry`、`:191 motions.forStage`、`:193 events.forStage` | 注册表在内核自洽闭合 |
| 场景注册（启动副作用） | `scenarios/registry.ts:122-129` 导入并 `registerScenario(...)`；`incline.ts:27` 依赖 `inclineEvents.ts`；`inclineEvents.ts:8` 调 `model/events.ts:807 registerEventModel` | `problem` 在模块初始化时向 `model` 注册扩展原语 |
| 几何注册（启动副作用） | `problemPage.ts:41` → `geometryAdapters.ts:7-12` → `geometryAdapter.ts:41 registerGeometryAdapter` | 渲染层用副作用 import 完成内置 adapter 注册 |

**【已证实】** 新页面同一次 `applyParsed` 中同一 `config` 被仿真两次：`:507 runModelConfigSimulation(config, {dt:0.001})` 供 `:504 solveTargets`，随后 `:509 applyConfig` 在 `:414` 再次 `runModelConfigSimulation`。两处输入相同、实现为确定函数；该事实与 B1-02 §4.2 的记录一致，本审计只确认调用结构，不评价结果一致性风险。

---

## 四、循环依赖检查

扫描方法：对 230 条 `src` 边按“全部边”与“仅运行期边（排除 `import type`/`export type`）”分别建图，Tarjan 求 SCC（证据日志 D/E 段）。

| 检查项 | 结果 | 分级 |
| --- | --- | --- |
| 模块级 SCC | **0 个**。九个节点（六个模块 + 根入口 + server）构成 DAG | **【已证实】** |
| 文件级 SCC（含 type-only） | **3 个** | **【已证实】** |
| 文件级 SCC（仅 runtime） | **1 个** | **【已证实】** |

3 个静态 SCC 明细：

1. `problem/scenarios/{connection,incline,projectile,spring}.ts ↔ problem/scenarios/registry.ts`：recipe 仅以 `import type { ScenarioAssemblyInput, ScenarioRecipe, ... } from "./registry.js"` 依赖注册表（如 `connection.ts:27`、`incline.ts:22`），注册表在 `registry.ts:123-126` 反向 runtime 导入 recipe。`registry.ts:122` 注释明确写了“recipe 对 registry 只有类型依赖，不构成运行期循环”。运行期图中此 SCC 消失。
2. `problem/answerFormat.ts ↔ problem/answerFormatters.ts`：`answerFormat.ts:17` runtime 导入 `formatTypedAnswer`；`answerFormatters.ts:13-18` runtime 导入 `formatExactAnswer` 等。**这是唯一运行期文件级环。**
3. `problem/index.ts ↔ problem/parser/index.ts ↔ problem/parser/rule.ts`：`rule.ts:1` 以 `import type ... from "../index.js"` 指向自己的 barrel，`index.ts:12` 再导出 `parser/index.js`，后者 `:5` 再导出 `rule.ts`。运行期图中此 SCC 消失。

**【假设】** type-only 环在 TS 编译产物/打包后是否完全擦除、以及是否会影响初始化顺序，本审计只做静态判断，未构建、未运行验证。`answerFormat ↔ answerFormatters` 的运行期环是否已造成可观察问题亦未验证。

---

## 五、违反分层原则的依赖

分层原则以仓库自身约定为准，不引入外部架构偏好：`tests/legacyBoundary.test.ts:1-5` 明确“兼容尾集中在 `src/legacy/`，内核 `src/model/` 只依赖自己”，并在 `:30-41` 用 LEG-1 固化为回归门。

| 观察 | 判定 | 分级与理由 |
| --- | --- | --- |
| `model → 外部业务模块` 为 0；LEG-1 所守的边界成立 | 不违反 | **【已证实】** 静态扫描与测试断言一致 |
| `scene → 其他业务模块` 为 0，`server` 只被测试和直接运行使用 | 不违反 | **【已证实】** 证据日志 C/I 段 |
| `render` 两个主入口都 runtime 依赖 legacy：`pageRenderer.ts:2,110`、`problemPage.ts:8,597` | 与声明范围存在张力 | **【已证实】** 事实；**【风险】** `legacy/index.ts:1` 声明 legacy 为“golden 回归专用”，主流程实际使用 legacy 的场景适配/仿真门面，声明与实际用途不一致 |
| `problem/scenarios/inclineEvents.ts:8` runtime 调 `model/events.ts:807 registerEventModel` | 依赖方向符合（上层→内核），但控制方向反转 | **【已证实】** 事实；**【风险】** 题面层在 import 期修改内核全局注册表，注册时机与重复注册行为未被本审计验证 |
| `problem/parser/rule.ts:1` 以 type-only 方式 import 自身上层 barrel `../index.js` | 模块内“由内向上”引用 | **【已证实】** 静态事实；**【风险】** 若将来改为 runtime import，会把当前 type-only SCC 升级为运行期环 |
| `render → problem`（`eventTable.ts:10`、`problemPage.ts:11`）经 `problem/index.js` barrel 取符号 | 符合当前分层 | **【已证实】**；**【假设】** barrel 可能扩大可见面，但未发现由此产生的具体缺陷 |

**【已证实】** 没有发现 `model → legacy`、`problem → render`、`server → render/legacy` 等反向依赖；没有发现跨模块的动态导入可绕过上述静态边界。

---

## 六、跨模块重复职责

| 重复对象 | 双方证据 | 判定 | 分级 |
| --- | --- | --- | --- |
| 状态/帧/事件形状 | `legacy/types.ts:17,30,32,42` 的 `PhysicsState`/`SimulationFrame`/`SimulationEvent`/`SimulationResult` ↔ `model/types.ts:37,8,330,340` 的 `ModelPhysicsState`/`ModelFrame`/`ModelSimulationEvent`/`ModelSimulationResult`；转换在 `legacy/adapters.ts:313,340` | 两套并行数据形状，由显式 adapter 连接 | **【已证实】** |
| 帧快照/定位/回放/绘制 | `render/frameInterpolation.ts:44,61,79`（`snapshotFrame`/`frameIndexAt`/`frameAt`）、`playback.ts:1`（`PlaybackController`）、`dynamicScene.ts:158`、`staticScene.ts:71` ↔ `render/modelFrame.ts:44,58,76`（`snapshotModelFrame`/`modelFrameIndexAt`/`modelFrameAt`）、`modelPlayback.ts:25`、`modelScene.ts:305` | 同一渲染层内旧/新两套并行实现，分别由 `pageRenderer`/`problemPage` 使用 | **【已证实】** |
| RK4 积分器 | `legacy/integrator.ts:5 rk4Step` ↔ `model/motions.ts:47 rk4Step`（模块内私有，被 `:231` 等多处调用） | 两份实现；仓库内对 `legacy/integrator.ts` 的调用只有 `legacy/simulator.ts:20` 的 `scale, vec`，未发现 `rk4Step` 调用者 | **【已证实】** 仓库内调用状态；**【假设】** 是否需保留为外部 API 未确认 |
| 答案格式化 | `problem/answerFormat.ts:189 formatValue`、`:212 formatExactAnswer`、`:258 formatAnswers` ↔ `problem/answerFormatters.ts:31 registerAnswerFormatter`、`:96 formatTypedAnswer` | 数值/精确形式规则与按值类型分派分别落在两个文件，且互为 runtime 环 | **【已证实】** 事实；**【风险】** 职责交叠可能使格式化规则出现两个入口 |
| 类型再导出 | `problem/parser/catalog.ts:14` 与 `problem/scenarios/registry.ts:24` 均 `export type { TargetSpec ... } from "../capability.js"` | 同一类型从两个位置再导出 | **【已证实】**；不构成运行期重复计算 |
| 问项映射双实现 | `scenarios/registry.ts:66 ScenarioRecipe.outputs(ir)` ↔ 各 recipe 的 `build()` 内 `outputs: outputsOf/outputsFor(ir)`（如 `spring.ts:281,285`、`projectile.ts:422,426`、`incline.ts:254`） | 同一问项映射存在接口声明与 build 内实现两处；B1-03 F-06 记录运行时只走后者 | **【已证实】** 结构事实 |
| 同一 Config 两次仿真 | `render/problemPage.ts:507` 与 `:414` 均调用 `runModelConfigSimulation(config, {dt:0.001})` | 同一 `applyParsed` 内重复调用，分别服务答案与画面 | **【已证实】**；**【假设】** 未来若引入状态化积分器才会产生一致性问题 |
| 事件类型词表与出口断言 | `problem/types.ts` 的 IR 事件类型、`problem/bridge.ts:39,128` 的映射表、`legacy/types.ts:10` 的 `EventType`；`legacy/simulator.ts:103` 用 `as EventType` 断言 | 三套词表并存，legacy 出口依赖静态断言而非运行时校验 | **【已证实】**；**【风险】** 类型断言不保证运行期取值合法 |

明确**不**判定为重复：`scene/validate.ts:27 validateScene`（旧场景）与 `problem/validate.ts:685 validateProblemIR`（IR）校验对象不同；`problem/parser/assemble.ts` 的 `assembleProblemIR` 产出 IR，而 `builder.ts:19 buildSceneConfig` 产出 `ModelSceneConfig`（`builder.ts:1-5` 注释已区分）。

---

## 七、Legacy 是否被主流程引用

**结论：是，且是运行期引用，不只是测试残留。**

| 主流程入口 | runtime 引用点 | 调用位置 | 用途 |
| --- | --- | --- | --- |
| `index.html` → `src/main.ts` → `render/pageRenderer.ts` | `pageRenderer.ts:2 import { simulate } from "../legacy/simulator.js"` | `pageRenderer.ts:110 simulate(scene, { dt: 0.001 })` | 旧页面完整仿真入口 |
| `problem.html` → `src/problemMain.ts` → `render/problemPage.ts` | `problemPage.ts:8 import { legacySceneToModelConfig } from "../legacy/adapters.js"` | `problemPage.ts:597`，由 `:616` 的 `#loadPhys001` 按钮触发 | 把旧场景转成新管线的 `ModelSceneConfig` |

补充证据：

- **【已证实】** `legacy/index.ts:2-5` 这个 barrel 在 `src/` 与 `tests/` 中均未被 import；测试直接引用具体文件（如 `tests/goldenScenarios.ts:4`、`tests/legacyBoundary.test.ts:11-12`）。
- **【已证实】** `tests/legacyBoundary.test.ts:51-63` 明确要求 legacy 入口与内核入口都可运行且结果形状一致，legacy 在测试体系中是受保护边界。
- **【风险】** `legacy/index.ts:1` 的“golden 回归专用”描述窄于实际使用范围（两个浏览器入口都用到 legacy 文件，虽不经过 barrel）。

---

## 八、建议保持的依赖边界

以下只描述**当前代码已存在、后续变更应继续维持**的边界，不提出重写或更换架构模式的方案。

1. **内核边界**：保持 `src/model/**` 不出模块依赖，继续满足 `tests/legacyBoundary.test.ts:30-41` 的 LEG-1。
2. **题面层边界**：保持 `problem → model` 以 `model/types` 为主；若继续扩展原语，保持 `scenarios/registry.ts:122` 注释所约定的“recipe 对 registry 只有类型依赖”，避免把静态 SCC 变成运行期环。
3. **展示层聚合点**：保持只有 `render` 同时接触 `model`、`problem`、`scene`、`legacy`；新链路与旧链路的汇合点继续留在 `problemPage.ts:594 loadPhys001` 这类显式函数内。
4. **服务端窄依赖**：保持 `server/api.ts:15` 只导入 `problem/parser/llm.js` 的 `buildUserContent`，不引入整套 `problem` barrel 或物理内核。
5. **副作用注册**：保持三类注册点集中——场景注册 `scenarios/registry.ts:122-129`、事件原语 `inclineEvents.ts:8`、几何 adapter `geometryAdapters.ts:7-12` + `problemPage.ts:41`；新增注册继续走这些入口，避免散落到绘图/求解热路径。
6. **Legacy 出口**：继续保持 compatibility 代码集中在 `src/legacy/`，并让 `legacy/adapters.ts` 承担旧/新形状的唯一显式转换点。

---

## 九、需要后续处理的问题

均为**待验证/待澄清**事项，不代表已确认缺陷，也不包含代码改动指令。

1. **【假设】** `answerFormat.ts ↔ answerFormatters.ts` 运行期环的实际初始化顺序：需在构建产物或运行期验证 `formatTypedAnswer`/`formatExactAnswer` 的互调是否稳定；当前仅静态确认环存在。
2. **【假设】** 两个 type-only SCC（`problem/index ↔ parser/index ↔ rule`、`registry ↔ recipe`）是否被编译/打包完全擦除：本审计未执行 `npm run build`，未查看 `dist/` 产物。
3. **【假设】** `legacy/index.ts:1` 的用途声明与主流程实际引用是否一致：需由维护者确认“golden 回归专用”是否应覆盖 `pageRenderer`/`problemPage` 的使用。
4. **【假设】** `legacy/integrator.ts:5 rk4Step` 是否为需保留的外部 API：仓库内未见调用者，但是否被仓库外使用无法从当前代码判断。
5. **【假设】** `render` 内旧/新两套 frame/playback/scene 组件的并存期边界：当前两套都活跃于两个页面，是否仍都需要长期保留未验证。
6. **【假设】** `render → problem/index.js` barrel 的可见面是否长期稳定：当前只观察到两个 runtime 导入点，未评估新增再导出带来的影响。

---

## 附：审计边界说明

- 本报告不修改任何代码或配置；生成物仅为本报告、`B1-04-module-dependencies.json` 与证据日志。
- 本报告未执行 `npm ci` / `build` / `typecheck` / `test` / `serve`；任何通过性结论都不从本审计推导。
- 交叉参考：`reports/audit/batch1/B1-01-project-structure.md`、`B1-02-data-flow.md`、`B1-03-contracts.md` 已在工作区存在。本报告中的依赖图、调用链与重复职责判断均独立基于当前源码取证；其中“两次仿真”“问项映射双实现”“事件类型词表”等条目与 B1-02 §4.2 / B1-03 §4 的结论交叉核对，并已在本报告中重新定位到具体行号。B1-02 的 `npm test` 结论来自其自身日志，本报告未重新执行测试、不据此宣称测试通过。
