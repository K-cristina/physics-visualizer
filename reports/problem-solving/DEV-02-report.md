# DEV-02 实施报告：不可变证据来源与下游失效

- Task: `LV-DEV-002`
- Workflow: `LV-001-01`
- Task-card status: `in_review`
- Task-card pinned baseline: `544e4b07ffa4738c05d025cbf36e0496b95089a9`
- Actual implementation base (`main` at task start): `13a95c3`
- Implementation branch: `feat/dev-02-evidence-provenance-impl`
- Implementation HEAD: `5f059c1190745c30f41e0b3e97476c7b7aea5311`
- Reviewer-remediation HEAD: `b4773a824a7fb3d0eb57f05a741c6106eade7e70`
- Final code HEAD: `4ae5bdd974cf8af312c81714c99fbe7aed9a6e91`
- Reviewer checkout: `4ae5bdd974cf8af312c81714c99fbe7aed9a6e91`
- Merge authorization: **无**。必须经独立 Reviewer 复审，并由产品负责人完成合并验收。
- Schema version: `1.0.0`（保持兼容）

## 1. 执行摘要

DEV-02 已完成 `ProblemSolvingCase` 的字段级 provenance、append-only 证据目录和确定性下游失效机制。修复了 WQ-01 中“同一字段二次修正会复用固定 evidence ID”的真实缺陷，并补充了 schema、TypeScript 契约、domain validator、可复用 helper、专项测试和实施报告。

本报告最终绑定代码 HEAD `4ae5bdd974cf8af312c81714c99fbe7aed9a6e91`；初始实现 HEAD 为 `5f059c1190745c30f41e0b3e97476c7b7aea5311`，major 修复 HEAD 为 `b4773a824a7fb3d0eb57f05a741c6106eade7e70`。后续变更仅针对独立 Reviewer 提出的 finding，不扩大任务范围。

本任务**没有**：

- 调用 solver、`stateAt`、`slipRightState`、`generateFrames` 或任何求解函数；
- 实现 WQ-02、WQ-03、WQ-04 或 DEV-03/DEV-05；
- 引入 OCR、LLM、provider、外部服务、账号、数据库或持久化；
- 引入新运行时或开发依赖；
- 修改 Golden、物理模型、solver、render 或 `src/friction/**` 行为；
- 合并任何 PR 或分支。

## 2. 基线说明

任务卡记录 pinned baseline 为 `544e4b07ffa4738c05d025cbf36e0496b95089a9`，但按用户要求同步后的实际 `main` 头部为：

```text
13a95c3 Merge pull request #44 from K-cristina/fix/friction-preview-katex
```

实施从实际 `main` `13a95c3` 分出 `feat/dev-02-evidence-provenance-impl`。为覆盖任务卡要求，Golden 与禁改运行时目录的 diff 检查同时对 `13a95c3...HEAD` 与 pinned baseline `544e4b0...HEAD` 执行，结果均为 0。差异只来自 WQ-01 与 PR #44 已合并内容，不是 DEV-02 改动。

## 3. 审计发现的实现缺口

审计基于修改前源码，确认以下真实缺口：

1. `src/problem-solving/contracts/types.ts` 的 `EvidenceRef` 只有身份、来源类型、描述及可选媒体/模型字段，没有 `revision`、`subjectField`、`derivedFromEvidenceIds`，无法表达一条证据由哪条更早证据修正而来。
2. `specs/problem-solving-case.schema.json` 的 `$defs.evidenceRef` 同样缺少 lineage 字段；聚合根也没有 `artifactDependencies`，无法记录计算产物或阶段的 current/stale 状态。
3. `src/problem-solving/contracts/validate.ts` 原本只验证 duplicate evidence ID、悬空引用、数值单位、blocking ambiguity、阶段顺序和终态完整性；没有 lineage 自引用/缺父/环检测、字段 provenance 必填、artifact 状态一致性或 stale solving artifact 拒绝规则。
4. `src/problem-solving/intake/wrongQuestionIntake.ts` 已为原文、疑问、尝试答案、参考答案和来源建立 `user_input` evidence，但这些证据没有 lineage 元数据。
5. `src/problem-solving/understanding/frictionPilotParser.ts` 使用固定 ID `evidence-confirmation-${key}` 与 `appendEvidenceOnce()`。原始证据不会被覆盖，但同一字段第二次修正会命中同一 ID 并被跳过，无法形成可追溯的多版本修正链。
6. 聚合根没有显式依赖声明，因此上游条件变化后无法只失效真正依赖它的下游 artifact/stage，也没有“已 reprocess、可恢复 current”的 API。

## 4. 契约与不变量

### 4.1 Schema / TypeScript

新增均为可选字段或可选数组，保持旧 fixture 合法：

- `EvidenceRef.revision`: 正整数，仅修正证据必填语义由 domain validator 保证；
- `EvidenceRef.subjectField`: 非空字符串，标识证据支持或修正的字段；
- `EvidenceRef.derivedFromEvidenceIds`: 非空、去重、全部解析到现有 evidence；
- `ArtifactDependency`: `artifactId`、`artifactKind`、`status`、`dependsOnEvidenceIds` 必填，`stage` 仅对 `artifactKind === "stage"` 必填；
- `ProblemSolvingCase.artifactDependencies?`: 保存 current/stale 标记与失效原因；
- `schemaVersion` 保持 `1.0.0`，兼容性测试证明既有有效 fixture 仍通过。

### 4.2 证据不变量

`src/problem-solving/evidence/evidenceCatalog.ts` 实现：

- `cloneCase()`、`findEvidence()`、`appendEvidence()`：所有修改发生在克隆上；输入聚合根不被修改；duplicate ID 与缺失 parent 直接抛错；
- `nextFieldRevision()`：按字段与 `human_correction` 类型计算下一 revision；
- `buildCorrectionEvidenceId()`：确定性生成 `evidence-confirmation-<field>-rev-<revision>`；
- `appendCorrectionEvidence()`：追加新的修正证据，写入 `revision`、`subjectField`、`derivedFromEvidenceIds`，保留历史证据；
- `getEvidenceChain()`：按 newest-first 遍历所有 parent 分支，完整返回可达祖先；同一祖先只出现一次，缺失 parent 或路径环会抛错。

domain validator 拒绝：

- `DUPLICATE_EVIDENCE_ID`
- `EVIDENCE_REFERENCE_NOT_FOUND`
- `INVALID_EVIDENCE_REVISION`
- `EVIDENCE_LINEAGE_INVALID`
- `DUPLICATE_EVIDENCE_PARENT`
- `EVIDENCE_SELF_REFERENCE`
- `EVIDENCE_PARENT_NOT_FOUND`
- `EVIDENCE_LINEAGE_CYCLE`
- `FIELD_PROVENANCE_REQUIRED`

`knownConditions` 与 `constraints` 中 `inferred` 或 `confirmed` 的字段必须至少引用一条现有 evidence。

### 4.3 下游失效不变量

`src/problem-solving/evidence/invalidation.ts` 实现：

- `ARTIFACT_STAGE_ORDER`：固定七阶段顺序；
- `stageArtifactId(stage)`：稳定的 `stage-<name>` artifact ID；
- `registerArtifactDependency()`：以 add-or-replace 方式注册显式依赖，不产生重复 artifactId；
- `invalidateDependents()`：仅把 `dependsOnEvidenceIds` 命中变化集合的 artifact 标为 stale；stage 依赖按固定阶段顺序向后传播；stale 必须记录 `invalidatedByEvidenceIds`；
- `restoreCurrent()`：合法重处理后把 artifact 恢复为 current，清除失效原因，并同步恢复 owner stage 的依赖标记与 stage record；若标记不存在则补建 current 标记，不删除任何历史 evidence；
- `getStaleArtifactIds()`：读取当前 stale 集合。

domain validator 拒绝：

- `DUPLICATE_ARTIFACT_DEPENDENCY`
- `ARTIFACT_STAGE_REQUIRED`
- `STALE_ARTIFACT_REASON_REQUIRED`
- `CURRENT_ARTIFACT_HAS_INVALIDATION`
- `STALE_ARTIFACT_CANNOT_BE_CURRENT`

`solutionPlan`、`derivation`、`computedResult`、`verification`、`presentation` 任一保持 stale，或 `stage-solving`、`stage-verification`、`stage-presentation` 依赖标记保持 stale 时，case 不得标记为 `solved_verified` 或 `solved_with_caveats`。

## 5. WQ-01 集成

`src/problem-solving/understanding/frictionPilotParser.ts` 的改动严格限定在 provenance 正确性：

- 固定假设证据补充 `subjectField: "app-assumptions"`；
- 学生确认值从最新字段修正证据建立 parent，而不是从每次重新解析出的题目原值建立 parent；
- 若确认值与最新权威值相同，复用原 evidence，不制造无意义的新 revision；
- 若确认值不同，调用 `appendCorrectionEvidence()` 生成新的 revision-safe ID；
- statement artifact 与 understanding stage artifact 注册显式 evidence dependencies；
- 解析支持范围、unsupported 原因码、学生确认流程、adapter preview 行为均未改变。

二次修正的 lineage 现在稳定为：

```text
evidence-confirmation-mass-rev-2
evidence-confirmation-mass-rev-1
evidence-question
```

`tests/frictionPilotParser.test.ts` 的 `WQ-PARSE-10` 断言由旧固定 ID 更新为 `evidence-confirmation-kineticFrictionCoefficient-rev-1`，未删除或放宽断言。

## 6. 变更文件

相对实际基线 `13a95c3`，实现提交包含 10 个文件：

- `specs/problem-solving-case.schema.json`（修改）
- `specs/tasks/LV-DEV-002.json`（新增）
- `src/problem-solving/contracts/types.ts`（修改）
- `src/problem-solving/contracts/validate.ts`（修改）
- `src/problem-solving/evidence/evidenceCatalog.ts`（新增）
- `src/problem-solving/evidence/index.ts`（新增）
- `src/problem-solving/evidence/invalidation.ts`（新增）
- `src/problem-solving/understanding/frictionPilotParser.ts`（修改）
- `tests/dev02EvidenceProvenance.test.ts`（新增）
- `tests/frictionPilotParser.test.ts`（修改）

后续文档提交追加：

- `reports/problem-solving/DEV-02-report.md`
- `specs/tasks/LV-DEV-002.json` 状态改为 `in_review`

## 7. 新增测试

`tests/dev02EvidenceProvenance.test.ts` 共 11 项：

1. `DEV02-SCHEMA-01`：additive 字段保持 `schemaVersion: 1.0.0`，非法 revision 被 schema 拒绝。
2. `DEV02-EVID-01`：同字段两次修正产生不同 ID、revision 递增、chain 可追踪、原 case 不变。
3. `DEV02-EVID-02`：WQ-01 二次确认链接到上一 correction，原始题目与 evidence 描述不变。
4. `DEV02-LINEAGE-01`：self-reference、missing parent、duplicate ID、cycle 均被拒绝。
5. `DEV02-LINEAGE-02`：字段悬空引用与空 provenance 均被拒绝。
6. `DEV02-INVALIDATE-01`：上游变化只失效依赖的 artifact/stage；stage 向后传播；无关变化不失效；输入不变。
7. `DEV02-INVALIDATE-02`：stale solving artifact 不能与 solved 状态共存；合法重处理后 stale 清空且 solving stage 恢复 completed。
8. `DEV02-INVALIDATE-03`：stale 无原因、current 仍保留失效原因均被拒绝。
9. `DEV02-EVID-03`：多 parent lineage 遍历全部祖先分支，按声明顺序返回且无重复。
10. `DEV02-INVALIDATE-04`：`stage-solving` 等 terminal stage 标记 stale 时，solved case 被拒绝。
11. `DEV02-INVALIDATE-05`：仅恢复 owner artifact 的部分恢复场景下，同步恢复 stage 依赖标记与 stage record；后续未恢复阶段仍保持 stale，且不留下 current record + stale marker 的不一致状态。

## 8. 质量门禁记录

所有命令均在 `/tmp/pv-p2-001`、最终代码 HEAD `4ae5bdd` 上实际执行。

| 命令 | 退出码 | 实际输出摘要 |
| --- | ---: | --- |
| `npm ci` | 0 | `added 14 packages, and audited 15 packages in 3s`；`found 0 vulnerabilities` |
| `npm run validate:task-specs` | 0 | `Task Schema: valid`；`Task specifications: 23 valid`；`Negative validation: 2 invalid samples rejected`；`Result: PASS` |
| `npm run validate:problem-solving-case` | 0 | `ProblemSolvingCase Schema: Draft 2020-12 compilation passed` |
| `npm run typecheck` | 0 | 无错误输出 |
| `npm test` | 0 | `# tests 268`；`# pass 268`；`# fail 0`；`# skipped 0`；`duration_ms 954.877125` |
| `npm run build` | 0 | `copy-katex-assets: 已复制 3 个运行时文件与字体到 dist/vendor/katex` |
| `git diff --check` | 0 | 无输出 |
| `git diff --exit-code 13a95c3...HEAD -- tests/golden fixtures/friction` | 0 | 无输出 |
| `git diff --exit-code 13a95c3...HEAD -- src/model src/physics src/render src/friction` | 0 | 无输出 |
| `git diff --exit-code 544e4b0...HEAD -- tests/golden fixtures/friction` | 0 | 无输出 |
| `git diff --exit-code 544e4b0...HEAD -- src/model src/physics src/render src/friction` | 0 | 无输出 |

`validate:problem-solving-case` 输出中的 `unknown format "date-time" ignored` 是 Ajv 8 未注册 `date-time` format 的既有提示，编译与验证仍通过；本任务未为此引入新依赖。

完整测试数从同步 `main` 时的 257 增至 268，增量正好是 DEV-02 的 11 项专项测试。既有测试未被删除或弱化。

## 9. 已知限制

- 当前只有 WQ-01 的 statement 与 understanding artifacts 注册了显式 evidence dependencies。后续 knowledge、solving、verification、presentation 阶段必须在各自产出时注册依赖，才能享受自动失效。
- `invalidateDependents()` 不会把任意业务 artifact 的 stale 自动扩展成 stage artifact；这是为了保证“只失效有依赖的输出”。`restoreCurrent()` 通过 artifactKind 到 owner stage 的映射，同时恢复对应 stage 依赖标记与 stage record，避免 current record + stale marker 的不一致状态。
- `restoreCurrent()` 是由合法重处理流程调用的显式 API，不执行求解、不做验证，也不猜测重处理结果。
- correction lineage 以 evidence catalog 中 `subjectField` 与 `revision` 为依据；调用方若绕过 API 直接构造 case，domain validator 会检查结构，但不会自动修复历史记录。

## 10. Reviewer 交接

Reviewer 应 checkout `4ae5bdd974cf8af312c81714c99fbe7aed9a6e91`，重点复核：

1. `specs/problem-solving-case.schema.json` 的 additive 字段是否保持向后兼容；
2. `src/problem-solving/evidence/evidenceCatalog.ts` 是否真正 append-only、无输入 mutation；
3. `src/problem-solving/understanding/frictionPilotParser.ts` 是否只在 provenance 范围内修改 WQ-01；
4. `src/problem-solving/evidence/invalidation.ts` 的“all and only dependent”语义；
5. `src/problem-solving/contracts/validate.ts` 的 lineage 与 stale artifact 规则；
6. `tests/dev02EvidenceProvenance.test.ts` 是否覆盖正向、负向、多 revision、无 mutation 和 stale 传播。

复现命令：

```bash
npm ci
npm run validate:task-specs
npm run validate:problem-solving-case
npm run typecheck
npm test
npm run build
git diff --check
git diff --exit-code 13a95c3...HEAD -- tests/golden fixtures/friction
git diff --exit-code 13a95c3...HEAD -- src/model src/physics src/render src/friction
```

## 11. 独立 Reviewer 与修复记录

首轮独立 Reviewer 对实现 HEAD `5f059c1` 的 verdict 为 `CHANGES REQUESTED`，`BLOCKING: none`，提出 3 个 major finding：

1. terminal stage 依赖标记 stale 时，solved case 仍可能通过 domain validation；
2. `restoreCurrent()` 可能把 stage record 置为 completed，却留下对应 stage 依赖标记 stale；
3. `getEvidenceChain()` 只沿最后一个 parent 回溯，多 parent lineage 不完整。

已在 HEAD `b4773a8` 全部修复：

- validator 将 `stage-solving`、`stage-verification`、`stage-presentation` 纳入 `STALE_ARTIFACT_CANNOT_BE_CURRENT`；
- `restoreCurrent()` 同步恢复 owner stage 的依赖标记，必要时补建 current stage marker，再恢复 stage record；
- `getEvidenceChain()` 改为遍历全部 parent 分支并保留声明顺序；
- 新增 `DEV02-EVID-03`、`DEV02-INVALIDATE-04`、`DEV02-INVALIDATE-05` 三项回归测试，专项测试由 8 增至 11。

修复后全部门禁在 `b4773a8` 重跑通过。复审 verdict 为 `APPROVED`，`BLOCKING: none`、`MAJOR: none`，12 条 acceptance criteria 均为 satisfied。

复审仅提出 1 个 minor：`DEV02-INVALIDATE-05` 原先使用全量 stale IDs，不能锁定部分恢复场景。已在最终代码 HEAD `4ae5bdd` 改为仅恢复 `artifact-statement`，并断言：

- `stage-understanding` 依赖标记恢复为 current；
- `stage-understanding` stage record 恢复为 completed；
- 未恢复的 `stage-presentation` 仍为 stale；
- 部分恢复后的 case 仍通过 domain validation。

最终全部门禁在 `4ae5bdd` 重跑通过。独立 Reviewer 已批准合并前审查结论；实际合并仍由产品负责人决定。
