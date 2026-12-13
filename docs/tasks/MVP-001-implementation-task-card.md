# MVP-001 实施任务卡 · Physics Problem Explorer

**任务号：** MVP-001
**上位任务：** PRODUCT-RESET-001
**基线：** main @ `6d6a7bd56257be00a5ae3f328ea5abd3ab9db411`
**结构化规格：** `specs/tasks/MVP-001-problem-explorer.json`（`npm run validate:task-specs` 通过）
**状态：** `draft` —— **未获批准，不得开始实现**
**审批人：** 项目负责人 + 独立物理审查

---

## 0. 前置条件（全部满足才可开工）

| # | 前置条件 | 状态 |
|---|---|---|
| P1 | PRODUCT-RESET-001 的六份交付物通过独立审查 | ⬜ |
| P2 | 任务包 1 的识别 provider 选型已有真实题目基线（≥30 题，字段准确率 ≥95%） | ⬜ |
| P3 | 首个上线能力由产品负责人确认 | ⬜ |
| P4 | 独立物理审查人已指定 | ⬜ |
| P5 | 单文件 HTML 体积上限已确认（建议 ≤800 KB） | ⬜ |

> P2 未满足时，任务包 1 只允许实现 provider 接口与 mock 实现，**不得接入真实识别服务**。

---

## 1. 总体验收（不可协商）

| ID | 标准 | 验证方式 |
|---|---|---|
| **AC-01** | 新架构可直接调用现有滑块—滑板首次共速 Solver，5 项派生量与 `deriveSliderPlank` 逐项一致 | `tests/explorerCapabilityParity.test.ts` 逐项断言，误差 ≤1e-9 |
| **AC-02** | `src/slider-plank/` 与 `tests/golden/` 零改动 | `git status --porcelain` 对应路径为空 |
| **AC-03** | 现有全部测试继续通过，总用例数 ≥ 377 | `npm test` |
| AC-04 | 至少 2 个能力共用同一模板，模板内无 `capabilityId` 分支 | 代码审查 + 契约测试 |
| AC-05 | 条件确认页显示每个数值的来源与状态 | E2E 断言 |
| AC-06 | 阻断歧义未消除时不进入求解 | 契约测试 |
| AC-07 | 超出适用域时拒绝并列出具体越界条件 | 契约测试 |
| AC-08 | 未达 `production_ready` 的能力显著标注未核验 | E2E 断言首屏可见 |
| AC-09 | 核验未通过不输出最终答案 | 核验测试 |
| AC-10 | 单文件 HTML 离线可开、体积达标、无 NaN/Infinity | 体积脚本 + E2E |
| AC-11 | 能力清单页列出支持/不支持/状态/证据 | 页面断言 |
| AC-12 | E2E 覆盖提交→确认→求解→播放→交付五环节 | `explorerProduct.spec.mjs` |
| AC-13 | 既有五个工作台入口仍可打开并播放 | 回归 E2E |

---

## 2. 任务包

### MVP-001-01 · 识别与条件确认

**目标**：把"一张照片"变成"一份学生确认过的 `ProblemSpec`"。

**范围内**

- `RecognitionProvider` 接口：输入 `ProblemInput`，输出结构化 `RecognitionResult`
- 至少一个 mock 实现（P2 未满足时只能有 mock）
- 条件确认页：逐项列出数值、单位、来源、置信度、状态；支持修改
- 修改后原识别值保留为 `human_correction` 证据，不覆盖
- 阻断型歧义的前置提问交互

**范围外**

- 真实 OCR 服务接入（依赖 P2）
- 手写体专项优化
- 多页 PDF

**交付物**

```
src/explorer/recognition/types.ts
src/explorer/recognition/provider.ts
src/explorer/recognition/mockProvider.ts
src/explorer/confirm/confirmPage.ts
confirm-conditions.html
tests/explorerRecognition.test.ts
```

**验收**

| ID | 标准 |
|---|---|
| 01-1 | 每个 quantity 在页面上可见其 `sourceType` 与 `status` |
| 01-2 | `confidence < 0.9` 的字段显示为"待确认"而非"已确认" |
| 01-3 | 学生修改后，`evidence` 中同时存在原识别证据与 `human_correction` |
| 01-4 | 存在 `blocking` 歧义时，"开始求解"按钮不可用，并显示歧义说明 |
| 01-5 | 确认页无脚本错误，且不依赖网络 |

**依赖**：P2（真实实现）、P3（能力范围）

---

### MVP-001-02 · 核验层

**目标**：把"算出来了"升级为"算对了，且能证明"。

**范围内**：七项检查（对应 LV-001-01-ARCH 第 7 节）

| 检查 | 实现要点 |
|---|---|
| 输入完整性 | 依赖条件均已 `confirmed` 或明确列为假设 |
| 量纲一致 | 公式两侧单位一致，结果单位匹配 |
| 代数一致 | 代入值与推导公式一致 |
| 物理约束 | 方向、符号、接触、守恒条件适用 |
| 边界条件 | 初始条件、临界点、分段条件满足 |
| 数值稳定 | 算法收敛，误差在能力声明范围内 |
| 独立对照 | 用另一条路径复核（如动量守恒 vs 运动学） |

**范围外**：不实现 CAS；不实现自动推导公式；不改任何 Solver。

**交付物**

```
src/explorer/verification/types.ts
src/explorer/verification/verify.ts
src/explorer/verification/rules.ts
tests/explorerVerification.test.ts
```

**验收**

| ID | 标准 |
|---|---|
| 02-1 | `VerificationReport.status` 只有 `passed` 时允许标记"已核验" |
| 02-2 | `inconclusive` 必须附带非空 `caveats`，且界面不得显示最终答案 |
| 02-3 | 量纲错误可被构造用例捕获（至少 1 个负向用例） |
| 02-4 | 守恒检查复用 Solver 自带 `checkConservation`，不另写一套 |
| 02-5 | 核验失败不影响既有案例的任何行为 |

---

### MVP-001-03 · 能力迁入与数值对照

**目标**：把已有解析能力接进注册表，且**证明没算歪**。

**范围内**

- 迁入 `slider-plank`（必选）
- 迁入第二个能力：`friction` 或 `motion-vertical`（由 P3 决定）
- 每个能力补齐 `SceneRenderer`
- 与原工作台做逐项数值对照

**范围外**：不删除任何旧 `casePage`；不修改旧 Solver；不合并案例模块。

**交付物**

```
src/explorer/capabilities/sliderPlankFirstCommon.ts
src/explorer/capabilities/<第二个能力>.ts
src/explorer/scene/twoBodyHorizontal.ts
src/explorer/scene/singleBodyVertical.ts
tests/explorerCapabilityParity.test.ts
```

**验收**

| ID | 标准 |
|---|---|
| 03-1 | 适配器输出与原 Solver 直接调用逐项一致（误差 ≤1e-9） |
| 03-2 | 与原工作台在 ≥5 个时刻点的状态量一致 |
| 03-3 | 能力声明含 `applicability`、`excludedConditions`、`testEvidenceRefs`、`independentReviewRef` |
| 03-4 | 参数锁死如实写入 `applicability`，适配器内不得放松校验 |
| 03-5 | 旧工作台入口仍可打开并完整播放（回归 E2E） |
| 03-6 | 模板内无 `capabilityId` 分支 |

**依赖**：P3

---

### MVP-001-04 · 单文件 HTML 交付

**目标**：产出"发给同学也能双击打开"的一个文件。

**范围内**

- 构建期内联 JS / CSS / 数据
- KaTeX 子集裁剪（仅保留用到的字体与命令）
- 体积上限校验（超限即构建失败，不静默放过）
- 页面内嵌能力状态与适用边界标注

**范围外**：不做 PWA、不做 Service Worker、不做分享链接。

**交付物**

```
src/explorer/delivery/bundle.ts
src/explorer/delivery/katexSubset.ts
scripts/build-explorer-html.mjs
tests/explorerDelivery.test.ts
```

**验收**

| ID | 标准 |
|---|---|
| 04-1 | 产物为单个 `.html`，`file://` 双击可打开，无外部请求 |
| 04-2 | 体积 ≤ 约定上限（建议 800 KB），超限构建失败 |
| 04-3 | 公式渲染无缺失（对比裁剪前后渲染结果） |
| 04-4 | 页面含能力 ID、模型版本、适用边界、核验状态 |
| 04-5 | 无 NaN / Infinity / undefined 文本泄漏 |

**依赖**：P5

---

### MVP-001-05 · 能力清单与端到端验收

**目标**：让学生和审查者都能回答"这个系统到底会算什么"。

**范围内**

- 能力目录页：能力名、机制、状态、适用条件、排除条件、测试证据
- 端到端验收：真实错题样本走完五环节
- 验收报告

**范围外**：不做能力搜索、不做用户反馈收集系统。

**交付物**

```
src/explorer/catalog/catalog.ts
src/explorer/catalog/catalogPage.ts
capability-catalog.html
tests/e2e/explorerProduct.spec.mjs
reports/mvp-001/MVP-001-report.md
```

**验收**

| ID | 标准 |
|---|---|
| 05-1 | 目录页对每个能力显示实现状态与 `independentReviewRef`（null 显示"未审查"） |
| 05-2 | 目录页明确列出"不支持"的情形，不只列支持项 |
| 05-3 | E2E 覆盖提交→确认→求解→播放→交付五环节，全部通过 |
| 05-4 | 报告记录真实样本逐题结果，失败题必须列原因 |
| 05-5 | 报告中测试数字必须是本次实跑，不得引用历史报告 |

---

## 3. 依赖关系

```
MVP-001-01（识别与确认）──┐
                          ├──► MVP-001-05（清单与端到端验收）
MVP-001-02（核验）────────┤
                          │
MVP-001-03（能力迁入）────┤
                          │
MVP-001-04（单文件交付）──┘
```

- 01 与 02 可并行
- 03 依赖 02 的核验接口（只需接口，不需完整实现）
- 04 依赖 03 的至少一个能力产出
- 05 最后执行

---

## 4. 质量门禁（每个任务包都必须全绿）

```bash
npm run validate:task-specs   # 25 valid，负向样例被拒
npm run typecheck             # 无错误
npm test                      # 全绿，≥377
npm run build                 # 通过
git diff --check              # 无空白错误
```

外加：
- `git status tests/golden/` 为空
- `git status src/slider-plank/`、`src/friction/`、`src/motion-*/` 为空（本轮不改 Solver）

---

## 5. 禁止事项（违反即返工）

1. 重写或"顺手优化"现有 Solver、引擎、Golden。
2. 为让题目"能算"而放松 `validate*Config` 的参数校验。
3. 在模板里写 `if (capabilityId === ...)`。
4. 把取整逻辑放进结果层。
5. 把未达 `production_ready` 的能力标为默认能力或隐藏其未核验状态。
6. 把识别结果直接送进求解，绕过确认页。
7. 直接复制 MrAwU / edulab 的代码。
8. 新增独立物理案例模块。
9. 用历史报告的测试数字代替本次实跑。
10. 删除旧 `casePage`（须单独任务并取得批准）。

---

## 6. 交付节奏建议

| 里程碑 | 内容 | 出口标准 |
|---|---|---|
| M1 | 任务包 1 + 2 | 确认页与核验层可用，契约测试全绿 |
| M2 | 任务包 3 | 两个能力共用模板，数值对照通过 |
| M3 | 任务包 4 | 单文件 HTML 可离线打开，体积达标 |
| M4 | 任务包 5 | 端到端验收通过，报告完成 |

**每个里程碑结束都必须重新跑全量门禁**，不允许"最后一起跑"。
