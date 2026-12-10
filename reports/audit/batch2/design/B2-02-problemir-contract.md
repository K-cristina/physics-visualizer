# B2-02 — ProblemIR 数据契约设计

- 任务卡：`B2-02：ProblemIR → ModelSceneConfig 数据契约设计.md`
- 任务性质：**设计稿**；本轮不修改 `src/**`、测试、Golden、Benchmark、物理公式、TypeScript 接口；不提交、不推送
- 代码基线：`5931c07d955ab66bd25974b6fd6527c3dbcf7599`（branch `batch2`；其父提交 `9446190` 为 B2-01 独立复核，`f65a413` 为代码基线）
- 事实来源：当前 `src/**` 逐字切片见 `logs/code-facts.log`；字段消费状态沿用已批准的 B2-01 审计（`reports/audit/batch2/B2-01-problemir-field-consumer-map.{md,json}`）
- 基线核对：`logs/baseline.log` 显示 `b41dff8..HEAD` 与 `f65a413..HEAD` 在 `src tests/golden tests/benchmark` 的差异均为空，项目上下文对业务代码仍有效

## 0. 解释口径

### 0.1 当前事实 vs 目标契约

本文每个字段同时给出「当前消费者」和「目标消费者」。**当前**列是 `src/**` 静态扫描证实的事实；**目标**列是本设计 Proposal，不代表已实现。凡目标契约要求改代码的地方，均在 `B2-02-decision-log.md` 标为“需后续审批的最小改造”，本轮不执行。

### 0.2 语义分类（不得混为一个字段集合）

| 分类 | 字段 | 含义 |
|---|---|---|
| A 身份与来源 | `schemaVersion`、`sceneId`、`questionId`、`source`、`parseMeta`、`revisions` | 标识题面、记录来源与修正历史；不表达物理量 |
| B 原始题面事实 | `givens[].rawValue/rawUnit/sourceText/span`、`assumptions` | 题目原文与抽取依据；保留可追溯性，不直接进模型 |
| C 归一化物理参数 | `givens[].value/unit`、`givens[].id`、场景 `givens` 集合 | 经 `normalizeUnit()` 得到的 SI 数值；数值权威来源 |
| D 场景结构 | `frame`、`geometry`、`bodies[].type/id`、`relations` | 坐标系、几何与物体类别；`relations` 目前仅声明 |
| E 初始状态 | `bodies[].initial`、`initialConditions` | 同一物理初值的双轨表达；权威规则见 D-2 |
| F 运动阶段与候选事件 | `motionStages`、`candidateEvents` | 候选声明，不等于已发生事件 |
| G 约束与受力 | `constraints`、`forces` | 物理关系/力的声明；id/type 与数值参数的权威分工见 D-1 |
| H 求解目标与呈现 | `targets`、`outputSpec` | 问项与答案格式；`answerFormat` 影响显示，不进入物理内核 |
| I 校验与状态 | `validation`、`status`、`unknowns` | 静态校验快照、状态机与缺参；`status` 是唯一构建/求解门禁 |

### 0.3 Contract Decision 取值

- `KEEP_AS_AUTHORITY`：保持字段作为权威来源，目标消费者按其语义读取。
- `KEEP_WITH_RULE`：保留字段，但必须遵守本设计给出的权威/默认/冲突规则。
- `VALIDATION_ONLY`：保留字段，仅作校验或诊断；**显式登记不映射**，不视为遗漏。
- `COMPATIBILITY_DERIVED`：保留兼容结构，内容应由权威字段派生，不得反向成为权威。
- `TO_BE_DECIDED`：需人工取舍；不得据此改代码。

任何字段在本文都未被删除；“不映射”必须有显式理由，禁止静默丢弃。

## 1. 顶层字段契约（23/23）

证据缩略：`assemble.ts` = `src/problem/parser/assemble.ts`，`validate.ts` = `src/problem/validate.ts`，recipe 行号见 `logs/code-facts.log`。

| Field Path | Type | 语义 / 分类 | Authority | Required | Unit / Coordinate | Producer | Validator | Current Consumer | Target Consumer | Default / Fallback | Contract Decision |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `schemaVersion` | `"1.0"` | A 契约版本标记 | `assemble.ts:33` 常量 | 是 | 无单位 | `assemble.ts:33`） | `validate.ts:411` | 仅校验（`code-facts.log` B2-01 §4） | 构建前版本门禁；不匹配时显式报 `unsupported_schema` | `"1.0"`；无隐式升级 | KEEP_WITH_RULE |
| `sceneId` | `string` | A 场景标识 | `ParseRequest.questionId` → `scene_${questionId}` | 是 | 无单位 | `assemble.ts:34` | `validate.ts:412` | recipe 写入 `config.id`；`src/config.id` 无读者（`code-facts.log:1271-1273`） | 关联 ID/诊断；契约要求 `config.id === ir.sceneId`，不参与物理 | `scene_${questionId}` | KEEP_WITH_RULE |
| `questionId` | `string` | A 题面标识 | 页面 `problemPage.ts:438` 写死 `PHYS-002`；来自 `ParseRequest.questionId` | 是 | 无单位 | `problemPage.ts:437-441`、`assemble.ts:35` | `validate.ts:413` | 仅校验并派生 `sceneId` | 题面溯源；`sceneId` 的唯一上游 | 来自请求 | KEEP_AS_IS |
| `source` | `{kind:"gaokao_text";text;images?}` | A 原始题面来源 | `ParseRequest.text/images` | 是 | 文本；`images` 为 data URL | `assemble.ts:37-45` | `validate.ts:416-421` | 仅校验；`images` 无业务消费者 | 溯源与审计；`images` 明确为“不映射 ModelSceneConfig” | `text` 空→`"[题面截图]"`；`images` 有图才写 | KEEP_WITH_RULE |
| `scenario` | `{kind;confidence;evidence}` | A/D 场景分派 | rule/llm 抽取的 `scenarioKind` | 是 | `kind` 必须精确匹配注册 id | `assemble.ts:46-50` | `validate.ts:717`、`builder.ts:20` | `builder.ts:20` 选 recipe；UI 展示 kind | recipe 分派 + capability 选择；禁止别名静默匹配 | 来自 extraction | KEEP_AS_IS（见 D-6） |
| `frame` | `{units;originAnchor;origin?;xAxis;yAxis;gravityDirection;groundYExpr?}` | D 坐标系声明 | 各 recipe `assemble()`；`origin` 可被补参流程影响 | 是 | SI；世界坐标 x/y，`origin` 缺省 `(0,0)` | 六个 recipe 骨架 | `validate.ts:435-441` | `origin` → `ModelFrame.origin`/`solve.ts:197`；`gravityDirection` 被复制但内核不读 | `origin` 为视图与 `horizontal_from_origin` 基准；`gravityDirection` 仅声明，重力以 `environment.gravity` 为准 | `origin ?? {x:0,y:0}` | KEEP_WITH_RULE（见 D-5） |
| `givens` | `Quantity[]` | C 归一化数值事实 | rule/llm 抽取 + `applyUserCorrections()` | 是 | SI（`value`/`unit`）；`rawValue/rawUnit` 保留原题单位 | `rule.ts`、`llm.ts`、`corrections.ts:49-105` | `validate.ts:452-453` | 全部 recipe 的 `givenValue()`；`answerFormat.ts` | 数值权威来源；缺参先走 `unknowns/status`，不得由 recipe 猜值 | 无；缺失由 `givenValue()` 抛错 | KEEP_AS_AUTHORITY |
| `assumptions` | `AssumptionIR[]` | B 建模假设 | rule/llm 抽取 | 是 | `value` 可为 string/number/boolean | `rule.ts:159`、`llm.ts:433-445`、`assemble.ts:53` | `validate.ts:709-766` | 通过 `unknowns/status` 间接影响门禁 | 状态门禁与问项确认；**不作为物理参数进入 Config** | 来自 extraction；缺省 `reason="模型抽取"` | KEEP_WITH_RULE |
| `bodies` | `PhysicsBodyIR[]` | D/E 物体与初始状态 | recipe 骨架；`ball_001` 初速由补参流程改写 | 是 | 质量 kg、位置/速度世界坐标 | 六个 recipe；`corrections.ts:113-124` | `validate.ts:458-482` | projectile 读取 `initial.velocity`/`mass`；其余 recipe 硬编码 | 运行时初值权威来源（D-2）；`type/id` 参与结构声明 | `projectile` 质量缺省 `1` kg（`projectile.ts:394-395`） | KEEP_AS_AUTHORITY（仅 `initial`/`mass`） |
| `geometry` | `GeometryIR[]` | D 场景几何结构 | recipe 骨架；`ground.params.y` 可由补参改写 | 是 | 长度 m；角度见 `params.angleUnit` | 六个 recipe；`corrections.ts:132-136` | `validate.ts:497-498`、`bridge.ts:183-187` | projectile 读 `ground.id/kind/params.y`；spring/connection 读 `id/kind`；incline 只读 `id` | `id/kind` 权威；`params` 按 D-5 逐场景判定；冲突显式报错 | 各 recipe 骨架；缺失由 build 抛错 | KEEP_WITH_RULE（见 D-5） |
| `relations` | `RelationIR[]` | D 空间关系声明 | recipe 骨架 | 是 | 引用 `sourceId/targetId` | 六个 recipe 骨架 | `validate.ts:502-518` | 无业务消费者（`B2-01` §4） | 保留为关系元数据/校验；未定义消费者前不得假定其驱动模型 | recipe 固定声明 | VALIDATION_ONLY |
| `constraints` | `ConstraintIR[]` | G 约束声明 | recipe 骨架 | 是 | `contactSide` 枚举；几何引用 | 六个 recipe 骨架 | `validate.ts:524-535`、`bridge.ts:188-192` | projectile/spring/connection 驱动 `config.constraints`；incline 校验后写 `[]` | `id/type/geometryId/side` 权威；派生参数必须可追溯（D-1） | `contactSide ?? "unilateral-outer"`（`bridge.ts:162-164`） | KEEP_WITH_RULE（见 D-1） |
| `forces` | `ForceIR[]` | G 受力声明 | recipe 骨架 | 是 | 强度由 `givens` 导出，不由 `magnitude` 提供 | 六个 recipe 骨架 | `validate.ts:537-541`、`bridge.ts:193-197` | projectile/spring/connection 驱动 `config.forces`；incline 校验后硬编码 | `id/type` 权威；大小/方向按场景公式由 `givens` 派生；`magnitude` 无生产者，不得成为权威 | recipe 固定声明 | KEEP_WITH_RULE（见 D-1） |
| `initialConditions` | `InitialConditionIR[]` | E 初始状态兼容投影 | recipe 骨架；补参回写 `ball_001.velocity` | 是 | 位置/速度世界坐标 | 六个 recipe；`corrections.ts:126-130` | `validate.ts:545-553` | 无 build 读取（`B2-01` §4、`code-facts.log:1296-1302`） | 由 `bodies[].initial` 派生；校验一致性；不得单独覆盖权威初值 | recipe 固定声明 | COMPATIBILITY_DERIVED（见 D-2） |
| `motionStages` | `MotionStageIR[]` | F 候选阶段声明 | recipe 骨架 | 是 | `motionType` 为字符串词表 | 六个 recipe 骨架 | `validate.ts:555-565` | 无业务消费者 | 保留为候选元数据；是否作为 `stageGraph` 权威需人工判定 | recipe 固定声明 | VALIDATION_ONLY |
| `candidateEvents` | `CandidateEventIR[]` | F 候选事件声明 | recipe 骨架 | 是 | `type` 受封闭词表约束 | 六个 recipe 骨架 | `validate.ts:571-573`、`bridge.ts:198-202` | projectile/connection 驱动 `config.events`；incline 校验后硬编码；spring 空 | `id/type` 权威（词表匹配时）；`verification` 不得当作已发生 | `verification="pending_physics"` | KEEP_WITH_RULE（见 D-1/D-4） |
| `unknowns` | `UnknownIR[]` | I 缺参清单 | `assessProblemIR()` / 补参过滤 | 是 | `field` 为 `givens.<id>` 等 | `validate.ts:728-759`、`corrections.ts:138-142` | `validate.ts:374` | UI 补参表单、状态提示 | 门禁与补参唯一驱动；不进入模型 | 初始 `[]`，由评估填充 | KEEP_AS_AUTHORITY |
| `targets` | `TargetIR[]` | H 求解目标 | extraction 按 capability `targetSpecs` 抽取 | 是 | `unit: SIUnit` | `rule.ts:50-54`、`llm.ts:417-431`、`assemble.ts:54` | `validate.ts:611` | `outputsOf/outputsFor` → `config.outputs` → `solveTargets()` | 1:1 生成 `ModelOutputDef`；未知 target 显式报错，不得静默丢弃 | 来自 extraction | KEEP_WITH_RULE（见 D-3） |
| `outputSpec` | `{showEventCoordinates:true;accelerationMode:"magnitude";showVectorArrows?;precision?;answerFormat?}` | H 展示/格式声明 | `assemble.ts:56-64` 默认 + extraction.answerFormat | 是 | `answerFormat` 为有效数字/小数位 | `assemble.ts:56-64` | `validate.ts:617-626` | 只有 `answerFormat` 被 `answerFormat.ts:88-121` 消费 | `answerFormat` 为显示格式权威；其余子字段保留为展示元数据，不进入 Config | `true / "magnitude" / true / 6` | KEEP_WITH_RULE |
| `validation` | `ValidationIR` | I 静态校验快照 | `assemble.ts:65-91` / `corrections.ts:159-164` | 是 | 布尔 + `issues[]` | 同上 | `validate.ts:397-404,645` | 仅校验结构；`status` 才是门禁 | 诊断快照；不得作为物理事实或求解门禁 | `schemaValid=true`、`parametersComplete=(status==="ready")` 等 | VALIDATION_ONLY |
| `parseMeta` | `{parser;confidence;unresolved;warnings}` | A/I 解析元数据 | extraction + assemble/corrections | 是 | `confidence∈[0,1]`（LLM 缺省 `0.7`） | `assemble.ts:72-95`、`corrections.ts:165-168` | `validate.ts:647-653` | 无业务消费者 | 解析溯源与诊断；不映射 ModelSceneConfig | `parser∈{rule,llm,manual}` | VALIDATION_ONLY |
| `revisions` | `SceneRevisionIR[] \| undefined` | A 用户修正历史 | `applyUserCorrections()` | 否 | `correctedAt` ISO 时间串 | `corrections.ts:50,69-93,151` | `validate.ts:655-679` | `problemPage.ts:511-514` 仅读 `length` | 审计轨迹；条目内容不进入模型 | 首次装配缺省；补参后写入 | KEEP_AS_AUTHORITY（仅溯源） |
| `status` | `SceneStatus` | I 场景状态机 | `assessProblemIR()` / `corrections.ts:157` | 是 | 枚举，无单位 | `assemble.ts:83`、`validate.ts:754-759`、`corrections.ts:157` | `validate.ts:584` | `problemPage.ts:481` 决定是否 build/solve | 唯一构建/求解门禁；`ready_for_simulation` 才允许进入 builder | 依据 `unknowns` 计算 | KEEP_AS_AUTHORITY |

## 2. 关键嵌套字段契约

只列出对物理语义、单位或冲突判定有影响的嵌套字段；其余嵌套字段的完整清单与状态见 B2-01 JSON 的 112 条记录。

| 路径 | 语义 / 分类 | Authority | 单位 / 坐标 | 当前默认 / 事实 | 目标规则 | 状态（沿用 B2-01） |
|---|---|---|---|---|---|---|
| `source.kind/text/images` | A 题面来源；`images` 为 data URL | `ParseRequest` | 文本 / data URL | `"gaokao_text"`；空文本→占位符 | 溯源；`images` 显式不映射模型 | VALIDATED_ONLY |
| `scenario.kind` | A 分派键 | extraction | 注册 id 字符串 | 来自规则/LLM | 必须与 `registry.ts` 注册 id 完全一致；禁止别名 | USED_DIRECTLY |
| `scenario.confidence/evidence` | A 识别置信与依据 | extraction | 数值 / 文本 | 来自 extraction | 仅诊断，不参与物理 | VALIDATED_ONLY |
| `frame.origin` | D 世界原点 | recipe 骨架 | 世界坐标 Vec2 | `{x:0,y:0}` | `solve.ts:197` 的 `horizontal_from_origin` 与 renderer 视图基准；缺值显式兜底 `(0,0)` 并记录 | USED_DIRECTLY |
| `frame.gravityDirection` | D 重力方向声明 | recipe 骨架 | 单位向量 | `{x:0,y:-1}` | 写入 `ModelFrame` 但当前内核不读；目标仍以 `environment.gravity` 为正方向数值源，不虚构“已生效” | VALIDATED_ONLY |
| `frame.groundYExpr` | D 地面表达式字符串 | recipe 骨架 | 表达式 | projectile `"-h"`、connection `"0"`、incline `"-inf"` | 仅声明；实际地面高度取 `environment.groundY`，需保持两者语义一致检查（目标） | VALIDATED_ONLY |
| `frame.originAnchor/xAxis/yAxis` | D 原点与轴向描述 | recipe 骨架 | 字符串 | 各 recipe 固定 | 写入 `anchorReason` 但无读者；作为坐标语义文档保留 | VALIDATED_ONLY |
| `givens[].id` | C 参数键 | capability `QuantityHint.id` | 字符串 | `h/v0/g/k/m/m_A/m_B/theta/mu/F/L/sin_theta/cos_theta` | 场景内唯一；`givenValue()` 按 id 查找，缺参显式错误 | USED_DIRECTLY |
| `givens[].value` | C 归一化数值（权威） | parser + corrections | `unit` 指定 SI | `normalizeUnit()` 结果 | 数值权威；有限性由 build 校验 | USED_DIRECTLY |
| `givens[].unit` | C 归一化单位（权威） | parser + corrections | `SIUnit`（含扩展 degree/dimensionless/boolean） | fallbackUnit | 与 `value` 成对；recipe 按场景要求校验 | USED_DIRECTLY |
| `givens[].rawValue/rawUnit` | B 原题数值与单位 | parser | 原题单位 | `rawValue` 缺失时 `answerFormat.ts:81-84` 回退 `value` | `rawValue` 决定有效数字；`rawUnit` 仅溯源，不决定 SI 数值 | USED_DIRECTLY / VALIDATED_ONLY |
| `givens[].sourceText/span/sourceRegion/symbol/confidence/sourceType` | B 抽取溯源 | parser | 文本/区间/数值/枚举 | 可选 | 可追溯元数据，不进入模型；`sourceRegion` 无生产者，显式登记 | VALIDATED_ONLY / DECLARED_ONLY |
| `assumptions[].field/value` | B 假设事实 | extraction | string/number/boolean | 来自题面 | 仅影响 `unknowns/status` 门禁 | USED_INDIRECTLY |
| `bodies[].id` | D 物体引用键 | recipe 骨架 | 字符串 | `ball_001/mass/A/B/block` | 与 `forces.targetObject`、`constraints.objectId` 等引用一致 | USED_DIRECTLY |
| `bodies[].mass` | C 质量数值 | `givens.m` 或 `bodies[].mass.value` | kg | projectile 缺值→`1` kg | 权威顺序：先 `givens.m`，再 `bodies[].mass.value`，最后显式默认 `1`；缺省必须被记录 | USED_DIRECTLY |
| `bodies[].initial.position/velocity` | E 初始状态（权威） | recipe 骨架 + 补参 | 世界坐标 Vec2 | projectile 速度 `{v0,0}`；其余 `{0,0}` | `bodies[].initial` 是运行时初值权威；补参先改此字段，再派生 `initialConditions` | USED_DIRECTLY / VALIDATED_ONLY |
| `bodies[].initial.motionState` | E 状态描述 | recipe 骨架 | 字符串 | `"launched"` / `"static_equilibrium"` | 元数据；内核按 `stageGraph.motionId` 决定运动 | VALIDATED_ONLY |
| `geometry[].id` | D 几何引用键 | recipe 骨架 | 字符串 | `ground/table/spring/pulley/incline` | 驱动 `toModelId("geometry", id)`；各级引用必须一致 | USED_DIRECTLY |
| `geometry[].kind` | D 几何类别 | recipe 骨架 | 枚举 | 各 recipe 固定 | 经 `GEOMETRY_KIND_MAP` 转模型 kind；不可翻译显式拒绝 | USED_DIRECTLY |
| `geometry[].params.y` | C/D 地面高度 | `givens.h` 或补参 | m，世界坐标 | projectile `-h`；connection `0` | 唯一被 recipe 实际读取的 params 键；非法值显式报错，不用静默 `0` | USED_DIRECTLY |
| `geometry[].params.angle/angleUnit/length` | C/D 斜面形状 | `givens.theta/L` | degree 或 rad；长度 m | incline 骨架写入 | 目标：与 `givens` 做一致性校验；冲突显式报错；详见 D-5 | USED_DIRECTLY（顶层 params） |
| `geometry[].params.anchor/axis/restLength/center/radius` | D 几何定义参数 | 场景结构 | Vec2 / m | spring/connection 骨架写入，但 build 硬编码重写 | 目标：作为几何定义输入；缺省/冲突按 D-5；当前不得写成已消费 | 顶层 USED_DIRECTLY |
| `geometry[].params.orientation/fixed/edgeAt` | D 元数据 | recipe 骨架 | 字符串 | 不在 build 中生效 | 必须在“不映射清单”登记；不得当作几何朝向权威 | DECLARED_ONLY（顶层字段状态 USED_DIRECTLY） |
| `constraints[].id/type` | G 约束键与类别 | recipe 骨架 | 枚举 | 各 recipe 固定 | 驱动 `config.constraints[].id/kind`；不可翻译显式拒绝 | USED_DIRECTLY |
| `constraints[].geometryId/contactSide` | G 约束绑定 | recipe 骨架 / bridge | 几何 id / side 枚举 | `contactSide ?? "unilateral-outer"` | `geometryId` 必须指向已声明几何；side 缺省规则唯一来源为 `bridge.ts:162-164` | USED_DIRECTLY |
| `forces[].id/type` | G 力键与类别 | recipe 骨架 | 枚举 | `gravity/friction/tension/spring_force` | 驱动 `config.forces[].id/kind` 与 `stageGraph.forceIds` | USED_DIRECTLY |
| `forces[].magnitude` | C 力度数值（预留） | 当前无生产者 | `Quantity`（SI） | 无 | 不得作为权威；力度由 `givens` 和运动模型导出；仅测试 fixture 出现 | DECLARED_ONLY |
| `initialConditions[].velocity` | E 初值兼容投影 | 补参回写 | 世界坐标 Vec2 | `ball_001` 按 `v0` | 与 `bodies[].initial.velocity` 必须一致；冲突以 `bodies[].initial` 为准并记录 | VALIDATED_ONLY |
| `initialConditions[].acceleration/motionState` | E 预留兼容字段 | 无生产者 | Vec2 / 字符串 | 无 | 显式不映射；不得推断为物理初值 | DECLARED_ONLY |
| `motionStages[].motionType/regionId` | F 候选阶段描述 | recipe 骨架 | 字符串 | 固定 | 仅校验；`stageGraph.motionId` 由 recipe 决定 | VALIDATED_ONLY |
| `candidateEvents[].id/type` | F 候选事件键与类别 | recipe 骨架 | 事件词表 | `event.landing/release/reachBottom` | 驱动 `config.events[].id/type`；词表不匹配时显式拒绝，不得静默硬编码覆盖（D-1） | USED_DIRECTLY |
| `candidateEvents[].trigger/verification` | F 事件触发元数据 | 无生产者 / 固定 | 对象 / `"pending_physics"` | 固定 | 候选≠已发生；`verification` 只用于状态表达 | DECLARED_ONLY / VALIDATED_ONLY |
| `unknowns[].field/importance/questionToUser` | I 缺参交互 | 评估器 | 字段路径 / 枚举 / 文本 | 由 `assessProblemIR()` 生成 | 唯一驱动补参表单；`importance==="required"` 决定门禁严格性 | USED_DIRECTLY |
| `targets[].id/label/unit` | H 问项 | extraction + capability | id / 文本 / `SIUnit` | 来自 `targetSpecs` | 1:1 复制为 `ModelOutputDef`；未知 id 显式错误 | USED_DIRECTLY |
| `targets[].precision` | H 预留精度 | 无生产者 | 数字 | 无 | 显式不映射；显示精度只看 `outputSpec.answerFormat` | DECLARED_ONLY |
| `outputSpec.answerFormat.significantDigits/decimalPlaces/source` | H 答案格式（权威） | 题面显式要求或推断 | 位数 / 枚举 | `source="explicit"`（有要求时） | 显式优先；否则由 `givens[].rawValue/value` 推断并夹在 `[2,3]`；不进入 Config | USED_DIRECTLY |
| `outputSpec.showEventCoordinates/accelerationMode/showVectorArrows/precision` | H 展示元数据 | assemble 默认 | 枚举 / 数字 | `true/"magnitude"/true/6` | 只校验；当前渲染/求解硬编码，目标保持“显式不映射”直至有消费者 | VALIDATED_ONLY |
| `validation.*` / `parseMeta.*` / `revisions[].*` | A/I 校验与历史 | assemble/corrections | 布尔/文本/时间 | 见 B2-01 §2.2 | 诊断与审计；不进入模型；`status` 才是门禁 | VALIDATED_ONLY |

## 3. 显式不映射清单（防止隐式丢弃）

下列字段/子字段在目标契约中**不进入 `ModelSceneConfig`**，必须按给定理由处理；任何后续实现若改变此清单，需重新审计并更新 B2-01 JSON 与本设计。

| 字段 | 不映射理由 | 目标去向 |
|---|---|---|
| `schemaVersion`、`questionId`、`source.*`、`parseMeta.*`、`revisions[].*` | 身份/溯源元数据，无物理语义 | 保留在 IR，用于诊断、审计、版本门禁 |
| `assumptions.*` | 建模假设，当前只影响缺参状态 | 状态门禁；不得当作物理参数 |
| `relations.*`、`motionStages.*` | 候选结构声明，当前无运行时读者 | 校验/文档；是否提升为模型权威属 `TO_BE_DECIDED` |
| `initialConditions.*` | 与 `bodies[].initial` 双轨；build 不读 | 由权威初值派生并做一致性校验（D-2） |
| `validation.*` | 静态快照，不等价于运动结果正确 | 诊断；`status` 为门禁 |
| `status`、`unknowns.*` | 状态机/缺参 | `problemPage.ts:481` 门禁与补参流程；不写 Config |
| `outputSpec.*`（除 `answerFormat`） | 展示偏好，当前无读者 | `formatAnswers()` 之外不消费；显式元数据 |
| `frame.gravityDirection` | 当前被复制进 `ModelFrame` 但 `src/model/**` 读取为 0 | 保留为坐标系声明；重力数值只取 `environment.gravity` |
| `frame.originAnchor/xAxis/yAxis/groundYExpr` | 写入 `anchorReason` 或仅校验，无读者 | 坐标语义文档；目标增加一致性检查但本轮不实现 |
| `givens[].rawUnit/sourceText/span/sourceRegion/symbol/confidence/sourceType` | 溯源信息 | 保留在 IR；`rawValue` 例外，供答案有效数字 |
| `forces[].magnitude`、`targets[].precision`、`initialConditions[].acceleration/motionState`、`geometry[].orientation/confidence`、`relations[].properties`、`candidateEvents[].trigger`、`motionStages[].startCondition/endCondition`、`givens[].sourceRegion` | B2-01 标记 `DECLARED_ONLY`：当前 `src/**` 无生产者/消费者 | 保留类型；不得凭空赋予权威；如未来启用需补生产者、校验与契约测试 |

## 4. 冲突与默认规则（本设计强制）

1. **数值权威**：`givens[].value/unit` 优先；`geometry[].params`、`bodies[].initial`、`initialConditions` 都不得反向改写 SI 数值事实。补参流程是唯一允许写入 `givens` 的运行时入口。
2. **同一事实双声明**：当 `givens` 与 `geometry[].params`（如 `h` 与 `params.y`、`theta` 与 `params.angle`）同时存在且不一致时，目标契约要求构建失败并列出两侧值；当前代码存在“用 `givens` 重算并覆盖”的行为（如 incline），必须记录为派生，不得称为一致。
3. **缺省必须可追溯**：当前显式缺省包括 `frame.origin ?? (0,0)`、`bridge.ts:163` side、`projectile.ts:395` 质量 `1` kg、`llm.ts` 单位 fallback、`answerFormat.ts` `[2,3]` 位。目标契约要求这些缺省在映射表中具名并记录触发条件。
4. **候选≠事实**：`candidateEvents`、`motionStages`、`relations` 的 `verification/pending_physics` 状态不得被解释为已发生事件或已求解阶段。
5. **问项不得静默丢失**：当前 `flatMap` 对未知 `target.id` 返回空数组；目标契约要求改为显式错误（`unsupported_target`），由 Contract Test 固化。
6. **场景 id 唯一**：`scenario.kind` 必须与 `registry.ts` 注册 id 精确匹配；文档别名不构成运行时契约（D-6）。
7. **不修改类型**：本设计不删字段、不改接口；所有“目标”规则均为后续需审批的最小改造输入。

## 5. 与 B2-01 的一致性

- 顶层字段 23/23 覆盖；B2-01 的 135 条判定未被改写，本文只追加语义/权威/目标消费信息。
- `USED_DIRECTLY`、`USED_INDIRECTLY`、`VALIDATED_ONLY`、`DECLARED_ONLY` 的用法与 B2-01 一致；`COMPATIBILITY_DERIVED` 是本设计新增的**目标处置**标签，不是 B2-01 状态枚举，文中已明确区分。
- 未使用“当前已实现”描述任何目标行为；未取得运行期证据的推断在 `B2-02-open-questions.md` 登记为 `UNKNOWN` / `TO BE DECIDED`。
