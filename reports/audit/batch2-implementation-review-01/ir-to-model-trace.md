# B2-03 独立复核 — IR → ModelSceneConfig 数据流追踪

- 审查对象：`incline.block_slide`（INC-01）
- Final SHA：`ca33bc977a447a8c1762fcab161c8f1b888706f2`
- 方法：独立读 `src/**` 生产代码追踪真实转换，未照抄执行 Agent 的 Change Report；行号均为审查时点实际代码。
- 契约依据：`reports/audit/batch2/design/B2-02-*.md`、`reports/audit/batch2-design-review-01/review-report.md`

## 0. 真实转换入口

`buildSceneConfig(ir)`（`src/problem/builder.ts:19`）→ registry 查表 → `smoothInclineRecipe.build = buildSmooth`（`src/problem/scenarios/incline.ts:427`）。
`buildSmooth` 读 givens（`theta/L/g`）后依次调用 5 个 INC-01 专用 helper：

| helper | 行号 | 职责 |
|---|---|---|
| `buildSmoothGeometry` | incline.ts:252 | 从 IR 声明构造 line 几何 + params 一致性校验 |
| `buildSmoothBody` | incline.ts:291 | 从唯一 block 构造 body + 初速投影 q.v |
| `buildSmoothForce` | incline.ts:339 | 从唯一 gravity force 构造 ModelForceDef |
| `buildSmoothEvent` | incline.ts:352 | 校验 reach_position 候选 → LINE_END 事件 |
| `smoothOutputsOf` | incline.ts:373 | targets → outputs 严格 1:1 映射 |

## 1. Geometry（任务卡 §5.1）

| 检查项 | 结论 | 证据 |
|---|---|---|
| 唯一 incline geometry 被正确读取 | ✅ | `findUnique(ir.geometry, g.kind==="incline")`（:253），0/多个抛 `invalid_geometry` |
| geometry.id 来自 IR | ✅ | `toModelId("geometry", irGeometry.id)`（:266）→ `geometry.incline`；stageGraph/event 共用同一 `geometryId` |
| geometry.kind 经 `toModelGeometryKind()` | ✅ | :254 调用 bridge 转换，`incline→line`（bridge.ts:88）；非 line 显式失败（:261） |
| params.angle/angleUnit/length 有限性、单位、数值检查 | ✅ | angleUnit 必须 degree（:275）、angle/length 必须 number（:280/:286）、`assertSiMatch` 与 givens 比对容差 1e-9（:290-291） |
| angle 与 givens.theta 一致 | ✅ | `assertSiMatch(angleParam, angle×180/π)`（:290）；扰动 angle=31 → 抛 invalid_geometry（mutation E-01） |
| length 与 givens.L 一致 | ✅ | `assertSiMatch(lengthParam, length)`（:291）；扰动 length=3 → 抛错（E-02） |
| theta 弧度转换正确 | ✅ | `slopeRadians = theta×π/180`（:101）；扰动 theta=45 → slope=0.785398（M-03 PASS） |
| 几何起点与 body.initial.position 一致 | ⚠️ 见下 | `inclineGeometry()` 固定 `from={0,0}`（inclineEvents.ts:128）；body.position 来自 IR。见 D-03 |
| 几何终点由起点+单位切向量+长度计算 | ✅ | `to=from+length×tangent`（inclineEvents.ts:129）；M-04 扰动 L=3 → to=(2.5981,-1.5) |
| 所有 stage/event 几何引用同一 ID | ✅ | `geometryId` 局部变量贯穿 stageGraph 与 lineEnd（:439/:444） |
| 禁止固定 geometry.id / 默认几何 | ✅ | 无 fallback，缺失/重复显式失败（E-04） |

## 2. Bodies and Initial State（§5.2）

| 检查项 | 结论 | 证据 |
|---|---|---|
| 唯一找到 block | ✅ | `findUnique(ir.bodies, b.type==="block")`（:292） |
| 消费 IR body.id | ✅ | `body.id=irBody.id`（:320）；非硬编码 "block" |
| 消费 initial.position | ✅ | `position=initial?.position`（:295），写入 `body.position` |
| 消费 initial.velocity | ✅ | `velocity=initial?.velocity`（:296），写入 `body.velocity`，切向投影入 q.v |
| 缺初值明确失败 | ✅ | `!position\|\|!velocity` → `missing_parameter`（:298-302）；E-08/E-09 PASS |
| mass 存在校验单位/正数 | ✅ | unit 必须 kg、value>0（:308-316） |
| mass 缺失用明确 1 kg 派生默认 | ✅ | `DERIVED_BODY_MASS_KG=1`（:214），具名常量 |
| Config.bodies 与 initial.body 同源 | ✅ | `initial.body={...body}`（:447），测试 T1 `deepEqual` 通过 |
| initial.q.v = 初速在 tangent 投影 | ✅ | `tangential=v·tangent`（:318）；M-06 扰动 v=2 沿切向 → q.v=2.000000 |
| 法向初速度分量处理 | ✅ | `abs(normalComponent)>eps` → 抛错（:322-327）；E-10 PASS |
| body.velocity 与 q.v 不表达不同状态 | ✅ | 同源于 `initial.velocity`，q.v 为其切向投影（静止释放时为 0）；normal fixture 一致 |

## 3. Forces（§5.3）

| 检查项 | 结论 | 证据 |
|---|---|---|
| 唯一 gravity IR 声明 | ✅ | `findUnique(ir.forces, f.type==="gravity", "unsupported_force")`（:340） |
| force.id 来自 IR | ✅ | `toModelId("force", irForce.id)`（:347），M-02 扰动验证同步 |
| force.kind 经 Bridge 转换 | ✅ | `toModelForceKind(irForce.type)`（:341），不可翻译抛 unsupported_force |
| stageGraph.forceIds 引用相同 ID | ✅ | `forceIds:[force.id]`（:441），T1/T8 验证 |
| 无硬编码替代 IR | ✅ | 不再写死 `force.gravity` |
| 未误引入 friction/applied | ✅ | buildSmooth 只产出 gravity 一个 force（:446） |

## 4. Candidate Events（§5.4）

| 检查项 | 结论 | 证据 |
|---|---|---|
| 唯一 reach_position 候选 | ✅ | `findUnique(..., "unsupported_event")`（:359） |
| 明确记录 reach_position→LINE_END | ✅ | `INCIDENT_EVENT_MAP={reach_position:LINE_END_TYPE}`（:220） |
| 使用适配器要求的 event.lineEnd/LINE_END | ✅ | `id=LINE_END_EVENT_ID`、`type=LINE_END_TYPE`（:363-364），兼容 inclineEvents.ts |
| 事件 ID/type/geometryId/stageId/nextStageId 一致 | ✅ | fromStages=["slide_down"]、geometryId、nextStageId="bottom"（:365-368） |
| stageGraph.eventIds 找到事件 | ✅ | `eventIds:[lineEnd.id]`（:441），T8 验证 |
| release 作为初始语义而非额外事件 | ✅ | `NON_MAPPED_CANDIDATE_EVENTS=["release"]`（:221），config.events 仅 1 个 LINE_END（EXTRA-release PASS） |
| 未知事件不静默忽略 | ✅ | 遍历候选，非映射且非登记类型抛 unsupported_event（:354-358）；E-13 PASS |
| 固定运行时 ID 与 IR 候选可追溯 | ✅ | 不要求字符串相同（IR `event.reachBottom` vs 运行时 `event.lineEnd`），通过 `INCIDENT_EVENT_MAP` 显式转换建立可追溯关系，符合任务卡 §5.4 注意项 |

## 5. Constraints & Motion Stages（§5.5）

| 检查项 | 结论 | 证据 |
|---|---|---|
| INC-01 constraints 仍为空 | ✅ | `constraints:[]`（:448），有注释说明 D-1；T1 `deepEqual([])` |
| surface_constraint 明确不映射 | ✅ | Change Report §4 登记；Config 未生成 constraint |
| motionStages 仍 validation-only | ✅ | 未被任何 helper 读取；stageGraph 由 Recipe 派生（:439-442） |
| stageGraph 由 Recipe 派生 | ✅ | slide_down/bottom 结构声明，motionId=运动模型 |
| 未增加未批准物理约束 | ✅ | constraints 保持空 |

## 6. Outputs（§5.6）

| 检查项 | 结论 | 证据 |
|---|---|---|
| recipe.outputs 与 build.outputs 同一份定义 | ✅ | 两者均调用 `smoothOutputsOf`（:449/:456），T7/EXTRA-outputs 深度相等 |
| targets 与 outputs 一一对应 | ✅ | `ir.targets.map`（:377），3 target → 3 output |
| outputs 顺序与 targets 一致 | ✅ | M-07 倒序 targets → outputs 同步倒序 |
| 未知 target 显式失败 | ✅ | `sources[target.id]` 不存在抛 unsupported_target（:383）；E-11 PASS |
| 重复 target ID 显式失败 | ✅ | `seen` Set 检测（:378-381）；E-12 PASS |
| 不再重复定义 | ✅ | 旧 build 内的第二份 outputsFor 映射已删除（diff 确认） |
| 不静默 flatMap 丢弃 | ✅ | INC-01 用严格 map + 显式失败；旧 `outputsFor` 的 flatMap 仍在 INC-02/03 使用（本任务不允许改，非 INC-01 范围） |

## 7. 独立追踪结论

INC-01 的 geometry/body/force/event/target 五类 IR 声明均真正驱动 ModelSceneConfig，ID 通过 `toModelId`/显式映射绑定，数值权威来自 givens，params 作为派生视图做一致性校验，冲突显式失败，无静默 fallback。唯一需登记的是 D-03（几何起点 vs position 扰动）——见 discrepancy-list.md。
