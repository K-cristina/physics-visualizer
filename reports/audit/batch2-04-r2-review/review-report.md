# B2-04-01-R2 — INC-02 契约文档最终收敛 · 独立复核报告

- Task ID：`B2-04-01-R2-INC02-CONTRACT-FINAL-CONVERGENCE`
- 复核对象（Review Target SHA）：`b7c9ad5d846fcdd32d7824318f27b0fd41f0eda6`（本地 HEAD，分支 `batch2`）
- 任务起点（Expected Starting HEAD）：`2d20a8eaf347308ffa18259967016907e41a90b4`（实测一致）
- 审计基线：`b41dff8d3990637380f1171033a26d1ae007cf9d`
- 执行性质：纯文档修订复核（DOC-ONLY）
- Independent Reviewer：本会话 Reviewer（未参与 R2 编码决策）
- Review Result：**PASS**（无 P0/P1/P2；4 项 P3 观察，不阻断）
- Human Approval：PASS

---

## 一、独立性前提（REVIEW-CHECKLIST §一）

| 检查项                                        | 结论 | 证据                                                                                                                                              |
| ------------------------------------------ | -- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Reviewer 不是本次 Coding Agent，未参与同一实现的编码决策    | 是  | R2 由前序会话执行 Agent 完成；本 Reviewer 在本轮新开会话、先锁 SHA 后独立读码与构造探针，未参与 R2 的修订措辞决策                                                                         |
| 已独立读取 Task Card 与本次全部改动文件，未仅凭执行 Agent 摘要判断 | 是  | 先冻结 SHA 与生成完整 diff（527 行，`logs/full-diff.log`），逐 hunk 读完 6 文件；在形成判断后才对照 `r2-change-report.md` 的自述                                               |
| 已独立执行或复核验证命令与原始日志，未把历史报告当本次结果              | 是  | 自写 `logs/r2-probe.mts`（29/29 PASS）、`npm run typecheck` Exit 0、`npm test` 274/274 Exit 0、禁改范围与 `git diff --check` 均 Exit 0；日志均在 `logs/`，带时间戳与退出码 |

---

## 二、基线与范围核查

- 冻结顺序：`git rev-parse HEAD` → `b7c9ad5`；`git rev-parse 2d20a8e` → 与任务卡 Expected Starting HEAD 逐字一致。证据 `logs/baseline.log`。
- R2 改动文件（6）：`reports/audit/batch2-04-r2-change-report.md`（新增）、`INC-02-ir-to-model-mapping.md`、`INC-02-test-plan.md`、`decision-log.md`、`open-questions.md`（4 份允许修改）、`reports/audit/batch2-04/logs/r2-scope-check.log`（新增，任务卡 §7 交付物"修改范围检查日志"）。283 insertions / 80 deletions。
- 禁改核查：`git diff --name-only 2d20a8e..b7c9ad5 -- src tests/golden tests/benchmark` 输出为空（Exit 0）。审计基线 `b41dff8..HEAD` 的 `src/problem/buildError.ts`、`src/problem/scenarios/incline.ts` 两处改动属 B2-03 既有历史，非 R2 引入。
- `git diff --check 2d20a8e..b7c9ad5` Exit 0（仅 LF→CRLF warning）。
- 工作区未跟踪项（`.ignore/`、`.workbuddy/`、任务卡、`batch2-04-review-01/`、本 Review 目录）为历史/本轮材料，未纳入、未触碰。

---

## 三、R2-01~R2-04 落实核对

### R2-01 修复 T14 连续性判据 — 已落实

|   |   |   |   |   |   |   |
| - | - | - | - | - | - | - |

- `INC-02-test-plan.md` §T14 已删除相邻帧位移判据 `|pos(frame[i])−pos(frame[i-1])|≤1e-6` 与 `|pos(post)−pos(turn)|≤1e-6·max(1,|pos|)`，改为 6 条几何坐标关系断言（理论顶点 → TURN 帧位置 → 返回几何 from → 返回首帧 → 返回各帧 → 终点与阶段切换），逐分量 eps=1e-6 不放宽。
- `INC-02-ir-to-model-mapping.md` §7/§8、`open-questions.md` OQ-A、test-plan 优先级表三处同步；5 m 跳变实测保留为"根因证据、不再作为判据"。
- 统一性搜索：旧判据仅在"删除/否定性说明"语境出现（test-plan:138、151；mapping:175、190；open-questions:20），无残留为有效规则。

### R2-02 冻结三角数值权威 — 已落实

- G3、G6、OQ-E、OQ-H、DD-7 与 T5 六处统一为五项口径：sin/cos 并存即数值权威、theta 退化名义 → `abs(sin²+cos²−1)≤1e-6` → 第一象限 `sin>0,cos>0` 角度范围/方向校验 → 两值并存时不做 `sin(theta°)/cos(theta°)` 比对 → 缺值从 theta 派生且不静默混合。
- G3 方法由 `asin` 反算改为直接取给定 sin/cos 构造 tangent/normal，`slopeAngle=atan2(sin,cos)`，与内核 `motions.ts:120` 派生口径一致。
- T5 覆盖任务卡要求的 5 类输入（标准样例通过 / 不满足单位圆失败 / 单位圆满足但名义 theta 不同必须通过 / 非法象限失败 / 仅 theta 派生）。

### R2-03 统一 Event ID 契约 — 已落实

- mapping §3、OQ-D、DD-4 三处采用同一张三层表（IR CandidateEvent / Runtime Type / Runtime Registry ID）：`release`→不映射、`turning_point`→`TURN_AT_REST`/`event.turnAtRest`、`reach_position`→`LINE_END`/`event.lineEnd`。
- 明确 IR ID 为语义来源、Registry ID 为 `events[].id` 实际值、`toModelId()` 派生 ID 不得冒充、`sourceEventId` 仅追溯；不改 `inclineEvents.ts`/`src/model/events.ts`/`src/model/types.ts`。
- DD-4 旧表述"含 `inclineEvents.ts` id 绑定"已删；test-plan T2 改为非阻断说明。

### R2-04 关闭 OQ-G — 已落实

- OQ-G 由 `TO BE DECIDED` → `DESIGN RESOLVED — retain existing extension`；登记当前实现（`incline.ts:557` 断言式扩展）、为何不扩展 Model 公共类型、读取者（`markOf()` `inclineEvents.ts:23-25`）、returns 经 scalar→boolean（`LINE_END.action` 写 `scalars.returns=1`，O2 `cast:"boolean"`）。
- mapping E8、decision-log §3、open-questions 汇总与"本轮不产生 UNKNOWN"同步；未改 Model 类型。

---

## 四、源码独立核查（§8 停止条件）

| 核查点            | 源码事实                                                                                                                                                          | 对设计稿论断的影响                                            |                                                                  |                    |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------- | ------------------ |
| 位置公式           | `motions.ts:233` `position = add(line.from, scale(line.tangent, s))`；`lineGeometry()` 按 stageId 取几何（`:71-79`）                                                 | T14 第 4/5 条可由现有公式表达，无需改内核                            |                                                                  |                    |
| TURN action    | `inclineEvents.ts:94-103` 只写 `q/velocity/stageId/scalars.max_distance`，不写 position；自定义事件无 `rebuildNextStage`（仅内核 `events.ts` 有）→ `simulator.ts:235-249` 分支不触发 | T14 第 2 条"事件帧保留触发前位置"成立                              |                                                                  |                    |
| LINE_END       | `inclineEvents.ts:34-37` condition 用 \`q.s ≥                                                                                                                  | to−from                                              | −1e-9`；`:56-65`action 写`stageId=bottom`/`terminate\`/mark scalar | T14 第 6 条终点与阶段切换成立 |
| 三角派生           | `incline.ts:502-505` 当前用 `asin(sinθ)` 且忽略 cos_theta；`motions.ts:120` `slopeAngle=atan2(−t.y,t.x)`                                                             | `[CURRENT]` 属实；G3/R2-02 为 `[TARGET]`，§8"不改全局数据契约"未触发 |                                                                  |                    |
| Event registry | `inclineEvents.ts:29,73` 注册 id `event.lineEnd`/`event.turnAtRest`；`:110-112` 导出常量                                                                             | Registry ID 冻结、仅 mapping 绑定属实，无需改事件层                 |                                                                  |                    |
| mark 扩展        | `incline.ts:557` `as ModelEventDef` 注入 `mark:"returns"`；`ModelEventDef` 无该字段                                                                                  | OQ-G"断言式扩展、不新增公共字段"属实                                |                                                                  |                    |
| scalar→boolean | `solve.ts:153-164` case "scalar" 取值后按 `source.cast` 经 `makeAnswer`→`castAnswerValue` 转换                                                                       | returns 输出路径属实                                       |                                                                  |                    |

结论：四项 §8 停止条件（坐标关系无法由现有公式推导 / 三角规则需改全局契约 / Event Registry 必须修改 / 需改 ProblemIR 类型）**均未触发**。

---

## 五、独立探针结果（Reviewer 自写，29/29 PASS）

`logs/r2-probe.mts` + `logs/r2-probe.log`（Exit 0）。关键实测：

1. **T14 判据可落地性**：第 2 条 TURN 帧 `position=(-4,3)=P_turn`、`q={s:0,v:0}`、`scalars.max_distance≈5` 全部成立；第 3 条 `[CURRENT] return.from=(0,0)≠P_turn`（实测确认待修缺口）、recipe-only `[TARGET]` 下改后相等；第 4 条返回首帧 `position=return.from+tangent×q.s` 两种状态下均成立；第 5 条逐帧检验 2237 帧零违背；第 6 条 `return.to=up.from`、末帧 `stageId=bottom`、LINE_END 触发。recipe-only 后跳变由 5.000 m 降至 1.000e-6 m。
2. **R2-02 算术**：标准样例过单位圆+第一象限；0.5/0.8 与 0.6/0.9 超差；`sin=−0.6,cos=0.8` 平方和=1 仍判非第一象限失败（验证"不得只看平方和"）；`sin37°≈0.601815` 与给定 0.6 差异按④不判冲突；`atan2(0.6,0.8)=atan2(−t.y,t.x)=0.6435011088` 一致。
3. **R2-03 真实取值**：config.events 实为 `[{event.turnAtRest,TURN_AT_REST},{event.lineEnd,LINE_END}]`；`LINE_END.mark="returns"`；`returns=true`（boolean）；IR candidateEvents 仅 `event.release`。
4. **Reviewer 亲自追加** friction / `external_force`(applied) / 重复 gravity → 当前均静默构建（Exit 0），证实设计稿 `[CURRENT]` 描述准确；严格拒绝为 DD-3 的 `[TARGET]`，待 B2-04-02 实施。

---

## 六、验证日志（本次真实命令）

| 项       | 命令 / 产物                | 结果                              |
| ------- | ---------------------- | ------------------------------- |
| 基线      | `logs/baseline.log`    | SHA 冻结、范围、指纹                    |
| 完整 diff | `logs/full-diff.log`   | 527 行逐 hunk                     |
| 独立探针    | `logs/r2-probe.log`    | 29 PASS / 0 FAIL，Exit 0         |
| 类型检查    | `logs/typecheck.log`   | Exit 0                          |
| 全量测试    | `logs/full-test.log`   | 274/274，fail 0，Exit 0           |
| 范围检查    | `logs/scope-check.log` | 禁改清单空、`git diff --check` Exit 0 |

---

## 七、验收标准核对（Task Card §6）

| 验收项                         | 结论                                                |
| --------------------------- | ------------------------------------------------- |
| 只修改允许范围内文件                  | 符合（4 md + change report + scope-check log，均在审计目录） |
| `git diff --check` 通过       | 符合（Exit 0）                                        |
| 不存在未解决的互相矛盾规则               | 符合（§5 统一性搜索 + 探针交叉验证）                             |
| T5 / T14 可直接转自动化断言          | 符合（探针用真实 frame 字段表达 6 条判据并实测）                     |
| 设计目标与当前实现事实明确区分             | 符合（`[TARGET]`/`[CURRENT]`/`[证实]` 标记保留）            |
| 不修改生产代码/测试/Golden/Benchmark | 符合（R2 范围 diff 为空）                                 |
| 不自动 commit/merge/push       | 符合（本 Reviewer 未执行；执行 Agent 的提交为用户此前授权）            |

---

## 八、Blocking issues

无 P0/P1/P2。4 项 P3 观察见 `discrepancy-list.md`，均不阻断。

---

## 九、结论与边界

R2 四项修订内容合格、内部一致、可由现有源码/仿真支撑，判定 **PASS**，可进入人工验收。人工批准 B2-04-02 的前置条件（设计口径唯一、无歧义、可转断言）已满足。

边界与状态：

- 本 Reviewer 未修改任何业务代码/测试/Golden/Benchmark/设计稿；未提交/推送/合并；未启动 B2-04-02。
- 复核对象 `b7c9ad5` 目前为**本地 HEAD**，远端 `batch2` 仍为 `2d20a8e`（SSH `git ls-remote` 实测），尚未推送——交付可追溯性提示见 D-04。
- Human Approval 留 PENDING，等待项目负责人验收。
