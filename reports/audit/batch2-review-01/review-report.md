# Independent Review Report — B2-01 ProblemIR 字段消费审计

## 1. 审查 SHA 与范围

| 项                                     | 事实                                                                                                                                              |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 审查 SHA（Review Target）                 | `f65a4134318f443710f787bc33c5cadd55c4de2b`                                                                                                      |
| 分支                                    | `batch2`                                                                                                                                        |
| 本地 HEAD / origin/main / origin/batch2 | 三者均为 `f65a413`（审查全程未变）                                                                                                                          |
| 任务卡                                   | `Independent Review Task Card.md`（本轮）；原始任务卡 `.ignore/batch2/Task Card：B2-01 ProblemIR 字段消费审计.md`                                                |
| 审查对象                                  | `reports/audit/batch2/B2-01-problemir-field-consumer-map.{md,json}`、`B2-01-open-questions.md`、`logs/*.log`                                      |
| 工作区未提交变更                              | 任务开始时 4 项未跟踪：`.ignore/`、`.workbuddy/`、`Independent Review Task Card.md`、`reports/audit/batch2/`（原审计产物）。均非指定 SHA 的代码；按任务卡 §2.5 记录并报告，不假设其属于审查基线。 |
| 审查期间新增                                | 仅本 Review 产物 `reports/audit/batch2-review-01/`，未触碰任何审查对象。                                                                                       |

## 2. 审查方法

严格按任务卡三阶段执行：

1. **Phase A（独立检查，先于阅读原结论）**：读 `AGENTS.md` 与 `docs/project-context/` 全部项目文档；读 `src/problem/types.ts:250-313` 的 ProblemIR 完整定义与关联类型；独立 grep 全 `src/**` 生成 23 字段组的消费点（`logs/independent-search.log`，478 行）；产出 `independent-field-inventory.md`（含任务卡 7 个重点字段 + 类型定义中发现的其余字段 + 6 个子字段）。
2. **Phase B（调用链验证）**：逐字段核对 `ProblemIR→Producer→Validator→Consumer→Transformation→ModelSceneConfig→Simulation/TargetAnswer` 链路，区分读取/传递/校验/参与构建/影响结果（`logs/call-chain-verification.log`，250 行）；专项核查 5 个重点问题。
3. **Phase C（对照原报告）**：完成独立检查后才读 `reports/audit/batch2/` 原报告/JSON/日志；逐项比较字段总数、消费者定位、调用链、状态分类、证据充分性、MD/JSON 一致性、日志支撑；差异记录于 `discrepancy-list.md`。

独立检查全程只读 `src/**` 与文档；未运行修改类命令；未执行 commit/merge/push。

## 3. 独立检查结果

### 3.1 字段清单

独立提取 `ProblemIR` 23 个顶层字段（`types.ts:250-313`）：schemaVersion、sceneId、questionId、source、scenario、frame、givens、assumptions、bodies、geometry、relations、constraints、forces、initialConditions、motionStages、candidateEvents、unknowns、targets、outputSpec、validation、parseMeta、revisions、status。与原报告 §2.1 的 23 行逐项一致，**无遗漏**。关键子字段（givens[].rawValue/rawUnit、bodies[].initial.velocity、geometry[].params、constraints[].contactSide、candidateEvents[].trigger、outputSpec.answerFormat.*、targets[].precision 等）均被覆盖。详见 `independent-field-inventory.md`。

### 3.2 重点字段独立状态（与原报告一致）

- `relations`：仅 `validate.ts:506` 校验，无 recipe 读取 → VALIDATED_ONLY
- `motionStages`：仅 `validate.ts:558` 校验 → VALIDATED_ONLY
- `initialConditions`：`corrections.ts:126` 改写 velocity，但四个 recipe 的 build 均不读（读 `bodies[].initial`，projectile.ts:235）→ VALIDATED_ONLY
- `geometry`/`forces`/`constraints`/`candidateEvents`：projectile/spring/connection 真实驱动 ModelSceneConfig；三个 incline 经 `inspectBridge` 校验后由 build 硬编码 ID/词表 → USED_DIRECTLY（场景差异见 §3.4）
- `givens`/`targets`/`scenario.kind`/`status`：真实驱动参数、答案、recipe 分派、UI 门禁 → USED_DIRECTLY
- `outputSpec.answerFormat.*`：`answerFormat.ts:89-104` 决定有效数字 → USED_DIRECTLY；`outputSpec` 其余子字段仅校验 → VALIDATED_ONLY

### 3.3 重点问题核查

1. **`ScenarioRecipe.outputs()` 无真实运行时消费者**：src 内 `.outputs(` 仅命中 `capability.ts:86` 注释；运行时 `config.outputs` 来自 build 内 `outputsOf/outputsFor`（projectile.ts:422、spring.ts:281、connection.ts:310、incline.ts:254/352/416），由 `problemPage.ts:506` 传给 solveTargets。原报告结论正确。
2. **build() 内重复构造 outputs**：incline 三 recipe 在 build 与 recipe.outputs 各写一份相同映射（build:254/352/416 vs outputs:449/490/529），当前一致但存在两份；build 那份生效。原报告 §8.4 已记录，正确。
3. **`ModelOutputSource.order` 部分生效**：`solve.ts:108/142/154/166` 传 `order` 给 eventOf/frameOf（`:44,50` 实现 first/last 选择）；`event_position`/`event_speed`/`event_acceleration_magnitude` 分支（`:112,127,137`）未传。原报告 §8 + OQ-3 一致。
4. **Recipe 消费差异**：原报告 §7 六 recipe 表格与独立核查一致，incline 硬编码事实与 `DECISIONS.md T-5` 口径相同。
5. **`frame.originAnchor/xAxis/yAxis`**：projectile.ts:249 拼入 `ModelFrame.anchorReason`，但 `anchorReason` 在 src 无读取者 → 不构成有效消费。原报告 VALIDATED_ONLY 正确。

### 3.4 JSON / MD / 日志一致性

- JSON 递归实算状态计数 `USED_DIRECTLY=42 / USED_INDIRECTLY=4 / VALIDATED_ONLY=78 / DECLARED_ONLY=11 / UNKNOWN=0`，条目 135，与 `count` 字段和 MD §2 完全一致。
- 23 顶层字段的 MD 状态与 JSON `fields[].status` 逐一对应。
- 5 份日志真实存在（84/347/964/1211/75 行），含时间戳、命令、退出码；`consumer-search.log:945-964` 的阴性证据与报告引用行号一致。
- PHYS-001 SHA 漂移（`shaMatch=false`、`4df2d202…` vs `ceeea14e…`）、运行期环、260/260 归属历史日志等口径均按既有登记保留，未被改写。

## 4. 与原报告的差异

见 `discrepancy-list.md`。要点：

- D-1~D-6、D-10：独立结论与原报告一致，无差异。
- D-7、D-8：独立初判曾偏宽（把仅校验字段倾向 DECLARED_ONLY、把写入无人读字段倾向 USED_INDIRECTLY），经深挖源码后确认原报告判据更严谨，**属独立初判被原报告纠正，非原报告缺陷**。
- D-9：MD `sceneId` 默认值用双反引号、JSON 用单反引号，语义一致，P3 非阻断。
- **无 P0、P1、P2 问题。**

## 5. 关键风险

1. 本结论仅代表审查 SHA `f65a413` 的静态代码事实；任何 `src/**` 改动后需重跑三个脚本并同步 JSON/MD（原报告 §10 已登记）。
2. 阴性结论（DECLARED_ONLY/VALIDATED_ONLY）基于静态扫描；动态调用、反射、仓库外消费者无法排除，按任务卡记 UNKNOWN 而非绝对断言——原报告将 OQ-5 标 UNKNOWN、其余 OQ 标 TO BE DECIDED，处理恰当。
3. incline IR 声明"校验但不驱动 build"的结构张力（`T-5`/OQ-1）仍待人工取舍，本 Review 不裁决。

## 6. 遗留问题

- 原报告 OQ-1~OQ-6 全部 TO BE DECIDED/UNKNOWN，保留。
- D-9（P3）可选修正，不影响验收。
- 本 Review 未执行 `npm test`/typecheck/build（任务卡不要求，且审查对象无代码改动）；不声称本轮测试通过。

## 7. 最终审查结论

- **Review Result: PASS**
- 9 项 Acceptance Criteria 全部满足（见 `acceptance-matrix.md`），无 P0/P1/P2 问题，唯一 P3 为非阻断可选优化。
- Independent Review 的 PASS 与人工批准是两件事；按任务卡 §10，审查到此停止，不修复、不改原报告、不启动 B2-02、不提交/推送/合并。交由项目负责人决定是否通过验收。
- 验收--ktn/261210
