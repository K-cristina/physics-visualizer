# B2-02 — 数据契约 Decision Log（D-1 ~ D-6）

- 性质：设计决定记录；**本轮不实施**。凡标记“实施延期”的条目，均需另行审批最小代码改造与 Contract Test
- 代码基线：`5931c07`（branch `batch2`）；证据：`logs/baseline.log`、`logs/code-facts.log`
- 决定状态：`DECIDED` 表示设计口径已定；`DEFERRED` 只针对实施，不表示设计未决

## D-1 — Incline IR 的权威数据来源

**设计结论：DECIDED；实施 DEFERRED。**

| 子问题 | 结论 |
|---|---|
| 哪些数据由 `givens` 提供 | 数值事实一律由 `givens[].value/unit` 提供：光滑 `theta/L/g`；摩擦 `theta` 或 `sin_theta`/`cos_theta`、`mu`、`v0`、`g`；外力 `m/theta/F/g`。质量 `m` 只在外力题出现；光滑/摩擦题质量在运动方程中约去，当前写死 `1`，属**显式派生默认**，不得解释为题目给出质量。 |
| 哪些数据由 `geometry` 提供 | `geometry[].id/kind` 提供结构标识；`params` 按 D-5 逐键判定。incline 的 `angle/angleUnit/length` 是 `givens.theta/L` 的**派生视图**，当前 build 由 givens 重建 line 几何（`incline.ts:223-228,291-303,380-387`），不应称为 IR params 驱动。 |
| `forces/constraints/candidateEvents` 是否应真正驱动 Config | **目标：是，但只驱动可证明的语义**：`id/type/geometryId/contactSide` 从 IR 声明绑定；大小/方向/系数由 `givens` 按场景公式派生。当前三个 incline recipe 只经 `inspectBridge()` 校验，随后 `forces` 硬编码、`constraints=[]`、事件硬编码 `LINE_END`/`TURN_AT_REST`（`incline.ts:249-250,327,331-332,343-347,408-411`），不得写成已驱动。 |
| 哪些数据允许由 Recipe 派生 | `stageGraph`（motionId、forceIds、eventIds、terminal）、事件 `priority/nextStageId`、`slopeAngle/tangent/normal/from/to`、`extension=mg/k`、`max_distance` 事件标量、`groundY=-h`、side 缺省等。每条派生必须在映射表中有 Transformation 与来源字段；派生结果不得反向覆盖 `givens`。 |
| 如何避免重复声明/静默覆盖 | 三条规则：①数值权威唯一（givens）；②同一事实双声明不一致时构建失败并列出两侧值，不允许 recipe 悄悄选一个；③硬编码 id/type 必须等于 IR 声明，或显式登记为派生（`recipe.ts` 当前无此记录，属待改造）。Contract Test 对三 incline 检查“硬编码值 == IR 绑定值 或 出现在显式派生清单”。 |

**证据**：`incline.ts:96-103,136-178,214-420,449-531`；`bridge.ts:181-204`；`corrections.ts:132-136`；`logs/code-facts.log:933-1128`。

**理由**：不能为了“消费每个字段”而机械映射到 Config；字段的语义角色决定权威。该结论延续 `DECISIONS.md T-5` 与 B2-01 OQ-1 的事实描述，不把硬编码写成已修复。

## D-2 — 初始条件的统一

**设计结论：DECIDED；实施 DEFERRED。**

### 已确认事实（不是假设）

`applyUserCorrections()` 同时更新：

- `givens[]`（含新增参数的 `rawValue/rawUnit/sourceText`），`corrections.ts:49-105`；
- `bodies[ball_001].initial.velocity = {x:v0,y:0}`，`corrections.ts:113-124`；
- `initialConditions[ball_001].velocity = {x:v0,y:0}`，`corrections.ts:126-130`；
- `geometry[ground].params.y = -h`，`corrections.ts:132-136`；
- 过滤 `unknowns`、重算 `status/validation/parseMeta`，`corrections.ts:138-171`。

因此“补参只更新 initialConditions”是错误描述，本设计明确否定。

### 权威判定

| 数据 | 权威 | 非权威对应物 / 处置 |
|---|---|---|
| 数值 `h/v0` | `givens[].value/unit` | `geometry.params.y` 与两套初值均由其派生 |
| 运行时初值 | `bodies[].initial` | `initialConditions[]` 是兼容投影；当前仅被校验/补参写入，无任何 recipe.build 读取（`consumer-search.log:949-955`） |
| 初始广义坐标 `q` | recipe 按场景派生（projectile `{t:0}`、spring `{x:mg/k,v:0}`、incline `{s:0,v:0/-v0}`） | 不属于 IR 字段；不得称为 IR 直接映射 |
| `initialConditions[].acceleration/motionState` | 无 `src` 生产者 | 显式 `DECLARED_ONLY`，不参与权威判定 |

### 目标契约

1. 补参顺序：先写 `givens` → 再写权威 `bodies[].initial` → 再从权威派生 `geometry.params.y` 与 `initialConditions`。
2. 两者不一致时以 `bodies[].initial` 为准并输出诊断；不得静默选择。
3. 保留 `initialConditions` 字段，不删类型；其角色为兼容/校验结构。

**理由**：当前 `projectile.ts:233-238` 只读 `bodies[].initial.velocity`，而 `corrections.ts` 写两套；统一到已有消费者可避免“补参写到无人读字段”的断点。实施需改补参流程与 Contract Test，本轮不执行。

## D-3 — `ScenarioRecipe.outputs()` 的职责

**设计结论：DECIDED；实施 DEFERRED。**

| 项 | 结论 |
|---|---|
| 是否为正式扩展接口 | **是，保留**。接口声明在 `registry.ts:66`，六个 recipe 均实现；`src/**` 中 `.outputs(` 调用命中 0（`logs/code-facts.log:1292-1294`），但测试可能调用，本设计不否定、不删除 |
| outputs 定义位置 | **唯一来源**：`outputs(ir)` 是 recipe 层的目标映射定义；`build(ir)` 应调用它并把结果写入 `ModelSceneConfig.outputs`。当前 incline 在 `build` 与 `outputs` 各写一份相同映射（`incline.ts:254/352/416` vs `449/490/529`），当前一致但属重复 |
| `targets[] → ModelOutputDef` 规则 | 逐 target 转换为 `{id,label,unit,source}`：`id/label/unit` 直接来自 target；`source.kind` 从 capability `outputSources` 词汇选择。未知 `target.id` 必须显式失败 |
| 静默丢弃 | 当前 `flatMap` 对未知 id 返回空数组（如 `projectile.ts:428-431`），目标契约禁止；Contract Test 断言 `targets[].id` 与 `outputs[].id` 一一对应 |
| 物理内核 | `outputs` 明确不被物理内核读取（`model/types.ts:236`），只由 `problemPage.ts:506` → `solveTargets()` 消费 |

**理由**：保留接口避免破坏可能的扩展/测试调用；单一来源消除重复漂移；未知问项显式失败避免“题目问了但答案缺失”。实施涉及 recipe 代码，本轮禁止。

## D-4 — `ModelOutputSource.order` 语义

**设计结论：DECIDED；新排序行为实施 DEFERRED。**

| 项 | 结论 |
|---|---|
| 语义 | `order="first"|"last"` 指在同一 `eventType` 的 `result.events` 中按发生顺序取第一个/最后一个；`eventOf()` 当前缺省 `"first"`（`solve.ts:41-51`）。`frameOf()` 在带 `eventType` 时透传 order（`solve.ts:54-69`） |
| 支持的 source.kind | 当前实际消费：`event_time`、`scalar`、`state_q`、`body_state`（`solve.ts:108,142,154,166`）；这四类带 `eventType` 时 order 生效 |
| 缺省行为 | 省略 order → `first`；`scalar/state_q/body_state` 不带 `eventType` → 取末帧，此时 order 不生效，必须显式说明而非称为排序 |
| 不支持的分支 | `event_position`、`event_speed`、`event_acceleration_magnitude` 未声明/未传 order（`solve.ts:111-140`），当前退化为 `first` |
| 多匹配事件处理 | 目标契约：不支持 order 的三个分支应视为**单匹配**；Contract Test 发现同类事件多次出现时标记 `AMBIGUOUS_EVENT_SELECTION`，要求人工决定是扩展接口还是收紧事件定义。本轮不新增排序代码 |
| 不实现说明 | 给三个分支新增 order 会改 `ModelOutputSource` 类型（任务禁止）；因此只定义语义与测试口径，实施延期 |

**理由**：当前“声明但不生效”必须被显式登记，不能模糊成“order 全部支持”。

## D-5 — `geometry.params` 字段范围

**设计结论：DECIDED；实施 DEFERRED。**

| 场景 | params 键 | 目标角色 | 权威来源 | 默认 / 冲突规则 |
|---|---|---|---|---|
| projectile | `ground.y` | INPUT（`ground.params.y` 是真实输入） | `givens.h` 或补参回写 | 有限数字直接用；非法/缺失时显式派生 `-h` 并记录；两者不一致以 `givens.h` 为权威并报冲突（`projectile.ts:227-231,392`） |
| projectile | `table.edgeAt` | METADATA | recipe 骨架 | 不进 Config；`table` 几何当前也未映射进 Config，显式登记 |
| spring | `anchor/axis/restLength` | TARGET INPUT | IR geometry params | 当前 build 硬编码 `anchor=(0,0)`、`axis=(0,-1)`、`restLength=0`（`spring.ts:216-222`）；目标改为读取 IR，缺省必须记录，与 `givens` 推导形状冲突时报错 |
| spring | `orientation` | METADATA（可从 axis 派生） | `spring.ts:108` params | 不作为独立朝向权威 |
| connection | `pulley.center/radius/fixed` | TARGET INPUT | IR geometry params | 当前硬编码 `center=(1,0)`、`radius=0.1`、`axle="fixed"`（`connection.ts:229-236`）；目标 `radius>0`、`fixed→axle=fixed` |
| connection | `table.y` | TARGET INPUT | IR geometry params | 当前硬编码 `0`（`connection.ts:237`）；目标以 IR 为主，缺省 `0` 具名 |
| incline | `angle/angleUnit/length` | DERIVED VIEW | `givens.theta/L` | `degree→rad` 显式转换；当前 build 由 givens 重建（`incline.ts:223-228,291-303,380-387`）；目标要求与 IR params 一致性校验，冲突失败 |
| 全部 | `orientation/confidence/fixed/edgeAt/axis` 等未在 build 读取的键 | METADATA / DERIVED | 各 recipe 骨架 | 不映射必须显式登记；禁止凭空赋义 |

**证据**：`logs/code-facts.log:1304-1306` 显示 recipe 中仅 `projectile.ts:228` 真正读取 `geometry.params.y`；其余 params 读取命中 0。B2-01 OQ-6 在本设计得到逐场景处置。

**理由**：区分“真实输入、派生视图、元数据”可以避免把硬编码重写误写成契约消费，也避免为消费而消费。

## D-6 — 场景命名与文档一致性

**设计结论：DECIDED；文档修订 DEFERRED。**

| 项 | 事实与结论 |
|---|---|
| 运行时权威 | `registry.ts:122-132` 注册的六个 id，尤其 `incline.block_slide`、`incline.block_slide_with_friction_reversal`、`incline.block_slide_with_applied_force`（`incline.ts:35-37`） |
| 文档现状 | `PRODUCT.md:48-53` 写 `incline.smooth` / `incline.friction` / `incline.applied` |
| 结论 | 文档名称已过期；运行时 `scenario.kind` 必须与注册 id 精确匹配。**不增加兼容别名**（任务禁止，且别名会造成第二套契约） |
| 后续 | 单独发起文档修订任务，把 PRODUCT 名称改为代码 id 或明确标注为展示名；仓库外消费者是否存在仍为 `UNKNOWN`（B2-01 OQ-5） |

## 7. 全局防隐式丢弃 / 防静默覆盖规则

| 规则 | 内容 | 落地位置 |
|---|---|---|
| R-1 数值权威唯一 | `givens[].value/unit` 是唯一 SI 数值事实源；`geometry.params`、`initialConditions`、`forces[].magnitude` 不得反向覆盖 | ProblemIR 契约 §4.1；映射 JSON `decisionSummary.D-1` |
| R-2 双声明冲突显式失败 | 同一物理量在 `givens` 与 `params` 同时出现且不一致 → 构建失败并列出两侧值 | D-5；映射 JSON `T-07` |
| R-3 缺省具名 | `origin ?? (0,0)`、side、质量 1 kg、单位 fallback、答案位数 `[2,3]` 必须在映射中具名记录触发条件 | ProblemIR 契约 §2；ModelSceneConfig 契约 §1 |
| R-4 候选不等于事实 | `candidateEvents/motionStages/relations` 仅候选或校验，不得当作已发生事件/阶段 | D-1；ProblemIR 契约 §3 |
| R-5 问项一一对应 | `targets[].id` 与 `outputs[].id` 一一映射；未知 id 显式错误 | D-3；映射 JSON `T-02` |
| R-6 outputs 单一来源 | `recipe.outputs(ir)` 为唯一映射定义，`build()` 引用它；保留接口不删除 | D-3；映射 JSON `T-01` |
| R-7 派生可追溯 | `mg/k`、`-h`、`slopeAngle/tangent`、`max_distance`、`stageGraph` 等派生值必须写清来源与转换 | 映射文档 §7、JSON Transformation |
| R-8 不映射显式登记 | 所有不进入 Config 的字段必须在 ProblemIR 契约 §3 与 JSON `globalNonMappedFields` 中有理由和处置 | D-1~D-5 |

## 8. 实施边界与风险

- 本轮**没有**改代码、测试、Golden、Benchmark、类型、物理公式；没有执行测试，不声称测试通过。
- 上述 DECIDED 结论若进入实施，最小改造会触及 `src/problem/corrections.ts`、`scenarios/*.ts`、`registry.ts` 契约测试；必须另立任务、跑 `npm run typecheck`、`npm test`、必要时 `npm run build`，并保留原始日志。
- 风险 R-1：把“当前硬编码值与 IR 声明同值”误当作消费；Contract Test 必须按“是否读取字段”而非“字符串相同”判定。
- 风险 R-2：D-2 统一初值时若只改 `initialConditions` 而不改 `bodies[].initial`，补参仍无效；测试必须覆盖补参后答案。
- 风险 R-3：D-5 改 `geometry.params` 消费者可能改变数值结果；需 Golden/Benchmark 回归，禁止无审批改基线。
- 这些风险不改变本设计结论，但构成后续批准的必要信息。
