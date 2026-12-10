# B1-02：核心数据流审计

> 审计对象：Physics Scene Parser 题面驱动主链路（problem.html → Scene JSON / Renderer）
> 审计性质：**只读审计**。未修改 `src/**`、`tests/**`、`package.json`、`package-lock.json`，未安装依赖，未提交推送。
> 证据命令：`npm test` → **251 / 251 pass，0 fail，退出码 0**，原始日志 `reports/audit/batch1/logs/npm-test-dataflow.log`（SHA-256 `b83e4ce0e55b18516fc21493e77831b943bb5949620856237e29f45860302bd6`）。
> 审计日期：2026-12-10。文中所有路径均相对仓库根目录。

---

## 0. 结论摘要

1. 真实端到端主链路存在且可运行：**题面文本 → ProblemExtraction → ProblemIR → ModelSceneConfig → ModelSimulationResult(frames/events) → TargetAnswer → Canvas/事件表**。入口为 `src/render/problemPage.ts` 的 `solve()`，答案与帧/事件数值**全部来自引擎**，LLM 只产出"抽取事实"，不产出任何物理结果。
2. **"Scene JSON" 这一环在代码中不存在独立产物**：没有任何 `JSON.stringify` 序列化 ProblemIR / ModelSceneConfig 为 Scene JSON，也没有写出文件或返回 Scene JSON 的端点。渲染直接消费内存中的 `ModelSceneConfig + ModelSimulationResult`。这是任务追踪清单第 9 项的事实性缺口（详见 §3.9 与 §5 UNKNOWN-1）。
3. 发现 **1 处确定的重复仿真**（同一 config 在一次 solve 中被仿真两次）与 **1 处重复的桥检查**；发现 **LLM 单位识别失败时的隐式信任分支**、**补参模块硬编码物理初值重建** 两处职责耦合风险。详见 §4。
4. 解析结果与求解结果职责总体分离（parser 不算物理、solver 不重算物理），Scene 与 Renderer 通过 `ModelSceneConfig` 数据接口 + geometry adapter 注册表解耦，但渲染文案表仍含场景专属硬编码（见 §4.7）。
5. 测试覆盖端到端完整（251 个用例全绿）；端到端锚点在 `tests/scenarioEndToEnd.test.ts`、`tests/generatedContracts.test.ts`、`tests/outputSources.test.ts`。

---

## 1. 数据流图（Mermaid）

每个节点标注其实际代码文件。实线为主链路，虚线为分支/兜底链路。`Scene JSON` 节点为虚线框，表示**代码中不存在该产物**。

```mermaid
flowchart TD
    A["① 用户输入题面<br/>problem.html #problem-text / #solve<br/>src/problemMain.ts : mountProblemPage()<br/>src/render/problemPage.ts : solve()"]
    A2["DOM 图片 → data URL<br/>src/render/problemPage.ts : readImageAsDataUrl()<br/>isImageDataUrl()"]
    A -.-> A2
    A2 -.-> A

    B["② 解析器选择<br/>src/render/problemPage.ts : buildParser()<br/>rule → RuleProblemParser<br/>proxy/llm → ParserChain([Llm, Rule])<br/>src/problem/parser/chain.ts : parseWithReport()"]

    C1["②a 规则抽取<br/>src/problem/parser/rule.ts : RuleProblemParser.parse()<br/>matchQuantity / findTargets / findAssumptions"]
    C2["②b LLM 抽取（两阶段）<br/>src/problem/parser/llm.ts : LlmProblemParser.parse()<br/>buildClassificationPrompt → buildExtractionPrompt<br/>extractJsonObject → toExtraction()"]
    P["HTTP 代理（仅转发）<br/>src/server/api.ts : handleChat() / buildProxyRequest()<br/>buildUserContent()"]
    C2 -.-> P
    P -.-> C2

    D["③ ProblemExtraction（事实）<br/>src/problem/parser/assemble.ts : ProblemExtraction<br/>src/problem/scenarios/registry.ts : ScenarioExtractionFacts"]

    E["④ ProblemIR 定义与装配<br/>src/problem/types.ts : interface ProblemIR<br/>src/problem/parser/assemble.ts : assembleProblemIR()<br/>registry.ts : requireScenarioRecipe().assemble()<br/>src/problem/validate.ts : assessProblemIR()/validateProblemIR()"]

    F["④′ 补参分支<br/>src/problem/unknowns.ts : buildUnknownFields()<br/>src/problem/corrections.ts : applyUserCorrections()" ]
    E -.->|status != ready| F
    F -.->|重新评估| E

    G["⑤ Scenario Recipe → Config<br/>src/problem/builder.ts : buildSceneConfig()<br/>src/problem/bridge.ts : inspectBridge()/toModel*()<br/>src/problem/scenarios/*.ts : recipe.build()"]

    H["⑥ Model 初始化与运行<br/>src/model/simulator.ts : runModelConfigSimulation()<br/>simulateConfig()/buildInitialState()<br/>src/model/motions.ts : createMotionRegistry()<br/>src/model/events.ts : createEventRegistry()"]

    I["⑦ Frames + Events<br/>src/model/simulator.ts : 主循环 (RK4)<br/>src/model/eventSystem.ts : locateEventTime()/buildEvent()<br/>src/model/types.ts : ModelSimulationResult"]

    J["⑧ Target Solver<br/>src/problem/solve.ts : solveTargets()/answerOf()<br/>config.outputs (ModelOutputDef.source)<br/>src/problem/answerValue.ts : castAnswerValue()"]

    K["⑨ 答案格式化<br/>src/problem/answerFormat.ts : formatAnswers()<br/>src/problem/exactForm.ts : toExactForm()"]

    L["⑨ Renderer<br/>src/render/problemPage.ts : applyConfig()/render()<br/>src/render/modelScene.ts : drawModelScene()<br/>src/render/modelPlayback.ts : ModelPlaybackController<br/>src/render/eventTable.ts : renderEventTableHtml()<br/>src/render/geometryAdapters.ts : adapter 注册"]

    S["Scene JSON（不存在独立序列化产物）<br/>仅 ProblemIR 为可序列化 JSON 结构<br/>src/problem/types.ts 头部注释"]

    A --> B
    B --> C1
    B --> C2
    C1 --> D
    C2 --> D
    D --> E
    E --> G
    G --> H
    H --> I
    I --> J
    J --> K
    K --> L
    I --> L
    G -.-> L
    E -.-> S
    S -.->|不存在，渲染直读内存对象| L
```

---

## 2. 入口与题目接入（追踪项 1）

系统有 **三个入口**，其中只有第一个是题面驱动主链路：

| 入口 | 宿主页面 | 入口函数 | 数据来源 | 结果 |
|---|---|---|---|---|
| 题面驱动（主） | `problem.html` | `src/problemMain.ts` → `mountProblemPage()`（`problemPage.ts:82`） | `#problem-text` 文本 + `#problemImages` 图片 + URL `?q=` | 解析 → 仿真 → 答案 + 渲染 |
| legacy 固定场景 | `index.html` | `src/main.ts` → `mountPage()`（`pageRenderer.ts:102`） | `buildScene()` 内置 PHYS-001 | `simulate()` → legacy 渲染 |
| legacy 场景转新管线 | `problem.html` `#loadPhys001` / `?scene=phys001` | `problemPage.ts:loadPhys001()`（:594） | `legacySceneToModelConfig(buildScene())` | 直接进入 `applyConfig()` |

输入对象：`ParseRequest { questionId, text, images? }`（`src/problem/parser/types.ts:4`）。主链路中 `questionId` 被写死为 `"PHYS-002"`（`problemPage.ts:438`）。

---

## 3. 九个节点的逐节点记录

### 3.1 节点 1：输入题目如何进入系统

| 维度 | 内容 |
|---|---|
| 文件路径 | `src/render/problemPage.ts`、`src/problemMain.ts`、`problem.html` |
| 函数名称 | `mountProblemPage()`、`solve()`、`buildParser()`、`readImageAsDataUrl()` |
| 输入类型 | DOM 事件（`#solve` click / `#problemImages` change）；`URLSearchParams` |
| 输出类型 | `ParseRequest`（`{questionId, text, images?}`） |
| 关键字段 | `questionId="PHYS-002"`、`text=textarea.value`、`images=selectedImages`（data URL） |
| 调用者 | `problemMain.ts`（入口）；按钮事件；页面初始化时自动 `solve()`（`problemPage.ts:756`） |
| 被调用者 | `buildParser()` → `ParserChain.parseWithReport()` / `RuleProblemParser.parse()` |
| 异常处理 | `run().catch()` 区分 `ProblemParseError`（按 reason 提示）与未预期错误（`:461-471`）；图片读取失败提示并清空 input（`:729-736`） |
| 测试覆盖 | `tests/milestoneP-step5-proxy.test.ts`（P5-10~15 代理与静态托管）；**页面 DOM 装配层无直接单测**（ProblemPageHandle 未被测试断言）→ UNKNOWN-2 |

### 3.2 节点 2：文本如何被解析为中间结构

| 维度 | 内容 |
|---|---|
| 文件路径 | `src/problem/parser/rule.ts`、`src/problem/parser/llm.ts`、`src/problem/parser/chain.ts`、`src/problem/parser/catalog.ts`、`src/problem/parser/units.ts` |
| 函数名称 | `RuleProblemParser.parse()`（rule.ts:126）、`LlmProblemParser.parse()`（llm.ts:519）、`ParserChain.parseWithReport()`（chain.ts:34）、`matchQuantity()`、`toExtraction()`、`extractJsonObject()`、`normalizeUnit()` |
| 输入类型 | `ParseRequest`；LLM 侧为 `LlmTransport` 返回的原始文本 |
| 输出类型 | `ProblemExtraction`（别名 `ScenarioExtractionFacts`） |
| 关键字段 | `scenarioKind`、`givens[]`、`targets[]`、`assumptions[]`、`answerFormat?`、`confidence`、`evidence[]`、`warnings[]`、`parser` |
| 调用者 | `problemPage.ts:solve()` → `buildParser()` |
| 被调用者 | `assembleProblemIR()`；`requireScenarioRecipe()` / `targetSpecsOf()` / `normalizeUnit()` |
| 异常处理 | 空文本 → `invalid_text`；未识别场景 → `unsupported_scenario`；无物理量 → `no_parameters`；LLM 坏 JSON/越界字段 → `parse_failed`；链中失败尝试被记录并回落（chain.ts:37-59） |
| 测试覆盖 | `milestoneP-step1`、`milestoneP-step4`、`milestoneP-step4-llm`（P4-10~23）、`llmTwoStage`（TS-1~5）、`milestoneP-step5-image`、`milestoneP-step5-proxy`、`scenarioEndToEnd`、`generatedContracts`（GEN-4） |

### 3.3 节点 3：ProblemIR 如何定义和生成

| 维度 | 内容 |
|---|---|
| 文件路径 | `src/problem/types.ts`、`src/problem/parser/assemble.ts`、`src/problem/validate.ts` |
| 函数名称 | `interface ProblemIR`（types.ts:250）、`assembleProblemIR()`（assemble.ts:24）、`assessProblemIR()`（validate.ts:709）、`validateProblemIR()`（:685） |
| 输入类型 | `ParseRequest` + `ProblemExtraction` |
| 输出类型 | `ProblemIR`（schemaVersion `"1.0"`） |
| 关键字段 | `sceneId`、`source`、`scenario`、`frame`、`givens`、`bodies`、`geometry`、`constraints`、`forces`、`motionStages`、`candidateEvents`、`unknowns`、`targets`、`outputSpec`、`validation`、`parseMeta`、`status` |
| 调用者 | `RuleProblemParser.parse()` / `LlmProblemParser.parse()` / `ParserChain` |
| 被调用者 | `requireScenarioRecipe().assemble()` 提供骨架；`assessProblemIR()` 产出 unknowns+status；`validateProblemIR()` 做结构与引用一致性校验 |
| 异常处理 | 未注册场景 → 抛错（assemble.ts:28）；校验失败 → `ProblemIRValidationError`（携带 issues 数组）；缺参不抛错而是 status=`missing_information` |
| 测试覆盖 | `milestoneP-step0`（P0-1~5）、`milestoneP-step1`、`milestoneP-step2`、`milestoneP-step15`、`capabilityContract`、`scenarioContract`（SC-5）、`generatedContracts` |

> 设计要点：`ProblemIR` 是唯一对外契约，源码注释明确"对外 JSON 直接序列化本结构，不引入第二套 schema 映射层"（types.ts:8）。

### 3.4 节点 4：ProblemIR 如何进入 Scenario Recipe

| 维度 | 内容 |
|---|---|
| 文件路径 | `src/problem/scenarios/registry.ts`、`src/problem/scenarios/*.ts`（projectile / spring / connection / incline）、`src/problem/capability.ts`、`src/problem/bridge.ts` |
| 函数名称 | `registerScenario()`、`requireScenarioRecipe()`、`getScenarioRecipe()`、`ScenarioRecipe.assemble()`、`defineCapability()`、`inspectBridge()` |
| 输入类型 | `assemble`：`ScenarioAssemblyInput`；`build`：`ProblemIR` |
| 输出类型 | `ScenarioSkeleton`（frame/bodies/geometry/relations/constraints/forces/initialConditions/motionStages/candidateEvents + geometryValid）；`ScenarioCapability` |
| 关键字段 | recipe `id` 与 capability.id / `ir.scenario.kind` 三者必须一致（registry.ts:75）；必抽量/必答问项/必备假设来自 capability |
| 调用者 | `assembleProblemIR()`（骨架）、`buildSceneConfig()`（构建） |
| 被调用者 | 各 recipe 的 `assemble()` / `build()` / `outputs()`；bridge 的 `toModel*()` 系列 |
| 异常处理 | 未注册场景抛错；重复注册抛错；必答问项无对应 targetSpec 时注册即抛错（registry.ts:78-83） |
| 测试覆盖 | `scenarioContract`（SC-1~6）、`capabilityContract`（CAP-1~3）、`bridgeContract`（BR-1~4）、`generatedContracts`（GEN-1~4）、`inclineEndToEnd`（INC-E2E-4） |

> 已注册场景（registry.ts:127-132）：`projectile.horizontal_launch`、`spring.vertical_static_equilibrium`、`connection.fixed_pulley_horizontal_hanging`、`incline.smooth`、`incline.friction`、`incline.applied`。

### 3.5 节点 5：Scenario Recipe 如何转换为 Model Scene Config

| 维度 | 内容 |
|---|---|
| 文件路径 | `src/problem/builder.ts`、`src/problem/bridge.ts`、`src/problem/scenarios/projectile.ts`（及其余 recipe）、`src/model/types.ts` |
| 函数名称 | `buildSceneConfig()`（builder.ts:19）、`recipe.build()`（如 `buildConfig()` projectile.ts:368）、`toModelId()`/`toModelGeometryKind()`/`toModelConstraintKind()`/`toModelForceKind()`/`toModelEventType()`/`toModelSide()` |
| 输入类型 | `ProblemIR` |
| 输出类型 | `ModelSceneConfig`（types.ts:219） |
| 关键字段 | `id`、`frame`、`environment{gravity,airResistance,groundY}`、`bodies`、`geometry`、`forces`、`constraints`、`initial{stageId,body,q,activeConstraints}`、`stageGraph[]`、`events[]`、`outputs[]?` |
| 调用者 | `problemPage.ts:applyParsed()`（:503）、`tests/scenarioEndToEnd.ts`、`tests/generatedContracts.ts` |
| 被调用者 | `inspectBridge()`；recipe 内 `givenValue()` / `bindingsOf()` / `outputsOf()` |
| 异常处理 | 未注册场景 → `ProblemBuildError("unsupported_scenario")`；桥不可翻译 → `ProblemBuildError("invalid_geometry")`；缺参 → `"missing_parameter"`；非法 h/g → `"invalid_geometry"`（projectile.ts:381-389） |
| 测试覆盖 | `milestoneP-step2`（P2-1/4/6/7）、`bridgeContract`（BR-3/4）、`scenarioContract`（SC-3/6）、`p1b-spring`、`p1b-rope`、`inclineEndToEnd` |

> 契约声明：求解目标映射 `outputs` 的注释明确"物理内核不读取"（types.ts:236），即输出声明不参与积分。

### 3.6 节点 6：Model 如何初始化和运行

| 维度 | 内容 |
|---|---|
| 文件路径 | `src/model/simulator.ts`、`src/model/motions.ts`、`src/model/events.ts`、`src/model/forces.ts`、`src/model/constraints.ts`、`src/model/primitiveExtensions.ts` |
| 函数名称 | `runModelConfigSimulation()`（simulator.ts:281）、`simulateConfig()`（:160）、`buildInitialState()`（:38）、`createMotionRegistry()`（motions.ts:1065）、`createEventRegistry()`（events.ts:854）、`applyModelPatch()`（simulator.ts:87） |
| 输入类型 | `ModelSceneConfig` + `ModelSimulationOptions{dt?,maxDuration?}` |
| 输出类型 | 初始 `ModelPhysicsState`（`buildInitialState`），随后进入主循环 |
| 关键字段 | `time`、`body{position,velocity,acceleration}`、`stageId`、`q`、`activeConstraints`、`forces`、`scalars`、可选 `bodies` |
| 调用者 | `problemPage.ts:applyConfig()` / `applyParsed()`；legacy `simulate()` → `simulateModel()` → `runModelSimulation()` → `simulateConfig()` |
| 被调用者 | `motion.initialize()` / `motion.integrate()`、`event.estimateTime/condition/action`、`applyModelPatch()` |
| 异常处理 | 迭代 > 1,000,000 抛错（:187）；事件时间非有限抛错（:199）；未在 maxDuration 内到终止阶段抛错（:261-263）；阶段/运动模型缺失抛错（motions.ts:1080-1082） |
| 测试覆盖 | `milestoneE-step7`（E7-1/2）、`batch0`（B0-01~05）、`milestoneA/B`、`p1a`、`p1b-*`、`primitiveRegistry`、`legacyBoundary`、`golden`、`benchmark` |

> 初始化细节：`buildInitialState()` 在初始化后再以 `h=0` 走一步，使 t=0 帧带齐受力记录（simulator.ts:35-50）。legacy 入口用专用构造器 `initialModelState()`（`src/legacy/simulator.ts:55`）保持 PHYS-001 初值逐字节不变。

### 3.7 节点 7：Simulation 如何产生 Frames 和 Events

| 维度 | 内容 |
|---|---|
| 文件路径 | `src/model/simulator.ts`、`src/model/eventSystem.ts`、`src/model/events.ts`、`src/model/motions.ts` |
| 函数名称 | `simulateConfig()` 主循环（:182-259）、`eventShouldTrigger()`、`estimateEventTime()`、`locateEventTime()`、`buildEvent()` |
| 输入类型 | `ModelPhysicsState` + 当前阶段 `motion` / `events` |
| 输出类型 | `ModelSimulationResult { frames: ModelPhysicsState[], events: ModelSimulationEvent[], meta }` |
| 关键字段 | 事件 `{id,type,time,position,velocity,previousStage,nextStage}`；`meta{dt,duration,solver,tolerance}`；solver 名 `"RK4 + bisection + recontact"` |
| 调用者 | `runModelConfigSimulation()` / `runModelSimulation()` |
| 被调用者 | `motion.integrate()`（RK4）、`event.guard/condition/action/locateCondition`、`createEventProbe()`、`applyModelPatch()` |
| 异常处理 | 无事件则推进帧；多事件按 `priority` 取最高（prioritize() :154）；二分 48 次定位事件时刻；事件 action 可 terminate |
| 测试覆盖 | `milestoneB`（B1~B10 含解析解对照与收敛）、`milestoneE-step3/6`、`p1a`、`p1b-contact/rope/spring/xtra`、`golden`、`benchmark`、`milestoneP-step3`（P3-11~18 新管线与 legacy 对齐） |

### 3.8 节点 8：Target Solver 如何计算目标量

| 维度 | 内容 |
|---|---|
| 文件路径 | `src/problem/solve.ts`、`src/problem/answerValue.ts`、`src/problem/scenarios/*.ts`（`outputs()`） |
| 函数名称 | `solveTargets()`（solve.ts:192）、`answerOf()`（:100）、`eventOf()`、`frameOf()`、`valueOf()`、`castAnswerValue()` |
| 输入类型 | `ProblemIR` + `readonly ModelOutputDef[]`（即 `config.outputs`） + `ModelSimulationResult` |
| 输出类型 | `TargetAnswer[]`（`{id,label,value,unit,basis,typed?}`） |
| 关键字段 | `source.kind` ∈ `event_time / event_position / event_speed / event_acceleration_magnitude / scalar / state_q / body_state`；`basis` 记录取值依据 |
| 调用者 | `problemPage.ts:applyParsed()`（:504-508）；端到端测试 |
| 被调用者 | 仅读 `result.frames`/`result.events`；不做物理计算 |
| 异常处理 | 缺映射 → `ProblemSolveError("unsupported_target")`；缺事件 → `"missing_event"`；缺字段 → `"missing_value"` |
| 测试覆盖 | `outputSources`（OS-1~4）、`answerValues`（AV-1~4）、`milestoneP-step2`（P2-2/3）、`scenarioEndToEnd`（E2E-1~3）、`inclineEndToEnd`、`p1b-spring`/`p1b-rope`、`benchmark`（B-04~06） |

> 关键事实：solver **不重新计算物理**，只按 `ModelOutputDef.source` 从引擎结果取值（solve.ts:3-5 注释）。例如平抛三问分别取 `event_time`、`event_position(horizontal_from_origin)`、`event_speed`（projectile.ts:356-366）。

### 3.9 节点 9：最终结果如何进入 Scene JSON 和 Renderer

| 维度 | 内容 |
|---|---|
| 文件路径 | `src/problem/answerFormat.ts`、`src/problem/exactForm.ts`、`src/problem/answerFormatters.ts`、`src/render/problemPage.ts`、`src/render/modelScene.ts`、`src/render/modelPlayback.ts`、`src/render/eventTable.ts`、`src/render/geometryAdapter.ts`、`src/render/geometryAdapters.ts` |
| 函数名称 | `formatAnswers()`、`formatExactAnswer()`、`resolveAnswerFormat()`、`toExactForm()`、`applyConfig()`（problemPage.ts:407）、`render()`、`drawModelScene()`、`buildModelViewTransform()`、`renderEventTableHtml()` |
| 输入类型 | `TargetAnswer[]` + `ModelSimulationResult` + `ModelSceneConfig` + `ModelLayerOptions` |
| 输出类型 | DOM/Canvas 渲染；无磁盘产物 |
| 关键字段 | 答案表（值/参考小数/取值依据）、事件表（坐标/|a|，多保留 1 位）、视图变换（`scale`/`origin`）、播放快照 |
| 调用者 | `applyParsed()` → `applyConfig()`；`loadPhys001()` → `applyConfig()` |
| 被调用者 | `runModelConfigSimulation()`、`formatAnswers()`、`ModelPlaybackController`、`drawModelFrame/drawModelGeometry/drawModelScene` |
| 异常处理 | 无 config/result/view 时画空态（problemPage.ts:365-367）；视图跨度为 0 时补 `MIN_SPAN=0.5` 防除零（modelScene.ts:50,79）；非有限值显示 `—`（fmt() :60） |
| 测试覆盖 | `milestoneP-step3`（P3-1~40，含格式/精确形式/事件表/视图/播放）、`milestoneC`、`geometryAdapter`（GA-1~4）、`milestoneE-step8`（E8-1~3） |

**Scene JSON 事实**：全仓库 `JSON.stringify` 仅出现在 LLM 请求体（`parser/llm.ts:91`、`server/api.ts:66`）、响应体（`api.ts:83`）、localStorage 设置（`problemPage.ts:150`）。**没有**把 ProblemIR / ModelSceneConfig / 仿真结果序列化为 Scene JSON 的函数、端点或文件写出。渲染链路直接把内存对象从 `applyConfig()` 传给 renderer（problemPage.ts:411-431）。故追踪项 9 的 "Scene JSON" 环节标记为**不存在（UNKNOWN-1）**，而非"存在但未测试"。

---

## 4. 重点检查项结论

### 4.1 字段丢失 —— 部分存在（可控），无致命丢失

- **校验器内的投影丢弃**：`validate.ts` 的 `expectRelation/expectConstraint/expectForce/expectInitialCondition/expectMotionStage/expectCandidateEvent` 重建对象时只保留核心字段（例如 `expectRelation` 丢 `contactSide/properties/verification`，`expectForce` 丢 `magnitude`，`expectMotionStage` 丢 `regionId/startCondition/endCondition`）。但这些返回值**仅用于 `collectIssues()` 的引用一致性检查，不写回 IR**（validate.ts:506-575），因此不造成主链路字段丢失。属"只读投影"，风险等级低。
- **Recipe → Config 的字段收窄**：`recipe.build()` 只把 IR 中 `givens[].value` 写入 Config，丢弃 `rawValue/rawUnit/sourceText/confidence`（如 projectile.ts:377-379、:397-403）。这些是解析溯源元数据，模型层不消费，属设计取舍；但意味着 **Config 之后无法追溯原始单位**。
- **`toExtraction()` 的 `rawText` 形参未被使用**（llm.ts:449）——无效参数，无功能影响。
- **LLM givens 的 `confidence` 被硬编码为 1**（llm.ts:413），模型对单量的置信度未逐项透传。

### 4.2 重复转换 —— 发现 2 处确定重复

1. **同一 Config 在一次 solve 中被仿真两次**（确定）：
   - `problemPage.ts:503-508`：`buildSceneConfig()` 后调用 `runModelConfigSimulation(config, {dt:0.001})` 供 `solveTargets()` 求值；
   - `problemPage.ts:509` → `applyConfig()`（:407）内再次 `runModelConfigSimulation(config, {dt:0.001})`（:414）。
   - 两次输入完全相同，结果应一致，但产生两份独立 `ModelSimulationResult`（渲染用第二份，答案用第一份）。**潜在一致性风险**：若仿真含随机性或未来引入可变状态，答案与画面可能来自不同运行结果。目前函数纯确定，实测一致（P3-12 逐帧偏差 0 佐证）。建议后续合并为一次仿真、两处共用。
2. **Bridge 静态检查重复**：`buildSceneConfig()` 调用 `inspectBridge(ir)`（builder.ts:27），随后 `projectile.buildConfig()` 内又调用一次 `inspectBridge(ir)`（projectile.ts:369）。冗余但无副作用。
3. 非重复：规则版与 LLM 版各自做一次 `normalizeUnit()`，属互斥分支；LLM 两阶段（分类+抽取）是分层而非重复。

### 4.3 隐式默认值 —— 存在多处，均已在代码中显式声明为常量

| 位置 | 默认 | 说明 |
|---|---|---|
| `projectile.ts:395` | `mass = 1` kg | 题目不给质量时静默取 1；平抛质量不影响运动学，但 Config 中出现未声明的量 |
| `simulator.ts:168-169` | `dt=0.001`, `maxDuration=20` | 仿真步长与上限 |
| `problemPage.ts:414,507` | `dt:0.001` 硬编码 | 页面绕过 `runModelConfigSimulation` 默认值显式传入 |
| `bridge.ts:163` | side=`unilateral-outer` | 接触侧缺省 |
| `events.ts` 多处 | `geometryId="geometry.circularTrack"`、`nextStageId="landed"/"projectile"` | 事件模型按 fallback 取几何/下一阶段 |
| `llm.ts:499` | `confidence=0.7` | 模型未给置信度时 |
| `llm.ts:360-363` | fallback unit 由注册表 hint 派生 | 单位缺失时的兜底 |
| `corrections.ts:12-16` | `h→m, v0→m/s, g→m/s²` | 补参默认单位 |
| `answerFormat.ts:56-57` / `problemPage.ts:213` | 2 位有效数字，夹在 [2,3] | 答案呈现格式 |
| `eventSystem.ts:20` | 二分迭代 48 次 | 事件定位精度 |
| `parser/units.ts:51-53` | 单位不认识则数值原样、单位取 fallback | "宁可不换算，也不猜"（显式策略） |

### 4.4 未经验证的字段映射 —— 发现 1 处需关注

- **LLM 单位识别失败时的隐式信任**（llm.ts:392-397）：当模型给 `value` 但单位不在 `UNIT_RULES` 中时，`normalized.recognized=false`，代码执行 `siValue = given`（原样信任模型的数值）而 `siUnit = fallback`（单位被改成兜底单位）。即**数值与单位可能来自不同依据**，未做一致性校验，也未告警。属"未经验证的字段映射"，风险中等。
- 其余映射是封闭词表 + 静态 Record（`bridge.ts`），并有 `inspectBridge()` 检查每个 IR 声明是否可翻译（不可翻译显式拒绝，test BR-4 覆盖）；validate 层对 relation/constraint/force/initialCondition/stage/event 的 `objectId/sourceId/geometryId` 做存在性引用检查（validate.ts:502-575）。这部分验证充分。
- `benchmark.ts` 的 `BENCHMARK_FORCE_TYPE_MAP` 含 `centripetal→"centripetal"`，但 `FORCE_KIND_MAP` 的键（IR force 类型）中无 `centripetal`；该映射若被使用会产出无模型层对应的 force。测试 B-03 仅验证"映射落点在 IR 词表内"，而 `"centripetal"` **不在** `IR_FORCE_KINDS`（bridge.ts:35-38）。→ 记为 UNKNOWN-3，需人工确认 benchmark 中是否有 centripetal 条目实际走到 builder。

### 4.5 LLM 直接输出最终物理结果 —— 未发现（设计正确）

- LLM 提示词明确"只做抽取，不做解题，不编造题目里没有的数据"（llm.ts:173,234）；输出 JSON 结构仅含 `scenarioKind/givens/targets/assumptions/answerFormat/confidence/evidence/warnings`（llm.ts:176-188）。
- `toExtraction()` 只解析上述字段；`parseTarget()` 强制 target 来自词表（:422-430）；`parseGiven()` 的 id 必须在 hint 表内（:369-375）。**不存在接收"答案/数值结果"的字段**。
- 所有物理量（时间、距离、速度、加速度、伸长量、张力）均由 `solveTargets()` 从 `result.frames/events` 取值。精确形式（如 `2√5`）由 `exactForm.ts` 对引擎数值做识别，`symbolic` 文本来自输出声明而非 LLM。
- `answerFormat` 由 LLM 给出时只影响显示位数，`answerFormat.ts:12` 注释明确"不改变 solve 层算出的精确值"。

### 4.6 解析结果与求解结果的职责混合 —— 总体分离，1 处局部混合

- **分离证据**：parser 只产事实（rule.ts:120 注释"不做物理计算"；llm.ts 注释"场景骨架由 assembleProblemIR 统一装配，避免模型编造约束/几何"）；solve 只取值（solve.ts:3-5）；recipe 的 `assemble()`（骨架）与 `build()`（Config）职责区分。
- **局部混合**：`corrections.ts:113-136` 的 `applyUserCorrections()` 在补参时直接重建物理初值——硬编码 `ball_001` 的 velocity、ground 的 `params.y=-h`，并写 `validation.geometryValid=h!==undefined`。这是把"物理初值/几何更新"逻辑放进"用户修正"模块，且硬编码 id。补 `v0`/`h` 的联动正确性由 P1.5-2 测试守护，但新增场景若不用 `ball_001`/`ground` 则补参不会联动。风险等级中，属场景知识泄漏进通用补参层。

### 4.7 Scene 与 Renderer 耦合 —— 新管线解耦良好，文案层有残留

- **解耦证据**：renderer（`modelScene.ts`）只依赖 `ModelSceneConfig` + `ModelSimulationResult` + `ModelRenderState`，**不 import ProblemIR**；几何绘制走 adapter 注册表（`geometryAdapters.ts` 一次 import 完成注册，核心无 kind 分支，GA-2 测试验证）；输出声明 `outputs` 被注明"物理内核不读取"。
- **数据耦合（必要）**：`buildModelViewTransform()` 直接读 `config.frame.origin`、`config.environment.groundY`、`result.frames/events`（modelScene.ts:62-72），属渲染对 Config 数据形状的依赖，非场景逻辑耦合。
- **残留硬编码**：`src/render/labels.ts:9-23` 的 `STAGE_LABELS`/`EVENT_LABELS` 把 PHYS-001 与抛体的阶段/事件文案写在一张全局表里。虽 `eventLabel()`/`stageLabel()` 对未知类型回退为原 id（:25-31），不阻塞新场景，但新增场景的中文文案需改该文件，属"文案与场景的隐式耦合"。
- **legacy 页面强耦合**：`pageRenderer.ts:209-214` 把 PHYS-001 四个事件跳转按钮写死；`staticScene.ts` 的 `buildStaticDrawPlan()` 依赖 `plan.incline/plan.arc/plan.groundScreenY`。这是 legacy 固定场景页面，不属题面驱动主链路，明确隔离在 `src/legacy` + `pageRenderer.ts`，不影响新管线。

---

## 5. UNKNOWN 清单（无法从代码确认，不自行补全）

1. **UNKNOWN-1 — Scene JSON 产物**：任务要求追踪"最终结果如何进入 Scene JSON"，但仓库内不存在任何 Scene JSON 序列化函数、端点或文件。无法确认这是"设计上省略"还是"计划中未实现"。当前事实：渲染直接消费内存对象。
2. **UNKNOWN-2 — 页面装配层测试**：`mountProblemPage()` 返回的 `ProblemPageHandle`（controller/ir/answers）未被任何测试直接断言；DOM 事件绑定与 `#solve` 主流程缺乏自动化覆盖。相关行为仅通过底层模块测试间接覆盖。
3. **UNKNOWN-3 — benchmark centripetal 映射**：`BENCHMARK_FORCE_TYPE_MAP` 中 `centripetal→"centripetal"` 的落点不在 `IR_FORCE_KINDS` 中；benchmark 数据是否含该类型、走到 builder 后如何被拒绝，未在本次只读审计中逐一核对 benchmark 数据文件。
4. **UNKNOWN-4 — 两次仿真的结果一致性保证**：当前两次 `runModelConfigSimulation` 为纯函数故结果相同，但代码层无断言/共享机制保证答案与画面来自同一次运行；未来若引入状态化积分器，此处会成为不一致来源。是否接受该风险由项目负责人决定。
5. **UNKNOWN-5 — 既有审计文档与当前代码的一致性**：`reports/题面解析/`、`reports/模型库重构/` 等历史报告描述的设计与当前实现可能存在漂移；本次审计以当前 `src/**` 实际代码为准，未逐条比对历史文档。

---

## 6. 证据与范围声明

- 执行命令：`npm test`（在仓库根目录），输出重定向至 `reports/audit/batch1/logs/npm-test-dataflow.log`。
- 结果：`# tests 251 / # pass 251 / # fail 0 / # cancelled 0 / # skipped 0 / # todo 0`，退出码 0。日志 SHA-256 见文首。
- 只读性：`git status --short` 显示 `src/**`、`tests/**`、`package.json`、`package-lock.json` **无改动**；本次仅新增本报告与日志目录（`reports/audit/batch1/`）。未提交、未推送、未安装依赖、未重构或移动任何文件。
- 方法：逐文件静态阅读 `src/problem/**`、`src/model/**`、`src/render/**`、`src/legacy/**`、`src/server/**` 入口与关键函数，配合 `tests/*.test.ts` 用例名建立覆盖地图；不依赖文件名猜测职责，所有结论引用具体文件与符号；不可确认项列入 §5。
