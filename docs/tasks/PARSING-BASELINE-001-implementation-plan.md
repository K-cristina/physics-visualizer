# PARSING-BASELINE-001 · 实现方案（编码前提交）

**状态：** implementation_plan  
**关联 Issue：** #66  
**关联任务卡：** `docs/tasks/PARSING-BASELINE-001.md`  
**基线提交：** `d4b674852ce4796a9951147a58b976fa2def861b`（main）  
**数据集：** `datasets/mvp-001-gate-001/manifest.json`，31 条 `parsingEligible=true`，来源 commit `58f54c3ced6b70b23ce2056b2d3400ec2a6d8a39`

---

## 1. 审查结论：复用边界

| 现有资产 | 结论 | 本任务用法 |
|---|---|---|
| `src/problem-solving/contracts/types.ts` 的 `ProblemSolvingCase` | 唯一权威题目案例契约 | **不新建第二套**；预测结果作为 `extensions.parsingBaseline` 附着，不新增顶层字段 |
| `contracts/validate.ts` | 域校验（证据引用、阶段顺序、歧义阻断） | 解析结果不触碰 solving/verification 阶段；不绕过校验 |
| `intake/wrongQuestionIntake.ts` | 文本 DTO + 逐字保留 | 复用「原文 byte-for-byte 保留」纪律；预测中的 `questionText` 直接取 manifest 原文，不清洗
| `understanding/frictionPilotParser.ts` | WQ-01 摩擦试点专用，硬编码 7 字段与不支持规则 | **不替换、不重构**；新 parser 放在独立目录，仅共享 `FieldValue`/`EvidenceRef` 类型语义 |
| `src/solver/`、`tests/golden/`、`workbench` | 受保护 | 零改动 |

新增解析层只做「题目文本 → 结构化候选字段 + span」，不做物理理解、不调用 Solver、不产生数值结论。

## 2. 输出契约与 span 口径

- 输出文件：`datasets/parsing-baseline-001/predictions.jsonl`，一行一题，31 行。
- 每条记录绑定 `sampleId` 与 `parserVersion`（`deterministic-text-v0.1.0`）。
- **span 统一使用 UTF-16 code unit**（与 JS `String.prototype.slice` / `RegExp.exec().index` 一致）：`{ start, end, text }`，`end` 为开区间；不跨行做隐式空格插入。
- 每个提取字段必须有 `sourceSpan`，或在 `status` 中明确 `unavailable` / `no_span` 并给出原因：
  - `no_span_reason: "not_present_in_text"`：字段在原文中不存在；
  - `no_span_reason: "metadata_only"`：仅来自 manifest 元数据（如图示标记），无原文位置；
  - `no_span_reason: "inlined_diagram"`：信息在 SVG/图像中，文本转录不含。
- 保留原文 Unicode：上下标（`₀₁²³⁻⁸`）、希腊字母、`√`、`×`、`Ω`、`Δ`、全角括号与标点、`°`、`→`，不做 NFKC 归一化写回原文。

## 3. 字段抽取规则（deterministic，无模型/无网络）

| 字段 | 规则要点 | 防误报约束 |
|---|---|---|
| `stem` / `questionText` | 取 manifest `questionText` 原文；题干为第一个选项/小问标签之前的片段 | 不做不可逆清洗；选项/小问边界只做切分，不改字 |
| `options[]` | 识别 `A.` `B.` `C.` `D.` 标签，保留标签、文本、span；按下一个选项标签或小问标签截断 | **选项编号不得进入 `subQuestions`**；标签必须满足行首/空白/括号后 + 字母 + `.`／`．`；`A、C两点` 这类正文不是选项 |
| `quantities[]` | 数值：可选正负号、整数/小数、科学计数法（`7.0×10⁻⁸`、`2.04×10⁵`）、`½`、根式如 `2√21`；保留 `rawText` 与 `span`；给规范化候选值 | 正负号只在数值紧邻位置生效；`n₁`、`A₁` 的下标数字不单独抽成数量；核素上标（`⁴₂He`）标为 transcription/nuclear 候选，不解释为物理量数值 |
| `unitCandidates[]` | 受控词表 + 紧邻数值窗口：`m`、`cm`、`s`、`kg`、`N`、`J`、`Pa`、`K`、`V`、`A`、`Ω`、`THz`、`m/s`、`m/s²`、`cm²`、`cm³`、`Ω·m` 等 | 普通字母（`a`、`b`、`O`、`D`、`U`、`R`、`G`、`B`）不得独立判为单位；仅在数值右侧受控窗口内且未被 option/subquestion 占用时才算候选；`m` 紧跟 `3` 且上下文为“质量为”时只报歧义不确认 |
| `formulaSpans[]` | 用有限 grammar 抓候选：`sin37°=0.6`、`E_p=½kΔx²`、`v₀=2√21 m/s`、`⁴₂He+⁹₄Be→X+¹₀n`；记录 method=`equation|reaction|candidate` | 不跨标点、不跨选项/小问边界、不跨换行扩张；单个 `=` 或普通变量名不构成公式；`=` 右侧空白占位只作为 candidate span |
| `subQuestions[]` | 半角/全角括号序号 `(1)`、`（2）` 与 `①`；label、text、span | 选项标签 `A.`–`D.` 一律不进入；若小问序号出现在选项文本内（如选项内容含 `(1)`）则跳过该候选并记 warning |
| `diagramReferences[]` | 文本线索“如图”“图像”“图1”“图线”“指针位置如图”“表格”，并合并 manifest 的 `diagramReferenced`/`inlineDiagramAvailable`；区分来源 | 不把“如图”文本线索当成图像内容；manifest 元数据与文本线索分别记 source |
| `warnings[]` | 转录疑点（`vF`/`FN` 未下标、`ΔΕ` 混用希腊/拉丁）、占位符 `___`、依赖上文“上题中”、图示依赖、单位歧义、span 冲突 | 不因 warning 改写原文；warning 不等于错误 |

**Span 口径：** 全部使用 **UTF-16 code unit**（与 JavaScript `string.slice` / `RegExp.exec().index` 一致），区间左闭右开。每个字段输出 `span: { start, end, text }` 或 `span: null` + `spanStatus: "unavailable"`，并在预测文件 schema 中写明 `spanUnit: "utf16-code-unit"`。下标/上标 Unicode 字符按实际 code unit 计位，不做 NFC/NFKC 归一化，避免改变原文偏移。

## 数据来源与不变量

- 输入固定为 `datasets/mvp-001-gate-001/manifest.json` 中 31 条 `parsingEligible=true` 记录；sampleId 一一对应，无静默丢题。
- `questionText` 逐字保留，清洗只用于识别，不写回预测；不使用 `referenceAnswer` 参与任何规则或阈值。
- 固定来源 commit `58f54c3ced6b70b23ce2056b2d3400ec2a6d8a39` 写入每条预测与报告，来自 manifest 记录，不声称本地已拉取该 blob。
- 31 条均标记 OCR 不可评，报告不得写成 OCR 或识别准确率。

## 复用边界（不建第二套 ProblemSolvingCase）

- 复用 `src/problem-solving/contracts/types.ts` 的 `ProblemSolvingCase`、`FieldStatus`、`EvidenceSourceType`、`ProblemAmbiguity`。
- 新解析器位于 `src/problem-solving/parsing/`，作为 `understanding` 阶段的可解释文本基线；对外只返回 `ParsingPrediction` 评测结构，不生成新的案例顶层契约。
- 提供 `toParsingExtension(prediction)` 把字段挂到 `ProblemSolvingCase.extensions["parsingBaseline"]`，并给出 `attachParsingToCase()` 示例测试；证据引用仍走 `case.evidence` + `sourceEvidenceIds`，`sourceType="user_input"`。
- 不替换、不重构 `src/problem-solving/understanding/frictionPilotParser.ts`；两者并列，摩擦案例仍走原路径。
- 不修改 Solver、Golden、workbench、`src/friction/**`、`src/slider-plank/**`、任何既有物理能力。

## 文件影响清单（全部新增，除 package.json 一处 script）

| 路径 | 类型 | 说明 |
|---|---|---|
| `src/problem-solving/parsing/types.ts` | 新增 | 预测/字段/span 契约 |
| `src/problem-solving/parsing/textParser.ts` | 新增 | 确定性规则解析器 |
| `src/problem-solving/parsing/index.ts` | 新增 | 导出与 `attachParsingToCase` |
| `tests/parsingBaseline.test.ts` | 新增 | 数值/单位/公式/选项/多问/Unicode 偏移/契约复用测试 |
| `scripts/run-parsing-baseline.mjs` | 新增 | 31 题批量运行 + 自检 + JSONL 写盘 |
| `scripts/report-parsing-baseline.mjs` | 新增 | 分层覆盖率/歧义/失败样例报告生成 |
| `datasets/parsing-baseline-001/predictions.jsonl` | 新增产物 | 31 行预测，绑定 sampleId/parserVersion |
| `datasets/parsing-baseline-001/gold/annotation-template.jsonl` | 新增产物 | 4 题空标注模板，groundTruth 为 null，明确未人工核验 |
| `reports/parsing-baseline-001/baseline-report.md` | 新增产物 | 完整评测报告 |
| `package.json` | 修改 | 新增 `baseline:parsing` / `baseline:parsing:report` 命令 |

## 评测口径

- **全量 31 题**：只报告字段覆盖率、样本可解析率、字段数、歧义/警告数、按题型/模块/图示/多问分层。
- **人工 gold**：Issue #66 明确要求“准备标注模板/空值结构，但不要伪造人工标注或准确率”。因此本轮**只生成 4 题空模板**，不填写 groundTruth、不计算准确率、不声明达标；任务卡中“至少 4 条人工 gold 完成核验”记为未完成，需人工执行。
- **字段覆盖率不是准确率**：报告中分节陈述，禁止把覆盖率换算为 accuracy。
- 运行命令：`npm run baseline:parsing`、`npm run baseline:parsing:report`、`npm run typecheck && npm test && npm run build`。

## 已知预期误报/漏报（实现后逐条核对）

1. `3m`（ZJPHY-007/C02 中“质量为3m”）既可能是 3 米也可能是 3 倍质量符号，规则只报单位歧义。
2. `vF`、`FN`、`v_B`、`F_N` 转录未统一下标，公式 span 捕获但记 warning。
3. `ΔΕ`（ZJPHY-022）希腊 epsilon 与拉丁 E 混用，保留原文并记 warning。
4. `2√21 m/s`（C02）根式数值需作为单字段，不能拆成 2 和 21 两个独立量。
5. `⁴₂He`、`¹²₆C` 核素上下标数字不应被当成独立数值字段。
6. 选项 `A.0` 的标签 A 与数值 0 需分离，0 不得丢失。
7. ZJPHY-019 的双层结构（①②小问 + 各自 A/B/C/D）需分层保留，选项不得混入小问。
