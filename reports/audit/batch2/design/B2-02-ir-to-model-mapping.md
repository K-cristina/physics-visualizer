# B2-02 — ProblemIR → ModelSceneConfig 映射规范

- 任务性质：**设计稿**；当前映射与目标映射必须区分；本轮不实现、不修改代码
- 基线：`5931c07`；证据：`logs/code-facts.log`；字段状态来源：B2-01 审计 MD/JSON
- 标记：`[CURRENT]` = `src/**` 静态证实；`[TARGET]` = 本设计提出的后续规则，需审批后才实施；`[CURRENT+TARGET]` = 当前如此且目标保留但补规则
- 机器可读版本：`B2-02-ir-to-model-mapping.json`，结构为 `commonMappings` + `recipes[].mappings`

## 0. 通用映射（适用于全部 6 个注册 Recipe）

`recipeScope = ALL_REGISTERED`，即在 JSON 中显式列出 6 个 recipe id，不省略。

| IR Field | Transformation | Model Field | Runtime Consumer | Final Effect | State | Evidence |
|---|---|---|---|---|---|---|
| `sceneId` | 直接赋值 | `id` | 无（`config.id` 命中 0） | 关联 id 保留，无物理/答案/渲染效果 | [CURRENT+TARGET] | `projectile.ts:406`、`spring.ts:255`、`connection.ts:284`、`incline.ts:243/337/402`；`logs/code-facts.log:1271-1273` |
| `frame.origin` | `?? {x:0,y:0}` | `frame.origin` | `solve.ts:197`、`modelScene.ts:62-63` | `horizontal_range` 基准、Canvas 视图范围 | [CURRENT+TARGET] | `solve.ts:197`、`modelScene.ts:62-63` |
| `frame.gravityDirection` | 复制到 `ModelFrame` | `frame.gravityDirection` | 无 | 无效果；重力数值来自 `environment.gravity` | [CURRENT]；[TARGET] 保持为声明并显式登记无消费者 | `projectile.ts:245`、`spring.ts:261`、`connection.ts:290`、`incline.ts:188`；`logs/code-facts.log:1265-1266` |
| `targets[].id/label/unit` | `outputsOf`/`outputsFor` 按 id 查取值词汇 | `outputs[].id/label/unit/source` | `problemPage.ts:506` → `solve.ts:192-205` | `TargetAnswer[]` | [CURRENT+TARGET]；[TARGET] 未知 id 显式报错，禁止 `flatMap` 静默丢弃 | `projectile.ts:426-432`、`spring.ts:285-294`、`connection.ts:314-323`、`incline.ts:197-205`、`solve.ts:198-203` |
| `status` / `unknowns` | 门禁，不写 Config | 无 | `problemPage.ts:481-498` | 未 ready 时禁止 build/solve，展示补参表单 | [CURRENT+TARGET] | `problemPage.ts:478-509` |
| `outputSpec.answerFormat` | `resolveAnswerFormat()`，不写 Config | 无 | `answerFormat.ts:88-121`、`problemPage.ts:212,232` | 答案显示位数/小数位 | [CURRENT+TARGET] | `answerFormat.ts:79-121` |

## 1. `projectile.horizontal_launch`

证据位置：`src/problem/scenarios/projectile.ts`，能力注册 `registry.ts:127`。

| IR Field | Transformation | Model Field | Runtime Consumer | Final Effect | State | Evidence |
|---|---|---|---|---|---|---|
| `givens.h.value` + `geometry[ground].params.y` | `params.y` 有限则直接用；否则 `-h` | `environment.groundY`、`geometry[ground].y` | `events.ts:140,377`、`modelScene.ts:63,270` | 落地判定、地面线 | [CURRENT+TARGET] | `projectile.ts:227-231,392,409` |
| `givens.v0.value` + `bodies[ball_001].initial.velocity` | `launchVelocity()`：优先 body 初速，否则 `{v0,0}` | `bodies[0].velocity`、`initial.body.velocity` | `simulator.ts:287-298`、`motions.ts` projectile | 飞行时间、水平射程、落地速度 | [CURRENT+TARGET] | `projectile.ts:234-237,393,401` |
| `givens.g.value/unit` | `>0` 且单位 `m/s^2` | `environment.gravity`、`initial.body.acceleration.y` | `forces.ts:81,146`、`motions.ts:379` | 轨迹与答案数值 | [CURRENT+TARGET] | `projectile.ts:379,384-389,402,409` |
| `bodies[ball_001].mass` | `mass?.value>0 ? value : 1` | `bodies[0].mass` | `motions.ts`/`forces.ts` 质量取值 | 加速度/力；缺省 1 kg 必须记录 | [CURRENT+TARGET] | `projectile.ts:394-395` |
| `geometry[ground].id/kind` | `toModelId("geometry")`、`toModelGeometryKind()` | `geometry[0].id/kind` | `simulator.ts:170-173`、renderer adapter | 几何查表与绘制 | [CURRENT+TARGET] | `projectile.ts:220,268,272,283` |
| `constraints[ground].id/type/geometryId/contactSide` | `bindingsOf()` + bridge 词表/侧缺省 | `constraints[0].id/kind/side/geometryId` | `stageGraph[landed].constraintIds`、事件域检查 | 落地阶段约束 | [CURRENT+TARGET] | `projectile.ts:269,274,287-289,310-320` |
| `forces[gravity].id/type` | `bindingsOf()` + `toModelForceKind()` | `forces[0].id/kind` | `stageGraph[projectile].forceIds` | 重力加速度 | [CURRENT+TARGET] | `projectile.ts:270,273,285,299-308` |
| `candidateEvents[landing].id/type` | `bindingsOf()` + `toModelEventType()` | `events[0].id/type`、`stageGraph[projectile].eventIds` | `simulator.ts:174,193-215`、`solve.ts:107-140` | 飞行时间/水平距离/落地速度 | [CURRENT+TARGET] | `projectile.ts:271,275,290,343-353` |
| `targets.flight_time/horizontal_range/impact_speed` | `outputsOf()` 选 `event_time`/`event_position(horizontal_from_origin)`/`event_speed` | `outputs[]` | `solve.ts:100-189` | 三个答案 | [CURRENT+TARGET] | `projectile.ts:356-366,426-432` |
| `relations`、`motionStages`、`initialConditions`、`frame.groundYExpr` | 无转换 | 无 | 无 | **显式不映射**：校验/元数据；见 ProblemIR 契约 §3 | [CURRENT] | `B2-01` §4/§8；`logs/code-facts.log:1296-1302` |

## 2. `spring.vertical_static_equilibrium`

证据位置：`src/problem/scenarios/spring.ts`，注册 `registry.ts:128`。

| IR Field | Transformation | Model Field | Runtime Consumer | Final Effect | State | Evidence |
|---|---|---|---|---|---|---|
| `givens.k.value/unit` | `>0` + `N/m` 校验 | `forces[spring].springConstant` | `motions.ts` spring 模型 | 伸长量答案、受力 | [CURRENT+TARGET] | `spring.ts:171,174,177-183,230` |
| `givens.m.value/unit` | `>0` + `kg` 校验 | `bodies[0].mass` | `forces.ts`/`motions.ts` | 伸长量 `x=mg/k` 的初值 | [CURRENT+TARGET] | `spring.ts:172,175,177-183,208-214` |
| `givens.g.value/unit` | `>0` + `m/s^2` 校验 | `environment.gravity` | 运动/力模型 | 伸长量初值与受力 | [CURRENT+TARGET] | `spring.ts:173,176,177-183,268` |
| `givens.k/m/g` | 推导 `extension=m*g/k` | `initial.q.x`、`initial.q.v`、`initial.body.position.y=-extension` | `simulator.ts:287-298`、`solve.ts:141-152` | `extension` 答案 | [CURRENT+TARGET]；[TARGET] 必须记录为派生量 | `spring.ts:203,211,276` |
| `geometry[spring].id/kind` | `toModelId` + `toModelGeometryKind` | `geometry[0].id/kind` | 几何查表/渲染 | 弹簧绘制与约束绑定 | [CURRENT+TARGET] | `spring.ts:185,189,204,216-222` |
| `geometry[spring].params.anchor/axis/restLength/orientation` | 当前 build 硬编码 `anchor=(0,0)`、`axis=(0,-1)`、`restLength=0` | `geometry[0].anchor/axis/restLength` | spring 运动模型 | **当前 IR params 未消费** | [CURRENT]；[TARGET] 按 D-5 改为权威输入并校验 | `spring.ts:104-109,216-222`；`logs/code-facts.log:1304-1306` |
| `constraints[spring].id/type/contactSide` | bridge 词表 + `toModelSide` | `constraints[0].id/kind/side/geometryId/bodyId` | 弹簧约束模型 | 约束求解 | [CURRENT+TARGET] | `spring.ts:186,190,205,233-241` |
| `forces[gravity/spring_force].id/type` | bridge 词表 + `toModelId` | `forces[].id/kind/springConstant` | `stageGraph[equilibrium].forceIds` | 受力与平衡 | [CURRENT+TARGET] | `spring.ts:187-188,191-192,206-207,223-232` |
| `targets.extension` | `outputsOf()` → `state_q(x)` | `outputs[0].source` | `solve.ts:141-152` | 伸长量答案 | [CURRENT+TARGET] | `spring.ts:285-294` |
| `bodies[].initial`、`initialConditions`、`candidateEvents`（空）、`relations`、`motionStages` | 无转换 | 无 | 无 | **显式不映射**：质量/初值由 givens 派生，事件为空 | [CURRENT] | `spring.ts:86-99,136-152`；B2-01 §7 |

## 3. `connection.fixed_pulley_horizontal_hanging`

证据位置：`src/problem/scenarios/connection.ts`，注册 `registry.ts:129`。

| IR Field | Transformation | Model Field | Runtime Consumer | Final Effect | State | Evidence |
|---|---|---|---|---|---|---|
| `givens.m_A/m_B.value/unit` | `>0` + `kg` 校验 | `bodies[A].mass`、`bodies[B].mass` | `motions.ts:658-659` rope_link | 系统加速度与张力 | [CURRENT+TARGET] | `connection.ts:186-195,280-281` |
| `givens.g.value/unit` | `>0` + `m/s^2` 校验 | `environment.gravity` | `motions.ts:633` | 加速度数值 | [CURRENT+TARGET] | `connection.ts:188,197-199,297` |
| `geometry[pulley].id/kind` | `toModelId`/`toModelGeometryKind` | `geometry[0].id/kind` | 几何查表/渲染 | 滑轮几何 | [CURRENT+TARGET] | `connection.ts:201,207,222,230-236` |
| `geometry[pulley].params.center/radius/fixed` | 当前 build 硬编码 `center=(1,0)`、`radius=0.1`、`axle="fixed"` | `geometry[0].center/radius/axle` | `motions.ts`/renderer | **当前 IR params 未消费** | [CURRENT]；[TARGET] 按 D-5 改为权威输入 | `connection.ts:122-123,229-236` |
| `geometry[table].id/kind/params.y` | `toModelId`/`toModelGeometryKind`，`y` 当前硬编码 `0` | `geometry[1].id/kind/y` | 几何查表/渲染 | 桌面基准线 | [CURRENT+TARGET] | `connection.ts:117,202,208,223,237` |
| `constraints[rope].id/type/contactSide` | bridge + `toModelSide(??"bilateral")` + 硬编码 A/B 方向 | `constraints[0].id/kind/side/geometryId/bodyId/otherBodyId/direction/otherDirection` | `motions.ts:616,658` | 两物体等位移约束 | [CURRENT+TARGET]；[TARGET] 方向须由几何/IR 显式派生 | `connection.ts:133-139,203,209,224,249-260` |
| `forces[gravity/tension].id/type` | bridge + `toModelId`；张力方向当前硬编码 `(0,1)` | `forces[].id/kind/bodyId/direction` | `stageGraph[joint_acceleration].forceIds` | 受力模型 | [CURRENT+TARGET] | `connection.ts:150-151,204-205,210-211,225-226,239-248` |
| `candidateEvents[release].id/type` | `toModelId("event", releaseIr?.id ?? "release")`；type 当前硬编码 `RELEASE` | `events[0].id/type`、`stageGraph[].eventIds` | `simulator.ts:174,193` | 释放事件；缺失 id 兜底 `"release"` 必须记录 | [CURRENT+TARGET] | `connection.ts:166,206,227,261-268,275` |
| `targets.acceleration/tension` | `outputsOf()` → `scalar(a)` / `state_q(T)` | `outputs[]` | `solve.ts:141-164` | 加速度与张力答案 | [CURRENT+TARGET] | `connection.ts:314-323` |
| `constraints[table]`、`bodies[].initial`、`initialConditions`、`relations`、`motionStages` | 无转换 | 无 | 无 | **显式不映射**：A/B 初值与桌面约束未进入 Config | [CURRENT] | `connection.ts:140-147,153-156`；B2-01 §7 |

## 4. `incline.block_slide`（光滑下滑）

证据位置：`src/problem/scenarios/incline.ts:209-260,422-454`。

| IR Field | Transformation | Model Field | Runtime Consumer | Final Effect | State | Evidence |
|---|---|---|---|---|---|---|
| `givens.theta`（degree） | `theta*π/180` → `inclineGeometry()` | `geometry[0].from/to/tangent/normal/slopeAngle` | `motions.ts` incline 模型、renderer | 斜面方向与重力分量 | [CURRENT+TARGET] | `incline.ts:96-103,215,223-228` |
| `givens.L`（m） | `>0` 校验 → 线段长度 | `geometry[0].to` | `LINE_END` 条件（`inclineEvents.ts:12-19,34-37`） | 滑到底端事件 | [CURRENT+TARGET] | `incline.ts:216-218,227` |
| `givens.g`（m/s²） | `>0` 校验 | `environment.gravity` | 运动模型 | 加速度/时间/速度答案 | [CURRENT+TARGET] | `incline.ts:219-221,246` |
| `geometry[incline].id` | `toModelId("geometry", id ?? "incline")` | `geometry[0].id` | 事件/阶段几何引用 | LINE_END 定位 | [CURRENT+TARGET] | `incline.ts:223` |
| `geometry[incline].kind/params.angle/length` | 当前 build 硬编码 `kind="line"` 并由 givens 重建形状；IR 声明仅经 `inspectBridge()` 校验 | `geometry[0].kind/shape` | 几何查表 | **当前 IR kind/params 未驱动 build** | [CURRENT]；[TARGET] 按 D-1/D-5 建立派生关系并校验冲突 | `incline.ts:136-147,223-228`；`bridge.ts:181-204` |
| `forces[gravity].id/type` | 当前 build 写死 `force.gravity`/`"gravity"`（与 IR 声明同值但未读取） | `forces[0].id/kind` | `stageGraph[slide_down].forceIds` | 重力加速度 | [CURRENT]；[TARGET] 从 IR 绑定 id/type | `incline.ts:161-166,239,249` |
| `constraints[surface]` | 当前 build 写 `constraints: []` | 无 | 无 | **显式不映射**：IR 声明仅校验，不驱动物理 | [CURRENT]；[TARGET] 依 D-1 判定为元数据或消费 | `incline.ts:151-160,250` |
| `candidateEvents[release/reachBottom]` | 当前 build 写死 `event.lineEnd`/`LINE_END`，与 IR 声明不同 | `events[0].id/type`、`stageGraph[].eventIds` | `inclineEvents.ts:13,24,59`、`solve.ts` | 滑到底端事件与答案 | [CURRENT]；[TARGET] 禁止静默覆盖，须显式派生或从 IR 绑定 | `incline.ts:173-178,230-240,253` |
| `targets.acceleration/slide_time/bottom_speed` | `outputsFor()` → `event_acceleration_magnitude`/`event_time`/`event_speed` | `outputs[]` | `solve.ts:107-140` | 三个答案 | [CURRENT+TARGET] | `incline.ts:254-258,449-453` |

## 5. `incline.block_slide_with_friction_reversal`

证据位置：`src/problem/scenarios/incline.ts:264-358,456-495`。

| IR Field | Transformation | Model Field | Runtime Consumer | Final Effect | State | Evidence |
|---|---|---|---|---|---|---|
| `givens.sin_theta` / `givens.theta` | `asin(sinθ)` 优先，否则 `theta*π/180` | `geometry[].slopeAngle/tangent/normal` | incline 运动模型 | 题面精确 sin/cos 值进入内核 | [CURRENT+TARGET] | `incline.ts:272-275` |
| `givens.mu`（dimensionless） | `>0`/`>=0` 校验后写入两个摩擦 force | `forces[friction].coefficient`、`forces[friction.return].coefficient` | `forces.ts:351` 摩擦模型 | 上滑减速与返回速度 | [CURRENT+TARGET] | `incline.ts:276-277,343-347` |
| `givens.v0`（m/s） | 初速沿斜面反向 | `initial.body.velocity`、`initial.q.v=-v0` | `simulator.ts:287-298`、`motions.ts` | 最大上滑距离/是否返回 | [CURRENT+TARGET] | `incline.ts:349` |
| `givens.g` | `>0` 校验 | `environment.gravity` | 运动模型 | 返回速度 | [CURRENT+TARGET] | `incline.ts:340` |
| 由 `givens` 派生 `max_distance = v0²/(2g(sinθ+μcosθ))` | 当前由事件 action 写 `scalars.max_distance=-(q.s)`，不是直接写 Config | `events[TURN_AT_REST].action` → `result.frames[].scalars` | `solve.ts:153-164` | 最大上滑距离答案 | [CURRENT+TARGET]；必须标为派生而非 IR 字段 | `inclineEvents.ts:94-103`、`solve.ts:153-164` |
| `forces[gravity/friction]` | IR 声明经 bridge 校验；build 写死 3 个 force id 与 `coefficient=mu` | `forces[].id/kind/coefficient/geometryId` | `stageGraph[].forceIds` | 摩擦/重力 | [CURRENT]；[TARGET] 从 IR 绑定 id/type，参数从 givens 派生 | `incline.ts:161-166,343-347` |
| `constraints[surface]` | 校验后写 `[]` | 无 | 无 | **显式不映射** | [CURRENT] | `incline.ts:151-160,348` |
| `candidateEvents[release/reachBottom]` | 校验后写死 `event.turnAtRest`/`event.lineEnd`、`TURN_AT_REST`/`LINE_END` | `events[]` | `inclineEvents.ts:23-25,59,95` | 转折点与返回事件；`mark:"returns"` 为接口外扩展 | [CURRENT]；[TARGET] 必须显式声明派生/绑定规则 | `incline.ts:173-178,351`；`inclineEvents.ts:22-25,94-103` |
| `targets.max_distance/returns/bottom_speed` | `outputsFor()` → `scalar@TURN_AT_REST` / `scalar@LINE_END(cast:boolean)` / `event_speed` | `outputs[]` | `solve.ts:141-164,126-135` | 三项答案 | [CURRENT+TARGET] | `incline.ts:352-356,490-494` |

## 6. `incline.block_slide_with_applied_force`

证据位置：`src/problem/scenarios/incline.ts:362-420,497-532`。

| IR Field | Transformation | Model Field | Runtime Consumer | Final Effect | State | Evidence |
|---|---|---|---|---|---|---|
| `givens.theta`（degree） | `π-angle` 构造上坡 tangent，`slopeAngle=angle-π` | `geometry[0].from/to/tangent/normal/slopeAngle` | incline 运动模型 | 重力沿坡分量符号 | [CURRENT+TARGET] | `incline.ts:368,380-387` |
| `givens.m`（kg） | `>0` 校验 | `bodies[0].mass` | 运动模型 | 加速度 `F/m - g·sinθ` | [CURRENT+TARGET] | `incline.ts:371-373,388` |
| `givens.F`（N） | 直接写入 applied 力的 `magnitude`，`directionMode="tangent"` | `forces[force.applied].magnitude/directionMode/geometryId` | `motions.ts:242,642` | 外力加速度 | [CURRENT+TARGET]；数值权威在 givens.F，不在 IR `forces[].magnitude` | `incline.ts:369-370,408-411` |
| `givens.g` | `>0` 校验 | `environment.gravity` | 运动模型 | 加速度 | [CURRENT+TARGET] | `incline.ts:374-376,405` |
| `geometry[incline].id` | 当前 build 写死 `"geometry.incline"`，不读 IR id | `geometry[0].id` | 事件/阶段引用 | LINE_END 定位 | [CURRENT]；[TARGET] 改为绑定 IR id（D-1） | `incline.ts:380` |
| `forces[gravity/external_force]` | IR 声明经 bridge 校验；build 写死 `force.gravity`/`force.applied` 与 `kind` | `forces[].id/kind` | `stageGraph[slide_up].forceIds` | 受力 | [CURRENT]；[TARGET] 从 IR 绑定 id/type | `incline.ts:161-166,398,408-411` |
| `constraints[surface]` | 校验后写 `[]` | 无 | 无 | **显式不映射** | [CURRENT] | `incline.ts:151-160,412` |
| `candidateEvents[release]` | 校验后写死 `event.lineEnd`/`LINE_END` | `events[0].id/type` | `inclineEvents.ts`、`solve.ts` | 到达顶端事件 | [CURRENT]；[TARGET] 显式派生/绑定 | `incline.ts:173-174,389-396,415` |
| `targets.acceleration` | `outputsFor()` → `event_acceleration_magnitude(LINE_END)` | `outputs[0].source` | `solve.ts:136-140` | 加速度答案 | [CURRENT+TARGET] | `incline.ts:416-418,529-531` |

## 7. 映射不变量（所有 Recipe 必须满足）

1. **每个 target 都有 output**：`targets[].id` 与 `outputs[].id` 一一对应；未知 id 显式失败，不允许空映射。
2. **每个 mapping 都有证据**：当前映射必须能指向 `src/**` 路径+行号；目标映射必须写清 Transformation 与冲突规则。
3. **每个不映射字段都有理由**：按 `ProblemIR 契约 §3` 的“显式不映射清单”；不得因 `flatMap` 或字段未读而无声丢弃。
4. **派生与原始区分**：`extension=mg/k`、斜面 `slopeAngle/tangent/normal`、`max_distance` 事件标量、`groundY=-h` 都是派生值，不写成 IR 原始事实。
5. **Recipe 差异必须保留**：projectile/spring/connection 的 `geometry/forces/constraints/candidateEvents` 是真实输入；三个 incline recipe 当前为“校验后硬编码”，不得在设计中伪装成已统一（延续 `T-5` / OQ-1）。

## 8. 逐映射属性矩阵（复核卡 §4.3 交叉索引）

本节把前述映射按「权威来源 / 单位转换 / 坐标变换 / 缺省 / 校验 / 状态」重排，便于逐条核对。**内容不新增事实**：具体 Transformation、Runtime Consumer、Final Effect 与 Evidence 仍以各 Recipe 章节和 JSON 同 id 条目为准；`TARGET` 行表示实施延期，不表示已实现。

| Mapping ID | Scenario | Source of Truth | Unit Conversion | Coordinate Transformation | Default / Fallback | Validation / Error | Status |
|---|---|---|---|---|---|---|---|
| `C-01` | ALL_REGISTERED | ParseRequest.questionId -> IR.sceneId | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT+TARGET |
| `C-02` | ALL_REGISTERED | IR.frame 声明 | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 见 Transformation 中具名缺省/兜底 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT+TARGET |
| `C-03` | ALL_REGISTERED | IR.frame 声明 | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT |
| `C-04` | ALL_REGISTERED | targets[] + capability.targetSpecs | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT+TARGET |
| `C-05` | ALL_REGISTERED | assessProblemIR() 状态评估 | 无单位转换；按类型/枚举传递 | 无坐标变换 | 无显式缺省；缺失或非法时由 build 抛错 | status != ready_for_simulation 时禁止构建 | CURRENT+TARGET |
| `C-06` | ALL_REGISTERED | extraction.answerFormat / assemble 默认 | 无单位转换；按类型/枚举传递 | 无坐标变换 | 无显式缺省；缺失或非法时由 build 抛错 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT+TARGET |
| `PRO-01` | projectile.horizontal_launch | givens[].value/unit（SI 权威） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 见 Transformation 中具名缺省/兜底 | 非法值/非法单位显式失败（ProblemBuildError） | CURRENT+TARGET |
| `PRO-02` | projectile.horizontal_launch | givens[].value/unit（SI 权威） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT+TARGET |
| `PRO-03` | projectile.horizontal_launch | givens[].value/unit（SI 权威） | m/s²（SI 校验后写入） | 无坐标变换 | 无显式缺省；缺失或非法时由 build 抛错 | 非法值/非法单位显式失败（ProblemBuildError） | CURRENT+TARGET |
| `PRO-04` | projectile.horizontal_launch | bodies[].id/mass/initial（IR 声明） | 无单位转换；按类型/枚举传递 | 无坐标变换 | 无显式缺省；缺失或非法时由 build 抛错 | 非法值/非法单位显式失败（ProblemBuildError） | CURRENT+TARGET |
| `PRO-05` | projectile.horizontal_launch | geometry[].id/kind/params（IR 结构声明） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 封闭词表不可翻译时显式拒绝 | CURRENT+TARGET |
| `PRO-06` | projectile.horizontal_launch | geometry[].id/kind/params（IR 结构声明） | 无单位转换；按类型/枚举传递 | 无坐标变换 | 见 Transformation 中具名缺省/兜底 | 封闭词表不可翻译时显式拒绝 | CURRENT+TARGET |
| `PRO-07` | projectile.horizontal_launch | forces[].id/type（IR 声明）；数值来自 givens | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 封闭词表不可翻译时显式拒绝 | CURRENT+TARGET |
| `PRO-08` | projectile.horizontal_launch | candidateEvents[].id/type（IR 声明） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 封闭词表不可翻译时显式拒绝 | CURRENT+TARGET |
| `PRO-09` | projectile.horizontal_launch | targets[] + capability.targetSpecs | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT+TARGET |
| `SPR-01` | spring.vertical_static_equilibrium | givens[].value/unit（SI 权威） | N/m（SI 校验后写入） | 无坐标变换 | 无显式缺省；缺失或非法时由 build 抛错 | 非法值/非法单位显式失败（ProblemBuildError） | CURRENT+TARGET |
| `SPR-02` | spring.vertical_static_equilibrium | givens[].value/unit（SI 权威） | kg（SI 校验后写入） | 无坐标变换 | 无显式缺省；缺失或非法时由 build 抛错 | 非法值/非法单位显式失败（ProblemBuildError） | CURRENT+TARGET |
| `SPR-03` | spring.vertical_static_equilibrium | givens[].value/unit（SI 权威） | m/s²（SI 校验后写入） | 无坐标变换 | 无显式缺省；缺失或非法时由 build 抛错 | 非法值/非法单位显式失败（ProblemBuildError） | CURRENT+TARGET |
| `SPR-04` | spring.vertical_static_equilibrium | givens[].value/unit（SI 权威） | m（SI 数值直接写入） | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT+TARGET |
| `SPR-05` | spring.vertical_static_equilibrium | geometry[].id/kind/params（IR 结构声明） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 封闭词表不可翻译时显式拒绝 | CURRENT+TARGET |
| `SPR-06` | spring.vertical_static_equilibrium | geometry[].id/kind/params（IR 结构声明） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 当前为硬编码；目标须具名缺省并做冲突检查 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT |
| `SPR-07` | spring.vertical_static_equilibrium | constraints[].id/type/geometryId/contactSide（IR 声明） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 封闭词表不可翻译时显式拒绝 | CURRENT+TARGET |
| `SPR-08` | spring.vertical_static_equilibrium | forces[].id/type（IR 声明）；数值来自 givens | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 封闭词表不可翻译时显式拒绝 | CURRENT+TARGET |
| `SPR-09` | spring.vertical_static_equilibrium | targets[] + capability.targetSpecs | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT+TARGET |
| `CON-01` | connection.fixed_pulley_horizontal_hanging | givens[].value/unit（SI 权威） | kg（SI 校验后写入） | 无坐标变换 | 无显式缺省；缺失或非法时由 build 抛错 | 非法值/非法单位显式失败（ProblemBuildError） | CURRENT+TARGET |
| `CON-02` | connection.fixed_pulley_horizontal_hanging | givens[].value/unit（SI 权威） | m/s²（SI 校验后写入） | 无坐标变换 | 无显式缺省；缺失或非法时由 build 抛错 | 非法值/非法单位显式失败（ProblemBuildError） | CURRENT+TARGET |
| `CON-03` | connection.fixed_pulley_horizontal_hanging | geometry[].id/kind/params（IR 结构声明） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 封闭词表不可翻译时显式拒绝 | CURRENT+TARGET |
| `CON-04` | connection.fixed_pulley_horizontal_hanging | geometry[].id/kind/params（IR 结构声明） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 当前为硬编码；目标须具名缺省并做冲突检查 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT |
| `CON-05` | connection.fixed_pulley_horizontal_hanging | geometry[].id/kind/params（IR 结构声明） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 当前为硬编码；目标须具名缺省并做冲突检查 | 封闭词表不可翻译时显式拒绝 | CURRENT+TARGET |
| `CON-06` | connection.fixed_pulley_horizontal_hanging | constraints[].id/type/geometryId/contactSide（IR 声明） | 无单位转换；按类型/枚举传递 | 无坐标变换 | 当前为硬编码；目标须具名缺省并做冲突检查 | 封闭词表不可翻译时显式拒绝 | CURRENT+TARGET |
| `CON-07` | connection.fixed_pulley_horizontal_hanging | forces[].id/type（IR 声明）；数值来自 givens | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 当前为硬编码；目标须具名缺省并做冲突检查 | 封闭词表不可翻译时显式拒绝 | CURRENT+TARGET |
| `CON-08` | connection.fixed_pulley_horizontal_hanging | candidateEvents[].id/type（IR 声明） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 当前为硬编码；目标须具名缺省并做冲突检查 | 封闭词表不可翻译时显式拒绝 | CURRENT+TARGET |
| `CON-09` | connection.fixed_pulley_horizontal_hanging | targets[] + capability.targetSpecs | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT+TARGET |
| `INC-S-01` | incline.block_slide | givens[].value/unit（SI 权威） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT+TARGET |
| `INC-S-02` | incline.block_slide | givens[].value/unit（SI 权威） | m（SI 数值直接写入） | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 非法值/非法单位显式失败（ProblemBuildError） | CURRENT+TARGET |
| `INC-S-03` | incline.block_slide | givens[].value/unit（SI 权威） | 无单位转换；按类型/枚举传递 | 无坐标变换 | 无显式缺省；缺失或非法时由 build 抛错 | 非法值/非法单位显式失败（ProblemBuildError） | CURRENT+TARGET |
| `INC-S-04` | incline.block_slide | geometry[].id/kind/params（IR 结构声明） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 见 Transformation 中具名缺省/兜底 | 封闭词表不可翻译时显式拒绝 | CURRENT+TARGET |
| `INC-S-05` | incline.block_slide | forces[].id/type（IR 声明）；数值来自 givens | 无单位转换；按类型/枚举传递 | 无坐标变换 | 当前为硬编码；目标须具名缺省并做冲突检查 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT |
| `INC-S-06` | incline.block_slide | candidateEvents[].id/type（IR 声明） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 当前为硬编码；目标须具名缺省并做冲突检查 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT |
| `INC-S-07` | incline.block_slide | targets[] + capability.targetSpecs | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT+TARGET |
| `INC-F-01` | incline.block_slide_with_friction_reversal | givens[].value/unit（SI 权威） | degree -> rad（theta×π/180；sinθ 分支走 asin） | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT+TARGET |
| `INC-F-02` | incline.block_slide_with_friction_reversal | givens[].value/unit（SI 权威） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 非法值/非法单位显式失败（ProblemBuildError） | CURRENT+TARGET |
| `INC-F-03` | incline.block_slide_with_friction_reversal | givens[].value/unit（SI 权威） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 非法值/非法单位显式失败（ProblemBuildError） | CURRENT+TARGET |
| `INC-F-04` | incline.block_slide_with_friction_reversal | givens[].value/unit（SI 权威） | 无单位转换；按类型/枚举传递 | 无坐标变换 | 无显式缺省；缺失或非法时由 build 抛错 | 非法值/非法单位显式失败（ProblemBuildError） | CURRENT+TARGET |
| `INC-F-05` | incline.block_slide_with_friction_reversal | givens[].value/unit（SI 权威） | 无单位转换；按类型/枚举传递 | 无坐标变换 | 无显式缺省；缺失或非法时由 build 抛错 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT+TARGET |
| `INC-F-06` | incline.block_slide_with_friction_reversal | forces[].id/type（IR 声明）；数值来自 givens | 无单位转换；按类型/枚举传递 | 无坐标变换 | 当前为硬编码；目标须具名缺省并做冲突检查 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT |
| `INC-F-07` | incline.block_slide_with_friction_reversal | candidateEvents[].id/type（IR 声明） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 当前为硬编码；目标须具名缺省并做冲突检查 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT |
| `INC-F-08` | incline.block_slide_with_friction_reversal | targets[] + capability.targetSpecs | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT+TARGET |
| `INC-A-01` | incline.block_slide_with_applied_force | givens[].value/unit（SI 权威） | degree -> rad（theta×π/180；sinθ 分支走 asin） | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT+TARGET |
| `INC-A-02` | incline.block_slide_with_applied_force | givens[].value/unit（SI 权威） | 无单位转换；按类型/枚举传递 | 无坐标变换 | 无显式缺省；缺失或非法时由 build 抛错 | 非法值/非法单位显式失败（ProblemBuildError） | CURRENT+TARGET |
| `INC-A-03` | incline.block_slide_with_applied_force | givens[].value/unit（SI 权威） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT+TARGET |
| `INC-A-04` | incline.block_slide_with_applied_force | givens[].value/unit（SI 权威） | 无单位转换；按类型/枚举传递 | 无坐标变换 | 无显式缺省；缺失或非法时由 build 抛错 | 非法值/非法单位显式失败（ProblemBuildError） | CURRENT+TARGET |
| `INC-A-05` | incline.block_slide_with_applied_force | forces[].id/type（IR 声明）；数值来自 givens | 无单位转换；按类型/枚举传递 | 无坐标变换 | 当前为硬编码；目标须具名缺省并做冲突检查 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT |
| `INC-A-06` | incline.block_slide_with_applied_force | candidateEvents[].id/type（IR 声明） | 无单位转换；按类型/枚举传递 | 无坐标变换 | 当前为硬编码；目标须具名缺省并做冲突检查 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT |
| `INC-A-07` | incline.block_slide_with_applied_force | targets[] + capability.targetSpecs | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 无显式缺省；缺失或非法时由 build 抛错 | 引用完整性由目标 Contract Test 覆盖；当前证据见前文 | CURRENT+TARGET |
| `T-01` | ALL_REGISTERED | targets[] + capability.targetSpecs | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 目标规则；实施时需具名缺省与失败条件 | 实施后由 Contract Test 校验；本轮未实现 | TARGET |
| `T-02` | ALL_REGISTERED | targets[] + capability.targetSpecs | 无单位转换；按类型/枚举传递 | 无坐标变换 | 目标规则；实施时需具名缺省与失败条件 | 实施后由 Contract Test 校验；本轮未实现 | TARGET |
| `T-03` | spring.vertical_static_equilibrium | geometry[].id/kind/params（IR 结构声明） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 目标规则；实施时需具名缺省与失败条件 | 实施后由 Contract Test 校验；本轮未实现 | TARGET |
| `T-04` | connection.fixed_pulley_horizontal_hanging | geometry[].id/kind/params（IR 结构声明） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 目标规则；实施时需具名缺省与失败条件 | 实施后由 Contract Test 校验；本轮未实现 | TARGET |
| `T-05` | ALL_REGISTERED | bodies[].id/mass/initial（IR 声明） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 目标规则；实施时需具名缺省与失败条件 | 实施后由 Contract Test 校验；本轮未实现 | TARGET |
| `T-06` | incline.block_slide / incline.block_slide_with_friction_reversal / incline.block_slide_with_applied_force | geometry[].id/kind/params（IR 结构声明） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 目标规则；实施时需具名缺省与失败条件 | 实施后由 Contract Test 校验；本轮未实现 | TARGET |
| `T-07` | ALL_REGISTERED | givens[].value/unit（SI 权威） | 无单位转换；按类型/枚举传递 | 世界 xy 坐标/向量直接传递或由几何公式派生 | 见 Transformation 中具名缺省/兜底 | 实施后由 Contract Test 校验；本轮未实现 | TARGET |
| `T-08` | ALL_REGISTERED | IR 声明 | 无单位转换；按类型/枚举传递 | 无坐标变换 | 目标规则；实施时需具名缺省与失败条件 | 非法值/非法单位显式失败（ProblemBuildError） | TARGET |
