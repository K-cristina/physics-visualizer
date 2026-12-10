# B2-04-01-R2 — INC-02 契约文档最终收敛 · Change Report

- 任务 ID：`B2-04-01-R2-INC02-CONTRACT-FINAL-CONVERGENCE`
- 执行性质：纯审计文档修订；不修改生产代码、测试代码、全局设计决策
- 分支：`batch2`
- 变更前后提交 SHA：
  - 变更前（Expected / 实测 Starting HEAD）：`2d20a8eaf347308ffa18259967016907e41a90b4`
  - 变更后（工作区 HEAD，未 commit）：`2d20a8eaf347308ffa18259967016907e41a90b4`（未变）
- 范围检查日志：`reports/audit/batch2-04/logs/r2-scope-check.log`（命令 + 原始输出 + 退出码 + 时间戳）
- 状态：`COMPLETED — DOC-ONLY`；未 commit / merge / push，未启动 B2-04-02

---

## 1. 修改范围

| 文件 | 性质 | 修订项 |
|---|---|---|
| `reports/audit/batch2-04/INC-02-ir-to-model-mapping.md` | 修改（允许） | R2-01（§7/§8 判据口径）、R2-02（G3/G6/§8）、R2-03（§3 统一表 + E8）、R2-04（E8） |
| `reports/audit/batch2-04/INC-02-test-plan.md` | 修改（允许） | R2-01（T14 全rewrite）、R2-02（T5 重写）、R2-03（T2 非阻断说明） |
| `reports/audit/batch2-04/decision-log.md` | 修改（允许） | R2-02（DD-7、D-5 对齐、§3 第 4 项）、R2-03（DD-4）、R2-04（§3 OQ-G 关闭、引导句） |
| `reports/audit/batch2-04/open-questions.md` | 修改（允许） | R2-01（OQ-A 判据）、R2-02（OQ-E/OQ-H）、R2-03（OQ-D）、R2-04（OQ-G 关闭 + 汇总） |
| `reports/audit/batch2-04-r2-change-report.md` | 新增（允许） | 本报告 |

**未修改**：`src/**`、`tests/**`、`docs/project-context/**`、`AGENTS.md`、Golden / Benchmark、epsilon / 比较规则、既有审计日志、`INC-02-current-state.md`（仅阅读）。

`git diff --stat`：4 files changed, 101 insertions(+), 80 deletions(-)。

---

## 2. 逐项修订落实

### R2-01 — 修复 T14 连续性判据 ✅

- **删除**：相邻帧位移判定 `|pos(frame[i]) − pos(frame[i-1])| ≤ 1e-6` 与 `|pos(post) − pos(turn)| ≤ 1e-6·max(1,|pos|)`（含放宽形式）。理由：正常运动相邻帧本就位移非零，该判据物理上不成立。
- **改为 6 条几何坐标关系断言**（全部逐分量、eps=1e-6，可直接转自动化断言）：
  1. `P_turn_expected = upGeometry.from − max_distance×tangent`
  2. `frame[i].body.position == P_turn_expected`（TURN 帧；依据 `inclineEvents.ts:94-103` action 不写 position）
  3. `config.geometry[returnId].from == P_turn_expected`
  4. `frame[i+1].body.position == returnGeometry.from + tangent×frame[i+1].q.s`（依据 `motions.ts:233`）
  5. 返回阶段每一帧 `k` 持续满足第 4 条关系
  6. `returnGeometry.to == upGeometry.from`、末帧 `q.s ≈ max_distance`、触发 LINE_END 进入 `bottom`（依据 `inclineEvents.ts:34-37,56-65`）
- **代码可取性验证（停止条件检查）**：读取 `motions.ts:71-79,119-120,224-270` 与 `inclineEvents.ts:34-37,56-65,94-103`，确认上述坐标关系均由现有 Model 数学公式推导，无需改内核/事件层，未触发 §8 停止条件。
- **同步**：mapping §7 判据口径、§8 错误表；OQ-A 建议决策；test-plan 优先级表。原 5 m 跳变实测数据保留为「根因证据」，明确不再作为判据。

### R2-02 — 冻结三角函数数值权威 ✅

- **删除**：R1 的"与 theta 做 1e-6 比对"层（该层会把标准样例 sin37°≈0.6018 vs 给定 0.6 误判冲突）。
- **冻结五项口径**（G3/G6/OQ-E/OQ-H/DD-7/T5 全部一致）：
  1. `sin_theta` 与 `cos_theta` 同时显式给出 → 两者是几何数值权威，`theta` 退化为名义角度信息。
  2. 必须校验 `abs(sin_theta² + cos_theta² − 1) ≤ 1e-6`。
  3. 必须校验角度范围与方向（第一象限 `sinθ>0, cosθ>0`，θ∈(0,π/2)），不得只查平方和忽略象限。
  4. 两三角值均存在时，不使用 `sin(theta°)/cos(theta°)` 与近似三角值做 1e-6 比对。
  5. 缺值时从 theta 派生，且不与显式值静默混合。
- **G3 方法改进**：tangent/normal 分量直接取给定 sin/cos（不再 `asin` 反算 cos 污染 `cos=0.8`）；`slopeAngle=atan2(sin,cos)`，与内核 `motions.ts:120` 派生口径一致。
- **T5 覆盖五种输入**：标准样例通过 / 单位圆不满足失败 / 单位圆满足但名义 theta 不同必须通过 / 非法象限或超角度范围失败 / 仅 theta 时派生。
- **停止条件检查**：内核 `slopeAngle` 由 tangent 派生（`motions.ts:120`），象限校验是构建期门禁，不改类型/契约/epsilon，未触发 §8 停止条件。

### R2-03 — 统一 Event ID 契约 ✅

- **统一唯一表**（mapping §3、open-questions OQ-D、decision-log DD-4 三处一致）：

  | IR CandidateEvent | Runtime Type | Runtime Registry ID |
  |---|---|---|
  | `release` | 不映射 | 不生成 |
  | `turning_point` | `TURN_AT_REST` | `event.turnAtRest` |
  | `reach_position` | `LINE_END` | `event.lineEnd` |

- **明确三层**：IR ID = 语义来源（仅存 IR）；Runtime Type = 事件模型类型；Runtime Registry ID = `ModelSceneConfig.events[].id` 实际值。
- **禁止项已写入**：`toModelId()` 派生 ID 不冒充 Registry ID；`sourceEventId` 仅审计追溯、不得声称已存在于 ModelSceneConfig；不改 `inclineEvents.ts` / `src/model/events.ts` / `src/model/types.ts`。
- **删除旧表述**：DD-4 的"含 `inclineEvents.ts` id 绑定"已删；test-plan T2 的"需 id 绑定改造"改为"非阻断说明"。
- **收敛冗余**：mapping §3 原三张 ID 表合并为单一统一表 + 补充定义；修正注册常量行号（`:109-112`，注册调用 `:106-107`）。

### R2-04 — 关闭 OQ-G ✅

- **状态**：`OQ-G` 由 `TO BE DECIDED` → `DESIGN RESOLVED — retain existing extension`。
- **登记四项**：①当前实现（`incline.ts:557` 的 `as ModelEventDef` 断言式扩展）；②为何不扩展 Model 公共类型（mark 是场景级 boolean 派生标记，提升为公共字段会扩大内核契约、超 recipe 映射范围）；③读取者（`LINE_END` / `event.lineEnd` 的 `markOf()`，`inclineEvents.ts:23-25`）；④returns 经 scalar 转 boolean（`LINE_END.action` 写 `scalars.returns=1`，O2 的 `cast:"boolean"` 经 `castAnswerValue`）。
- **同步**：mapping E8、decision-log §3（OQ-G 不再列为待批/阻断，引导句改为"5 项均已收敛"）、open-questions 汇总。
- **未改** Model 类型。

---

## 3. 统一性检查结果（任务卡 §5）

| 检查项 | 结果 |
|---|---|
| 所有 T14 判据一致 | ✅ 6 条几何断言，无相邻帧位移判定；mapping §7/§8、OQ-A、优先级表口径一致 |
| 所有 G6/OQ-E/OQ-H/DD-7 精度定义一致 | ✅ 五项口径一致，eps=1e-6 不放宽 |
| 所有 Event Registry ID 一致 | ✅ `event.turnAtRest` / `event.lineEnd`，三表收敛为一 |
| DD-4 是否仍存在事件适配器修改要求 | ✅ 已删除 |
| OQ-G 是否仍被列为实施阻断 | ✅ 已关闭为 DESIGN RESOLVED |
| 是否将未实施方案表述为已实现 | ✅ 无；全部标注 `[TARGET]`/待 B2-04-02 实施，运行值待 T14 实测 |

全文 grep 复核见本报告 §2 各项；旧表述（相邻帧位移判据、`max(1,|pos|)`、三层 theta 比对、DD-4 id 绑定、OQ-G 待批）均已清理，仅保留必要的否定性说明（如"不得出现相邻帧位移判据"）。

---

## 4. 验收标准核对（任务卡 §6）

| 验收项 | 状态 |
|---|---|
| 只修改允许范围内文件 | ✅ 4 份允许文档 + 1 份新增报告 + 1 份范围检查日志（均在审计目录） |
| `git diff --check` 通过 | ✅ Exit 0（`r2-scope-check.log`） |
| 不存在未解决的互相矛盾规则 | ✅ 见 §3 |
| T5 / T14 可直接转自动化断言 | ✅ 给出逐条输入变异 + 预期 + eps + 依据行号 |
| 设计目标与当前实现事实明确区分 | ✅ `[TARGET]`/[CURRENT]/`[证实]`/`[假设]` 标记保留 |
| 不修改生产代码/测试/Golden/Benchmark | ✅ 禁改清单 diff 为空 |
| 不自动 commit / merge / push | ✅ 未执行 |

---

## 5. 未解决问题列表

本任务范围内**无遗留设计歧义**。以下为范围外、需后续流程处理的既知事项（均为既有登记，非本轮新增 UNKNOWN）：

1. **B2-04-02 实施授权**：全部 `[TARGET]` 规则（G3/G6 三角门禁、F1~F3 ID 驱动、Assembly 初速生成、recipe-only 连续性、outputs 单一来源、严格校验）须由 B2-04-02 任务卡取得人工批准后实施；本轮不实施。
2. **T14 运行数值**：recipe-only 连续性的**机制**已由静态代码证实，但运行值仍须 B2-04-02 实施后由 T14 实测；实施前保持 `CAPTURED_WITH_BLOCKER`，不提前宣称已修复。
3. **独立复核与人工批准**：Independent Reviewer 待指定，Review Result / Human Approval 均为 PENDING；本轮完成不等于已获批准。
4. **PHYS-001 Canonical SHA 漂移**：沿用既有登记（`ceeea14e…` vs `4df2d202…`），不属于本任务范围、不得表述为已一致。
5. **工作区未跟踪项**：`.ignore/`、`.workbuddy/`、任务卡、`reports/audit/batch2-04-review-01/` 等为历史审计材料，用户已确认不触碰。

---

## 6. 停止条件检查（任务卡 §8）

| 停止条件 | 是否触发 |
|---|---|
| T14 坐标关系无法由现有 Model 公式推导 | ❌ 未触发（已由 `motions.ts:233`、`inclineEvents.ts:94-103` 推导验证） |
| 三角函数规则需改变已有全局数据契约 | ❌ 未触发（构建期门禁，不改类型/契约/epsilon） |
| Event Registry 机制必须修改 | ❌ 未触发（registry id 冻结，仅 mapping 绑定） |
| 需要修改 ProblemIR 类型 | ❌ 未触发（初速生成在 Assembly 阶段，不改类型） |

全部停止条件均未触发，任务完整执行。
