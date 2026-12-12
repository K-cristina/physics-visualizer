# WQ-01 实施报告：首个错题讲解场景

- Task: `WQ-01-001`
- Workflow: `LV-001-01`
- Baseline commit: `79d49b6491575d3bd0158fe67fc919d3cc0acf7a`
- Implementation branch: `feat/wq-01-intake-implementation`
- Implementation commit: `210a0202cd0e9a733081c018923d35f6ff50e670`
- Reviewer-remediation HEAD: `43e07b48e15e81aefb3e4fb9a62a7dda326ba9f9`
- Task-card status: `in_review`
- Merge authorization: **无**。合并前必须由独立 Reviewer 审查，并由用户完成合并验收。

## 1. 执行摘要

WQ-01 已完成文字优先的错题输入、确定性窄语法题目理解、阻断歧义/学生确认、稳定 unsupported 原因码，以及与现有 `FrictionThresholdConfig` 完全一致的 adapter preview。页面入口为 `wrong-question.html`，所有状态由本地同步事件驱动。

本任务**没有**：

- 调用 `generateResult`、`stateAt`、`slipRightState`、`generateFrames` 或任何 solver 函数；
- 修改通用物理引擎、四个禁改摩擦模块或 Golden；
- 引入 OCR、LLM、provider、上传、持久化、账号或历史；
- 引入新依赖；
- 实现 WQ-02 求解、WQ-03 核验或 WQ-04 题解展示。

## 2. 基线审计与文件级计划

审计确认实际代码与规格一致：

- `src/friction/solver.ts` 提供函数式 API，没有通用 solver service；
- 求解器真正输入为 `FrictionThresholdConfig`；
- `validateFrictionConfig` 要求 `μs > μk ≥ 0`、正的有限质量/重力/拉力增长率、固定 `initialPosition=0`、`initialVelocity=0`、`startTime=0`；
- DEV-01 的 `ProblemInput.media` 原先为 `minItems: 1`，无法表示 text-only 输入，是必须修复的真实契约阻塞；
- 静态应用有 `index.html` 与 `friction.html` 两个独立入口，`src/main.ts` 只挂载 PHYS-001 页面。

按计划完成：

1. 契约：`specs/problem-solving-case.schema.json`、`src/problem-solving/contracts/types.ts`。
2. Intake：`src/problem-solving/intake/wrongQuestionIntake.ts`。
3. 理解：`src/problem-solving/understanding/frictionPilotParser.ts`。
4. Adapter：`src/problem-solving/solving/frictionAdapterPreview.ts`。
5. 页面：`wrong-question.html`、`src/problem-solving/intake/intakePage.ts`、`intakePageState.ts`、`main.ts`、`index.html` 导航。
6. 测试与报告：`tests/**`、`reports/problem-solving/WQ-01-report.md`。

## 3. 变更文件

相对基线 `79d49b6`，最终 PR 共 18 个变更文件（含分支原有 2 个 WQ-01 文档、本报告及 Reviewer 修复）：

- `index.html`
- `reports/problem-solving/WQ-01-report.md`
- `specs/problem-solving-case.schema.json`
- `specs/tasks/WQ-01-001.json`
- `specs/wrong-question/WQ-01-product-technical-spec.md`
- `src/problem-solving/contracts/types.ts`
- `src/problem-solving/intake/intakePage.ts`
- `src/problem-solving/intake/intakePageState.ts`
- `src/problem-solving/intake/main.ts`
- `src/problem-solving/intake/wrongQuestionIntake.ts`
- `src/problem-solving/solving/frictionAdapterPreview.ts`
- `src/problem-solving/understanding/frictionPilotParser.ts`
- `tests/frictionAdapterPreview.test.ts`
- `tests/frictionPilotParser.test.ts`
- `tests/problemSolvingCase.test.ts`
- `tests/wq01IntakePageState.test.ts`
- `tests/wrongQuestionIntake.test.ts`
- `wrong-question.html`

其中 `210a020` 实现提交包含 16 个代码/测试/契约文件；`6d059b4` 加入本报告；`43e07b4` 落实独立 Reviewer 修复。本报告绑定最终代码 HEAD `43e07b4`。

## 4. 契约修订

### 4.1 Schema

`problemInput` 保持 `inputId` 与 `media` 必填以保持向后兼容，但：

- 移除 `media.minItems: 1`，允许 `media: []`；
- `studentQuestion` 若存在必须包含非空白字符；
- 通过 `anyOf` 要求非空白 `studentQuestion` 或非空 `media` 至少一个存在；
- 新增 `studentContext`，必填 `confusionText`，可选 `attemptedAnswer`、`expectedAnswer`、`sourceLabel`；
- `studentContext` 使用 `additionalProperties: false`；
- `schemaVersion` 仍为 `1.0.0`，属于兼容放宽，不引入破坏性升级。

### 4.2 TypeScript

- 新增 `ProblemMediaRef`、`StudentContext`、`TextProblemInput`、`MediaProblemInput`；
- `ProblemInput` 改为联合类型，表达 text-only、media-only、text+media 三种合法形态；
- text-only 的 `media` 类型收紧为空元组，media-only 保留旧结构。

## 5. Intake 映射

`mapWrongQuestionIntakeToCase()`：

- 验证 `WrongQuestionIntake` 必填文本、可选文本类型与未知字段；
- `input.studentQuestion` 保存原始 `questionText`，不做 trim 或归一化；
- `input.media` 固定为 `[]`；
- `input.studentContext` 保存原始学生上下文；
- 原始题目、疑问、尝试答案、参考答案、来源分别建立 `user_input` evidence；
- 不写 `statement`、`derivation`、`computedResult`、`verification`；
- 生成 `received` 状态，只有 `intake` stage 为 `completed`；
- 调用现有 domain validator 验证映射结果。

学生 attempt/reference answer 只进入上下文 evidence，不进入解析输入。测试 `WQ-PARSE-09` 明确验证注入“99 kg / 0.99 / 100 m/s²”不会污染题目条件。

## 6. 确定性解析

`parseFrictionPilot()` 仅消费 `input.studentQuestion`：

- 支持规格列出的中英文窄语法：`m=1kg` / `质量为 1 kg` / `A 1.0 kg block`；`μs` / `静摩擦因数` / 英文系数对；`g=9.8`；`F(t)=2t N` / `按 2 N/s 均匀增加`；`水平向右` / `directed to the right`；`粗糙水平面` / `rough horizontal surface`。
- 对同一窄语法追加受控 LaTeX 展示兼容：`\(1.0\,\mathrm{kg}\)`、`\(0.40\)`、`g=9.8\,\mathrm{m/s^2}`、`F(t)=2t\ \mathrm{N}`、`0\sim4\,\mathrm{s}`；只接受 `\mathrm{}`/`\text{}` 与常见 LaTeX 间距命令，不扩展物理语义。
- 每个数值条件包含值、单位、`sourceEvidenceIds` 和来源状态；
- 重复一致值去重，冲突值生成 `CONFLICTING_FIELD` blocking ambiguity；
- 缺失字段生成 `MISSING_REQUIRED_FIELD` blocking ambiguity；
- 不支持单位生成 `UNSUPPORTED_UNIT` blocking ambiguity，不会产生字段；
- 非零截距、二次项或其他 `F(t)=...` 形式返回 `FORCE_FUNCTION_UNSUPPORTED`；
- 斜面、滑轮、弹簧、第二个物体、额外外力、撤力、变化法向力、向左拉力、非零初速度、非 0–4 s 窗口均返回稳定 unsupported 码；
- 固定模型假设 `x0=0`、`v0=0`、`t0=0`、`endTime=4`、`sampleInterval=1/60` 不会静默套用，必须在 UI 显式确认；
- 解析不修改传入 case；确认中的人工修正会追加 `human_correction` evidence，不覆盖原始 evidence。

## 7. Adapter preview

`buildFrictionAdapterPreview()`：

- parser unsupported：直接透传 reason code，不生成 config；
- needs_confirmation：返回 `blockingFields`，不生成 config；
- ready：构造精确 10 字段的 `FrictionThresholdConfig`；
- `μs <= μk` 返回 `COEFFICIENT_ORDER_UNSUPPORTED`；
- 调用现有 `validateFrictionConfig()` 作为最终配置门禁；
- 独立计算 `tc = μs·m·g/k`，仅在 `tc < 4` 时返回 supported，`tc == 4` 与 `tc > 4` 返回 `CRITICAL_TIME_OUT_OF_WINDOW`；
- supported 结果仅为预览，不执行求解。

标准题输出：

```json
{
  "mass": 1,
  "gravity": 9.8,
  "staticFrictionCoefficient": 0.4,
  "kineticFrictionCoefficient": 0.3,
  "forceGrowthRate": 2,
  "initialPosition": 0,
  "initialVelocity": 0,
  "startTime": 0,
  "endTime": 4,
  "sampleInterval": 0.016666666666666666
}
```

## 8. UI 状态

`wrong-question.html` 提供独立输入页和 `index.html` 入口。状态机覆盖：

- `empty`
- `invalid_input`
- `analyzing`
- `needs_confirmation`
- `supported_preview`
- `unsupported`
- `failed`
- `editing`

任意输入变更触发 `EDIT`，立即清除 prior parse/confirmation/preview。确认面板显示可修正字段与五个固定模型假设复选框。所有状态转换由提交、输入、确认、重置等真实事件驱动，无 loading timer。

## 9. 验证命令与真实输出

以下命令在 `/tmp/pv-p2-001`、分支 `feat/wq-01-intake-implementation` 上实际执行。

### 9.1 `npm ci`

```text
added 14 packages, and audited 15 packages in 2s
3 packages are looking for funding
  run `npm fund` for details
found 0 vulnerabilities
EXIT_NPM_CI=0
```

### 9.2 `npm run typecheck`

```text
> tsc -p tsconfig.json
EXIT_TYPECHECK=0
```

### 9.3 `npm test`

```text
# tests 257
# pass 257
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1101.847416
EXIT_TEST=0
```

新增 WQ-01 测试共 43 项：

- `wrongQuestionIntake.test.ts`：6 项；
- `frictionPilotParser.test.ts`：12 项；
- `frictionAdapterPreview.test.ts`：8 项；
- `wq01IntakePageState.test.ts`：9 项；
- `problemSolvingCase.test.ts` 新增 schema 用例：8 项。

### 9.4 `npm run validate:problem-solving-case`

```text
unknown format "date-time" ignored in schema at path "#/properties/createdAt"
unknown format "date-time" ignored in schema at path "#/$defs/verificationReport/properties/verifiedAt"
unknown format "date-time" ignored in schema at path "#/$defs/stageRecord/properties/startedAt"
unknown format "date-time" ignored in schema at path "#/$defs/stageRecord/properties/completedAt"
ProblemSolvingCase Schema: Draft 2020-12 compilation passed
EXIT_SCHEMA=0
```

`date-time` 提示来自 Ajv 未注册 format，基线即以 `strict: false` 忽略；不是本任务错误。

### 9.5 `npm run validate:task-specs`

```text
Task Schema: valid
Embedded examples: 1 valid
Task specifications: 22 valid
Negative validation: 2 invalid samples rejected
Result: PASS
EXIT_TASKSPEC=0
```

### 9.6 `npm run build`

```text
> tsc -p tsconfig.build.json
> node scripts/copy-katex-assets.mjs
copy-katex-assets: 已复制 2 个运行时文件与字体到 dist/vendor/katex
EXIT_BUILD=0
```

### 9.7 Diff 门禁

```text
git diff --check 79d49b...HEAD -> 0
EXIT_RANGE_DIFFCHECK=0
git diff --exit-code 79d49b...HEAD -- tests/golden fixtures/friction -> 0
GOLDEN_DIFF=0
git diff --exit-code 79d49b...HEAD -- src/model src/physics src/render \
  src/friction/solver.ts src/friction/frames.ts \
  src/friction/types.ts src/friction/config.ts -> 0
FORBIDDEN_DIFF=0
```

范围化 diff check 在 Reviewer 首轮审查时曾返回 2（`WQ-01-product-technical-spec.md` 文件末尾多一个空行）；已在 `43e07b4` 删除该空行后复跑为 0。

## 10. 验收矩阵

| AC | 结果 | 证据 |
| --- | --- | --- |
| AC-01 text-only 无需伪造 media | 通过 | `WQ-IN-03`、schema text-only 用例 |
| AC-02 media-only 旧输入有效 | 通过 | `schema accepts legacy media-only ProblemInput` |
| AC-03 text/media 皆空拒绝 | 通过 | `schema rejects ProblemInput with neither text nor media` |
| AC-04 studentContext 类型与 schema 一致 | 通过 | `WQ-IN-03`、`WQ-IN-05`、schema 正反例 |
| AC-05 原文与上下文保留 | 通过 | `WQ-IN-04`、`WQ-PARSE-09`、`WQ-PARSE-11` |
| AC-06 确定性窄语法 | 通过 | `WQ-PARSE-01`、`WQ-PARSE-03`～`07` |
| AC-07 数值含单位与 evidence | 通过 | `WQ-PARSE-01`、statement FieldValue 断言 |
| AC-08 blocking ambiguity 阻止 config | 通过 | `WQ-ADAPTER-02`、`WQ-ADAPTER-03` |
| AC-09 unsupported 稳定码且无 config | 通过 | `WQ-PARSE-08`、`WQ-ADAPTER-04/06/07` |
| AC-10 supported config 通过现有 validator | 通过 | `WQ-ADAPTER-01/05/06` |
| AC-11 不执行 solver | 通过 | `WQ-ADAPTER-08` 源码扫描 |
| AC-12 UI 八状态 | 通过 | `WQ-UI-01`～`09` |
| AC-13 Golden 不变 | 通过 | Golden diff 0 |
| AC-14 typecheck/test/task-spec/build | 通过 | 第 9 节真实输出 |
| AC-15 无新依赖、禁改文件无 diff | 通过 | `package.json`/lock 未改；禁改 diff 0 |

## 11. 与规格的偏差

1. 任务卡原 `context.working_branch` 为 `feat/wq-01-wrong-question-intake`，用户明确指定实际分支为 `feat/wq-01-intake-implementation`。任务卡已按用户指令更新，并在 `approval.notes` 中记录。
2. 任务卡原 `base_branch` 为 `docs/lv-001-01-technical-spec`，但远端分支不存在；实际基线与 PR base 均为 main 上的 DEV-01 合并提交 `79d49b6`。任务卡已更新并在 `approval.notes` 中记录。
3. 为覆盖 UI 八状态且避免 DOM 环境依赖，新增纯 reducer `intakePageState.ts`；DOM 挂载层只做事件绑定与渲染，不改变状态语义。
4. 报告在实现提交之后单独提交；最终代码 HEAD 为 Reviewer 修复提交 `43e07b4`，所有质量门禁均在该代码上复跑。
5. Reviewer 首轮指出 `WQ-01-product-technical-spec.md` 文件末尾多余空行导致范围化 diff check 返回 2；已删除空行并复跑为 0。
6. Reviewer 首轮指出理解阶段 `recognition=not_started` 而 `understanding=completed` 会触发领域校验的 stage order violation；现将 text-only 输入的 recognition 视为逐字透传完成，并新增 domain validator 断言。
7. 用户实测使用 LaTeX 展示（`\(1.0\,\mathrm{kg}\)`、`F(t)=2t\ \mathrm{N}`）时，初版窄语法将其误判为 `FORCE_FUNCTION_UNSUPPORTED`。现扩展受控的 LaTeX 间距/单位展示兼容，不新增物理语义，并以用户原文作为 `WQ-PARSE-12` 回归用例。

除上述事项外，无超出授权范围的代码差异。

## 12. Reviewer 清单与合并判断

独立 Reviewer 首轮结论为 `CHANGES REQUESTED`：核心功能、测试、禁改路径与 Golden 均通过；两个阻塞项为范围化 diff check 失败与报告文件数不实。已通过 `43e07b4` 修复，并把 stage order 潜在不一致一并修正。

复审应重点核对：

1. 范围化 `git diff --check 79d49b...HEAD` 是否确为 0；
2. 报告 18 文件清单是否与最终 diff 一致；
3. `recognition` 改为 `text-passthrough-v1` completed 后，domain validator 是否对 needs_confirmation/ready 两类 case 均通过；
4. `MediaProblemInput.media` 收紧为非空元组后是否仍兼容旧 media-only case；
5. 首轮已确认通过的项目是否保持无回归。

独立 Reviewer 复审结论为 `APPROVED`，同意进入用户合并验收但未自行合并。复审后根据用户实测又补充了受控 LaTeX 展示兼容，并复跑全部门禁（257/257）通过。

**当前判断：等待用户合并验收。尚未合并，也未授权合并。**
