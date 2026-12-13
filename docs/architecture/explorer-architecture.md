# Physics Problem Explorer 技术架构设计

**任务：** PRODUCT-RESET-001
**版本：** v1.0
**基线：** main @ `6d6a7bd`
**状态：** 设计完成，待独立审查；架构验证竖切已实跑
**关联：** `docs/architecture/problem-solving-architecture.md`（LV-001-01-ARCH v0.2）、
`docs/architecture/data-contracts.md`、`docs/architecture/legacy-reuse-matrix.md`

---

## 1. 现状诊断：为什么必须重置

### 1.1 事实

| 指标 | 当前值 |
|---|---|
| `src/` 总行数 | ≈ 18,600 行 / 111 个 `.ts` 文件 |
| 独立案例模块 | 5 个（friction、motion-1d、motion-pursuit、motion-vertical、slider-plank） |
| 独立案例代码量 | 11,037 行（占 59%） |
| 每案例文件骨架 | 16 个文件，结构同构 |
| 教学 ViewModel 实现份数 | 5 |
| 播放控制器实现份数 | 5 |
| 图表渲染器实现份数 | 5 |
| 从题目到求解的完整链路 | **0 条**（`frictionAdapterPreview` 明确不调用 Solver） |

### 1.2 三个结构性问题

**P1｜管线复制，而非参数化。**
每新增一道题，就要复制 `types → solver → events → frames → playback →
teachingViewModel → renderer → chartRenderer → solutionRenderer → casePage`
共 16 个文件约 1,400 行。第 6 道题的边际成本不下降。

**P2｜题目与求解之间缺一跳。**
`src/problem-solving/` 已有 intake、contracts、understanding、adapter preview，
但 preview 的注释写得很清楚：

> `WQ-01 stops here: no solver/frame function is called.`

也就是说：能读懂题、能生成 Solver 配置，但**从未真正算过一次**。
产品的核心价值（可信讲解）恰好落在这一跳上。

**P3｜能力边界不可查询。**
"这个系统会算什么题"目前只能靠读代码回答。没有能力清单、没有适用条件、
没有实现状态、没有验证证据引用。这直接违反 Northstar 的"未经测试的能力不得标记为已验证"。

### 1.3 结论

重置的对象**不是物理引擎**（引擎与解析解是对的，Golden 保护完好），
而是**题目与表达之间的编排层**：

- 把"每案一套管线"换成"一套模板 + 每能力一个适配器"；
- 把"能力"变成可查询、可路由、可拒绝的一等对象；
- 把"从题到算"这一跳补上。

---

## 2. 目标架构

### 2.1 分层

```
┌─────────────────────────────────────────────────────────────┐
│ L7 交付层   HTML 单文件（离线可用，内嵌数据 + KaTeX 子集）      │
├─────────────────────────────────────────────────────────────┤
│ L6 表达层   TeachingTemplate → TeachingViewModel（唯一状态源）  │
│             SceneRenderer（能力私有几何绘制）                  │
├─────────────────────────────────────────────────────────────┤
│ L5 核验层   VerificationReport（量纲/代数/物理约束/独立对照）    │
├─────────────────────────────────────────────────────────────┤
│ L4 求解层   CapabilityRegistry → CapabilityDefinition.solve()  │
│             → SolveResult（统一查询面）                        │
│             ⚑ 调用既有解析 Solver，不重写                       │
├─────────────────────────────────────────────────────────────┤
│ L3 理解层   Recognition → ProblemSpec（带证据与歧义）           │
├─────────────────────────────────────────────────────────────┤
│ L2 录入层   Intake 校验（复用 src/problem-solving/intake/）     │
├─────────────────────────────────────────────────────────────┤
│ L1 引擎层   src/model + src/physics + 各案例解析 Solver（不动） │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 新增目录

```
src/explorer/
  contracts.ts              四份契约的唯一定义处
  registry.ts               能力注册与路由（状态门槛在此强制）
  capabilities/
    sliderPlankFirstCommon.ts   能力适配器（包裹既有 Solver）
  templates/
    twoBodyTimeline.ts          教学模板（不认识具体案例类型）
  spike.ts                  架构验证竖切（MVP-001 完成后删除）
  main.ts                   验证页入口
```

`src/explorer/` 是**编排层**，不是新物理模块。它不实现任何物理公式。

---

## 3. 四大约定的关系

```
ProblemSpec ──route──► CapabilityDefinition ──solve──► SolveResult
     ▲                        │                          │
     │                        │ templateId               │
     │                        ▼                          ▼
ProblemSolvingCase      TeachingTemplate ──────► TeachingViewModel
（已有聚合契约）                                        │
                                                        ▼
                                              SceneRenderer + HTML
```

| 约定 | 一句话职责 | 不做什么 |
|---|---|---|
| `ProblemSpec` | 可求解的最小题目陈述 | 不做识别、不做推导 |
| `CapabilityDefinition` | 声明"我能算什么、不能算什么、验没验过" | 不做展示、不做路由决策 |
| `TeachingTemplate` | 把 `SolveResult` 编排成教学状态 | 不算物理量、不画几何 |
| `TeachingViewModel` | 唯一展示状态源 | 不被任何通道二次修改 |

详细字段见 `docs/architecture/data-contracts.md`。

---

## 4. 关键设计决策

### D1｜复用而非重写 Solver

所有解析 Solver 保持原样，由适配器包裹：

```ts
// src/explorer/capabilities/sliderPlankFirstCommon.ts
import { deriveSliderPlank, stateAt, checkConservation } from "../../slider-plank/solver.js";
import { locateFirstCommonVelocity } from "../../slider-plank/events.js";
```

**验证证据**：适配器输出的 5 项派生量与直接调用 `deriveSliderPlank` 逐项一致（误差 0），
且 `src/slider-plank/` 无任何改动。

### D2｜参数锁死如实声明，不在适配器里绕过

现有 `validateSliderPlankConfig` 把 m、M、μk、g、木板初速全部写死。
适配器**不放松**这些约束，而是把约束提升为 `applicability` 规则：

```ts
{ key: "blockMassKg", equals: 1, label: "滑块质量固定为 1 kg" }
```

后果：题目给 `m = 2 kg` 时，路由阶段直接拒绝并说明原因，
而不是让 Solver 抛错或算出错答案。

**代价**：能力覆盖面窄。**收益**：绝不输出"看起来对"的错答案。
这是 Northstar"物理正确性优先"的直接落地。

### D3｜状态门槛用代码强制，不靠约定

```ts
const SOLVABLE_STATUSES = ["solver_verified", "composable", "production_ready"];
```

`resolve()` 对 `solver_implemented` 及以下一律拒绝，**不提供手动放行参数**。
`eligibleAsDefault` 只有 `production_ready` 才为 true。

### D4｜模板与场景渲染器切分

- 模板承接：HUD、图表、解题步骤、阶段文案、当前事件（约 90% 重复脚手架）
- 场景渲染器承接：该能力的几何绘制（约 10% 真实差异）

**判据**：模板代码中一旦出现 `capabilityId === "..."` 分支，视为契约设计失败。
本次验证的模板 `capabilityIds: []`（不限），已用两个不同能力的 `SolveResult`
结构验证过可复用性。

### D5｜结果层全精度，展示层取整

本次实现中曾把 `durationS` 取整到 6 位小数，导致共速时刻事件匹配失败
（`|Δt| = 3×10⁻⁷ > 1e-9`）。修复方式：结果层保留全精度，`fmt()` 只在渲染时调用。
**这是一条必须写进契约的规则**，因为取整进入物理结果会造成难以定位的边界 bug。

### D6｜播放与 ViewModel 单一状态源

沿用 MOT-003/004/005 已验证的做法：每次渲染一次 `snapshot()`、一个 ViewModel、
所有通道只读。任何通道二次调用 Solver 都会导致"同一时刻两个数值"，
这是 MOT-004 修复过的真实缺陷。

---

## 5. 与既有模块的边界

| 既有模块 | 关系 | 是否允许改动 |
|---|---|---|
| `src/model/`、`src/physics/` | 下层引擎，可选调用 | **否** |
| `src/scene/`、`src/render/` | PHYS-001 专用链路 | **否** |
| `src/friction/`、`src/motion-*/`、`src/slider-plank/` | 能力来源（只读调用） | **否**（本轮） |
| `src/problem-solving/` | 上层契约与录入，被复用 | 仅新增，不改既有字段 |
| `tests/golden/` | 受保护基线 | **否** |
| `src/explorer/` | 本轮新增编排层 | 是（新增） |

**原则**：本轮只做加法。任何"为了架构好看而重构既有模块"的动作都不在范围内。

---

## 6. 架构验证结果（已实跑）

| 验收项 | 方法 | 结果 |
|---|---|---|
| 新架构能调用现有滑块—滑板 Solver | 适配器输出 vs `deriveSliderPlank` 逐项比对 | 5 项派生量误差 0 |
| 守恒不变量复用 | 调用 `checkConservation` | 动量/能量误差均通过 |
| 未修改 Solver | `git status src/slider-plank/` | 无改动 |
| 未修改 Golden | `git status tests/golden/` | 无改动 |
| 不破坏现有案例 | `npm test` | **377 / 377 通过**（原 362 + 新增 15） |
| 参数越界可拒绝 | `m = 2 kg` 的 spec | `OUT_OF_APPLICABILITY`，文案含"滑块质量固定为 1 kg" |
| 未达状态被拦截 | `solver_implemented` 能力 | `CAPABILITY_NOT_VERIFIED` |
| 阻断歧义阻止求解 | `blocking: true` 歧义 | `BLOCKING_AMBIGUITY`，`blockingFields = ["AMB-1"]` |
| HTML 交付可用 | 真实 Chrome 打开验证页 | 渲染 5 读数 / 2 图表 / 5 步骤，无 NaN |

证据：`reports/product-reset-001/PRODUCT-RESET-001-report.md`、
`tests/explorerContract.test.ts`（15 用例）、`tests/e2e/explorerSpike.spec.mjs`。

---

## 7. 演进路径：五个案例如何迁入

**统一原则：先并行验证，后下线旧入口。对照通过前，旧 `casePage` 一行不删。**

| 阶段 | 动作 | 通过标准 |
|---|---|---|
| 阶段 0（本轮） | 契约 + 注册表 + 1 个能力 + 1 个模板 | 377/377 通过，验证页可跑 |
| 阶段 1 | `friction` 迁入（第二能力） | 五步讲解与五图与原工作台数值一致 |
| 阶段 2 | `motion-vertical` 迁入（单体系） | 需要新 `SceneRenderer`，验证槽位设计 |
| 阶段 3 | `motion-1d` 迁入 | 与 vertical 共用场景渲染器 |
| 阶段 4 | `motion-pursuit` 迁入 | 双体无接触分支 |
| 阶段 5 | 共享层提升（`mathRenderer` / `numeric` / `playback` / 图表） | 5 个案例不再各自持有副本 |
| 阶段 6 | 旧 `casePage` 下线 | 需产品负责人批准，且保留独立入口可用性 |

**为什么这么慢**：每次迁移都必须与原工作台做**数值逐项对照**。
架构漂亮但数值漂移，是不可接受的失败。

---

## 8. 架构验收标准

| ID | 标准 | 本轮状态 |
|---|---|---|
| AR-01 | 新架构不改动任何现有 Solver | ✅ |
| AR-02 | 新架构不改动 Golden | ✅ |
| AR-03 | 现有 362 测试继续全绿 | ✅ |
| AR-04 | 能力状态门槛不可绕过 | ✅ |
| AR-05 | 适用条件在路由阶段生效 | ✅ |
| AR-06 | 阻断歧义阻止求解 | ✅ |
| AR-07 | 模板不含能力 ID 分支 | ✅ |
| AR-08 | ViewModel 单一状态源 | ✅ |
| AR-09 | 结果层全精度 | ✅ |
| AR-10 | 拒绝路径有稳定错误码与可读中文原因 | ✅ |
| AR-11 | 每个能力声明 `testEvidenceRefs` 与 `independentReviewRef` | ✅（reviewRef 为 null） |
| AR-12 | 未达 `production_ready` 的能力不作为默认推荐 | ✅ |

---

## 9. 已知不足

| 项 | 现状 | 处置 |
|---|---|---|
| 能力覆盖面窄 | 仅 1 个能力，且参数锁死 | MVP-001 任务包 3 逐个迁入 |
| 无独立物理审查 | `independentReviewRef: null` | 由物理审查任务补齐，不自行填写 |
| 核验层未实现 | 只有 `invariants`（守恒检查） | MVP-001 任务包 2 实现七项核验 |
| 场景渲染器仅 1 个 | 只有双体示意 | 随能力迁入逐个补齐 |
| 无真实 OCR | 验证页用硬编码 intake | MVP-001 任务包 1 接入 provider |
| 验证页是临时物 | `spike.ts` + `explorer-spike.html` | MVP-001 完成后整体删除 |
| 单文件 HTML 打包未做 | 当前依赖 `dist/` 目录 | MVP-001 任务包 4 实现内联打包 |
