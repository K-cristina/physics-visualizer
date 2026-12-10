# B2-01 — ProblemIR 字段消费地图

- 任务卡：`Task Card：B2-01 ProblemIR 字段消费审计.md`
- 任务性质：只读审计；未修改 `src/**`、测试、Golden、Benchmark 或任何业务类型定义
- 交付状态：**CAPTURED**（仅新增审计材料；未提交、未推送、未执行全量测试）
- 审计时点：2026-12-10 15:06~15:14（+08:00）

## 1. 审计基线

| 项 | 事实 | 证据 |
|---|---|---|
| 任务起点 HEAD | `f65a4134318f443710f787bc33c5cadd55c4de2b` | `reports/audit/batch2/logs/baseline.log:11-13` |
| 分支 | `batch2`（由 `main` 创建，推送到远程并设为上游） | 同上 `:15-17` |
| Context 登记基线 | `b41dff8d3990637380f1171033a26d1ae007cf9d`（`AGENTS.md:5`） | `baseline.log:33-35` |
| 基线 → HEAD 业务差异 | `git diff --name-status b41dff8..HEAD -- src tests/golden tests/benchmark` 输出为空，退出码 0 | `baseline.log:33-35` |
| 基线 → HEAD 全部差异 | 仅新增 `AGENTS.md`、`docs/project-context/*.md`、`reports/audit/batch1*` 及 `tests/architectureBoundary.test.ts` | `baseline.log:36-82` |
| 工作树 | 仅有任务起点的未跟踪项 `.ignore/`、`.workbuddy/`、根目录任务卡；审计材料为本次新增 | `baseline.log:5-9` |
| 上下文一致性 | Context 对业务代码与契约仍有效；`TESTING.md §十` 记录后续 260/260，本任务未重跑测试 | `docs/project-context/TESTING.md:108-124` |

判定口径（任务卡 §5）：`USED_DIRECTLY` 需能证明影响下游配置/仿真/答案/业务；仅读取、传递或校验不构成有效消费；证据不足记 `UNKNOWN`。本次分类中 `UNKNOWN=0`。

字段统计：顶层字段 **23** 个；嵌套字段 **112** 个；合计 **135** 条判定。分布：`USED_DIRECTLY=42`、`USED_INDIRECTLY=4`、`VALIDATED_ONLY=78`、`DECLARED_ONLY=11`、`UNKNOWN=0`（与 JSON `count` 一致）。

证据文件：

- `reports/audit/batch2/logs/baseline.log`
- `reports/audit/batch2/logs/field-inventory.log`
- `reports/audit/batch2/logs/consumer-search.log`
- `reports/audit/batch2/logs/call-chain-trace.log`
- `reports/audit/batch2/logs/diff-check.log`

## 2. ProblemIR 字段完整清单

定义位置：`src/problem/types.ts:250-313`。运行时构造点只有 4 处：`parser/assemble.ts:32,81` 与 `corrections.ts:144,155`（`field-inventory.log:283-288`）。场景骨架由 `registry.ts:45-52` 的 `ScenarioSkeleton` 经 `scenarios/*.ts:assemble()` 提供，再由 `assembleProblemIR()` 展开（`parser/assemble.ts:29,51`）。

### 2.1 顶层字段

| 路径 | 类型 | 必填 | 默认值 | 状态 | 关键证据 |
|---|---|---|---|---|---|
| `schemaVersion` | `"1.0"` | 是 | `"1.0"` | VALIDATED_ONLY | src/problem/types.ts:251；src/problem/parser/assemble.ts:33 |
| `sceneId` | `string` | 是 | ``scene_${request.questionId}`` | VALIDATED_ONLY | src/problem/types.ts:252；src/problem/parser/assemble.ts:34 |
| `questionId` | `string` | 是 | `来自 ParseRequest.questionId；页面写死 PHYS-002` | VALIDATED_ONLY | src/problem/types.ts:253；src/render/problemPage.ts:438 |
| `source` | `{ kind: "gaokao_text"; text: string; images?: string[] }` | 是 | `text 为空时用 "[题面截图]"；images 仅 request 有图时写入` | VALIDATED_ONLY | src/problem/types.ts:255-259；src/problem/parser/assemble.ts:37-45 |
| `scenario` | `{ kind: string; confidence: number; evidence: string[] }` | 是 | `来自 extraction` | USED_DIRECTLY | src/problem/types.ts:260-264；src/problem/parser/assemble.ts:46-50 |
| `frame` | `{ units; originAnchor; origin?; xAxis; yAxis; gravityDirection; groundYExpr? }` | 是 | `由六个 recipe.assemble() 提供骨架` | USED_DIRECTLY | src/problem/types.ts:265-273；src/problem/solve.ts:197 |
| `givens` | `Quantity[]` | 是 | `rule.ts:152 / llm.ts:464 抽取；assemble.ts:52 写入` | USED_DIRECTLY | src/problem/types.ts:54-67,275；src/problem/scenarios/projectile.ts:204-217 |
| `assumptions` | `AssumptionIR[]` | 是 | `extraction.assumptions` | USED_INDIRECTLY | src/problem/types.ts:216-222,276；src/problem/validate.ts:709-766 |
| `bodies` | `PhysicsBodyIR[]` | 是 | `六个 recipe.assemble() 提供` | USED_DIRECTLY | src/problem/types.ts:69-81,277；src/problem/scenarios/projectile.ts:233-238,394-402 |
| `geometry` | `GeometryIR[]` | 是 | `六个 recipe.assemble() 提供` | USED_DIRECTLY | src/problem/types.ts:83-106,278；src/problem/bridge.ts:26-30,183-187 |
| `relations` | `RelationIR[]` | 是 | `六个 recipe.assemble() 提供` | VALIDATED_ONLY | src/problem/types.ts:108-134,279；src/problem/validate.ts:502-518 |
| `constraints` | `ConstraintIR[]` | 是 | `六个 recipe.assemble() 提供` | USED_DIRECTLY | src/problem/types.ts:136-150,280；src/problem/scenarios/projectile.ts:310-320 |
| `forces` | `ForceIR[]` | 是 | `六个 recipe.assemble() 提供` | USED_DIRECTLY | src/problem/types.ts:152-166,281；src/problem/scenarios/spring.ts:223-232 |
| `initialConditions` | `InitialConditionIR[]` | 是 | `六个 recipe.assemble() 提供` | VALIDATED_ONLY | src/problem/types.ts:168-176,282；reports/audit/batch2/logs/consumer-search.log:949-955 |
| `motionStages` | `MotionStageIR[]` | 是 | `六个 recipe.assemble() 提供` | VALIDATED_ONLY | src/problem/types.ts:178-187,283；src/problem/validate.ts:555-565 |
| `candidateEvents` | `CandidateEventIR[]` | 是 | `六个 recipe.assemble() 提供` | USED_DIRECTLY | src/problem/types.ts:189-206,284；src/problem/scenarios/projectile.ts:343-353 |
| `unknowns` | `UnknownIR[]` | 是 | `assemble.ts:55 初始空，assessProblemIR 填充` | USED_DIRECTLY | src/problem/types.ts:208-214,286；src/problem/validate.ts:728-759 |
| `targets` | `TargetIR[]` | 是 | `extraction.targets` | USED_DIRECTLY | src/problem/types.ts:224-229,287；src/problem/scenarios/projectile.ts:426-432 |
| `outputSpec` | `{ showEventCoordinates; accelerationMode; showVectorArrows?; precision?; answerFormat? }` | 是 | `assemble.ts:56-64 写 true / magnitude / true / 6 / 可选 answerFormat` | USED_DIRECTLY | src/problem/types.ts:289-303；src/problem/answerFormat.ts:87-122 |
| `validation` | `ValidationIR` | 是 | `assemble.ts:65-71 / :85-91；corrections.ts:159-164` | VALIDATED_ONLY | src/problem/types.ts:231-238,304；src/problem/validate.ts:397-404,645 |
| `parseMeta` | `{ parser; confidence; unresolved; warnings }` | 是 | `assemble.ts:72-77 / :92-95` | VALIDATED_ONLY | src/problem/types.ts:305-310；src/problem/validate.ts:647-653 |
| `revisions` | `SceneRevisionIR[] \| undefined` | 否 | `首次装配缺省；applyUserCorrections 后写入` | USED_INDIRECTLY | src/problem/types.ts:240-248,311；src/render/problemPage.ts:511-514 |
| `status` | `SceneStatus` | 是 | `assessProblemIR 依据 unknowns 计算` | USED_DIRECTLY | src/problem/types.ts:25-32,312；src/render/problemPage.ts:481-498 |

### 2.2 嵌套字段（完整）

| 路径 | 类型 | 必填 | 默认值 | 状态 | 关键证据 |
|---|---|---|---|---|---|
| `source.kind` | `"gaokao_text"` | 是 | `写死` | VALIDATED_ONLY | src/problem/validate.ts:418 |
| `source.text` | `string` | 是 | `"[题面截图]"` | VALIDATED_ONLY | src/problem/parser/assemble.ts:41；src/problem/validate.ts:419 |
| `source.images` | `string[] \| undefined` | 否 | `无` | VALIDATED_ONLY | src/problem/parser/assemble.ts:42-44；src/problem/validate.ts:420 |
| `scenario.kind` | `string` | 是 | `extraction.scenarioKind` | USED_DIRECTLY | src/problem/builder.ts:20；src/problem/validate.ts:717 |
| `scenario.confidence` | `number` | 是 | `extraction.confidence` | VALIDATED_ONLY | src/problem/parser/assemble.ts:48；src/problem/validate.ts:426-429 |
| `scenario.evidence` | `string[]` | 是 | `extraction.evidence` | VALIDATED_ONLY | src/problem/parser/assemble.ts:49；src/problem/validate.ts:430 |
| `frame.units` | `"SI"` | 是 | `四个 recipe 写 SI` | VALIDATED_ONLY | src/problem/validate.ts:435 |
| `frame.originAnchor` | `string` | 是 | `各 recipe 字符串` | VALIDATED_ONLY | src/problem/validate.ts:436；src/problem/scenarios/projectile.ts:249（仅写入 ModelFrame.anchorReason） |
| `frame.origin` | `Vec2 \| undefined` | 否 | `recipe 写 {x:0,y:0}；build 缺值兜底` | USED_DIRECTLY | src/problem/scenarios/projectile.ts:243；src/problem/solve.ts:197 |
| `frame.xAxis` | `string` | 是 | `各 recipe 字符串` | VALIDATED_ONLY | src/problem/validate.ts:437；src/problem/scenarios/projectile.ts:249 |
| `frame.yAxis` | `string` | 是 | `各 recipe 字符串` | VALIDATED_ONLY | src/problem/validate.ts:438；src/problem/scenarios/projectile.ts:249 |
| `frame.gravityDirection` | `Vec2` | 是 | `{x:0,y:-1}` | VALIDATED_ONLY | src/problem/validate.ts:439；src/problem/scenarios/projectile.ts:245 |
| `frame.groundYExpr` | `string \| undefined` | 否 | `projectile "-h" / connection "0" / incline "-inf"` | VALIDATED_ONLY | src/problem/validate.ts:441；src/problem/scenarios/projectile.ts:109 |
| `givens[].id` | `string` | 是 | `capability hint id` | USED_DIRECTLY | src/problem/scenarios/projectile.ts:205；src/problem/validate.ts:452-453 |
| `givens[].symbol` | `string \| undefined` | 否 | `rule.ts:46 可选写入` | VALIDATED_ONLY | src/problem/validate.ts:229；src/problem/parser/rule.ts:46 |
| `givens[].label` | `string` | 是 | `hint.label 或 id` | VALIDATED_ONLY | src/problem/validate.ts:223；src/problem/parser/llm.ts:402-405 |
| `givens[].value` | `number (SI)` | 是 | `normalizeUnit 结果` | USED_DIRECTLY | src/problem/scenarios/projectile.ts:377-379；src/problem/scenarios/spring.ts:171-173 |
| `givens[].unit` | `SIUnit` | 是 | `hint.fallbackUnit` | USED_DIRECTLY | src/problem/scenarios/projectile.ts:387-389；src/problem/scenarios/spring.ts:177-182 |
| `givens[].rawValue` | `number \| undefined` | 否 | `原始题面数值` | USED_DIRECTLY | src/problem/answerFormat.ts:81-84 |
| `givens[].rawUnit` | `string \| undefined` | 否 | `原始单位或 fallback` | VALIDATED_ONLY | src/problem/validate.ts:231；src/problem/parser/llm.ts:377-381 |
| `givens[].sourceType` | `SourceType` | 是 | `explicit` | VALIDATED_ONLY | src/problem/validate.ts:226 |
| `givens[].sourceText` | `string \| undefined` | 否 | `匹配原文或 "LLM 抽取"` | VALIDATED_ONLY | src/problem/validate.ts:230 |
| `givens[].span` | `[number, number] \| undefined` | 否 | `rule.ts:44` | VALIDATED_ONLY | src/problem/validate.ts:233 |
| `givens[].sourceRegion` | `SourceRegion \| undefined` | 否 | `无 src 生产者` | DECLARED_ONLY | src/problem/types.ts:48-51,65；src/problem/validate.ts:234 |
| `givens[].confidence` | `number` | 是 | `1` | VALIDATED_ONLY | src/problem/validate.ts:227 |
| `assumptions[].field` | `string` | 是 | `抽取值` | USED_INDIRECTLY | src/problem/validate.ts:714,743-749 |
| `assumptions[].value` | `string \| number \| boolean` | 是 | `抽取值` | USED_INDIRECTLY | src/problem/validate.ts:714 |
| `assumptions[].reason` | `string` | 是 | `"模型抽取"` | VALIDATED_ONLY | src/problem/validate.ts:387 |
| `assumptions[].sourceType` | `SourceType` | 是 | `inferred` | VALIDATED_ONLY | src/problem/validate.ts:388 |
| `bodies[].id` | `string` | 是 | `ball_001 / mass / A / B / block` | USED_DIRECTLY | src/problem/scenarios/projectile.ts:234；src/problem/corrections.ts:114 |
| `bodies[].type` | `"ball" \| "block" \| "particle"` | 是 | `recipe 写死` | VALIDATED_ONLY | src/problem/validate.ts:471 |
| `bodies[].mass` | `Quantity \| null \| undefined` | 否 | `projectile null，spring/connection 按给定的 Quantity，incline null` | USED_DIRECTLY | src/problem/scenarios/projectile.ts:394-395 |
| `bodies[].initial.position` | `Vec2 \| null \| undefined` | 否 | `recipe 写 {0,0} 或 -extension` | VALIDATED_ONLY | src/problem/validate.ts:476；src/problem/scenarios/projectile.ts:400（build 用 ORIGIN，不读此字段） |
| `bodies[].initial.velocity` | `Vec2 \| null \| undefined` | 否 | `projectile 按 v0；其余 {0,0}` | USED_DIRECTLY | src/problem/scenarios/projectile.ts:235-237；src/problem/corrections.ts:119-120 |
| `bodies[].initial.motionState` | `string \| undefined` | 否 | `projectile "launched" / spring "static_equilibrium"` | VALIDATED_ONLY | src/problem/validate.ts:478 |
| `bodies[].sourceType` | `SourceType \| undefined` | 否 | `inferred` | VALIDATED_ONLY | src/problem/types.ts:79 |
| `bodies[].confidence` | `number \| undefined` | 否 | `0.9~0.95` | VALIDATED_ONLY | src/problem/types.ts:80 |
| `geometry[].id` | `string` | 是 | `ground/table/spring/pulley/incline` | USED_DIRECTLY | src/problem/scenarios/projectile.ts:220,268；src/problem/scenarios/incline.ts:223 |
| `geometry[].kind` | `GeometryIR.kind` | 是 | `recipe 写死` | USED_DIRECTLY | src/problem/bridge.ts:184；src/problem/scenarios/spring.ts:185 |
| `geometry[].params` | `Record<string, GeometryParam>` | 是 | `recipe 写死` | USED_DIRECTLY | src/problem/scenarios/projectile.ts:228-230；src/problem/corrections.ts:133-135 |
| `geometry[].orientation` | `string \| undefined` | 否 | `无 src 生产者（connection/spring 的 orientation 在 params 内）` | DECLARED_ONLY | src/problem/types.ts:103；src/problem/validate.ts:498 |
| `geometry[].sourceType` | `SourceType` | 是 | `inferred/explicit` | VALIDATED_ONLY | src/problem/types.ts:104 |
| `geometry[].confidence` | `number \| undefined` | 否 | `无 src 生产者` | DECLARED_ONLY | src/problem/types.ts:105 |
| `relations[].id` | `string` | 是 | `recipe 写死` | VALIDATED_ONLY | src/problem/validate.ts:509-510 |
| `relations[].type` | `RelationKind` | 是 | `recipe 写死` | VALIDATED_ONLY | src/problem/validate.ts:281 |
| `relations[].sourceId` | `string` | 是 | `recipe 写死` | VALIDATED_ONLY | src/problem/validate.ts:512-515 |
| `relations[].targetId` | `string` | 是 | `recipe 写死` | VALIDATED_ONLY | src/problem/validate.ts:512-515 |
| `relations[].contactSide` | `ContactSide \| null \| undefined` | 否 | `部分 recipe 写 unilateral-outer` | VALIDATED_ONLY | src/problem/validate.ts:285-287 |
| `relations[].properties` | `Record<string, GeometryParam> \| undefined` | 否 | `无 src 生产者` | DECLARED_ONLY | src/problem/types.ts:131；src/problem/validate.ts:289 |
| `relations[].sourceType` | `SourceType` | 是 | `inferred` | VALIDATED_ONLY | src/problem/validate.ts:284 |
| `relations[].verification` | `Verification \| undefined` | 否 | `部分 recipe 写 pending_physics` | VALIDATED_ONLY | src/problem/validate.ts:288 |
| `constraints[].id` | `string` | 是 | `recipe 写死` | USED_DIRECTLY | src/problem/scenarios/projectile.ts:287；src/problem/scenarios/spring.ts:205 |
| `constraints[].type` | `ConstraintIR.type` | 是 | `recipe 写死` | USED_DIRECTLY | src/problem/bridge.ts:189；src/problem/scenarios/connection.ts:209 |
| `constraints[].objectId` | `string` | 是 | `物体 id` | VALIDATED_ONLY | src/problem/validate.ts:526-528 |
| `constraints[].geometryId` | `string` | 是 | `几何 id` | USED_DIRECTLY | src/problem/scenarios/projectile.ts:269；src/problem/validate.ts:529-531 |
| `constraints[].contactSide` | `ContactSide \| null \| undefined` | 否 | `bridge.ts:163 缺值兜底 unilateral-outer` | USED_DIRECTLY | src/problem/bridge.ts:162-164；src/problem/scenarios/spring.ts:237 |
| `constraints[].sourceType` | `SourceType` | 是 | `physical_model` | VALIDATED_ONLY | src/problem/validate.ts:302 |
| `forces[].id` | `string` | 是 | `recipe 写死` | USED_DIRECTLY | src/problem/scenarios/projectile.ts:285；src/problem/scenarios/connection.ts:225-226 |
| `forces[].type` | `ForceIR.type` | 是 | `gravity/friction/tension/spring_force` | USED_DIRECTLY | src/problem/bridge.ts:194；src/problem/scenarios/spring.ts:187-188 |
| `forces[].targetObject` | `string` | 是 | `物体 id` | VALIDATED_ONLY | src/problem/validate.ts:539-541 |
| `forces[].magnitude` | `Quantity \| null \| undefined` | 否 | `无 src 生产者（tests 中有 fixture）` | DECLARED_ONLY | src/problem/types.ts:164；src/problem/validate.ts:318-320 |
| `forces[].sourceType` | `SourceType` | 是 | `physical_model` | VALIDATED_ONLY | src/problem/validate.ts:317 |
| `initialConditions[].objectId` | `string` | 是 | `物体 id` | VALIDATED_ONLY | src/problem/validate.ts:549-551 |
| `initialConditions[].position` | `Vec2 \| null \| undefined` | 否 | `recipe 写位置` | VALIDATED_ONLY | src/problem/validate.ts:331 |
| `initialConditions[].velocity` | `Vec2 \| null \| undefined` | 否 | `recipe 写速度；corrections 按 v0 回写` | VALIDATED_ONLY | src/problem/validate.ts:332；src/problem/corrections.ts:127-129 |
| `initialConditions[].acceleration` | `Vec2 \| null \| undefined` | 否 | `无 src 生产者` | DECLARED_ONLY | src/problem/types.ts:173；src/problem/validate.ts:333 |
| `initialConditions[].motionState` | `string \| undefined` | 否 | `无 src 生产者` | DECLARED_ONLY | src/problem/types.ts:174；src/problem/validate.ts:334 |
| `initialConditions[].sourceType` | `SourceType` | 是 | `inferred/explicit` | VALIDATED_ONLY | src/problem/validate.ts:330 |
| `motionStages[].id` | `string` | 是 | `recipe 写死` | VALIDATED_ONLY | src/problem/validate.ts:343 |
| `motionStages[].objectId` | `string` | 是 | `物体 id` | VALIDATED_ONLY | src/problem/validate.ts:561-563 |
| `motionStages[].motionType` | `string` | 是 | `recipe 写死` | VALIDATED_ONLY | src/problem/validate.ts:345 |
| `motionStages[].regionId` | `string \| undefined` | 否 | `projectile 写 "ground"` | VALIDATED_ONLY | src/problem/scenarios/projectile.ts:187；src/problem/validate.ts:348 |
| `motionStages[].startCondition` | `string \| undefined` | 否 | `无 src 生产者` | DECLARED_ONLY | src/problem/types.ts:184；src/problem/validate.ts:349 |
| `motionStages[].endCondition` | `Record<string, GeometryParam> \| undefined` | 否 | `无 src 生产者` | DECLARED_ONLY | src/problem/types.ts:185；src/problem/validate.ts:347 |
| `motionStages[].sourceType` | `SourceType` | 是 | `inferred` | VALIDATED_ONLY | src/problem/validate.ts:346 |
| `candidateEvents[].id` | `string` | 是 | `event.landing / event.release / event.reachBottom` | USED_DIRECTLY | src/problem/scenarios/projectile.ts:290；src/problem/scenarios/connection.ts:227 |
| `candidateEvents[].type` | `CandidateEventIR.type` | 是 | `landing/release/reach_position` | USED_DIRECTLY | src/problem/bridge.ts:199；src/problem/scenarios/projectile.ts:275 |
| `candidateEvents[].objectId` | `string` | 是 | `物体 id` | VALIDATED_ONLY | src/problem/validate.ts:571-573 |
| `candidateEvents[].trigger` | `Record<string, GeometryParam> \| undefined` | 否 | `无 src 生产者` | DECLARED_ONLY | src/problem/types.ts:203；src/problem/validate.ts:365 |
| `candidateEvents[].sourceType` | `SourceType` | 是 | `inferred` | VALIDATED_ONLY | src/problem/validate.ts:361 |
| `candidateEvents[].verification` | `"pending_physics"` | 是 | `pending_physics` | VALIDATED_ONLY | src/problem/validate.ts:362-364 |
| `unknowns[].field` | `string` | 是 | `givens.x / targets.x / assumptions.x` | USED_DIRECTLY | src/problem/unknowns.ts:44-46；src/problem/corrections.ts:139-142 |
| `unknowns[].reason` | `string` | 是 | `missing_parameter 等` | VALIDATED_ONLY | src/problem/validate.ts:374；src/problem/validate.ts:764（仅写入 issues 诊断串） |
| `unknowns[].importance` | `Importance` | 是 | `required/optional` | USED_DIRECTLY | src/problem/validate.ts:754-759；src/problem/unknowns.ts:53 |
| `unknowns[].questionToUser` | `string \| undefined` | 否 | `缺参时有默认值` | USED_DIRECTLY | src/render/problemPage.ts:489；src/problem/unknowns.ts:52 |
| `targets[].id` | `string` | 是 | `capability targetSpec id` | USED_DIRECTLY | src/problem/scenarios/projectile.ts:429；src/problem/solve.ts:199 |
| `targets[].label` | `string` | 是 | `targetSpec.label` | USED_DIRECTLY | src/problem/scenarios/projectile.ts:430；src/problem/solve.ts:92 |
| `targets[].unit` | `SIUnit` | 是 | `targetSpec.unit` | USED_DIRECTLY | src/problem/scenarios/projectile.ts:430；src/problem/solve.ts:94 |
| `targets[].precision` | `number \| undefined` | 否 | `无 src 生产者（tests/milestoneP-step0.test.ts:169 有 fixture）` | DECLARED_ONLY | src/problem/types.ts:228；src/problem/validate.ts:611 |
| `outputSpec.showEventCoordinates` | `true` | 是 | `true` | VALIDATED_ONLY | src/problem/validate.ts:617-619；src/render/modelScene.ts:284（仅注释提及） |
| `outputSpec.accelerationMode` | `"magnitude"` | 是 | `magnitude` | VALIDATED_ONLY | src/problem/validate.ts:620-622；src/problem/solve.ts:136-140（硬编码 \|a\|） |
| `outputSpec.showVectorArrows` | `boolean \| undefined` | 否 | `true` | VALIDATED_ONLY | src/problem/validate.ts:623-625 |
| `outputSpec.precision` | `number \| undefined` | 否 | `6` | VALIDATED_ONLY | src/problem/parser/assemble.ts:60；src/problem/validate.ts:626 |
| `outputSpec.answerFormat` | `{ significantDigits?; decimalPlaces?; source } \| undefined` | 否 | `题面显式要求时写入` | USED_DIRECTLY | src/problem/parser/assemble.ts:61-63；src/problem/answerFormat.ts:89-104 |
| `outputSpec.answerFormat.significantDigits` | `number \| undefined` | 否 | `题面要求或推断` | USED_DIRECTLY | src/problem/answerFormat.ts:90-96 |
| `outputSpec.answerFormat.decimalPlaces` | `number \| undefined` | 否 | `题面要求` | USED_DIRECTLY | src/problem/answerFormat.ts:98-104 |
| `outputSpec.answerFormat.source` | `"explicit" \| "inferred"` | 是 | `explicit` | USED_DIRECTLY | src/problem/parser/assemble.ts:62；src/problem/answerFormat.ts:90,98 |
| `validation.schemaValid` | `boolean` | 是 | `true` | VALIDATED_ONLY | src/problem/validate.ts:400 |
| `validation.parametersComplete` | `boolean` | 是 | `status === ready_for_simulation` | VALIDATED_ONLY | src/problem/parser/assemble.ts:87；src/problem/validate.ts:400 |
| `validation.geometryValid` | `boolean` | 是 | `recipe skeleton.geometryValid` | VALIDATED_ONLY | src/problem/parser/assemble.ts:29；src/problem/validate.ts:400 |
| `validation.constraintsValid` | `boolean` | 是 | `true` | VALIDATED_ONLY | src/problem/validate.ts:400 |
| `validation.issues` | `string[]` | 是 | `assessment.issues` | VALIDATED_ONLY | src/problem/parser/assemble.ts:90；src/problem/validate.ts:403 |
| `parseMeta.parser` | `ParserKind` | 是 | `rule/llm/manual` | VALIDATED_ONLY | src/problem/validate.ts:649 |
| `parseMeta.confidence` | `number` | 是 | `extraction.confidence` | VALIDATED_ONLY | src/problem/validate.ts:650 |
| `parseMeta.unresolved` | `string[]` | 是 | `assessment.issues` | VALIDATED_ONLY | src/problem/parser/assemble.ts:94；src/problem/validate.ts:651 |
| `parseMeta.warnings` | `string[]` | 是 | `extraction.warnings` | VALIDATED_ONLY | src/problem/validate.ts:652 |
| `revisions[].field` | `string` | 是 | `givens.<id>` | VALIDATED_ONLY | src/problem/corrections.ts:70；src/problem/validate.ts:662 |
| `revisions[].originalValue` | `string \| number \| boolean \| null` | 是 | `原值或 null` | VALIDATED_ONLY | src/problem/validate.ts:670-672 |
| `revisions[].correctedValue` | `string \| number \| boolean` | 是 | `用户输入` | VALIDATED_ONLY | src/problem/validate.ts:673-675 |
| `revisions[].source` | `"user"` | 是 | `user` | VALIDATED_ONLY | src/problem/validate.ts:664 |
| `revisions[].correctedAt` | `string` | 是 | `now.toISOString()` | VALIDATED_ONLY | src/problem/corrections.ts:64；src/problem/validate.ts:663 |
| `revisions[].note` | `string \| undefined` | 否 | `用户输入 note` | VALIDATED_ONLY | src/problem/validate.ts:676 |

## 3. 字段生产者地图

| 生产环节 | 主要产物 | 证据 |
|---|---|---|
| `ParseRequest` | `sceneId`/`questionId` 的源、text、images | `src/render/problemPage.ts:437-441`、`src/problem/parser/types.ts:4-8` |
| Rule parser | `givens`（含 rawValue/rawUnit/span/sourceText/symbol）、`targets`、`assumptions`、`answerFormat`、`scenario.confidence/evidence/warnings` | `src/problem/parser/rule.ts:18-48,50-54,159-184` |
| LLM parser | 同上；`parseGiven` 对原值/单位做归一化，`parseTarget` 以词表覆盖模型 label/unit | `src/problem/parser/llm.ts:365-431,449-511` |
| `assembleProblemIR` | 顶层公共字段：`schemaVersion`、`sceneId`、`questionId`、`source`、`scenario`、骨架展开、`unknowns=[]`、`outputSpec` 默认、`validation`、`parseMeta`；再由 `assessProblemIR` 回填 `status/unknowns/validation.issues/parseMeta.unresolved` | `src/problem/parser/assemble.ts:24-99` |
| ScenarioRecipe.assemble | `frame`、`bodies`、`geometry`、`relations`、`constraints`、`forces`、`initialConditions`、`motionStages`、`candidateEvents`、`geometryValid` | `src/problem/scenarios/registry.ts:44-57`；各 `scenarios/*.ts:assemble` |
| `applyUserCorrections` | 改写 `givens`、追加 `revisions`、重建 `bodies[ball_001].initial.velocity`、`initialConditions[].velocity`、`geometry[ground].params.y`、过滤 `unknowns`、重算 `status/validation/parseMeta` | `src/problem/corrections.ts:44-173` |
| `validateProblemIR` / `assessProblemIR` | 不改写 IR；只做校验/评估，产出 `ProblemAssessment{status, unknowns, issues}` | `src/problem/validate.ts:684-766` |

运行时对象字面量只有 4 处（`field-inventory.log:283-288`），因此“从接口推断生产者”的风险已排除：每个字段的生产方式都落到上述 6 类入口之一。`DECLARED_ONLY` 的 11 项在当前 `src/**` 中无生产者；其中 `forces[].magnitude`、`targets[].precision` 在测试 fixture 中出现（`tests/p1a.test.ts:130`、`tests/milestoneP-step0.test.ts:169`），但不进入主链路。

## 4. 字段消费者地图

| 消费层级 | 直接读取的字段 | 效果 | 证据 |
|---|---|---|---|
| Builder 分派 | `scenario.kind` | 选择 recipe；不支持则抛错 | `src/problem/builder.ts:19-34` |
| 静态翻译检查 | `geometry[].kind`、`constraints[].type`、`forces[].type`、`candidateEvents[].type` | `inspectBridge` 检查封闭词表可翻译性；不检查 `params` 语义 | `src/problem/bridge.ts:180-204` |
| 四个 recipe.build | `sceneId`、`frame.origin/gravityDirection`、按场景的 `givens[].value/unit`、按场景的 `geometry/constraints/forces/candidateEvents[].id/type`、`targets[].id/label/unit` | 生成 `ModelSceneConfig` | `projectile.ts:368-432`、`spring.ts:170-294`、`connection.ts:185-323`、`incline.ts:214-420` |
| 答案求解 | `frame.origin`（水平位移基准）、`targets[].id`、由 targets 生成的 `config.outputs` | `TargetAnswer[]` | `src/problem/solve.ts:191-205` |
| 答案格式 | `outputSpec.answerFormat.*`、`givens[].value/rawValue` | 决定有效数字/小数位及显示文本 | `src/problem/answerFormat.ts:79-122`、`src/render/problemPage.ts:212,232` |
| UI 门禁与补参 | `status`、`unknowns[]`、`revisions.length`（仅数量）、`givens.length`、`targets.length`、`scenario.kind` | 是否求解、补参表单、状态提示 | `src/render/problemPage.ts:478-529` |
| 只读/未产生效果 | `schemaVersion`、`sceneId`（写入 config.id 后无人读）、`questionId`、`source.*`、`relations.*`、`motionStages.*`、`initialConditions.*`、`validation.*`、`parseMeta.*`、`frame.gravityDirection/groundYExpr/originAnchor/xAxis/yAxis` | 无下游业务效果 | `consumer-search.log:930-964`；`call-chain-trace.log` |

关键判据示例：

- `frame.gravityDirection` 被四个 recipe 复制进 `ModelFrame`，但 `src/model/**` 中 `config.frame` 命中 0、`src/render/**` 只读 `config.frame.origin`（`consumer-search.log:930-936`）；内核重力来自 `environment.gravity`（`projectile.ts:409`、`spring.ts:268`、`connection.ts:297`、`incline.ts:246`）。故记 `VALIDATED_ONLY`，不因“被复制”判为消费。
- `relations` 只在 `validate.ts:502-518` 检查 id/sourceId/targetId；静态扫描 `.relations` 在 src 中仅命中 1 处（`consumer-search.log:957-959`），没有 recipe 读取，故记 `VALIDATED_ONLY`。
- `initialConditions[].velocity` 由 `corrections.ts:127-129` 回写，但 `problem/scenarios/` 中 `initialConditions` 的 5 处命中全部是对象字面量生产（`consumer-search.log:949-955`），没有 build 读取；因此不判为有效消费。

## 5. 字段转换链路

主链（以物理量为例）：

```text
题面 → rule/llm → givens[].value/unit（SI 归一化）
  → recipe.build 的 givenValue()/unitOf()（projectile.ts:204-217 等）
  → ModelSceneConfig.environment.gravity / bodies[].mass / forces[].springConstant
  → model/simulator.ts:160,281 仿真
  → problem/solve.ts:100-205 取 TargetAnswer
  → answerFormat.ts:87-122,258-267 显示文本
```

候选事件链：

```text
candidateEvents[].id/type（projectile.ts:191-199）
  → toModelEventType()（bridge.ts:128-160）
  → ModelSceneConfig.events（projectile.ts:343-353）
  → simulator 事件定位 → result.events
  → solve.ts:107-140 取答案
```

答案格式链：

```text
题面“保留 N 位” → rule.ts:60-115 / llm.ts:476-493
  → assemble.ts:61-63 写 outputSpec.answerFormat（source=explicit）
  → answerFormat.ts:88-121 优先采用显式要求，否则由 givens 推断并夹在 [2,3]
```

补参链：

```text
缺少 givens → validate.ts:728-737 生成 unknowns
  → unknowns.ts:42-55 表单 → corrections.ts:49-105 回写 givens + revisions
  → corrections.ts:113-136 同步改写 bodies/initialConditions/geometry
  → 再次 assessProblemIR → status=ready → 主链
```

中断链：

```text
sceneId → config.id → （src 中 config.id 命中 0，中断）
source.images → validate.ts:420 → （无业务消费者，中断）
relations / motionStages / initialConditions → validate.ts → （recipe.build 不读，中断）
frame.originAnchor/xAxis/yAxis → projectile.ts:249 拼 anchorReason → （无读者，中断）
```

## 6. 最终 ModelSceneConfig 映射

| ProblemIR 字段 | 转换 | ModelSceneConfig 字段 | 最终去向 |
|---|---|---|---|
| `sceneId` | 直接赋值 | `id` | 未发现读取者 |
| `frame.origin` | `?? {x:0,y:0}` | `frame.origin` | `modelScene.ts:62-63` 视图跨度；`solve.ts:197` 水平位移 |
| `frame.gravityDirection` | 复制 | `frame.gravityDirection` | 内核/渲染未读取；重力取 `environment.gravity` |
| `givens[].value`（g） | 直接/表达式 | `environment.gravity` | `simulator.ts:301`；证据 `spring.ts:268` |
| `givens[].value`（h） | `-h` 或 `geometry.params.y` | `environment.groundY` / `geometry[].y` | `projectile.ts:227-231,409` |
| `givens[].value`（k/m/m_A/m_B/θ/μ/v0/F） | 公式/词表转换 | `bodies[].mass`、`forces[].springConstant`、`geometry[].slopeAngle/from/to`、`initial.q` 等 | 各 recipe build 与 `model/motions.ts` |
| `geometry[].kind/id` | `toModelGeometryKind` / `toModelId` | `geometry[].kind/id` | 仿真几何查表与绘制 adapter |
| `constraints[].type/id/contactSide` | `toModelConstraintKind` / `toModelId` / `toModelSide` | `constraints[].kind/id/side` | `model/constraints.ts` 注册表 |
| `forces[].type/id` | `toModelForceKind` / `toModelId` | `forces[].kind/id`、`stageGraph[].forceIds` | `model/forces.ts` 注册表 |
| `candidateEvents[].type/id` | `toModelEventType` / `toModelId` | `events[].type/id`、`stageGraph[].eventIds` | 事件定位与答案取值 |
| `targets[].id/label/unit` | `outputsOf/outputsFor` | `outputs[].id/label/unit/source` | `solveTargets()` → `TargetAnswer` |
| `outputSpec.answerFormat.*` | `resolveAnswerFormat` | 不写入 Config | `formatAnswers()` 显示文本 |
| `status` | 门禁 | 不写入 Config | `problemPage.ts:481` 决定是否构建/求解 |

`ModelSceneConfig.outputs` 明确不被物理内核读取（`src/model/types.ts:236`），由 `problemPage.ts:506` 传给 `solveTargets()`。

## 7. 不同 ScenarioRecipe 的消费差异

六个已注册 recipe：`registry.ts:123-132`。注意代码 id 与 `PRODUCT.md:50-54` 的名称不同：实际为 `projectile.horizontal_launch`、`spring.vertical_static_equilibrium`、`connection.fixed_pulley_horizontal_hanging`、`incline.block_slide`、`incline.block_slide_with_friction_reversal`、`incline.block_slide_with_applied_force`（`projectile.ts:36`、`spring.ts:32`、`connection.ts:33`、`incline.ts:35-37`）。

| Recipe | 真实消费的 IR 字段 | 未消费/硬编码 | 证据 |
|---|---|---|---|
| projectile.horizontal_launch | `frame.origin/originAnchor/xAxis/yAxis/gravityDirection`、`givens h/v0/g`、`bodies[].mass/initial.velocity`、`geometry ground id/kind/params.y`、`constraints/forces/candidateEvents id+type`、`targets` | `relations`、`motionStages`、`initialConditions`、`frame.groundYExpr` | `projectile.ts:204-293,368-432` |
| spring.vertical_static_equilibrium | `frame.origin/gravityDirection`、`givens k/m/g`、`geometry spring id/kind`、`constraints id/type/contactSide`、`forces id/type`、`targets` | `bodies`（质量由 givens.m 重算）、`relations`、`initialConditions`、`motionStages`、`candidateEvents`（空）、`geometry.params` 在 build 中重写 | `spring.ts:170-294` |
| connection.fixed_pulley_horizontal_hanging | `frame.origin/gravityDirection`、`givens m_A/m_B/g`、`geometry pulley+ground id/kind`、`constraints rope id/type/contactSide`、`forces id/type`、`candidateEvents release id/type`、`targets` | `bodies`（A/B 硬编码）、`relations`、`initialConditions`、`motionStages`、`geometry.params`（center/radius/y 硬编码）；`releaseIr` 缺失时 id 兜底 `"release"`（`:227`） | `connection.ts:185-323` |
| incline.block_slide（光滑） | `frame.origin/gravityDirection`、`givens theta/L/g`、`geometry[].id`、`targets` | `constraints`（build 写 `[]`）、`forces`（硬编码 `force.gravity`）、`candidateEvents`（硬编码 LINE_END）、`bodies/relations/initialConditions/motionStages`；几何形状由 givens 重建 | `incline.ts:214-260,422-454` |
| incline.block_slide_with_friction_reversal | `frame.origin/gravityDirection`、`givens theta/sin_theta/mu/v0/g`、`geometry[].id`、`targets` | 同上；力与事件全部硬编码，含 `mark:"returns"` 断言（`incline.ts:327`） | `incline.ts:269-358,456-495` |
| incline.block_slide_with_applied_force | `frame.origin/gravityDirection`、`givens m/theta/F/g`、`geometry[].id`、`targets` | 同上；`force.applied` 由 givens.F 直接写入，非 IR.forces | `incline.ts:367-420,497-532` |

结论：相同 IR 字段在不同场景并非等价消费。`geometry/forces/constraints/candidateEvents` 在 projectile/spring/connection 中是真实输入；在三个 incline recipe 中先经 `inspectBridge` 校验，随后 build 使用硬编码 ID/词表（`incline.ts:249,250,327,331-332`）。这与 `DECISIONS.md` 的 `T-5` 口径差异一致，本任务不裁决。

## 8. 未消费字段与疑似冗余字段

- `VALIDATED_ONLY` 顶层：`schemaVersion`、`sceneId`、`questionId`、`source`、`relations`、`initialConditions`、`motionStages`、`validation`、`parseMeta`。
- `DECLARED_ONLY`（11 项）：`givens[].sourceRegion`、`geometry[].orientation`、`geometry[].confidence`、`relations[].properties`、`forces[].magnitude`、`initialConditions[].acceleration`、`initialConditions[].motionState`、`motionStages[].startCondition`、`motionStages[].endCondition`、`candidateEvents[].trigger`、`targets[].precision`。
- 疑似冗余但**不判定应删除**：
  1. `initialConditions` 与 `bodies[].initial` 双轨：补参只回写前者，build 只读后者（projectile）。
  2. `validation` 与 `parseMeta` 与 `status` 三套状态/诊断表达，其中只有 `status` 参与门禁。
  3. `frame.gravityDirection` 与 `environment.gravity` 并存；前者无内核效果。
  4. `ScenarioRecipe.outputs(ir)` 接口在 `src/**` 无调用；运行时使用 `build().outputs`（`consumer-search.log:945-948`）。
  5. `outputSpec.showEventCoordinates`、`accelerationMode`、`showVectorArrows`、`precision` 只校验；渲染/求解使用硬编码行为（`solve.ts:136-140`、`modelScene.ts:284` 仅注释提及）。
- `ModelOutputSource.order` 在 `event_time`、`scalar`、`state_q`、`body_state` 生效；在 `event_position`、`event_speed`、`event_acceleration_magnitude` 未传入（`solve.ts:108,112,127,137,142,154,166`；声明见 `model/types.ts:171-210`）。

## 9. UNKNOWN 项目

- 字段状态分类中没有 `UNKNOWN`：所有 135 条均落在五类之一；阴性结论均基于当时 `src/**` 全量静态扫描（见 `consumer-search.log`），不是仅凭字段名推断。
- `OQ-1` incline 的 IR 声明角色（校验 vs 真实驱动）需人工取舍，延续 `T-5`。
- `OQ-2` `ScenarioRecipe.outputs(ir)` 是否为对外 API。
- `OQ-3` `ModelOutputSource.order` 在三个事件量分支是冗余声明还是待实现语义。
- `OQ-4` `initialConditions` 与 `bodies[].initial` 是否应统一。
- `OQ-5` `PRODUCT.md` 中 incline 场景 id 是否过期。
- `OQ-6` `geometry[].params` 中除 `y` 外的键是否应视为真实契约；当前 build 多处硬编码重写。
- 本任务未执行 `npm test` / `npm run typecheck` / `npm run build`；不声称本轮测试通过。历史 260/260 证据归属 `reports/audit/batch1-review-01/logs/npm-test.log`（`TESTING.md:115`）。
- PHYS-001 Canonical SHA 漂移仍按既有登记：`shaMatch=false`（实测 `4df2d202…` vs 基线 `ceeea14e…`），数值容差通过；本任务未触碰基线，也不改写结论。

## 10. 风险与后续建议

| 风险/建议 | 类型 | 证据 | 处理 |
|---|---|---|---|
| 把“被读取/被传递”误判为消费 | 方法风险 | `frame.gravityDirection` 复制后无人读；`sceneId → config.id` 无人读 | 已按任务卡 §5 降级为 `VALIDATED_ONLY` |
| 旧审计结论被当作当前事实 | 方法风险 | `baseline.log:33-35` 证明 src/Golden/Benchmark 未变；但 recipe id 与 PRODUCT 文档不一致 | 全部结论由当前 `src/**` 重新取证；冲突登记于 §9 |
| incline 声明与硬编码双轨 | 【证实】结构风险 | `incline.ts:223,249-250,327,331-332` | 记录，不修复；交人工判定（`T-5`/OQ-1） |
| 补参写到不被 build 读取的字段 | 【证实】链路风险 | `corrections.ts:126-130` vs `consumer-search.log:949-955` | 记录，不修复（OQ-4） |
| 事件声明 `verification` 固定为 pending_physics | 【证实】契约风险 | `types.ts:205`、`validate.ts:362-364` | 记录；动词表语义不在本任务范围 |
| 测试 fixture 中的字段与运行时生产者混淆 | 方法风险 | `tests/p1a.test.ts:130`、`tests/milestoneP-step0.test.ts:169` | 明确区分 src 运行时与 tests fixture |
| 后续若修改字段状态 | 流程风险 | 本任务结论只代表 2026-12-10 审计时点 | 任何改动后重跑 `field-inventory`/`consumer-search`/`call-chain-trace` 脚本并更新 JSON/MD；不得手工单边改结论 |

交付边界：本报告、JSON、`open-questions.md` 与四份日志均为新增审计材料；未执行 commit/merge/push；未修改业务代码、测试、Golden、Benchmark 或类型定义。独立 Review 与人工批准均属后续步骤，当前不标注为已批准。
