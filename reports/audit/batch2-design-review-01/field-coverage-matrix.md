# B2-02 Independent Review — 字段覆盖矩阵

- 审查对象：B2-02 设计稿 @ `033634f`
- 证据：`logs/consistency-check.log`、`logs/source-spot-check.log`；B2-01 字段消费地图（已提交版）
- 判定口径：✅ 覆盖且语义准确 / ⚠️ 覆盖但有保留意见 / ❌ 缺失或错误

## 1. ProblemIR 顶层字段（23/23）

| # | 字段 | 设计稿覆盖 | TS 存在 | 独立核对结论 |
|---|---|---|---|---|
| 1 | `schemaVersion` | ✅ §1 | ✅ 251 | 语义/生产/校验/目标门禁准确 |
| 2 | `sceneId` | ✅ §1 | ✅ 252 | `config.id` 无读者判 VALIDATED_ONLY/KEEP_WITH_RULE 准确 |
| 3 | `questionId` | ✅ §1 | ✅ 253 | sceneId 上游，准确 |
| 4 | `source` | ✅ §1 | ✅ 255-259 | images 显式不映射，准确 |
| 5 | `scenario` | ✅ §1 | ✅ 260-264 | recipe 分派 + D-6 id 精确匹配，准确 |
| 6 | `frame` | ✅ §1/§2 | ✅ 265-273 | origin 生效、gravityDirection 仅声明，准确 |
| 7 | `givens` | ✅ §1/§2 | ✅ 275 | 数值权威 KEEP_AS_AUTHORITY，准确 |
| 8 | `assumptions` | ✅ §1/§2 | ✅ 276 | 仅影响门禁、不进 Config，准确 |
| 9 | `bodies` | ✅ §1/§2 | ✅ 277 | initial/mass 权威，准确 |
| 10 | `geometry` | ✅ §1/§2 | ✅ 278 | id/kind 权威、params 按 D-5，准确 |
| 11 | `relations` | ✅ §1/§2 | ✅ 279 | VALIDATION_ONLY 准确 |
| 12 | `constraints` | ✅ §1/§2 | ✅ 280 | id/type/geometryId/side 权威，准确 |
| 13 | `forces` | ✅ §1/§2 | ✅ 281 | magnitude 无生产者、不权威，准确 |
| 14 | `initialConditions` | ✅ §1/§2 | ✅ 282 | COMPATIBILITY_DERIVED 目标标签，准确区分 B2-01 状态 |
| 15 | `motionStages` | ✅ §1/§2 | ✅ 283 | VALIDATION_ONLY 准确 |
| 16 | `candidateEvents` | ✅ §1/§2 | ✅ 284 | verification≠已发生，准确 |
| 17 | `unknowns` | ✅ §1/§2 | ✅ 286 | 补参/门禁唯一驱动，准确 |
| 18 | `targets` | ✅ §1/§2 | ✅ 287 | 1:1 output、未知 id 显式失败，准确 |
| 19 | `outputSpec` | ✅ §1/§2 | ✅ 288-304 | answerFormat 权威、其余展示元数据，准确 |
| 20 | `validation` | ✅ §1/§2 | ✅ 305 | VALIDATION_ONLY、`status` 才是门禁，准确 |
| 21 | `parseMeta` | ✅ §1/§2 | ✅ 306-311 | VALIDATION_ONLY，准确 |
| 22 | `revisions` | ✅ §1/§2 | ✅ 312 | 仅溯源、proof length，准确 |
| 23 | `status` | ✅ §1 | ✅ 313 | 唯一 build/solve 门禁，准确 |

**顶层覆盖：23/23 ✅**，无缺失、无 TS 字段不存在。

## 2. 关键嵌套字段

设计稿 §2 列出 39 行关键嵌套字段，覆盖任务卡点名的所有关键项。独立核对要点：

| 嵌套字段 | 设计稿决策 | 代码事实核对 | 结论 |
|---|---|---|---|
| `givens[].id/value/unit` | 数值权威 | `givenValue()` 全 recipe 读取 | ✅ |
| `givens[].rawValue/rawUnit` | rawValue 决定有效数字，rawUnit 仅溯源 | `answerFormat.ts:81-84` 回退逻辑 | ✅ |
| `givens[].sourceRegion` | DECLARED_ONLY、无生产者 | B2-01 登记 | ✅ |
| `bodies[].mass` | 权威顺序 givens.m → body.mass → 默认 1 | `projectile.ts:394-395` | ✅ |
| `bodies[].initial.position/velocity` | 运行时初值权威 | `projectile.ts:235`、各 build | ✅ |
| `geometry[].params.y` | 唯一被读 params 键 | `projectile.ts:228` 唯一读取点 | ✅ |
| `geometry[].params.anchor/axis/restLength/center/radius` | 目标 INPUT、当前硬编码 | spring:216-222 / connection:229-236 | ✅ |
| `constraints[].contactSide` | 缺省 `unilateral-outer` | `bridge.ts:165` | ✅ |
| `forces[].magnitude` | DECLARED_ONLY、不权威 | 测试 fixture 外无生产者 | ✅ |
| `initialConditions[].velocity` | 兼容投影、与权威一致校验 | `corrections.ts:126-130` 写、build 不读 | ✅ |
| `candidateEvents[].id/type` | 词表匹配时权威、禁止静默覆盖 | incline 硬编码现状 | ✅ |
| `candidateEvents[].trigger` | DECLARED_ONLY | B2-01 无生产者 | ✅ |
| `targets[].precision` | DECLARED_ONLY、显式不映射 | 无生产者 | ✅ |
| `outputSpec.answerFormat.*` | 显示格式权威、不进 Config | `answerFormat.ts:88-121` | ✅ |

**关键嵌套字段：覆盖完整，语义与代码一致。** 完整 112 条嵌套字段状态沿用 B2-01 JSON（已批准、未改写），设计稿明确「不改写 135 条判定」——符合任务卡「字段语义清晰」要求。

## 3. ModelSceneConfig 顶层字段（12/12）

| 字段 | 设计稿覆盖 | TS 存在 | 独立核对结论 |
|---|---|---|---|
| `id` | ✅ §1 | ✅ | 构造无读者，明确定性 |
| `units` | ✅ §1 | ✅ | 仅声明，准确 |
| `frame` | ✅ §1/§2 | ✅ | origin 生效、其余声明字段无读者，准确 |
| `environment` | ✅ §1/§2 | ✅ | gravity/groundY 消费、airResistance 无读者，准确 |
| `bodies` | ✅ §1/§2 | ✅ | simulator 建初态，准确 |
| `geometry` | ✅ §1/§2 | ✅ | 7 种 kind 列举，准确 |
| `forces` | ✅ §1/§2 | ✅ | 按 id/kind 查表，准确 |
| `constraints` | ✅ §1/§2 | ✅ | 引用完整性，准确 |
| `initial` | ✅ §1/§2 | ✅ | stageId/body/q/activeConstraints，准确 |
| `stageGraph` | ✅ §1/§2 | ✅ | 引用完整性+terminal，准确 |
| `events` | ✅ §1/§2 | ✅ | 优先级/inclineEvents 读 mark，准确 |
| `outputs?` | ✅ §1/§2 | ✅ | 内核不读、答案唯一入口（D-3/D-4），准确 |

**Config 覆盖：12/12 ✅**。设计稿 §3「构造但无消费者字段」清单与我的独立基线（§2）逐项吻合，且明确「不是删除建议」——符合要求。

## 4. 覆盖结论

- ProblemIR 顶层 23/23、关键嵌套全覆盖、ModelSceneConfig 12/12，**无缺失字段**。
- 字段名与 TypeScript 类型 100% 一致（`consistency-check.log`：IR 23/23、Config 12/12 在 TS 中存在）。
- 原始事实（givens）与派生数据（extension/slopeAngle/max_distance/groundY=-h）被明确区分。
- 只用于校验的字段（relations/motionStages/validation/parseMeta 等）有 `VALIDATION_ONLY` 显式理由，非遗漏。
- **当前实现 vs 目标契约**：全文用 `[CURRENT]`/`[TARGET]`/`[CURRENT+TARGET]` 与 `COMPATIBILITY_DERIVED` 标签严格区分，未把实现误写成目标。
