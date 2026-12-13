# 数据契约设计（Data Contracts）

**任务：** PRODUCT-RESET-001
**版本：** v1.0
**实现基线：** `src/explorer/contracts.ts`
**关联：** `docs/architecture/problem-solving-architecture.md`（LV-001-01-ARCH v0.2，七层接口）

---

## 0. 为什么需要新的契约层

仓库已有 `ProblemSolvingCase`（DEV-01，`src/problem-solving/contracts/types.ts`，192 行），
它描述**一次错题处理的完整聚合上下文**：识别块、公式块、歧义、推导、核验、呈现。
这份契约是正确的，但它**回答不了"用哪个 Solver 算"**——
它只有 `knowledgeMapping.mechanismCandidates` 和 `solutionPlan.capabilityIds` 两个字符串字段，
没有能力清单、没有适用条件、没有实现状态。

因此本次不新增"另一套题目契约"，而是补上缺的两层：

```
ProblemSolvingCase（已有，聚合上下文，不改）
        │  视图投影
        ▼
   ProblemSpec（新，可求解的最小题目陈述）
        │  路由
        ▼
CapabilityDefinition（新，能力声明 + 适配器）
        │  求解
        ▼
    SolveResult（新，统一结果查询面）
        │  模板
        ▼
 TeachingViewModel（新，唯一展示状态源）
```

**关键设计：`ProblemSpec` 是 `ProblemSolvingCase` 的子集视图，不是竞争契约。**
两者通过 `specId` / `caseId` 关联，不重复存储原题文本与证据。

---

## 1. ProblemSpec

### 1.1 结构

```ts
interface ProblemSpec {
  specId: string;
  schemaVersion: "1.0.0";
  createdAt: string;
  mechanismId: string;        // 引用 docs/domain/physics-mechanism-map.md
  statementText: string;      // 原题文本，逐字保留，不被识别结果覆盖
  quantities: SpecQuantity[]; // 已知条件
  targets: SpecTarget[];      // 所求量
  assumptions: Array<{ key: string; label: string; confirmed: boolean }>;
  ambiguities: SpecAmbiguity[]; // blocking=true 必须阻断求解
  evidence: SpecEvidence[];     // 每个数值的来源
}

interface SpecQuantity {
  key: string;      // 与能力适配器约定的稳定键，如 "blockMassKg"
  symbol: string;   // 高考书写符号，如 "v_0"
  value: number;
  unit: string;
  status: "confirmed" | "inferred" | "ambiguous" | "needs_confirmation";
  evidenceIds: string[];
}
```

### 1.2 设计要点

| 要点 | 理由 |
|---|---|
| `statementText` 只增不改 | 识别结果不得覆盖原题；修正值另记 evidence（沿用 DEV-02 规则） |
| 每个 `quantity` 必带 `evidenceIds` | 学生能追问"这个 0.3 是从图里哪读的" |
| `status` 独立于 `value` | 数值存在 ≠ 可信；低置信度必须 `needs_confirmation` |
| `key` 而非中文名做标识 | 能力适配器按 key 取值，避免中文别名匹配 |
| `ambiguities[].blocking` | 阻断型歧义必须先问学生，不得进入确定性求解 |

### 1.3 与 `ProblemSolvingCase` 的字段映射

| ProblemSpec | ProblemSolvingCase 来源 | 说明 |
|---|---|---|
| `specId` | `caseId` + `":spec"` | 派生，不新增存储 |
| `statementText` | `input.studentQuestion` | 逐字复制 |
| `quantities` | `statement.knownConditions`（`FieldValue[]`） | `FieldValue.status` 语义一致，直接映射 |
| `targets` | `statement.unknownTargets` | 一一对应 |
| `assumptions` | `statement.constraints` + 固定模型假设 | 需补 `confirmed` 标记 |
| `ambiguities` | `statement.ambiguities` | `blocking` 字段已有 |
| `evidence` | `evidence: EvidenceRef[]` | `sourceType` 枚举一致 |
| `mechanismId` | `knowledgeMapping.mechanismCandidates[].mechanismId` | 取已 `reviewed` 的那一个 |

> 映射表是硬约束：`ProblemSpec` 不引入 `ProblemSolvingCase` 里没有的证据语义。

### 1.4 示例

```json
{
  "specId": "WQ-DEMO-01:spec",
  "schemaVersion": "1.0.0",
  "mechanismId": "MECH-03",
  "statementText": "质量 1 kg 的滑块以 5 m/s 的初速度滑上静止的 2 kg 木板……",
  "quantities": [
    { "key": "blockMassKg", "symbol": "m", "value": 1, "unit": "kg",
      "status": "confirmed", "evidenceIds": ["EV-1"] },
    { "key": "kineticFrictionCoefficient", "symbol": "\\mu", "value": 0.3, "unit": "",
      "status": "confirmed", "evidenceIds": ["EV-3"] }
  ],
  "targets": [{ "key": "commonTimeS", "symbol": "t_c", "unit": "s", "description": "首次共速时刻" }],
  "assumptions": [{ "key": "groundSmooth", "label": "木板与地面间光滑", "confirmed": true }],
  "ambiguities": [],
  "evidence": [{ "evidenceId": "EV-3", "sourceType": "formula_recognition",
                 "description": "题干“动摩擦因数为 0.3”" }]
}
```

---

## 2. Capability Definition 与注册表

### 2.1 结构

```ts
interface CapabilityDefinition {
  capabilityId: string;         // CAP-MECH03-TWO-BODY-COMMON-VELOCITY-001
  mechanismId: string;          // MECH-03
  label: string;
  modelVersion: string;         // 与 Solver 的 meta.solver 对齐
  solverKind: "analytic" | "numeric" | "symbolic";
  implementationStatus: ImplementationStatus;
  applicability: ApplicabilityRule[];   // 适用条件（含参数锁死）
  excludedConditions: string[];         // 明确不支持的情形
  testEvidenceRefs: string[];           // 测试/报告路径
  independentReviewRef: string | null;  // null = 尚未独立审查
  templateId: string;
  sceneRendererId: string;
  solve(spec: ProblemSpec): CapabilitySolveOutcome;
}
```

### 2.2 实现状态与准入门槛

沿用 LV-001-01-ARCH 第 6 节枚举，并给出可执行门槛：

| 状态 | 可参与自动求解 | 可作学生默认能力 | 含义 |
|---|:---:|:---:|---|
| `concept_defined` | ✗ | ✗ | 只有概念 |
| `model_specified` | ✗ | ✗ | 模型已定义，无代码 |
| `solver_implemented` | ✗ | ✗ | 有代码，无测试证据 |
| `solver_verified` | ✓ | ✗ | 有测试证据，无独立物理审查 |
| `composable` | ✓ | ✗ | 可与其他能力组合求解 |
| `production_ready` | ✓ | ✓ | 有独立审查记录 |

**代码强制**：`CapabilityRegistry.resolve()` 对 `solver_implemented` 及以下一律返回
`CAPABILITY_NOT_VERIFIED`，不给"手动放行"参数。这是本次重置对"不把未经核验能力标记为
production-ready"的落地方式——不靠约定，靠类型与运行时双重拦截。

### 2.3 适用条件必须如实表达参数锁死

现有 Solver 大量使用"参数写死 + 校验拒绝"的模式：

```ts
// src/slider-plank/config.ts 实际行为
same(config.blockMassKg, 1, "滑块质量 m");
same(config.plankMassKg, 2, "木板质量 M");
same(config.kineticFrictionCoefficient, 0.3, "动摩擦因数 μk");
same(config.gravityMS2, 9.8, "重力加速度 g");
same(config.initialPlankVelocityMS, 0, "木板初速度");
// 仅 initialBlockVelocityMS ∈ [0,10]、步长 0.1
```

适配器必须把这份约束**声明为 `applicability`**，而不是"先声明支持任意参数，再让 Solver 抛错"：

```ts
applicability: [
  { key: "blockMassKg", equals: 1, label: "滑块质量固定为 1 kg" },
  { key: "kineticFrictionCoefficient", equals: 0.3, label: "动摩擦因数固定为 0.3" },
  { key: "initialBlockVelocityMS", min: 0, max: 10, label: "滑块初速度范围 0–10 m/s" },
  ...
]
```

后果是：学生题目若给出 `m = 2 kg`，系统在**路由阶段**就返回
`OUT_OF_APPLICABILITY` 并说明"滑块质量固定为 1 kg"，而不是算出看似正常的错答案。
这是能力边界诚实性的核心。

### 2.4 路由顺序

```
resolve(spec)
  1. 候选能力 = listByMechanism(spec.mechanismId)     // 或显式指定 capabilityId
  2. 状态门槛：剔除 < solver_verified                   → CAPABILITY_NOT_VERIFIED
  3. 阻断歧义：spec.ambiguities.blocking 非空           → BLOCKING_AMBIGUITY
  4. 适用条件：逐条比对 applicability                    → OUT_OF_APPLICABILITY
  5. 返回 { capability, eligibleAsDefault }
  6. 调用 capability.solve(spec)                        → solved | rejected
```

**第 6 步仍可能失败**：路由通过只代表"这个能力理论上管这类题"，不代表"这组参数算得出结果"。
`SOLVE_FAILED` / `MISSING_QUANTITY` 在这一层返回。

---

## 3. SolveResult：统一结果查询面

模板不认识任何具体案例类型，只依赖这个接口：

```ts
interface SolveResult {
  capabilityId: string;
  modelVersion: string;
  durationS: number;
  events: SolveEvent[];                 // 事件（含该时刻读数）
  derived: DerivedItem[];               // 关键量（带 exact 标记）
  invariants: InvariantCheck[];         // 守恒/一致性检查
  series: Array<{ seriesId; label; unit; points: {timeS, value}[] }>;
  sceneStateAt(timeS: number): Record<string, number | string>;
}
```

### 3.1 三条硬规则

| 规则 | 理由 |
|---|---|
| **结果层保持全精度，取整只在展示层** | 本次实现中曾把 `durationS` 取整到 6 位，导致共速时刻事件匹配失败（`|Δt| = 3e-7 > 1e-9`）。取整属于展示决策，不能进入物理结果 |
| `sceneStateAt` 返回能力私有的扁平字典 | 场景渲染器按约定 key 读取，模板不解析业务语义 |
| `invariants` 由 Solver 自带检查提供 | 复用 `checkConservation`，不新写一套"看起来对"的校验 |

### 3.2 `sceneStateAt` 的键约定

以双体相对运动为例：

```json
{ "blockPositionM": 0, "blockVelocityMS": 5, "plankPositionM": 0,
  "plankVelocityMS": 0, "relativePositionM": 0, "frictionMagnitudeN": 2.94,
  "stage": "sliding" }
```

约定：**位置/速度/加速度必须用 `<body><Quantity><Unit>` 命名**，
`stage` 为阶段枚举字符串。这样场景渲染器可以按命名规则批量取值。

---

## 4. Template Contract

```ts
interface TeachingTemplate {
  templateId: string;            // TPL-TWO-BODY-TIMELINE-001
  label: string;
  capabilityIds: string[];       // 白名单；空数组 = 不限
  buildViewModel(result: SolveResult, snapshot: PlaybackSnapshot): TeachingViewModel;
}
```

### 4.1 模板与场景渲染器的职责切分

| 层 | 负责 | 不负责 |
|---|---|---|
| `TeachingTemplate` | 编排：HUD 读数、图表、解题步骤、阶段文案、当前事件 | 不画具体物理图形，不算物理量 |
| `SceneRenderer` | 按 `sceneState` 画该能力的几何图形 | 不算物理量，不改 ViewModel |

**为什么必须切分**：滑块—木板（两个矩形+相对位移）与竖直上抛（单物体+坐标轴+最高点虚线）
的几何表达本质不同，统一抽象会产出比复制更差的代码。模板承接 90% 的重复脚手架，
场景渲染器保留 10% 的真实差异——这是有意的边界，不是抽象不彻底。

### 4.2 一个模板服务多个能力的条件

模板只依赖 `SolveResult` 的统一面，因此以下能力可共用 `TPL-TWO-BODY-TIMELINE-001`：

| 能力 | 共用条件 |
|---|---|
| 滑块—木板首次共速 | 满足（`v₁`、`v₂`、`Δs` 三序列） |
| 追及相遇 | 满足（两体位置/速度序列） |
| 双体碰撞 | 满足（事件为碰撞时刻） |

不满足时新建模板，而不是给模板加 `if (capabilityId === ...)` 分支——
**模板内出现能力 ID 判断，即视为契约设计失败**。

---

## 5. Teaching ViewModel

```ts
interface TeachingViewModel {
  specId: string;
  capabilityId: string;
  templateId: string;
  sceneRendererId: string;
  timeS: number;
  durationS: number;
  playing: boolean;
  speed: number;
  phaseLabel: string;
  currentEvents: SolveEvent[];
  readouts: Readout[];        // HUD
  derived: DerivedItem[];
  charts: ChartSpec[];
  solutionSteps: SolutionStep[];
  sceneState: Record<string, number | string>;
}
```

**唯一状态源规则**（沿用 MOT-003/004/005 已验证的做法）：

1. 每次渲染只调用一次 `snapshot()`。
2. 每次渲染只派生**一个** ViewModel。
3. 场景、HUD、图表、解题说明**全部只读这个 ViewModel**，任何通道不得再调用 Solver。
4. 时间必须钳制在 `[0, durationS]`。

违反第 3 条会导致"同一时刻显示两个不同数值"——这是 MOT-004 已修复过的真实缺陷，
必须在契约层禁止复发。

---

## 6. 照片输入 → HTML 交付的完整数据流

```
[1] 学生上传照片 + 困惑描述
        │  ProblemMediaRef + StudentContext
        ▼
[2] Intake 校验（复用 src/problem-solving/intake/）
        │  ProblemInput
        ▼
[3] Recognition（provider 可替换）
        │  RecognitionResult：textBlocks / formulas / diagramRegions
        │  ⚠ 输出不可信，全部视为不可信输入
        ▼
[4] Understanding → ProblemSpec
        │  quantities + status + evidenceIds
        │  低置信度 → needs_confirmation
        ▼
[5] 学生确认页（必过环节）
        │  逐项确认/修正；修正记为 human_correction evidence
        │  blocking 歧义未消除 → 停在 needs_clarification
        ▼
[6] Capability Registry 路由
        │  → capability + eligibleAsDefault
        │  失败：NO_CAPABILITY / CAPABILITY_NOT_VERIFIED / OUT_OF_APPLICABILITY
        ▼
[7] 确定性求解（调用现有解析 Solver）
        │  SolveResult（含 invariants）
        │  失败：SOLVE_FAILED / MISSING_QUANTITY
        ▼
[8] 核验（LV-001-01-ARCH 第 7 节七项检查）
        │  VerificationReport: passed | failed | inconclusive
        │  只有 passed 才能标记"已核验"
        ▼
[9] Teaching Template → TeachingViewModel
        │  模板按 snapshot 派生
        ▼
[10] HTML 交付
         单文件，离线可用；内嵌 KaTeX 子集与全部数据
         标注：能力状态、模型版本、适用边界、未核验项
```

### 6.1 各步失败语义

| 步 | 失败码 | 学生可见文案要求 |
|---|---|---|
| [2] | `invalid_input` / `unsupported_media` | 说明支持的类型与大小 |
| [3] | `recognition_failed` / `low_confidence` | 指出哪一块看不清，请补拍 |
| [4] | `ambiguous_statement` | 列出歧义点，请学生选 |
| [5] | `needs_clarification` | 保留待确认项，禁止进入求解 |
| [6] | `NO_CAPABILITY` | **明确说"这类题暂不支持"，不猜** |
| [6] | `CAPABILITY_NOT_VERIFIED` | 说明能力存在但未通过验证 |
| [6] | `OUT_OF_APPLICABILITY` | 列出具体越界条件（如"质量固定为 1 kg"） |
| [7] | `SOLVE_FAILED` | 说明数值范围问题，不建议"再试一次" |
| [8] | `verification_failed` | 不输出最终答案，只输出已确认部分 |

### 6.2 时间预算（工程约束）

| 步 | 目标耗时 | 说明 |
|---|---|---|
| [2]–[3] | ≤ 8 s | 单次多模态调用 |
| [4] | ≤ 3 s | 结构化解析（规则+模型） |
| [5] | 学生操作 | 不计入系统耗时 |
| [6]–[7] | ≤ 200 ms | 纯本地解析求解 |
| [8] | ≤ 50 ms | 不变量与量纲检查 |
| [9]–[10] | ≤ 300 ms | 字符串渲染 + 序列化 |

---

## 7. 版本治理

| 对象 | 版本字段 | 变更规则 |
|---|---|---|
| `ProblemSpec` | `schemaVersion` | 加字段不升版；删改字段升 minor |
| `CapabilityDefinition` | `modelVersion` | 与 Solver 的 `meta.solver` 保持一致 |
| `SolveResult` | 随 `modelVersion` | 结构变更必须同步升 `modelVersion` |
| `TeachingTemplate` | `templateId` 内嵌序号 | 结构变更换 ID，不复用旧 ID |
| `ProblemSolvingCase` | `schemaVersion`（已有） | 不动 |

---

## 8. 契约验收清单

| ID | 断言 | 状态 |
|---|---|---|
| DC-01 | `ProblemSpec` 每个 quantity 都有 evidenceIds | 已实现（PR-01） |
| DC-02 | 低置信度字段必须 `needs_confirmation` | 已实现（PR-02） |
| DC-03 | 状态门槛不可绕过 | 已实现（PR-08） |
| DC-04 | 越界条件在路由阶段拒绝 | 已实现（PR-09） |
| DC-05 | 阻断歧义阻止求解 | 已实现（PR-10） |
| DC-06 | 结果层全精度、展示层取整 | 已实现（PR-06） |
| DC-07 | 模板不含能力 ID 分支 | 已实现（PR-07） |
| DC-08 | ViewModel 单一状态源 | 已实现（PR-06） |
| DC-09 | HTML 交付无 NaN/Infinity | 已实现（PR-11） |
| DC-10 | 能力声明如实反映参数锁死与未审查 | 已实现（PR-12） |
