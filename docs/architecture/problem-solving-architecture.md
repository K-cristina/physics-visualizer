# 高中物理通用解题系统技术架构规格

- Spec ID: LV-001-01-ARCH
- Version: 0.2
- Status: draft_for_independent_review
- Baseline: main @ 0a80ec1969c9b1a17932d15ddb0879eb9e024daa
- Scope: 技术规格化，不包含运行时代码实现。

## 1. 目标与非目标

定义从学生错题图片到经过核验的高中物理题解的模块边界、数据契约、调用顺序、错误语义、复用策略和分阶段实施要求。产品入口优先服务学生已经尝试但仍然想不通的题目。

非目标：不批准一次性实现全高中物理；不批准通用大模型直接输出未经核验的最终答案；不批准重构 PHYS-001 或把 PHYS-FRICTION-001 改造成通用求解器；不包含账号、后端存储、错题本、社交、付费、学习迁移测试和参数编辑。

## 2. 基线事实与代码审计

审计基线为 main SHA 0a80ec1969c9b1a17932d15ddb0879eb9e024daa。运行时事实以源码为准；历史验收报告不能替代当前 HEAD 实跑。

| 模块/文件 | 当前事实 | 可复用性与限制 |
|---|---|---|
| src/scene/types.ts | PhysicsScene、几何与初始条件类型 | 类型设计参考；当前围绕斜面/圆弧固定场景 |
| src/scene/sceneConfig.ts | 默认参数、buildScene | 保留现有入口，不作为通用题目构建器 |
| src/scene/validate.ts | 固定场景几何一致性校验 | 校验思想可复用，规则不覆盖通用物理题目 |
| src/model/types.ts | ModelSceneConfig、Body、Geometry、Force、Constraint、Stage、Event | 领域类型参考；force kind 声明 spring/tension/drag 不代表实现 |
| src/model/simulator.ts | 模型主循环、阶段路由、事件定位、RK4 调用 | 保留并逐机制扩展；初始状态构造存在固定 line 几何假设，终止阶段 landed/settled |
| src/model/adapters.ts | PhysicsScene 与 ModelSceneConfig 互转 | 保留兼容桥；当前转换对斜面/圆弧结构有假设 |
| src/model/motions.ts | motion registry | 注册表模式可复用；当前 incline/circular/projectile/none |
| src/model/forces.ts | 力模型实现 | 注册表模式可复用；已注册重力、斜面支持力/摩擦、圆弧支持力 |
| src/model/constraints.ts | 约束模型与圆弧残差工具 | 接口思想可复用；当前 line/circle/ground 特定实现 |
| src/model/events.ts、eventSystem.ts | 事件注册、guard/condition/locate/action | 事件语义可复用；当前五类事件服务 PHYS-001 |
| src/physics/simulator.ts | 公共 simulate 门面 | 保留，不作为题目理解入口 |
| src/physics/integrator.ts | RK4 与数学工具 | 按适用模型复用；并非所有题都需要时间积分 |
| src/render/* | Canvas、帧插值、播放与页面装配 | 回放模式可复用；不承担物理计算或题目解析 |
| src/friction/solver.ts | 固定摩擦案例解析求解 | 仅作案例参考，绑定固定案例条件 |
| src/friction/teachingViewModel.ts | 统一教学 ViewModel | 单一状态源模式可复用，类型绑定 Friction |
| src/friction/solutionSteps.ts | 五步规范解题模型 | 教学表达结构可参考，内容绑定摩擦案例 |
| src/friction/casePage.ts | 独立摩擦工作台装配 | 保留为独立案例入口，不承载通用错题编排 |

### 2.1 已知硬边界

1. PHYS-001 与 PHYS-FRICTION-001 是两条独立链路。
2. PHYS-001 当前不是通用多物体/任意约束求解器。
3. 摩擦案例使用解析求解和独立教学模型，不经过 PHYS-001 通用引擎。
4. 当前应用为纯前端静态应用，无后端、无持久化、无登录。
5. 上传、OCR、公式/图形识别、通用题意解析、通用机制组合求解均未实现。
6. 199/199 单元测试和 103/103 Chrome E2E 是 P2-004-004 分支历史验收记录，不是本规格分支实跑结果。

## 3. 目标模块边界

新增独立 problem-solving application layer。建议目录：

~~~text
src/problem-solving/
  contracts/       # ProblemSolvingCase 与跨层 DTO
  intake/          # 文件/图片输入校验与标准化
  recognition/     # OCR/公式/图形识别 provider 接口
  understanding/   # ProblemStatement 与歧义检测
  knowledge/       # 课程节点、机制候选映射适配
  planning/        # 解题计划与能力路由
  solving/         # 求解器 capability registry 与 adapter
  verification/    # 确定性/独立核验规则
  presentation/    # 与物理结果解耦的题解呈现模型
  orchestration/   # 状态机、任务编排、失败路由
~~~

该目录为目标设计，不表示当前已存在。不要把它们全部塞进 src/model；model 负责物理执行领域，不负责图片识别、自然语言理解或用户流程。

## 4. 七层接口契约

跨层调用使用显式输入/输出对象；不得跨层传递 DOM 节点、Canvas context、模型私有对象或未标注来源的自然语言猜测。每层输出必须携带 caseId、schemaVersion、stageStatus 和 evidenceRefs。

| 层 | 建议接口 | 输入 | 输出 | 失败行为 |
|---|---|---|---|---|
| L1 Intake | validateAndNormalizeInput(input) | 原始图片/文件元数据 | ProblemInput | invalid_input / unsupported_media |
| L2 Recognition | recognizeProblem(input, provider) | ProblemInput | RecognitionResult | recognition_failed / low_confidence |
| L3 Understanding | parseProblem(recognition) | RecognitionResult | ProblemStatement | needs_clarification / ambiguous_statement |
| L4 Knowledge | mapKnowledge(statement, maps) | ProblemStatement | KnowledgeMapping + MechanismCandidates | mapping_incomplete |
| L5 Solving | planAndSolve(statement, mapping, capabilities) | 结构化题目与能力清单 | SolutionPlan + Derivation + ComputedResult | unsupported_capability / solve_failed |
| L6 Verification | verifySolution(case, derivation, result) | 可追溯推导与结果 | VerificationReport | verification_failed / inconclusive |
| L7 Presentation | buildPresentation(verifiedCase) | 通过核验的结果或明确 caveat | SolutionPresentation | presentation_failed |

接口必须采用可替换 provider/adapter，不允许在编排器中写死 OCR 或 LLM 供应商。

## 5. 核心数据契约

正式 JSON Schema 位于 specs/problem-solving-case.schema.json。ProblemSolvingCase 是单次错题处理聚合上下文，不是数据库模型。

- 原始输入不可被识别结果覆盖；修正值应记录为新的确认版本和 evidence。
- 数值必须携带单位；未确认的单位、方向或题意必须标记 ambiguous/needs_confirmation。
- 每个识别、推断、计算字段必须引用来源 evidence。
- 每次层间转换记录 stageStatus；任务状态由 orchestration 管理。
- 模型 confidence 不能替代物理核验。
- 未知字段不得静默流入求解器。

来源类型：user_input、image_region、ocr、formula_recognition、diagram_interpretation、model_inference、human_correction、deterministic_solver、verification_rule。

字段状态：confirmed（有依据）、inferred（模型推断，需证据）、ambiguous（多种合理解释）、needs_confirmation（需确认）、unavailable（无法得到）。

## 6. 物理求解能力路由

机制支持状态不是布尔值。每个 capability 至少包含 mechanismId、modelVersion、applicabilityConditions、excludedConditions、solverKind、implementationStatus、testEvidenceRefs、independentReviewRef。

implementationStatus：concept_defined、model_specified、solver_implemented、solver_verified、composable、production_ready。

只有达到 solver_verified 且满足题目适用条件的 capability，才允许参与自动求解；只有 production_ready 才允许作为面向学生的默认能力。机制地图 candidate/reviewed 不等于 solver 状态。

路由顺序：生成候选知识/机制；检查 verified capability；检查适用/排除条件；生成可追溯 SolutionPlan；调用解析/代数/数值/仿真 adapter；记录公式、变量、单位、代入值和结果。无能力或有歧义时停止确定性求解。

## 7. 物理核验协议

| 检查 | 规则 |
|---|---|
| 输入完整性 | 依赖条件均已确认或明确列为假设 |
| 单位/量纲 | 公式两侧量纲一致，结果单位匹配 |
| 代数一致性 | 代入结果与推导公式一致 |
| 物理约束 | 方向、符号、接触、边界、守恒条件适用 |
| 边界条件 | 初始条件、临界点、分段条件满足 |
| 数值稳定性 | 数值算法收敛且误差在 capability 范围 |
| 独立对照 | 可行时用独立计算路径或另一种物理方法复核 |

VerificationReport 总状态为 passed、failed、inconclusive。只有 passed 可进入 solved_verified。inconclusive 只能明确披露限制；题意歧义必须 needs_clarification。学生满意度、模型自评和文案流畅度不能改变核验状态。

## 8. 任务状态机

聚合对象的顶层 status 与 stages[].status 是两个不同维度，不得互相替代：

- 顶层 status：received、processing，或以下终态之一。
- stages[].status：not_started、running、completed、failed、blocked、stale；每个 stage 对应 intake、recognition、understanding、knowledge、solving、verification、presentation。
- 内部推进顺序：received -> input_validated -> recognized -> understood -> mapped -> planned -> solved -> verified -> presented。input_validated、planned、solved、verified 是编排事件/里程碑，不是独立的 stage 枚举值。
- 终态：solved_verified、solved_with_caveats、needs_clarification、unable_to_solve。

终态约束：
- solved_verified 必须同时具有 derivation、computedResult、verification、presentation，且 verification.status=passed。
- solved_with_caveats 必须具有 verification.status=inconclusive，且 presentation.caveats 非空；不得伪装为已核验答案。
- needs_clarification 必须保留待确认问题/阻断歧义；不得进入 solving。
- unable_to_solve 必须给出稳定错误码和可读原因。
- Schema 负责可表达的结构约束；跨对象 evidence ID 存在性、阶段顺序、阻断歧义与状态转换合法性由 domain validator 强制验证。

只能按依赖顺序推进；重试记录 attemptId；上游字段修订后，下游产物标记 stale；硬门槛失败不得进入 verified presentation；用户确认后从最近有效阶段恢复。

## 9. 题解表达契约

SolutionPresentation 至少包含 finalAnswer、reasoningSteps、equations、assumptions、visualizations（可选）、caveats、verificationSummary。表达层只能格式化和解释已核验 Derivation，不得更改数值、公式、方向、研究对象或机制选择。需变更时退回 L5/L6。

## 10. 现有代码复用矩阵

| 目标能力 | 复用来源 | 复用方式 | 禁止做法 |
|---|---|---|---|
| 物理场景表达 | src/model/types.ts | 新 adapter 映射到 ModelSceneConfig | OCR 直接生成 ModelSceneConfig |
| 确定性仿真 | src/model/simulator.ts、src/physics/simulator.ts | 仅对已验证适用机制调用 | 当作任意题求解器 |
| 机制注册 | src/model/* registries | 定义适用域和测试后扩展 | 只加 kind 字符串就宣称支持 |
| 回放可视化 | src/render/* | 从已核验结果派生只读展示数据 | render 层计算物理 |
| 摩擦案例 | src/friction/* | 复用 VM、事件边界、精确数值设计经验 | 将 Friction 类型当通用契约 |
| 五步表达 | src/friction/solutionSteps.ts | 抽象 reasoning step presentation | 复制固定摩擦文案 |
| 知识地图 | docs/product/curriculum-knowledge-map.md 等 | 用稳定节点 ID 定位 | candidate crosswalk 当已验证能力 |

## 11. 安全与可靠性

- 图片/OCR/LLM 输出均视为不可信输入。
- 公式与自然语言必须结构化解析和校验后才能进入计算模块。
- 禁止 eval 或执行模型生成代码。
- 外部 provider 通过 adapter 隔离，记录 provider/model/version。
- 文件类型、大小、页数和解析资源限制必须设置；具体阈值 TBD。
- 保留原始图片与识别区域证据；人工修正不得覆盖原始 OCR。
- 错误必须有稳定 code、stage、retryable 和 userMessage。

## 12. 架构验收标准

- AC-01 七层输入/输出边界明确。
- AC-02 Schema 可由 JSON Schema Draft 2020-12 validator 解析。
- AC-03 派生值可追溯到 evidence。
- AC-04 题目歧义能阻断确定性求解。
- AC-05 mappingStatus 与 implementationStatus 分离。
- AC-06 未达到 solver_verified 的机制不会进入自动路由。
- AC-07 核验失败不能生成 solved_verified。
- AC-08 表达层不能修改推导结论。
- AC-09 PHYS-001 Golden 与 PHYS-FRICTION-001 行为不受影响。
- AC-10 任务可独立实现、测试和审查。

## 13. 未决项

OCR/多模态供应商、CAS/符号计算依赖、图片大小/页数/存储、后端与账号、第一批题目/机制范围、物理专家核验责任人均待单独研究和批准。