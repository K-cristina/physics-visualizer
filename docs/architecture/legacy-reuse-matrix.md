# 现有代码复用矩阵（Legacy Reuse Matrix）

**任务：** PRODUCT-RESET-001
**版本：** v1.0
**基线：** main @ `6d6a7bd56257be00a5ae3f328ea5abd3ab9db411`
**用途：** 明确新架构（Physics Problem Explorer）对现有资产的取用方式，防止"重置"变成"重写"。

---

## 1. 判定口径

| 判定 | 含义 | 迁移成本 |
|---|---|---|
| **A 直接复用** | 不改一行即可被新架构调用 | 0 |
| **B 适配复用** | 需要写适配器或提升为共享模块，物理逻辑不动 | 低 |
| **C 参考设计** | 只借鉴结构与语义，代码不迁移 | 中 |
| **D 不复用** | 与新架构冲突，仅保留为独立入口 | — |

关键约束（来自任务禁止事项）：不重写现有物理引擎、不修改现有 Solver、不修改 Golden。
因此所有"复用"必须是**调用或包裹**，不允许"改进式重写"。

---

## 2. 仓库现状量化

`src/` 合计约 **18,600 行**、111 个 `.ts` 文件：

| 模块 | 文件 | 行数 | 性质 |
|---|---:|---:|---|
| `src/friction/` | 20 | 4,280 | 独立案例（PHYS-FRICTION-001） |
| `src/motion-pursuit/` | 16 | 2,077 | 独立案例（MOT-003） |
| `src/motion-vertical/` | 16 | 1,972 | 独立案例（MOT-005） |
| `src/model/` | 9 | 1,919 | 通用物理引擎 |
| `src/problem-solving/` | 8 | 1,886 | 错题解题应用层 |
| `src/slider-plank/` | 13 | 1,422 | 独立案例（PHYS-SLIDER-PLANK-001） |
| `src/motion-1d/` | 16 | 1,286 | 独立案例（MOT-004） |
| `src/render/` | 6 | 868 | 通用渲染与回放 |
| `src/problem/` | 3 | 542 | 旧题目输入校验 |
| `src/scene/` | 3 | 251 | 固定场景构造 |
| `src/physics/` | 3 | 155 | 公共仿真门面 |

**核心诊断：5 个独立案例共 11,037 行，占 `src/` 的 59%。**

这 5 个案例的目录结构几乎完全同构，每个都自带一套：

```
types.ts  numeric.ts  config.ts  solver.ts  events.ts  frames.ts
playback.ts  teachingViewModel.ts  notation.ts  parameterEditor.ts
parameterControls.ts  renderer.ts  chartRenderer.ts  solutionRenderer.ts
casePage.ts  main.ts
```

也就是说：**每新增一道题，就复制一次整条管线。** 这正是重置要解决的问题——
不是物理算错了，而是"第 6 道题会再复制 1,400 行"这件事不可持续。

---

## 3. 逐模块复用矩阵

### 3.1 通用物理引擎层

| 现有资产 | 能力 | 判定 | 复用方式 | 禁止做法 |
|---|---|---|---|---|
| `src/model/simulator.ts` | 模型主循环、阶段路由、事件定位、RK4 调用 | **A** | 通过 `runModelSimulation()` 原样调用 | 为适配新题改写主循环 |
| `src/model/motions.ts` / `forces.ts` / `constraints.ts` / `events.ts` | 运动/力/约束/事件注册表 | **A** | 新增注册项而非改既有实现 | 只加 `kind` 字符串就宣称支持 |
| `src/physics/integrator.ts` | RK4 与向量工具 | **A** | 直接调用 | 复制一份到新目录 |
| `src/scene/sceneConfig.ts` | `buildScene()` 固定场景 | **C** | 仅作 `ModelSceneConfig` 构造参考 | 当作通用题目构建器 |
| `src/physics/simulator.ts` | 公共 `simulate()` 门面 | **C** | 保留既有入口 | 让题目理解层直接调它 |

> 引擎层不动。新架构是**在引擎之上加一层编排**，不是替换引擎。

### 3.2 解析求解层（新架构的主力）

| 现有资产 | 能力 | 判定 | 复用方式 | 禁止做法 |
|---|---|---|---|---|
| `src/slider-plank/solver.ts` | `deriveSliderPlank` / `stateAt` / `checkConservation` | **A** | 能力适配器直接 import 调用 | 改参数锁死校验以"扩展"能力 |
| `src/slider-plank/events.ts` | `locateFirstCommonVelocity` | **A** | 同上 | 重写事件定位 |
| `src/friction/solver.ts` | 静摩擦临界解析解 | **A** | 同上（第二能力） | 把摩擦类型当通用契约 |
| `src/motion-vertical/solver.ts` | 自由落体/竖直上抛解析解 | **A** | 同上（第三能力） | 继续复制 casePage |
| `src/motion-1d/solver.ts` | 一维匀变速 | **A** | 同上 | — |
| `src/motion-pursuit/solver.ts` | 追及相遇 | **A** | 同上 | — |
| `src/*/numeric.ts` | 尺度感知容差 | **B** | 提升为 `src/shared/numeric.ts` 后共用 | 各案例继续各写一份 |

**这是重置最大的收益点：5 个解析 Solver 全部可零改动接入能力注册表。**
本次架构验证已用 `slider-plank` 证明（见第 5 节）。

### 3.3 教学表达层（重复最严重，必须收敛）

| 现有资产 | 能力 | 判定 | 复用方式 |
|---|---|---|---|
| `src/*/teachingViewModel.ts` × 5 | 单一状态源模式 | **C** | 抽成一个泛型 `TeachingViewModel`，5 份具体类型退役 |
| `src/*/playback.ts` × 5 | 播放/暂停/倍速/逐帧/事件跳转 | **B** | 抽成泛型 `PlaybackController<TResult>`，行为等价 |
| `src/*/chartRenderer.ts` × 5 | 折线图 + 共享游标 | **B** | 抽成数据驱动图表（输入 `ChartSpec`） |
| `src/*/solutionRenderer.ts` × 5 | 五步规范解题 HTML | **B** | 抽成模板槽位，内容由能力提供 |
| `src/friction/mathRenderer.ts` | KaTeX 安全渲染（白名单/strict/trust:false/降级） | **B** | **提升为 `src/shared/mathRenderer.ts`**，全部能力共用 |
| `src/friction/exactValue.ts` + `numericFormatter.ts` | 精确值来源追溯、`≈` 标记 | **B** | 提升为共享数值表达层 |
| `src/*/renderer.ts` × 5 | Canvas 场景绘制 | **D**（部分 C） | 由 `SceneRenderer` 槽位逐能力实现，不强行统一 |

**为什么 `renderer.ts` 不统一**：滑块—木板（两个矩形）与竖直上抛（单物体+坐标轴）的
几何表达本质不同，强行抽象会产出比复制更糟的代码。模板契约把它留成**能力私有槽位**，
这是有意设计，不是遗漏。

### 3.4 题目理解与应用层

| 现有资产 | 能力 | 判定 | 复用方式 | 限制 |
|---|---|---|---|---|
| `src/problem-solving/contracts/types.ts` | `ProblemSolvingCase` 聚合契约 | **A** | `ProblemSpec` 作为其**子集视图**，不另起炉灶 | 不得删改既有字段 |
| `src/problem-solving/contracts/validate.ts` | 跨对象 evidence/阶段校验 | **A** | 直接复用 | — |
| `src/problem-solving/intake/*` | 文本优先录入、校验、映射 | **B** | 增加 media 分支 | 不得绕过校验 |
| `src/problem-solving/understanding/frictionPilotParser.ts` | 单题型结构化解析（769 行） | **C** | 作为"理解层 adapter"的样板 | 把摩擦专用解析当通用解析器 |
| `src/problem-solving/solving/frictionAdapterPreview.ts` | 生成 Solver 配置但**不执行求解** | **B** | 补上"执行"这一步，即接上能力注册表 | 停留在此层就宣称"已打通" |

> **关键缺口**：`frictionAdapterPreview` 注释明确写着
> "WQ-01 stops here: no solver/frame function is called"。
> 也就是说，现有代码**从未真正从题目跑到求解结果**。
> 本次重置的核心交付，就是把这一跳补上。

### 3.5 回归与验收资产

| 现有资产 | 判定 | 说明 |
|---|---|---|
| `tests/golden/PHYS-001-baseline.json` | **不动** | 3336 帧 / 4 事件，sha256 `ceeea14e…`；新架构不得触碰 |
| `tests/*.test.ts`（37 个文件，362 用例） | **不动** | 新架构必须让它们继续全绿 |
| `tests/e2e/*.spec.mjs`（9 个 spec） | **不动** | 现有案例浏览器验收继续有效 |
| `npm run validate:task-specs`（24 valid） | **A** | 新任务卡继续走同一 schema 校验 |

---

## 4. 五个独立案例的处置

| 案例 | 处置 | 理由 |
|---|---|---|
| `slider-plank` | **首个迁移对象** | 解析解干净、有守恒不变量、结构最接近"双体相对运动"通用形态 |
| `friction` | 第二迁移对象 | 有完整教学表达（五步+五图+精确值），是模板槽位的样板 |
| `motion-vertical` | 第三 | 单物体竖直运动，验证"单体系"场景渲染器 |
| `motion-1d` | 第四 | 与 vertical 高度同构，可合并场景渲染器 |
| `motion-pursuit` | 最后 | 双体但无接触，验证"无相互作用"分支 |

**迁移方式统一为**：保留原模块不动 → 新增能力适配器 → 模板渲染结果与原工作台做数值对照
→ 对照通过后才考虑下线原 `casePage`。**在对照通过之前，原案例一行都不删。**

---

## 5. 架构验证已取得的复用证据

本次已在 `src/explorer/` 完成竖切验证（详见 `reports/product-reset-001/`）：

| 证据 | 结果 |
|---|---|
| 直接调用 `deriveSliderPlank` / `stateAt` / `locateFirstCommonVelocity` | 5 项派生量与直接调用**逐项一致**（误差 0） |
| 复用 `checkConservation` 作为不变量检查 | 动量误差、能量误差均通过 |
| 未修改 `src/slider-plank/` 任何一行 | `git status` 该目录无改动 |
| 未触碰 Golden | `tests/golden/` 无改动 |
| 全量回归 | **377 / 377 通过**（原 362 + 新增 15） |

---

## 6. 复用收益估算

| 项 | 现状 | 迁移后 |
|---|---:|---:|
| 新增一个解析能力所需代码 | ~1,400 行（复制整套管线） | 目标 ≤ 300 行（适配器 + 场景渲染器） |
| 教学表达通道实现份数 | 5 份 | 1 份模板 |
| KaTeX 渲染入口 | 1 份（但位于 `friction/` 内，语义上被案例独占） | 1 份共享模块 |
| 播放控制器实现份数 | 5 份 | 1 份泛型 |
| 物理 Solver 改动 | — | **0 行** |

估算依据：`slider-plank` 13 文件 1,422 行中，`solver/events/config/types` 约 500 行是
不可压缩的物理内核；其余约 900 行是管线脚手架，由模板承接。

---

## 7. 明确不复用的外部思路

| 来源 | 不复用项 | 原因 |
|---|---|---|
| MrAwU | 自研 velocity-Verlet 引擎 | 违反"不重写现有物理引擎"；本仓库已有 RK4 与解析解体系 |
| MrAwU | 把 Planck.js 作为运行时依赖 | 交付物是纯前端单文件，引入 290 KB 物理库不划算 |
| edulab | Python + sympy 计算内核 | 本仓库是纯 TypeScript 静态应用，无后端；引入 Python 运行时破坏部署形态 |
| edulab | TTS 配音与视频导出 | 不属于 MVP-001 范围，且需外部 API Key |

**借鉴但不复制**：MrAwU 的 `expect()` 探针思想 → 能力注册表的 `invariants` 与
`testEvidenceRefs`；edulab 的"解题卡先行、幕即解题步骤"→ 模板契约的 `solutionSteps`。
