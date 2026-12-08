# Step P0.5 契约对齐报告

日期：2026-12-08

## 1. 范围

按《Physics Scene Parser V1.0》§4 / §5 把 `ProblemIR` 从"解析中间态"升级为**对外契约**。本步只改 `src/problem/`，不改物理内核、PHYS-001 场景、仿真入口与页面。

改动文件：

- `src/problem/types.ts`（重写）
- `src/problem/validate.ts`（重写）
- `tests/milestoneP-step0.test.ts`（更新 + 扩充）

## 2. 契约定位

用户拍板：`ProblemIR` 是对外契约，一套 schema 走到底，不再引入 `ProblemIR → Scene Schema` 映射层。

命名采用 TypeScript camelCase，语义与文档 §5 一一对应：

| 文档 §5 字段 | ProblemIR 字段 |
| --- | --- |
| `schema_version` | `schemaVersion` |
| `scene_id` / `question_id` | `sceneId` / `questionId` |
| `known_parameters` | `givens` |
| `objects` | `bodies` |
| `requested_outputs` | `targets` |
| `output_spec` / `parse_meta` | `outputSpec` / `parseMeta` |
| `validation` / `status` | `validation` / `status` |

对外 JSON 直接序列化本结构，`bodies` 沿用项目既有的"单物体扁平 + `body.id` + `bodies[]` 扩展位"约定，与引擎 `ModelSceneConfig.bodies` 对齐。

## 3. 新增字段

- **顶层标识**：`schemaVersion`（固定 `"1.0"`）、`sceneId`、`questionId`
- **状态机**（§6.4）：`status`，取 `parsing / parsed / needs_confirmation / missing_information / validation_failed / ready_for_simulation`
- **校验结果**（§5.1 / §8.4）：`validation`，含四个布尔项与 `issues[]`
- **空间关系**（§4.4）：`relations[]`，`type` 覆盖文档全部 10 种关系 + `connected_geometry`；`contactSide` 与引擎 `ModelConstraintDef.side` 对齐（`unilateral-inner / unilateral-outer / bilateral`）
- **约束与受力**（§4.5 / §4.6）：`constraints[]`、`forces[]`，Parser 只识别，不填支持力大小
- **初始条件与阶段**（§4.7 / §4.8）：`initialConditions[]`、`motionStages[]`
- **候选事件**（§4.9）：`candidateEvents[]`，`verification` 强制 `pending_physics`
- **未知量**（§6.2）：`unknowns[]`，含 `field / reason / importance / questionToUser`
- **结构化假设**（§6.3）：`assumptions[]`，含 `field / value / reason / sourceType`
- **来源追溯**（§4.2 / §5.3）：`Quantity` 增加 `sourceType`、`confidence`、`rawText`、`span`、`sourceRegion(page/bbox)`
- **单位双保留**（§5.2）：`value + unit`（标准化）与 `rawValue + rawUnit`（原始）并存

## 4. 关键设计决策

### 4.1 结构校验与完整性评估分离

- `validateProblemIR()` 只检查 schema 合法性与内部引用一致性，**不因信息不全而抛异常**；
- 新增 `assessProblemIR()` 负责完整性评估，输出 `{ status, unknowns, issues }`。

这修正了 P0 阶段"缺 `h` 直接抛错"的做法：现在缺参数会产出 `status = missing_information` 和 `unknowns`，与文档 §6 一致。P0-2 测试语义保留为"检测到缺 `h`"，但断言对象改为 `assessProblemIR()`。

### 4.2 一致性约束

- `status = ready_for_simulation` 时不允许存在 `importance = required` 的未知量；
- `relations[].sourceId / targetId`、`constraints[].objectId / geometryId`、`forces[].targetObject` 等必须引用已存在的 body / geometry id；
- `candidateEvents[].verification` 只能是 `pending_physics`，防止 Parser 把"可能脱离"写成已发生事件。

### 4.3 引擎能力边界

`connected_by_rope`、`connected_by_spring` 等关系在契约里**只预留枚举，不声称引擎支持**。识别出这类关系时写入 `parseMeta.warnings`，等待 P3 之后新增物理模型。首期需要的 `contacts / lies_on / connected_geometry` 已有引擎支撑。

## 5. 验证结果

| 项目 | 结果 |
| --- | --- |
| `npm run typecheck` | 通过 |
| `npm run build` | 通过 |
| `npm test` | **58/58 通过，0 失败** |
| 原 P0 测试 | 5/5 语义保留 |
| 新增 P05 测试 | 5/5 通过 |
| PHYS-001 golden | 逐字节一致，`ceeea14e…` |
| 帧数 / 事件数 | 3336 / 4，未变 |

新增测试覆盖：

- P05-1：关系 side 与引擎对齐、非法引用拒绝
- P05-2：状态与 required 未知量一致性
- P05-3：单位原值双保留与图片 bbox
- P05-4：候选事件验证状态
- P05-5：绳关系预留且不伪装成已支持

## 6. 本步未做

- 题干解析器（P1）
- `ProblemIR → ModelSceneConfig` Builder（P2）
- LLM adapter、图片输入、后端 API（P3）
- 绳 / 弹簧 / 多物体的物理模型（超出首期）
- 30 题标注集与准确率验收（P4）

## 7. 下一步

P1：定义 `ProblemParser` 接口并实现规则版解析器，输出必须通过 `validateProblemIR()`，缺失信息写入 `unknowns`，由 `assessProblemIR()` 决定状态。

当前变更尚未提交 Git。
