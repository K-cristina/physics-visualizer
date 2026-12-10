# B2-01 Independent Review — 独立字段清单（Phase A）

- 审查 SHA：`f65a4134318f443710f787bc33c5cadd55c4de2b`（branch `batch2`）
- 生成方式：独立读取 `src/**` 后生成；**生成时未阅读** `reports/audit/batch2/` 的原审计结论。
- 字段来源：`src/problem/types.ts:250-313` 的 `ProblemIR` 接口（13 个顶层字段/字段组）+ 关联类型 `types.ts:11-229`。
- 证据命令见 `logs/independent-search.log`、`logs/call-chain-verification.log`。

## 1. 独立字段清单与初步状态

状态标准：USED_DIRECTLY / USED_INDIRECTLY / VALIDATED_ONLY / DECLARED_ONLY / UNKNOWN。
本清单为 Phase A 独立判断，Phase C 再与原报告对照。

| # | 字段 | 类型 | 必填 | 默认值 | 生产者 | 校验者 | 消费者路径 | 独立状态 |
|---:|---|---|---|---|---|---|---|---|
| 1 | `schemaVersion` | `"1.0"` | 是 | 固定字面量 | assemble.ts:33 | validate.ts（枚举校验） | 未发现运行时业务读取 | DECLARED_ONLY（待 Phase C 复核） |
| 2 | `sceneId` | string | 是 | — | assemble.ts | validate expectString | recipe build 写入 config.id（projectile:406/spring:255/connection:284/incline:243等） | USED_DIRECTLY |
| 3 | `questionId` | string | 是 | — | assemble.ts | validate expectString | 未发现下游读取 | DECLARED_ONLY（待复核） |
| 4 | `source` | `{kind,text,images?}` | 是 | — | assemble.ts | validate sourceRegion | 未发现业务读取（文本在解析前使用） | USED_INDIRECTLY（解析期）/ 待复核 |
| 5 | `scenario` | `{kind,confidence,evidence}` | 是 | — | assemble.ts:35-40 | validate:452 | builder.ts:20 `getScenarioRecipe(ir.scenario.kind)` 选 recipe | USED_DIRECTLY |
| 6 | `frame` | 对象 | 是 | — | 各 recipe assemble | validate:436-441 | recipe build 读 origin/gravityDirection（projectile:243-249 等）；solve.ts:197 读 origin；originAnchor/xAxis/yAxis 仅 projectile:249 写入诊断文案 | USED_DIRECTLY（子字段不均等） |
| 7 | `givens` | Quantity[] | 是 | — | parser/rule/llm/assemble | validate expectQuantity | 各 recipe `givenValue(ir,id)` 取物理参量；answerFormat.ts:115 推断有效数字 | USED_DIRECTLY |
| 8 | `assumptions` | AssumptionIR[] | 是 | — | assemble/extraction | validate:592 | 仅 validate + assessProblemIR:714（拼字符串做未确认判断） | VALIDATED_ONLY / USED_INDIRECTLY（状态判定） |
| 9 | `bodies` | PhysicsBodyIR[] | 是 | — | 各 recipe assemble | validate body | recipe build 读 mass/initial.velocity（projectile:234-235,394） | USED_DIRECTLY |
| 10 | `geometry` | GeometryIR[] | 是 | — | 各 recipe assemble | validate + bridge.ts:183 | recipe build `find(kind==...)` 构造 ModelGeometryDef（spring:185/connection:201/incline:223/projectile:219） | USED_DIRECTLY |
| 11 | `relations` | RelationIR[] | 是 | — | 各 recipe assemble | **仅** validate.ts:506 | 无 recipe build 读取；bridge 不读 relations | VALIDATED_ONLY |
| 12 | `constraints` | ConstraintIR[] | 是 | — | 各 recipe assemble | validate + bridge.ts:188 | recipe build 读 type/geometryId/side（spring:186/connection:203/projectile:269,289） | USED_DIRECTLY |
| 13 | `forces` | ForceIR[] | 是 | — | 各 recipe assemble | validate + bridge.ts:193 | recipe build 读 type（spring:187-188/connection:204-205/projectile:270） | USED_DIRECTLY |
| 14 | `initialConditions` | InitialConditionIR[] | 是 | — | 各 recipe assemble | validate:548-550 | corrections.ts:126 改写 objectId=ball_001 的 velocity；**无任何 recipe build 读取** | VALIDATED_ONLY + 纠错链路改写（对最终模型无直接影响，待复核） |
| 15 | `motionStages` | MotionStageIR[] | 是 | — | 各 recipe assemble | **仅** validate.ts:558 | 无 recipe build 读取（stageGraph 由 recipe 硬编码） | VALIDATED_ONLY |
| 16 | `candidateEvents` | CandidateEventIR[] | 是 | — | 各 recipe assemble | validate:570 + bridge.ts:198 | projectile:271 找 landing；connection:206 找 release；spring 用空数组；incline 事件由 inclineEvents 硬编码注册 | USED_DIRECTLY（部分 Recipe）/ 待复核差异 |
| 17 | `unknowns` | UnknownIR[] | 是 | — | assemble.ts / corrections.ts | validate:581 | unknown.ts:43 列缺失；problemPage:485 渲染提示；assessProblemIR 决定 status | USED_DIRECTLY（UI/状态） |
| 18 | `targets` | TargetIR[] | 是 | — | extraction/assemble | validate target | 所有 recipe 的 `outputsOf/outputsFor` 由 `ir.targets` 构建 ModelOutputDef（projectile:428/spring:285/connection:314/incline:197） | USED_DIRECTLY |
| 19 | `outputSpec` | 对象 | 是 | 见 assemble.ts:58-60 | assemble.ts | validate:610-641 | `answerFormat` → answerFormat.ts:89（最终格式化）；`showEventCoordinates` 仅 validate 强制为 true；`precision`/`showVectorArrows` 仅 validate | USED_DIRECTLY（answerFormat）/ VALIDATED_ONLY（其余） |
| 20 | `validation` | ValidationIR | 是 | — | assemble/corrections | validate 内建 | 未发现业务读取（诊断用） | DECLARED_ONLY（待复核） |
| 21 | `parseMeta` | 对象 | 是 | — | assemble.ts | validate | 未发现下游消费 | DECLARED_ONLY（待复核） |
| 22 | `revisions` | SceneRevisionIR[] | 否 | 无 | corrections.ts:50 | validate:655 | problemPage:512 仅显示"补参 N 处"文案 | USED_DIRECTLY（UI 计数）/ VALIDATED_ONLY |
| 23 | `status` | SceneStatus | 是 | — | assemble.ts:83 / validate.assess | validate:585 | problemPage:481 门控是否求解 | USED_DIRECTLY（UI 门控） |

关联子字段（类型定义中发现，任务卡重点清单之外）：
- `Quantity.rawValue/rawUnit`：answerFormat.ts:81 直接读取，USED_DIRECTLY
- `PhysicsBodyIR.initial.position/velocity/motionState`：projectile.ts:235 读 velocity；position/motionState 未被 recipe build 读取 → 需复核
- `RelationIR.properties`、`CandidateEventIR.trigger`、`ForceIR.magnitude`：仅 validate 类型校验（:289/:365/:318），无运行时业务读取 → VALIDATED_ONLY 待复核
- `InitialConditionIR.acceleration`：仅类型声明 + validate 校验，无消费 → 待复核
- `TargetIR.precision`：仅 validate:611，无业务消费 → 待复核
- `outputSpec.showVectorArrows`：仅 validate:623 + assemble 写入 true，无渲染消费 → 待复核

## 2. Phase A 重点问题独立判断（不读原报告）

### 2.1 `ScenarioRecipe.outputs()` 是否有真实运行时消费者
全 `src/**` 搜索 `.outputs(`，未发现任何运行时调用。
- `capability.ts:86` 仅为注释；
- 各 recipe 的 `outputs: (ir)=>...` 是接口实现定义；
- 运行时真正流向 `ModelSceneConfig.outputs` 的是 build 内部的 `outputsOf(ir)` / `outputsFor(ir, {...})`（projectile:422 / spring:281 / connection:310 / incline:254,352,416）；
- 页面消费 `config.outputs ?? []`（problemPage.ts:506）。
**独立判断：`ScenarioRecipe.outputs()` 无运行时消费者（DECLARED_ONLY）。需 Phase C 核对原报告是否一致。**

### 2.2 Recipe 是否在 build() 内部重复构造 outputs
incline 三个 recipe 在 build() 内 `outputsFor(...)` 与 recipe.outputs 中又各写一份相同映射（build:254/352/416 vs outputs:449/490/529），内容当前一致但存在两份。
**独立判断：存在重复构造；build 内那份是生效来源。**

### 2.3 `ModelOutputSource.order` 是否真正参与排序
`solve.ts:44,50,108,142,154,166` 使用 `source.order` 调用 `eventOf(..., order)`，`order === "last" ? matched[last] : matched[0]`。
**独立判断：order 真实参与运行时事件选择。但需检查各 recipe 的 outputs 映射是否实际设置 order（当前抽查未见显式 order）→ 字段机制可用但调用方是否用需 Phase C 核对。**

### 2.4 不同 Recipe 对相同 IR 字段消费差异
- `geometry`：projectile 取 `kind==ground`；spring 取 `kind==spring`；connection 取 `pulley`+`ground`；incline 取 `kind==incline`。kind 过滤条件不同。
- `candidateEvents`：projectile 取 landing；connection 取 release；spring 不读（空数组）；incline 由 inclineEvents.ts 硬编码事件类型，不读 candidateEvents 内容。
- `constraints`：projectile 按 geometryId 关联；spring 取 spring_constraint；connection 取 rope_constraint；incline build 直接硬编码 `constraints: []`。
- `initialConditions`：四个 recipe 的 build 都不读取；只 corrections 改写。
**独立判断：存在显著 Recipe 差异，且与"incline 硬编码"的已知事实一致。**
