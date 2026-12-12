# LV-001-01 技术规格实施任务分解

- Parent: LV-001-01
- Architecture: docs/architecture/problem-solving-architecture.md
- Contract: specs/problem-solving-case.schema.json
- Status: DEV-01 approved_to_start; DEV-02..DEV-09 not_authorized
- Baseline: main @ 0a80ec1969c9b1a17932d15ddb0879eb9e024daa

## 1. 实施原则

本文件定义 DEV-01 至 DEV-09 的实施任务。根据 2026-12-12 产品负责人批准及独立技术审查意见，仅 DEV-01 获准启动；DEV-02 至 DEV-09 均未授权。每个开发任务必须有独立输入、输出、测试、验收证据和 reviewer。先建立契约与能力边界，再做识别/理解 provider；不得先做端到端大模型黑箱。未验证机制不得进入自动求解。PHYS-001 Golden 与 PHYS-FRICTION-001 回归行为默认冻结。

## 2. 任务依赖图

~~~text
DEV-01 Contract + Schema Validator
   |
   v
DEV-02 Evidence + Provenance
   |
   +-------------------------------+
   |                               |
   v                               v
DEV-03 Capability Registry     DEV-04 Recognition Provider Spike
   |                               |
   +---------------+---------------+
                   v
DEV-05 Problem Understanding
                   |
                   v
DEV-06 Solver Adapter + Routing
                   |
                   v
DEV-07 Independent Verification
                   |
                   v
DEV-08 Presentation Adapter
                   |
                   v
DEV-09 End-to-End Wrong-Question Pilot
~~~

DEV-03 与 DEV-04 可并行研究；DEV-05 依赖 DEV-01/02/04；DEV-06 依赖 DEV-01/02/03/05；DEV-07 依赖 DEV-06；DEV-08 依赖 DEV-07；DEV-09 依赖 DEV-01 至 DEV-08。

## 3. 任务卡

### DEV-01：ProblemSolvingCase 契约与 Schema 验证器

<escape>Status: approved_to_start (2026-12-12 independent review)</escape>

**输入：** 架构文档、ProblemSolvingCase JSON Schema、现有 task.schema.json 治理约定（仅参考，不混用）。

**输出：** TypeScript DTO/types、JSON Schema 自动验证测试、有效/无效 fixture、Schema 版本兼容策略。

**范围：** 只实现数据契约、验证与测试；不接 OCR/LLM、不做 UI。验证字段来源、单位、证据引用、阶段状态和任务终态。JSON Schema 无法表达的跨引用约束由 domain validator 实现。

**验收：** 使用正式 Draft 2020-12 validator 执行验证（仅 JSON.parse 不算）；正向 fixture 通过；缺字段、未知字段、无证据推断、非法状态 fixture 被拒绝；`solved_verified` 缺少 derivation/computedResult/verification/presentation 或 verification 非 passed 时必须拒绝；`solved_with_caveats` 缺少 inconclusive verification 或非空 caveats 时必须拒绝；跨对象 evidence ID 引用、blocking 歧义与阶段顺序由 domain validator 测试；TypeScript strict 与测试通过。

### DEV-02：Evidence 与 Provenance

**输入：** DEV-01 DTO。

**输出：** EvidenceRef/FieldValue provenance API、字段来源追踪与修订版本规则、上游变化导致下游 stale 的单测。

**验收：** 任意推断/识别/计算字段可追溯；人工修正不覆盖原始识别证据；修订上游字段使依赖结果失效。

### DEV-03：Mechanism Capability Registry

**输入：** MAP-001 机制地图与 Crosswalk、当前注册表源码与适用域、DEV-01/02 DTO。

**输出：** 独立 capability registry、机制适用/排除条件/solver 类型/实现状态/测试证据、第一批机制审查报告。

**验收：** mappingStatus 与 implementationStatus 分离；candidate/reviewed 映射不能自动成为可求解能力；未达到 solver_verified 不可进入自动路由；类型声明不能作为实现证据。

### DEV-04：Recognition Provider 技术验证

**输入：** 经授权/合法来源的高中物理题图片样本、RecognitionResult 契约、候选 OCR/多模态 provider。

**输出：** provider 对比与选择建议、文字/上下标/公式/图形/单位/版面误差分类、最小 adapter spike（不接生产 UI）。

**验收：** 题干、公式、图形区域分开评估；关键物理量识别准确率单独统计；不确定性可传递；供应商、成本、数据处理与隐私风险形成记录。

### DEV-05：Problem Understanding

**输入：** DEV-01/02/04。

**输出：** ProblemStatement parser、KnownConditions/UnknownTargets/Constraints/Ambiguities、用户澄清问题接口。

**验收：** 解析已知量、未知量、单位、方向、初始条件和图形约束；歧义阻断求解；每个解析字段带 evidence；使用人工标注样本进行字段级评测。

### DEV-06：Solver Adapter 与 Routing

**输入：** DEV-01/02/03/05。

**输出：** SolverAdapter interface、解析/代数/数值/仿真路由、首批支持机制端到端单测。

**验收：** 只调用 solver_verified 且适用条件满足的 capability；无支持能力返回 unsupported_capability；每步推导保留公式、变量、单位、代入值和 evidence；PHYS-001 与摩擦案例原有回归通过。

### DEV-07：Independent Verification

**输入：** DEV-06 Derivation 与 ComputedResult。

**输出：** VerificationReport、规则集与对照计算测试。

**验收：** 量纲、代数、物理约束、边界条件、数值稳定性逐项可记录；任一硬门槛失败不能 passed；同一模型自我复述不算独立验证；failed/inconclusive 不能标记 solved_verified。

### DEV-08：Solution Presentation Adapter

**输入：** 通过核验的 Derivation/ComputedResult/VerificationReport。

**输出：** SolutionPresentation。

**验收：** 高中考试规范步骤清楚、符号一致、单位完整；展示层不重新计算、不修改公式和数值；动态场景只引用已验证结果；保留 assumptions/caveats。

### DEV-09：真实错题端到端试点

**输入：** 已实现并验证的能力清单、经授权真实错题及标准答案/专家审查、DEV-01 至 DEV-08 交付物。

**输出：** 端到端试点报告、物理正确性/步骤完整性/考试表达/困惑解决程度/继续使用意愿评估、支持范围与失败案例清单。

**验收：** 物理正确性为硬门槛；学生反馈不能抵消物理错误；不要求学生完成无关练习；迁移测试后置，不作为首次使用门槛。

## 4. 全局验收门槛

- Gate A：契约可验证（DEV-01/02）。
- Gate B：能力可路由且有证据（DEV-03/04/05）。
- Gate C：求解可追溯（DEV-06）。
- Gate D：答案可核验（DEV-07）。
- Gate E：表达不篡改物理结果（DEV-08）。
- Gate F：真实错题价值获得证据（DEV-09）。

任何 Gate 未通过，不得跳到后续阶段并宣称完成。

## 5. 当前不应并行启动的工作

不启动全高中机制批量实现、账户/数据库/错题本、学生迁移能力测评系统、全量复杂图形识别、PHYS-001 主循环重构；不把摩擦力案例代码直接抽象成通用求解器。

## 6. 人工决策保留项

1. 第一批可求解机制范围：待独立审查后由产品负责人批准。
2. Recognition provider：待 DEV-04 研究后批准。
3. 图片上传与存储边界：待产品/隐私决策。
4. 物理核验责任人/专家流程：待确认。
5. 是否引入 CAS 或外部计算依赖：待技术研究后批准。