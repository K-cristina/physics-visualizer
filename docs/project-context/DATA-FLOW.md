# DATA-FLOW.md — 题面驱动主链路

- 生成日期：2026-12-10
- 主要证据：`reports/audit/batch1/B1-02-data-flow.md`（原始日志 `logs/npm-test-dataflow.log`，SHA-256 `b83e4ce0…`）；交叉参考 `B1-01-project-structure.md`、`B1-03-contracts.md`、`B1-04-module-dependencies.md`
- 代码基线：`b41dff8d3990637380f1171033a26d1ae007cf9d`

## 适用范围

描述 `problem.html` 题面驱动主链路：题面文本/图片如何变成答案、事件表与画面。适用于解析、桥接、求解、渲染相关改动的边界确认。不描述 legacy 固定场景的完整渲染细节（见 `ARCHITECTURE.md`），不替代逐字段契约（`CONTRACTS.md`）。

不适用：LLM 模型效果、真实网络行为、页面 DOM 运行期行为（相关缺口见 `TESTING.md`）。

## 一、主链路总览

```text
题面文本/图片（problem.html）
  → ParseRequest（parser/types.ts:4）
  → 解析器（rule / llm / chain）
  → ProblemExtraction（parser/assemble.ts）
  → ProblemIR（problem/types.ts:250） + 校验/补参
  → ModelSceneConfig（builder.ts:19 → recipe.build → bridge）
  → ModelSimulationResult（model/simulator.ts:281 → :160）
  → TargetAnswer[]（problem/solve.ts:192）
  → 格式化（answerFormat.ts / exactForm.ts）
  → Canvas + 事件表（render/modelScene.ts、eventTable.ts、modelPlayback.ts）
```

答案与帧/事件数值全部来自引擎；LLM 只产出抽取事实，不产出物理结果。证据：`src/problem/parser/llm.ts:173,234` 提示词约束、`toExtraction()`（`:449-519`）字段集合、`src/problem/solve.ts:3-5` 注释「只从结果取值」（B1-02 §0、§4.5）。

## 二、逐节点记录

| 节点 | 代码位置与符号 | 输入 → 输出 | 关键事实 |
|---|---|---|---|
| ① 输入 | `src/render/problemPage.ts:82 mountProblemPage()`；`:438 solve()`；`readImageAsDataUrl()` | DOM 事件 / URL `?q=` → `ParseRequest{questionId:"PHYS-002", text, images?}` | `questionId` 在页面中写死为 `"PHYS-002"`（B1-02 §2）；图片读取失败提示并清空 input（`:729-736`） |
| ② 解析选择 | `problemPage.ts:172 buildParser()`；`parser/chain.ts:25 ParserChain`；`parser/rule.ts:123 RuleProblemParser`；`parser/llm.ts:514 LlmProblemParser` | `ParseRequest` → `ProblemExtraction` | `rule` 走规则版；`proxy/llm` 走 `ParserChain([Llm, Rule])`，失败尝试记录原因后回落（B1-02 §3.2） |
| ③ 事实装配 | `parser/assemble.ts:24 assembleProblemIR()`；`scenarios/registry.ts:requireScenarioRecipe().assemble()` | `ProblemExtraction` → `ProblemIR` 骨架 | 规则与 LLM 共用骨架；`validate.ts:709 assessProblemIR()` 产出 unknowns + status；未注册场景抛错（B1-02 §3.3） |
| ④ 补参分支 | `problem/unknowns.ts:buildUnknownFields()`；`problem/corrections.ts:44 applyUserCorrections()` | `status != ready` → 用户修正 → 重新评估 | 缺参不抛错；`corrections.ts:113-136` 硬编码 `ball_001` 初速与 `ground` 的 `params.y=-h`（B1-02 §4.6） |
| ⑤ 场景构建 | `problem/builder.ts:19 buildSceneConfig()`；`problem/bridge.ts:181-204 inspectBridge()`；`scenarios/*.ts:build()` | `ProblemIR` → `ModelSceneConfig` | 词表封闭映射，不可翻译显式拒绝（`BR-4`）；`outputs` 不参与积分（`model/types.ts:236`） |
| ⑥ 初始化与仿真 | `model/simulator.ts:281 runModelConfigSimulation()` → `:160 simulateConfig()`；`:38 buildInitialState()` | `ModelSceneConfig` + `{dt,maxDuration}` → `ModelPhysicsState` → `frames/events/meta` | `buildInitialState()` 以 `h=0` 走一步补齐 t=0 帧受力（`:35-50`）；迭代上限 1,000,000、事件时刻非有限、未到终止阶段均抛错（B1-02 §3.6） |
| ⑦ 事件处理 | `model/simulator.ts:182-259` 主循环；`model/eventSystem.ts:53-67 buildEvent()`；`locateEventTime()` | 状态 + motion/event → `ModelSimulationEvent[]` | 多事件按 `priority` 取最高；48 次二分定位事件时刻；solver 名 `"RK4 + bisection + recontact"`（B1-02 §3.7） |
| ⑧ 答案取值 | `problem/solve.ts:192 solveTargets()`、`:100 answerOf()`；`problem/answerValue.ts:castAnswerValue()` | `ProblemIR` + `config.outputs` + 仿真结果 → `TargetAnswer[]` | `source.kind ∈ {event_time,event_position,event_speed,event_acceleration_magnitude,scalar,state_q,body_state}`；缺映射/事件/字段分别抛 `unsupported_target` / `missing_event` / `missing_value`；不重算物理（B1-02 §3.8） |
| ⑨ 格式化与渲染 | `problem/answerFormat.ts:258 formatAnswers()`、`problem/exactForm.ts:toExactForm()`；`render/problemPage.ts:407 applyConfig()`；`modelScene.ts:305 drawModelScene()`；`modelPlayback.ts:25`；`eventTable.ts:99 renderEventTableHtml()` | `TargetAnswer[]` + `ModelSceneConfig` + `ModelSimulationResult` → DOM/Canvas | 无 config/result/view 画空态；视图跨度为 0 时补 `MIN_SPAN=0.5`（`modelScene.ts:50,79`）；非有限值显示 `—`（B1-02 §3.9） |

## 三、分支与旁路

1. **旧场景旁路**：`problemPage.ts:594 loadPhys001()` → `:597 legacySceneToModelConfig(buildScene())` → `:598 applyConfig()`，跳过解析/补参/求解，直接进入渲染（`B1-02 §2`）。
2. **LLM 代理**：`src/server/api.ts:87 handleChat()` / `:40 buildProxyRequest()` 只转发请求；`problem/parser/llm.ts:67 buildUserContent()` 组装用户消息（B1-02 §3.2、`B1-04 §三`）。Key 只进 Authorization（`B1-05 P5-10`）。
3. **ParserChain 回落**：LLM 失败 → 规则版；两阶段失败按既有 `ProblemParseError.reason` 口径报 `parse_failed` 等（B1-02 §3.2、B1-05 P4-19~21）。
4. **图片路径**：`ParseRequest.images` → `LlmRequest.images`；`ProblemIR.source.images` 不从 IR 读取（B1-03 §5.4）。规则版忽略图片（B1-05 P5-8）。

## 四、Scene JSON：不存在独立产物

`src/**` 中 `JSON.stringify` 共 4 处，均与题面驱动结果无关：`parser/llm.ts:91`（LLM 请求体）、`problemPage.ts:150`（localStorage 设置）、`server/api.ts:66`（代理请求）、`:83`（HTTP 响应）。没有任何函数、端点或文件把 `ProblemIR` / `ModelSceneConfig` / 仿真结果序列化为 Scene JSON；`applyConfig()`（`problemPage.ts:411-431`）直接把内存对象传给 renderer。

因此 B1-02 §5 UNKNOWN-1 与 B1-03 §2.10 / F-16 的结论是：**当前代码中不存在该环节**，不是「存在但未测试」。仓库中的 `tests/benchmark/*.schema.json` 是测试输入契约，`tests/golden/*.json` 是结果快照。与 `src/problem/types.ts:8` 注释的口径差异登记为 `T-2`，不在本文件裁决。

## 五、已证实的局部问题

1. **同一 Config 一次 solve 内仿真两次**：`problemPage.ts:503-508` 调用 `runModelConfigSimulation(config,{dt:0.001})` 供 `solveTargets()`；`:509 → applyConfig()`（`:407`）在 `:414` 再调用一次。两次输入相同，当前实现为确定函数；答案用第一份结果，画面用第二份。B1-02 §4.2 标为潜在一致性风险，B1-04 §三/§六标调用结构为事实、后果为【假设】，口径差异登记为 `T-4`，本文件不提出合并改动。
2. **Bridge 静态检查重复**：`builder.ts:27` 与 `projectile.ts:369` 各调用一次 `inspectBridge(ir)`，无副作用（B1-02 §4.2）。
3. **字段收窄**：recipe `build()` 只把 `givens[].value` 写入 Config，丢弃 `rawValue/rawUnit/sourceText/confidence`（如 `projectile.ts:377-379`），Config 之后无法追溯原始单位（B1-02 §4.1）。
4. **LLM 单位隐式信任**：`llm.ts:392-397` 在单位不在 `UNIT_RULES` 时 `siValue=given`、`siUnit=fallback`，数值与单位可能来自不同依据且无告警（B1-02 §4.4）。
5. **补参耦合**：`corrections.ts:113-136` 把物理初值重建逻辑放在用户修正模块，并硬编码 `ball_001` / `ground`（B1-02 §4.6）。
6. **文案残留硬编码**：`render/labels.ts:9-23` 的 `STAGE_LABELS` / `EVENT_LABELS` 含 PHYS-001 与抛体专属文案；未知类型回退原 id（`:25-31`），不阻塞新场景（B1-02 §4.7）。

## 六、隐式默认值（代码显式声明，非猜测）

| 位置 | 默认值 |
|---|---|
| `projectile.ts:395` | 质量 `1` kg |
| `simulator.ts:168-169` | `dt=0.001`、`maxDuration=20` |
| `problemPage.ts:414,507` | 页面显式传 `dt:0.001` |
| `bridge.ts:163` | 接触侧 `unilateral-outer` |
| `events.ts` 多处 | `geometryId="geometry.circularTrack"`、`nextStageId="landed"/"projectile"` 兜底 |
| `llm.ts:499` | LLM `confidence=0.7` 兜底 |
| `llm.ts:360-363` | 单位缺失时由注册表 hint 派生 fallback |
| `corrections.ts:12-16` | `h→m`、`v0→m/s`、`g→m/s²` |
| `answerFormat.ts:56-57` / `problemPage.ts:213` | 2 位有效数字，夹在 `[2,3]` |
| `eventSystem.ts:20` | 二分 48 次 |
| `parser/units.ts:51-53` | 不认识单位：数值原样、单位取 fallback |

## 七、UNKNOWN / TO BE DECIDED

- UNKNOWN-1（B1-02）：Scene JSON 是否属于「设计上省略」无法确认；当前事实是渲染直接读内存对象。
- UNKNOWN-2（B1-02）：`ProblemPageHandle`（controller/ir/answers）未被测试直接断言，DOM 绑定与主流程缺乏自动化覆盖。
- UNKNOWN-3（B1-02）：benchmark `BENCHMARK_FORCE_TYPE_MAP` 中 `centripetal→"centripetal"` 的落点不在 `IR_FORCE_KINDS`（`bridge.ts:35-38`）；是否有数据实际走到 builder 未逐一核对。
- UNKNOWN-4（B1-02）：两次仿真的结果一致性没有代码层断言或共享机制。
- UNKNOWN-5（B1-02）：历史报告 `reports/题面解析/`、`reports/模型库重构/` 与当前实现是否漂移未逐条比对；本文件只以当前 `src/**` 为准。
- TO BE DECIDED：`T-4` 两次仿真是否合并、`T-5` IR 声明覆盖口径。两者均需人工判定，不在本文件执行。

实际仓库 HEAD 请通过 `git rev-parse HEAD` 复核；文档不替代 Git 事实。
