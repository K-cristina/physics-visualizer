# PRODUCT-RESET-001 实施报告

**任务：** Physics Visualizer → Physics Problem Explorer 产品架构重置
**基线：** main @ `6d6a7bd56257be00a5ae3f328ea5abd3ab9db411`
**执行时间：** 2026-12-13
**状态：** 六份交付物完成；架构验证竖切已实跑通过

---

## 1. 执行摘要

| 项 | 结果 |
|---|---|
| 审查范围 | main 全部 11 个 `src/` 模块（≈18,600 行）、已合入 PR #27–#63、`docs/` 全部体系 |
| 专项审查 | `src/problem-solving/`（8 文件 1,886 行）、`src/slider-plank/`（13 文件 1,422 行） |
| 外部对比 | MrAwU（salicylate350234/MrAwU）、edulab（wy51ai/edulab），只读分析，未复制代码 |
| 交付物 | 6 份文档 + 1 份结构化任务规格 + 1 个架构验证竖切 |
| 架构验证 | 新契约直接调用现有 slider-plank Solver，5 项派生量误差 0 |
| 回归 | **377 / 377 通过**（原 362 + 新增 15） |
| Golden | 零改动 |
| 既有 Solver | 零改动 |

---

## 2. 仓库审查结论

### 2.1 模块规模

| 模块 | 文件 | 行数 |
|---|---:|---:|
| `src/friction/` | 20 | 4,280 |
| `src/motion-pursuit/` | 16 | 2,077 |
| `src/motion-vertical/` | 16 | 1,972 |
| `src/model/` | 9 | 1,919 |
| `src/problem-solving/` | 8 | 1,886 |
| `src/slider-plank/` | 13 | 1,422 |
| `src/motion-1d/` | 16 | 1,286 |
| `src/render/` | 6 | 868 |
| `src/problem/` | 3 | 542 |
| `src/scene/` | 3 | 251 |
| `src/physics/` | 3 | 155 |

5 个独立案例合计 **11,037 行**，占 `src/` 的 **59%**，且 16 文件骨架完全同构。

### 2.2 已合入 PR（#27–#63，共 37 个）

关键节点：

| PR | 内容 |
|---|---|
| #29–#32 | PHYS-FRICTION-001 工作台四阶段重构与浏览器验收 |
| #34 | LV-001-01 七层解题架构规格 |
| #35 | `ProblemSolvingCase` 契约与校验器（DEV-01） |
| #43 | WQ-01 文本优先错题录入与摩擦适配预览 |
| #50 | DEV-02 证据溯源与下游失效 |
| #57 | PHYS-SLIDER-PLANK-001 独立工作台 |
| #59 | MOT-003 追及相遇 |
| #61 | MOT-004 一维运动 |
| #63 | MOT-005 自由落体与竖直上抛（本次合并，独立审查未签核） |

### 2.3 三个结构性问题

**P1｜管线复制而非参数化。** 每新增一题复制 16 文件约 1,400 行，第 6 题边际成本不降。

**P2｜题目与求解之间缺一跳。** `src/problem-solving/solving/frictionAdapterPreview.ts`
注释明确写着 "no solver/frame function is called"——**现有代码从未从题目跑到求解结果**。

**P3｜能力边界不可查询。** 无能力清单、无适用条件、无实现状态、无证据引用。

### 2.4 `src/problem-solving/` 专项审查

| 层 | 文件 | 状态 |
|---|---|---|
| `contracts/` | `types.ts`(192)、`validate.ts`(147) | 完整，可复用 |
| `intake/` | `wrongQuestionIntake.ts`、`intakePage.ts`、`intakePageState.ts` | 文本优先，media 分支薄弱 |
| `understanding/` | `frictionPilotParser.ts`(769) | 单题型，规则+模型混合 |
| `solving/` | `frictionAdapterPreview.ts`(175) | **只生成配置，不执行求解** |
| `recognition/`、`knowledge/`、`planning/`、`verification/`、`presentation/`、`orchestration/` | **不存在** | 目标设计，未实现 |

**结论**：契约层与录入层可直接复用；`ProblemSpec` 设计为 `ProblemSolvingCase` 的子集视图，
不另起炉灶；缺口在 recognition / planning / verification / orchestration 四层。

### 2.5 `src/slider-plank/` 能否作为首个教学模板

**结论：可作为首个接入能力，但不能直接当"通用模板"。**

| 维度 | 事实 | 判断 |
|---|---|---|
| Solver 质量 | `deriveSliderPlank` / `stateAt` / `checkConservation` 解析解清晰 | ✅ 适合首个接入 |
| 不变量 | 动量守恒 + 能量耗散 = 摩擦功，可机器校验 | ✅ 天然核验锚点 |
| 事件 | `FIRST_COMMON_VELOCITY` 单事件，语义干净 | ✅ |
| **参数锁死** | `validateSliderPlankConfig` 写死 m=1、M=2、μk=0.3、g=9.8、木板初速 0，仅滑块 v₀ 可变（0–10，步长 0.1） | ⚠️ **覆盖面极窄** |
| 教学表达 | 五步讲解 + 图表齐全 | ✅ 可作模板样板 |

**处置**：作为首个**能力**接入；参数锁死如实写入 `applicability`，
不在适配器里放松校验。作为"教学模板"则不行——它的 `casePage` 是案例专用脚手架。

---

## 3. 外部对比

### 3.1 MrAwU（salicylate350234/MrAwU）

| 维度 | 事实 | 借鉴判断 |
|---|---|---|
| 定位 | 一张题图 → 单文件 HTML 受力动画，离线可用 | ✅ 交付形态可借鉴 |
| 模型契约 | `myModel(p)` 返回 `bodies/joints/forces`，`myModel.expect(p)` 返回解析值 + 测量探针 | ✅ **`expect()` 探针思想直接映射到 `invariants` + `testEvidenceRefs`** |
| 引擎 | 自研 velocity-Verlet；Planck.js 仅作输出前自检，不打包 | ❌ 不引入（违反"不重写引擎"；解析解精度更高） |
| 验证 | ① 冲量残差 `|ΣJ−Δp|` < 0.5%；② 解析值 vs 仿真值逐项 ≤0.5%；③ 画面与数值同源 | ✅ 三层验证结构值得借鉴；❌ 残差法依赖数值积分，解析解体系用不上 |
| 构建 | `node/build.mjs` 内联为单文件；`compare-engines.cjs` 作发布闸门 | ✅ 构建期闸门思想可借鉴 |
| 踩坑记录 | 7 条（支持力写错、力取端点、共速容差、分支锁定、事件落边界、等权投影、冲量不记账） | ✅ 作为"能力声明必须写排除条件"的现实依据 |

**关键差异**：MrAwU 用数值积分换取题型广度；本仓库用解析解换取精度与可核验性。
两者取舍相反，**不能混用引擎**。

### 3.2 edulab（wy51ai/edulab）

| 维度 | 事实 | 借鉴判断 |
|---|---|---|
| 形态 | 7 个 `edu-*` skill，各自产出单页 HTML 或讲解视频 | ✅ 单页 HTML 三栏布局可借鉴 |
| 解题脚本 | Python + sympy 精确计算，答案/步骤/交互引擎同源 | ❌ 不引入（破坏纯静态前端）；✅ "同源一致"原则采纳 |
| 教学编排 | **解题卡先行**（研究对象/分段/受力/规律/答案/验算）→ 幕结构 = 解题流程 | ✅ **直接映射到 `solutionSteps` 五步** |
| 动画时间轴 | 旁白驱动 `S.at(k, f)`，位置来自解析解 `sPos(t)`，禁止缓动插值 | ✅ "位置只来自解析解"与本次契约一致 |
| 入口 | 文字 / 图片（识别后**回显确认**）/ 随机 | ✅ 回显确认 = 本次的条件确认页 |
| 工程纪律 | 退出码非 0 即未完成；`--check` 必须 0 警告 | ✅ 与本次"门禁全绿"一致 |

**关键差异**：edulab 依赖 Python 运行时与 TTS 服务；本产品必须纯静态、可离线。
因此只借鉴**编排与纪律**，不借鉴**技术栈**。

### 3.3 对比结论

| 维度 | 本仓库 | MrAwU | edulab | 本次取向 |
|---|---|---|---|---|
| 计算 | 解析解（TS） | 数值积分（JS） | 符号计算（Python） | **保持解析解** |
| 交付 | 多文件 + dist | 单文件 HTML | 单页 HTML / MP4 | **单文件 HTML** |
| 验证 | 单测 + Golden + E2E | 残差 + 解析对照 | sympy 自校验 | **单测 + 不变量 + E2E** |
| 扩展 | 复制案例 | 加模型 | 加 skill | **加能力适配器** |

---

## 4. 架构验证（实跑证据）

### 4.1 竖切范围

新增 `src/explorer/`（编排层，不含物理公式）：

```
contracts.ts                          四份契约
registry.ts                           注册与路由（状态门槛强制）
capabilities/sliderPlankFirstCommon.ts 能力适配器（包裹既有 Solver）
templates/twoBodyTimeline.ts           教学模板
spike.ts                              竖切编排 + HTML 渲染
main.ts                               验证页入口
explorer-spike.html                   验证页
tests/explorerContract.test.ts        15 个契约用例
tests/e2e/explorerSpike.spec.mjs      真实浏览器验证
```

### 4.2 验收结果

| 验收项 | 方法 | 结果 |
|---|---|---|
| 调用现有 Solver | 适配器输出 vs `deriveSliderPlank` 逐项比对 | 5 项派生量误差 **0** |
| 守恒不变量 | 复用 `checkConservation` | 动量/能量误差均通过 |
| 未改 Solver | `git status src/slider-plank/` | 空 |
| 未改 Golden | `git status tests/golden/` | 空 |
| 全量回归 | `npm test` | **377 / 377** |
| 参数越界拒绝 | `m = 2 kg` | `OUT_OF_APPLICABILITY`，文案含"滑块质量固定为 1 kg" |
| 状态门槛 | `solver_implemented` 能力 | `CAPABILITY_NOT_VERIFIED` |
| 阻断歧义 | `blocking: true` | `BLOCKING_AMBIGUITY`，`blockingFields=["AMB-1"]` |
| 缺项拒绝 | 移除 `initialBlockVelocityMS` | `MISSING_QUANTITY` |
| HTML 交付 | 真实 Chrome 打开 | 5 读数 / 2 图表 / 5 步骤，无 NaN，无脚本错误 |
| 共速时刻 | 拖动到 T | `t=1.134 s`，`v₁=v₂=1.67 m/s`，相对速度 0，当前事件"首次共速" |

### 4.3 过程中发现并修复的真实缺陷

| 缺陷 | 现象 | 根因 | 修复 |
|---|---|---|---|
| 共速事件匹配失败 | `currentEvents.length === 0` | 结果层把 `durationS` 取整到 6 位，与未取整的 `event.timeS` 差 3×10⁻⁷ | 结果层改全精度，取整移到展示层，并写成契约规则 |
| 派生量显示 17 位小数 | `1.1337868480725624 s` | 展示层未格式化 | 增加 `formatValue()`，精确值不加 ≈ |
| 公式显示为裸 LaTeX | `f=\mu m g` | 验证页未接 KaTeX | 接入统一渲染入口，失败降级保留原文 |

### 4.4 门禁

```
npm run validate:task-specs   Task specifications: 25 valid, PASS
npm run typecheck             PASS
npm test                      377 / 377 PASS
npm run build                 PASS
git diff --check              PASS
explorerSpike E2E             PASS（无 console error / 无 404）
```

---

## 5. 交付物索引

| # | 交付物 | 路径 |
|---|---|---|
| 1 | 产品 PRD v1.0 | `docs/product/PRD-v1.0.md` |
| 2 | 技术架构设计 | `docs/architecture/explorer-architecture.md` |
| 3 | 现有代码复用矩阵 | `docs/architecture/legacy-reuse-matrix.md` |
| 4 | 数据契约设计 | `docs/architecture/data-contracts.md` |
| 5 | 技术选型及风险报告 | `docs/architecture/tech-selection-risk.md` |
| 6 | MVP-001 实施任务卡 | `docs/tasks/MVP-001-implementation-task-card.md` |
| 附 | MVP-001 结构化规格 | `specs/tasks/MVP-001-problem-explorer.json` |
| 附 | 架构验证竖切 | `src/explorer/`、`explorer-spike.html` |
| 附 | 验证截图 | `reports/product-reset-001/screenshots/` |

---

## 6. 任务要求逐条对照

| 要求 | 落实 | 证据 |
|---|---|---|
| 1 审查 main 核心模块与已合入 PR | ✅ | 第 2 节 |
| 2 单独审查 `src/problem-solving/` | ✅ | 第 2.4 节 |
| 3 审查 `src/slider-plank/` 能否成首个模板 | ✅ | 第 2.5 节（结论：可作能力，不可作通用模板） |
| 4 对比 MrAwU 模型契约/HTML 构建/验证 | ✅ | 第 3.1 节 |
| 5 对比 edulab 解题脚本/教学编排/时间轴 | ✅ | 第 3.2 节 |
| 6 新旧架构复用矩阵 | ✅ | `legacy-reuse-matrix.md` |
| 7 设计四大约定 | ✅ | `data-contracts.md` |
| 8 照片到 HTML 完整数据流 | ✅ | `data-contracts.md` 第 6 节 |
| 9 MVP-001 五个任务包与验收标准 | ✅ | `MVP-001-implementation-task-card.md` |

### 禁止事项遵守情况

| 禁止 | 是否遵守 | 证据 |
|---|---|---|
| 不重写现有物理引擎 | ✅ | `src/model/`、`src/physics/`、`src/render/` 零改动 |
| 不修改现有 Solver | ✅ | `src/slider-plank/`、`src/friction/`、`src/motion-*/` 零改动 |
| 不修改 Golden | ✅ | `tests/golden/` 零改动 |
| 不继续增加独立物理案例 | ✅ | `src/explorer/` 是编排层，无物理公式 |
| 不直接复制外部仓库代码 | ✅ | 仅只读分析；借鉴的是思想不是代码 |
| 不把未核验能力标为 production-ready | ✅ | 状态门槛代码强制，`independentReviewRef` 为 null |

### 验收要求

> 必须证明新架构可以直接调用现有滑块—滑板首次共速 Solver，并且不破坏现有案例。

✅ **已证明**：

1. 适配器 `solve()` 直接 `import` 并调用 `deriveSliderPlank` / `stateAt` / `locateFirstCommonVelocity` / `checkConservation`；
2. 5 项派生量与直接调用**逐项一致**（误差 0）；
3. `src/slider-plank/` 无任何改动；
4. 全量 377/377 通过，Golden 不变。

---

## 7. 偏差与风险

### 7.1 与任务预期的偏差

| 偏差 | 说明 |
|---|---|
| 增加了代码竖切 | 任务交付物只列 6 份文档，但"必须证明能调用 Solver"仅靠文档无法证明。故补一个最小竖切 + 15 个测试作为证据，并在文档中声明它是验证物而非产品功能 |
| 增加 1 份结构化任务规格 | 仓库约定正式任务需有 `specs/tasks/*.json` 通过 schema 校验，故补 `MVP-001-problem-explorer.json` |
| 未实现真实识别 | 无真实题目样本与 provider 选型，按"不把未核验能力标为可用"原则只做接口，标 TBD |

### 7.2 未解决项

| 项 | 状态 | 影响 |
|---|---|---|
| 识别 provider 选型 | TBD | 无法宣称"支持拍照识题" |
| 单文件 HTML 体积 | 未实测 | 交付形态可行性待验证 |
| 独立物理审查人 | 未指定 | 能力永远停在 `solver_verified` |
| 首个上线能力 | 待产品负责人确认 | MVP-001 无法定范围 |
| 五个案例的迁移顺序 | 已给建议，未批准 | — |

### 7.3 需要提醒

MOT-005（PR #63）在独立 Reviewer 未签核的情况下合并入 main，
报告中已记录该偏离。本次重置把 MOT-005 列为 MECH-01 能力来源之一，
但其规格本身尚未经独立审查——**在迁入 MOT-005 能力前，建议先补审查**。

---

## 8. 下一步

1. 六份交付物提交独立审查。
2. 关闭 MVP-001 前置条件 P2–P5。
3. 批准后按任务包 1 → 5 顺序实施，每个里程碑重跑全量门禁。
4. `src/explorer/spike.ts` 与 `explorer-spike.html` 在 MVP-001 完成后删除。
