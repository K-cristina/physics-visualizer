# B2-03 — Change Report（INC-01 最小纵向切片改造）

## 0. 基线与范围

- 任务卡：`B2-03：Incline Block Slide 最小纵向切片改造.md`
- 起点 HEAD：`41b18271f4b3e3cea161a655671c6fd9768b015c`（branch `batch2`），与任务卡 Expected starting HEAD 一致
- 代码基线：`f65a4134…`；B2-02 设计：`033634fd…`；B2-02 独立复核：`41b18271…`（含 ktn 人工批准）
- 相对审计基线 `b41dff8d…` 在 `src/**`、`tests/golden/**`、`tests/benchmark/**` 的差异为空（改造前）
- 性质：实施改造 + Contract Test；仅 INC-01（`incline.block_slide`），未扩展到其他 Recipe

## 1. 实际修改文件

| 文件 | 变更 | 授权依据 |
|---|---|---|
| `src/problem/scenarios/incline.ts` | 改写 `buildSmooth`，新增 INC-01 专用 helper；INC-02/03 的 `assemble/build/outputs` 未改 | §7 允许 |
| `src/problem/buildError.ts` | `ProblemBuildError.reason` 增加 `unsupported_target` / `unsupported_force` / `unsupported_event` 三个分类 | §4.7 + §7「只允许增加必要的错误分类」 |
| `tests/inclineBlockSlideContract.test.ts` | 新增，T1~T8 | §5 + §7 允许新增 |
| `reports/audit/batch2/implementation/*` | 本报告 + 映射证据 + 测试报告 + 8 份日志 | §7 + §9 允许新增 |

未改：`src/problem/types.ts`、`src/problem/bridge.ts`、`src/problem/scenarios/registry.ts`、`projectile.ts`、`spring.ts`、`connection.ts`、`inclineEvents.ts`、`src/model/**`、`tests/golden/**`、`tests/benchmark/**`、`package.json`、`package-lock.json`（`scope-check.log` 精确检查输出为空）。

## 2. 每项 IR → Model 映射（真实消费）

| IR 字段 | 转换 | ModelSceneConfig 字段 | 证据 |
|---|---|---|---|
| `geometry[kind=incline].id` | `toModelId("geometry", id)`，唯一性校验（0/多个失败） | `geometry[0].id`、`stageGraph[].geometryId`、`events[].geometryId` 共用同一 ID | `buildSmoothGeometry` / `buildSmooth` |
| `geometry[kind=incline].kind` | `toModelGeometryKind()`，必须得到 `line` | `geometry[0].kind` | `buildSmoothGeometry` |
| `geometry.params.angle/angleUnit/length` | 与 `givens.theta/L` 一致性校验（容差 `1e-9`），派生视图不覆盖权威 | 校验门禁（不改数值） | `assertSiMatch` + `buildSmoothGeometry` |
| `givens.theta/L` | `theta×π/180` → `inclineGeometry()` | `geometry[0].from/to/tangent/normal/slopeAngle` | `slopeRadians` + `inclineGeometry` |
| `givens.g` | `>0` 与单位 `m/s²` 校验 | `environment.gravity` | `buildSmooth` |
| `bodies[type=block].id` | 唯一性校验，直接取值（非硬编码 `"block"`） | `bodies[0].id`、`initial.body.id` | `buildSmoothBody` |
| `bodies[].initial.position/velocity` | 唯一 block 的初值，缺失抛错；velocity 切向投影、法向分量拒绝 | `bodies[0].position/velocity`、`initial.body`、`initial.q.v` | `buildSmoothBody` |
| `bodies[].mass` | 提供则校验 kg 且 `>0`；缺失用 `DERIVED_BODY_MASS_KG=1` | `bodies[0].mass` | `buildSmoothBody` |
| `forces[type=gravity].id/type` | `toModelForceKind()` + `toModelId("force", id)`，唯一性校验 | `forces[0].id/kind`、`stageGraph[slide_down].forceIds` | `buildSmoothForce` |
| `candidateEvents[type=reach_position]` | 唯一性校验 + 显式映射 `reach_position → LINE_END` | `events[0].id=LINE_END_EVENT_ID`、`type=LINE_END_TYPE`、`geometryId`、`nextStageId=bottom` | `buildSmoothEvent` + `INCIDENT_EVENT_MAP` |
| `candidateEvents[type=release]` | 登记为不映射（静止释放语义由初值表达） | 无 | `NON_MAPPED_CANDIDATE_EVENTS` |
| `targets[]` | 严格 1:1 映射，保序；未知/重复失败 | `outputs[]` | `smoothOutputsOf` |

`stageGraph`（`slide_down`/`bottom`、`slide_down` 的 `motionId= motion.incline`、`terminal`）为 Recipe 派生的结构声明，不来自 `motionStages`（validation-only，B2-02 D-1）。

## 3. 派生数据与默认值

- `inclineGeometry()`：`from=(0,0)`、`to=from+length×tangent`、`tangent=(cosθ,-sinθ)`、`normal=(sinθ,cosθ)`、`slopeAngle=θ`（弧度）。由 `givens.theta/L` 派生，非 IR 原始事实（R-7）。
- `initial.q={s:0, v:dot(velocity, tangent)}`：`v` 由 IR 初速在斜面切向的投影派生；`s=0` 为模型广义坐标起点（B2-02 D-2）。
- `DERIVED_BODY_MASS_KG = 1`：body.mass 缺失时的具名派生默认；光滑题质量在运动方程中约去，非题目给定。
- `frame.origin ?? (0,0)`、`environment.groundY=-1e6`、`airResistance=false`：沿用原 INC-01 行为。
- `INCLINE_SLIDE_EPSILON = 1e-9`：统一浮点比较容差，测试直接引用该导出常量，无第二份定义。

## 4. 有意不映射的字段

- `constraints`（含 `surface_constraint`）：保持 `ModelSceneConfig.constraints = []`。理由：INC-01 物理由 `motion.incline` + 几何结构表达；按 B2-02 D-1 登记为 `EXPLICIT_NON_MAPPED_OR_FUTURE_INPUT_PER_D1`。若未来启用真实 `ConstraintDef`，须另立设计与测试任务。
- `initialConditions[]`：不作为独立初值权威，本任务未删除该字段。
- `motionStages`、`relations`、`validation`、`parseMeta`、`revisions`、`outputSpec`（除 `answerFormat`）、`frame.gravityDirection` 等：按 B2-02 契约保持 validation-only / 不映射，未消费。
- `candidateEvents[type=release]`：显式登记不映射（§2）。

## 5. 新增错误处理

| reason | 触发条件 |
|---|---|
| `invalid_geometry` | incline geometry 缺失/重复、kind 不可翻译或非 line、params.angle/angleUnit/length 与 givens 冲突（含容差）、body.mass 单位/数值非法、初速含法向分量 |
| `missing_parameter` | block body 的 `initial.position` 或 `initial.velocity` 缺失 |
| `unsupported_force` | gravity force 缺失/重复或 kind 不可翻译 |
| `unsupported_event` | reach_position 缺失/重复、出现不受支持的候选事件类型 |
| `unsupported_target` | target.id 未知或重复 |

所有错误均为显式抛出，无静默 fallback；`unsupported_target` 独立于 `invalid_geometry`，不掩盖输出映射错误（§4.7）。

## 6. 测试结果（原始日志见 `logs/`）

| 项目 | 改造前 | 改造后 | 日志 |
|---|---|---|---|
| `npm run typecheck` | PASS（0） | PASS（0） | `baseline-typecheck.log` / `final-typecheck.log` |
| `npm test` | 260/260 PASS | 268/268 PASS | `baseline-test.log` / `final-test.log` |
| `npm run build` | PASS（0） | PASS（0） | `baseline-build.log` / `final-build.log` |
| `git diff --check` | — | PASS（0） | `diff-check.log` |
| 范围检查 | — | PASS（禁改清单为空） | `scope-check.log` |

- 改造后新增 8 个测试（T1~T8），全部通过。
- INC-01 端到端：`acceleration≈5`、`slide_time≈0.894427191`、`bottom_speed≈4.472135955`；与 benchmark 数值差在 `1e-6` 内。
- INC-02/INC-03 端到端、`scenarioContract.test.ts` SC-6、Golden 测试均通过。
- 未修改 Golden/Benchmark 以掩盖数值变化（git diff 为空）。
- 过程说明：首次 `final-typecheck` 因新测试 T1 的 `geom.slopeAngle` 可选类型触发 TS18048（Exit 2）；已在同一测试文件内修复（`typeof` 断言 + 类型收窄），重跑通过。该中间失败如实记录于 `final-typecheck.log` 的 NOTE 行，未删除。

## 7. 与 B2-02 设计的差异

- 设计 `D-1/D-2/D-3/D-4/D-5` 中仅与 INC-01 相关的契约在本切片落地；`D-4`（`order` 语义）、`D-5`（其他场景 params）、`D-6`（PRODUCT.md 名称）不在本任务范围，未实施。
- `outputs()` 单一来源按 D-3/R-6 落地：INC-01 的 `buildSmooth` 与 `recipe.outputs` 共用 `smoothOutputsOf`。
- 事件映射按 D-4「候选事件 id/type 可绑定、词表不匹配显式拒绝」处理，但运行时事件 id/type 固定为 `LINE_END_EVENT_ID`/`LINE_END_TYPE` 以保持 `inclineEvents.ts` 适配器兼容（任务卡 §4.4.4）；未修改 `CandidateEventIR` 类型联合或事件系统。
- 错误分类在 `ProblemBuildError.reason` 增加三项，属于任务卡授权的最小扩展。

## 8. 遗留风险

- `geometry.params` 与 `givens` 双声明必须在所有输入源（rule/llm/补参）保持一致；若某解析器产生不一致 params，INC-01 将显式失败。此为该契约的预期严格行为，需后续在 llm 解析器上验证一致性（当前仅有 rule 样例覆盖）。
- `body.initial.velocity` 的法向分量被显式拒绝；若未来出现合法的非切向初速题目（如斜抛落在斜面），需另立任务定义映射规则。
- `LINE_END_EVENT_ID` 仍为固定字符串，事件 id 未从 IR `candidateEvent.id` 派生；这是与 `inclineEvents.ts` 适配器兼容的约束，若要完全 id 绑定需同时改造适配器（本任务禁止）。
- 未执行独立 Review 与人工批准；本报告的 PASS 仅代表实现方自查，不构成「已获批准」。
