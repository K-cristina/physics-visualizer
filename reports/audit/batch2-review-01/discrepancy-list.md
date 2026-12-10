# B2-01 Independent Review — 差异清单（Phase C）

- 审查 SHA：`f65a4134318f443710f787bc33c5cadd55c4de2b`（branch `batch2`）
- 对照对象：`reports/audit/batch2/B2-01-problemir-field-consumer-map.{md,json}`、`B2-01-open-questions.md`、`logs/*.log`
- 方法：Phase A/B 独立完成字段清单与调用链验证后，才首次阅读原报告并逐项比对。
- Severity：P0（基线错误）/ P1（重要字段漏审或关键链错判）/ P2（局部字段/Recipe/证据缺陷）/ P3（文档/格式/非关键证据）。

## 1. 显著差异总表

| # | 项 | 原结论 | 独立 Reviewer 结论 | 代码证据 | 影响 | Severity |
|---:|---|---|---|---|---|---|
| D-1 | 字段总数与状态计数 | 23 顶层 / 112 嵌套 / 135 判定；USED_DIRECTLY=42、USED_INDIRECTLY=4、VALIDATED_ONLY=78、DECLARED_ONLY=11、UNKNOWN=0 | 一致：JSON 递归实算 42/4/78/11/0、135 条，与 `count` 和 MD §2 完全一致 | `B2-01-...json` 全量 walk；MD:22 | 无 | 无差异 |
| D-2 | `relations` / `motionStages` 状态 | VALIDATED_ONLY | 一致 | `.relations` 仅 `validate.ts:506`；`.motionStages` 仅 `validate.ts:558`；无 recipe 读取（`logs/independent-search.log`、`call-chain-verification.log`） | 无 | 无差异 |
| D-3 | `initialConditions` 状态 | VALIDATED_ONLY；纠错改写但 build 不读 | 一致，且独立确认 corrections.ts:126 改写、四个 build 均不读（读的是 `bodies[].initial`，projectile.ts:235） | `corrections.ts:126`、`projectile.ts:235`、`spring/connection/incline` 无 initialConditions 读取 | 无 | 无差异 |
| D-4 | `ScenarioRecipe.outputs()` 消费者 | 无运行时消费者（DECLARED_ONLY 倾向，OQ-2 登记） | 一致：src 内 `.outputs(` 命中仅 capability.ts:86 注释；运行时的 `config.outputs` 来自 build 内 `outputsOf/outputsFor` | `problemPage.ts:506`、`projectile.ts:422`、`incline.ts:254/352/416` | 无 | 无差异 |
| D-5 | `ModelOutputSource.order` | 在 event_time/scalar/state_q/body_state 生效，另三分支未传 | 一致：`solve.ts:108,142,154,166` 传 order；`:112,127,137` 不传 | `solve.ts:44,50,108-166` | 无 | 无差异 |
| D-6 | Recipe 消费差异 / incline 硬编码 | incline 三 recipe 校验后硬编码；projectile/spring/connection 真实消费 | 一致 | `bridge.ts:181-204`、`incline.ts:223,249-250,327,331-332` | 无 | 无差异 |
| D-7 | `frame.originAnchor/xAxis/yAxis` | VALIDATED_ONLY（仅写入 ModelFrame.anchorReason，无读者） | 一致：独立初判曾倾向 USED_INDIRECTLY，深挖后确认 `anchorReason` 在 src 无读取者，原报告判据更严谨 | `projectile.ts:249`、`model/types.ts:24`（仅声明/赋值） | 无差异；独立初判被原报告纠正 | 无（非报告缺陷） |
| D-8 | `sceneId`/`questionId`/`source`/`validation`/`parseMeta` | VALIDATED_ONLY | 独立初判曾倾向 DECLARED_ONLY；复核后确认这些字段均被 `validate.ts` 读取校验（`411/412/418-420/397-404/647-653`），符合 VALIDATED_ONLY 定义，原报告正确 | `validate.ts` 对应行 | 无差异；独立初判被原报告纠正 | 无（非报告缺陷） |
| D-9 | MD `sceneId` 默认值写法 | MD:41 用 `` ``scene_${request.questionId}`` ``，JSON 用 `` `scene_${request.questionId}` `` | 语义一致，仅反引号层数差异（MD 为转义含反引号文本的双反引号写法） | MD:41 vs JSON `fields[sceneId].default` | 无实质影响 | P3（可选，非阻断） |
| D-10 | `outputSpec.showVectorArrows` / `precision` 默认值 | VALIDATED_ONLY | 一致：仅 assemble 写入 + validate 校验，无渲染/求解消费 | `assemble.ts:59-60`、`validate.ts:623-626` | 无 | 无差异 |

## 2. 证据充分性复核

- 原报告 135 条判定均附 `路径:行号`；抽查 `schemaVersion`(validate.ts:411)、`sceneId`(validate.ts:412)、`relations`(validate.ts:506)、`candidateEvents.id`(projectile.ts:290) 等，行号与实际代码一致。
- 日志真实性：`baseline.log`(84)/`field-inventory.log`(347)/`consumer-search.log`(964)/`call-chain-trace.log`(1211)/`diff-check.log`(75) 均存在，含时间戳、命令、退出码；`consumer-search.log:945-964` 的关键阴性证据（outputs 无调用、initialConditions 5 处均为生产、relations/motionStages 单命中）与报告引用一致。
- 阴性结论方法：报告明确"非仅凭字段名"，基于 src 全量静态扫描；与独立 Reviewer 独立 grep 结果吻合。

## 3. 是否存在漏字段

- 独立从 `types.ts:250-313` 提取 23 顶层字段，与原报告 §2.1 的 23 行逐一比对：完全一致，无遗漏。
- 嵌套字段：独立关注的关键子字段（`givens[].rawValue/rawUnit`、`bodies[].initial.velocity`、`geometry[].params`、`constraints[].contactSide`、`candidateEvents[].trigger`、`outputSpec.answerFormat.*`、`targets[].precision` 等）均在原报告 §2.2 覆盖。原报告 112 嵌套未逐条独立复算（工作量对等），但 11 个 DECLARED_ONLY 子字段与独立清单一致。

## 4. 结论

无 P0/P1/P2 问题。唯一可选优化为 D-9（MD 默认值反引号写法，P3 非阻断），不影响字段结论、JSON 一致性或证据可追溯性。差异清单不构成返工理由。
