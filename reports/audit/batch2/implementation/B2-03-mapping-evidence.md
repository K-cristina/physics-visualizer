# B2-03 — Mapping Evidence（INC-01 逐项映射证据）

起点 HEAD：`41b18271f4b3e3cea161a655671c6fd9768b015c`。证据以 `src/problem/scenarios/incline.ts` 改造后代码符号为准；行号参见 diff 与源码。

## 1. Geometry（§4.1）

| 要求 | 实现 | 验证 |
|---|---|---|
| 找到唯一 `geometry.kind=incline` | `findUnique(ir.geometry, g => g.kind==="incline", …)`，0/多个抛 `invalid_geometry` | T1（正常）、T5（缺失） |
| `toModelGeometryKind()` 转换 kind | `buildSmoothGeometry` 调用并要求结果 `line` | T1（`geom.kind==="line"`） |
| `toModelId("geometry", irGeometry.id)` | `const geometryId = toModelId("geometry", irGeometry.id)` | T2（改 id 后三处引用同步） |
| stageGraph/events 共用同一 ID | `geometryId` 单一局部变量传入 stageGraph 与 `buildSmoothEvent` | T2、T8 |
| 不使用 `"incline"` fallback | 旧代码 `?? "incline"` 已删除；缺失即抛错 | T5 |
| params 派生视图校验 | `angleUnit==="degree"`、`angle`/`length` 为有限数值并与 `givens.theta/L` 在 `INCLINE_SLIDE_EPSILON=1e-9` 内一致 | T4（angle/length/angleUnit 三类冲突） |
| L>0 | `if (!(length>0)) throw invalid_geometry` | T1 正常路径；边界属既有行为 |
| 目标几何 `inclineGeometry(id, θ·π/180, L)` | `buildSmooth` 直接调用；`from/to/tangent/normal/slopeAngle` 由其派生 | T1（slopeAngle、长度断言） |
| 起点与 IR 物体初值一致 | `initial.q.s=0` 对应 `geometry.from`；`body.position` 来自 `bodies[].initial.position` | T1（bodies/initial 断言）、T8 |

## 2. Bodies（§4.2）

| 要求 | 实现 | 验证 |
|---|---|---|
| 找到唯一 block body、用其 id | `findUnique(ir.bodies, b=>b.type==="block", …)`；`body.id=irBody.id` | T1 |
| 用 `initial.position/velocity` | `buildSmoothBody` 读取并 deep copy；`config.bodies[0]` 与 `config.initial.body` 来自同一结果 | T1 |
| 缺失不得静默 fallback | `if (!position || !velocity) throw missing_parameter` | T5（position/velocity 分别移除） |
| mass 单位 kg 且为正 | 校验 `unit==="kg" && value>0` | 代码路径（本任务未单列测试，属显式校验） |
| mass 缺失用具名 1 kg | `DERIVED_BODY_MASS_KG = 1` | T1（`mass===1`） |
| `initial.q` 切向投影 | `q={s:0, v:dot(velocity, tangent)}` | T1（v=0）、T8 |
| 法向分量拒绝 | `|dot(velocity, normal)| > EPS → invalid_geometry` | 代码路径（显式拒绝，无静默丢弃） |
| `initialConditions` 不删字段、不作独立权威 | 未读取该字段；类型未改 | 范围检查 |

## 3. Forces（§4.3）

| 要求 | 实现 | 验证 |
|---|---|---|
| 从 `ir.forces` 找唯一 gravity | `findUnique(ir.forces, f=>f.type==="gravity", …, "unsupported_force")` | T1、T5（移除） |
| `toModelForceKind()` 取 kind | `buildSmoothForce` 调用，要求非 undefined | T1（`kind==="gravity"`） |
| `toModelId("force", irForce.id)` | `force.id = toModelId("force", irForce.id)` | T3（id 变化） |
| stageGraph.forceIds 同 ID | `forceIds:[force.id]` 单一来源 | T3、T8 |
| 不支持类型显式失败 | kind 不可翻译 → `unsupported_force` | T5 |
| 不引入摩擦/外力 | INC-01 仅 gravity 一个 force；未引用 friction/applied | T1（`forces.length===1`）、INC-E2E-4 |

## 4. Candidate Events（§4.4）

| 要求 | 实现 | 验证 |
|---|---|---|
| 唯一 `reach_position` | `findUnique(…, "unsupported_event")` | T6（缺失/重复） |
| `reach_position → LINE_END` | `INCIDENT_EVENT_MAP = { reach_position: LINE_END_TYPE }` | T1、T6 |
| 缺失/重复显式失败 | `unsupported_event` | T6 |
| 代码声明映射关系 | `INCIDENT_EVENT_MAP` 常量 + 注释 | 源码 |
| 用现有 `LINE_END_EVENT_ID`/`LINE_END_TYPE` | `events[0].id=LINE_END_EVENT_ID`、`type=INCIDENT_EVENT_MAP.reach_position`（=LINE_END_TYPE） | T1、T8 |
| release 登记不映射 | `NON_MAPPED_CANDIDATE_EVENTS=["release"]` | T6（仅 release 失败） |
| 不改 `CandidateEventIR` 联合、不改事件系统 | 类型文件与 `inclineEvents.ts` 未改 | 范围检查 |
| 不静默硬编码事件替代 IR | 事件生成前必须通过 reach_position 唯一性校验 | T6 |
| stage/geometry/nextStage 完整 | `fromStages=["slide_down"]`、`geometryId`、`nextStageId="bottom"` 均指向有效实体 | T1、T8 |

## 5. Constraints（§4.5）

| 要求 | 实现 | 验证 |
|---|---|---|
| `constraints=[]` | buildSmooth 直接写空数组 | T1 |
| 明确说明 surface_constraint 不映射 | Change Report §4；源码注释标注 D-1 | 报告 |

## 6. Motion Stages（§4.6）

| 要求 | 实现 | 验证 |
|---|---|---|
| stageGraph 由 Recipe 派生 | `slide_down` + `bottom`，`motionId` 与 `terminal` 沿用既有语义 | T1、T8 |
| 保留 slide_down/bottom | 阶段 id 未改 | INC-E2E-1 |
| 不改 MotionStageIR 类型 | 类型文件未改 | 范围检查 |
| force/event/geometry 引用有效 | `force.id`、`lineEnd.id`、`geometryId` 均来自同一转换结果 | T8 |
| 初始 stage 存在、terminal 可达 | `initial.stageId="slide_down"`；`bottom` 为 terminal，经 LINE_END.nextStageId 可达 | T8 |

## 7. Outputs（§4.7）

| 要求 | 实现 | 验证 |
|---|---|---|
| INC-01 专用严格映射函数 | `smoothOutputsOf(ir)` | T7 |
| `recipe.outputs` 调用它 | `outputs: (ir) => smoothOutputsOf(ir)` | T7 |
| `buildSmooth` 同一函数 | `outputs: smoothOutputsOf(ir)` | T7 |
| 不重复两份 | `buildSmooth` 内旧 `outputsFor({...})` 调用已删除 | diff |
| 顺序与 targets 一致 | `ir.targets.map(...)`，保序 | T7（reorder） |
| 每 target 一 output | `map` 1:1，无 flatMap 丢弃 | T7 |
| 不支持 target 显式失败 | `unsupported_target` | T7（unknown） |
| 重复 target 显式失败 | `seen` Set 检测 | T7（dup） |
| 错误 reason 独立 | 用 `unsupported_target`，非 `invalid_geometry` | T7 |

## 8. 容差固定

- 实现导出 `INCLINE_SLIDE_EPSILON = 1e-9`；测试 `import` 后用于 slopeAngle、长度与一致性断言，无第二份硬编码容差。
