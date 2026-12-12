# PHYS-FRICTION-P2-004-001 执行报告：顶部题目条件区与 A/E 主区域重构

- 任务卡：`specs/tasks/phys-friction-p2-004-001.json`（status = `ready`，approval.status = `approved`）
- 设计基线：`specs/design/PHYS-FRICTION-P2-004-WORKBENCH-MATH-DESIGN-01.md` §3.1–§3.4、§6、§8
- 基线：`main` 最新 `e66de85`（Merge pull request #28，P2-004 设计及四张任务卡）
- 工作分支：`feat/phys-friction-p2-004-001-workbench-layout`
- 日期：2026-12-12

---

## A. 前置与范围（Step 1）

- 已确认 P2-003-001/002/003 均已验收并合并；PR #27 已由外部合并到 main。
- 从 `origin/main e66de85` 创建任务分支，读取并核对 P2-004 设计、`friction.html`、`src/friction/casePage.ts` 与现有测试。
- 当前结构可支持本次重构：时间控制、时间轴、D 曲线与 B/C 读数均可移入 A，无需改变页面装配入口。
- 本任务严格只做布局与展示组织；未修改物理模型、求解器、ViewModel、案例参数、E 五步内容、Golden 或依赖。KaTeX 与精确数值表达分别属于 002/003。

---

## B. 完成内容（对照实施计划）

| 步骤 | 内容 | 状态 |
|---|---|---|
| Step 1 | 读取设计，核验 HTML/CSS 与页面装配结构 | 完成 |
| Step 2 | 新增顶部题目条件横向区：标题、题干、已知条件与固定参数 | 完成 |
| Step 3 | A/E 主区域并列约 58:42，A Canvas 宽度明显放大，窄屏纵向 | 完成 |
| Step 4 | 播放控制、时间轴、倍速、事件跳转与 D 曲线移入 A；独立 B/C 大面板移除 | 完成 |
| Step 5 | B/C 全部读数以四角 HTML/CSS HUD 融入 A 仿真画面，中央安全区无遮挡 | 完成 |
| Step 6 | 更新结构测试与浏览器 E2E，覆盖顶部区、A/E 比例、HUD、窄屏与统一时间状态 | 完成 |
| Step 7 | 全量门禁、真实浏览器 E2E、截图与本报告 | 完成 |

---

## C. 文件变更

### 修改（3）

| 文件 | 变更 |
|---|---|
| `friction.html` | 新增 `#problemBrief` 顶部题目区（`#caseTitle`、`#problemStatement`、`#paramsSummary`）；`.wrap` 1180→1320px；`.main-grid` 改为 `1.38fr:1fr`（约 58:42）；A 内新增 `.scene-shell` 承载 Canvas 与 `.scene-hud`；`#globalControls` 与 `#chartDisclosure` 移入 A；移除独立 `#channelBC` 面板；新增四角 HUD CSS（半透明、固定锚点、`pointer-events:none`、`box-sizing:border-box`、窄屏自适应）。 |
| `src/friction/casePage.ts` | `renderReadout(vm)` 输出四个 HUD 角：左上时间/阶段，右上 x/v/a，右下 F/f/N/mg，左下辅助区与临界双侧提示。仍只消费唯一 `vm`，所有数值仍为 `toFixed(6)`，未新增状态源或物理计算。 |
| `tests/frictionWorkbench.test.ts` | 重写 W2-1/W2-3/W3-1/W3-2/W4-4 以适配新 DOM；新增 W5-1～W5-4，覆盖顶部题目区、A 放大与 58:42、四角 HUD 同源渲染、临界双侧在左下且不进入中央区。 |

### 修改测试脚本（1）

| 文件 | 变更 |
|---|---|
| `tests/e2e/frictionTeachingWorkbench.spec.mjs` | 默认截图前缀改为 P2-004-001；E2E 覆盖顶部题目区、控制/D/HUD 归入 A、无独立 B/C 面板、A/E 58:42 与 Canvas 放大、四角 HUD 完整/安全区/稳定性、窄屏题目区→A→E、四状态与全部播放交互。保留跨通道同步与拖动/滚动断言。 |

### 新增（7）

- `reports/friction/PHYS-FRICTION-P2-004-001-report.md`（本报告）
- `reports/friction/P2-004-001-e2e-output.txt`（实际执行日志）
- `reports/friction/screenshots/P2-004-001-{desktop-first-screen,before-critical,at-critical,after-critical,end-4s,narrow}.png`（6 张截图）

### 明确未改

`src/friction/teachingViewModel.ts`、`solutionSteps.ts`、`solutionRenderer.ts`、`chart*`、`src/model/**`、`src/physics/**`、`src/render/**`、`tests/golden/**`、`package.json` / lockfile、规格、设计文档与任务卡状态。未引入 KaTeX，未改变公式数据模型或数值精度。

---

## D. 布局与 HUD 实现要点

- **顶部条件区**：桌面题干与固定参数横向两列，窄屏单列。实测顶部区 top=20、height=111px、width=1240px，等于 `.wrap` 宽度，紧凑且跨全宽。
- **A/E 主区域**：桌面 grid `1.38fr:1fr`，实测 A 占比 0.580、Canvas CSS 宽 687px，较 P2-003 明显放大；E 宽 515px、字号 16px，五步仍可读。
- **A 内组合**：从上到下为大型 Canvas（含 HUD）→仿真控制→D 折叠曲线。DOM 与视觉顺序一致，无 CSS `order`。
- **四角 HUD**：左上时间/阶段，右上 x/v/a，右下 F/f/N/mg，左下临界双侧或“中央观察区无遮挡”辅助提示。HUD 固定锚点，实测 t=0 与 t=2.5 四角锚点完全一致；半透明背景、不拦截指针事件。
- **中央安全区**：E2E 以画布中央横向 35%–65%、纵向 25%–65% 作为安全区，桌面与窄屏均无 HUD 进入；左上/右上最大宽度约 28.6%，窄屏约 44.0%。
- **单一数据流**：`renderReadout(vm)` 仍只使用唯一 ViewModel；render 仍只取一次 snapshot 并派生一个 ViewModel。播放、拖动、滚动、D 折叠展开后 A/E/B/C/D 时钟一致。

---

## E. 验证结果

### 自动化门禁（任务分支）

| 命令 | 退出码 | 结果 |
|---|---:|---|
| `npm ci` | 0 | `added 12 packages, found 0 vulnerabilities` |
| `npm run validate:task-specs` | 0 | `20 valid`，2 负向样例被拒，`Result: PASS` |
| `npm run typecheck` | 0 | 无错误 |
| `npm run build` | 0 | 无错误 |
| `npm test` | 0 | **173 / 173 pass**（基线 169 + 新增 W5-1～W5-4） |
| `git diff --check` | 0 | 无尾随空白与冲突标记 |
| `git diff --exit-code main...HEAD -- tests/golden/PHYS-001-baseline.json` | 0 | Golden 无变化 |

### 浏览器 E2E（真实 Chrome + 本地 8765 服务）

`FRICTION_E2E_SHOT_PREFIX=P2-004-001 node tests/e2e/frictionTeachingWorkbench.spec.mjs` → **94 pass / 0 fail / 94 total**，日志见 `reports/friction/P2-004-001-e2e-output.txt`。

首轮 91/94 的三项失败已修正并复跑通过：

1. 顶部区断言误把自己作为“主区域顶部”参照，改为与 A 比较。
2. HUD 稳定性原比较左上角，底角内容高度变化会自然改变 top；改为比较各角真实锚点（TL/TR 上边，BR/BL 下边）。
3. 窄屏 HUD 因 content-box 导致实际宽度超出；增加 `box-sizing:border-box`、缩窄窄屏最大宽度与 padding/line-height 后，中央安全区与宽度断言均通过。

E2E 覆盖四时间状态、临界双侧、播放/暂停/重置/逐帧/倍速/真实拖动/SLIP_START、滚动、resize、D 折叠展开、跨通道同步、桌面与窄屏布局、无运行时错误。

### 截图

- `P2-004-001-desktop-first-screen.png`：桌面 1280×1000 视口，顶部题目区、放大 A 场景与 E 主区域同屏可见。
- `P2-004-001-before-critical.png` / `at-critical.png` / `after-critical.png` / `end-4s.png`：桌面四关键状态全页截图。
- `P2-004-001-narrow.png`：390×844 窄屏全页截图，验证题目区→A→E 单列与 HUD 自适应。
- 四状态截图在 E2E 流程后段生成，D 处于已展开状态以便同时观察曲线；D 默认折叠由独立断言验证。

---

## F. 未解决事项与后续

- 本次未引入 KaTeX，E 公式仍沿用 P2-002 的纯文本/语义 HTML 展示；按设计由 P2-004-002 统一迁移 LaTeX 与 KaTeX。
- 高考规范精确数值表达属于 P2-004-003；本任务保持所有 B/C/E 数值来源与 `toFixed(6)` 精度不变。
- A Canvas 的场景绘制坐标与缩放未改，仅通过布局与 CSS 显示尺寸放大物体与箭头的可观察面积；进一步场景可视化增强不在本任务范围。
- `playwright-core` 仍为本机缓存，未作为仓库依赖；换机复现需另行批准配置。
- 任务卡 status 保持 `ready`，本任务未擅自推进，等待人工验收后再更新状态与合并。
- 报告不记录提交 SHA，避免报告回填造成提交头循环；PR 以 Draft 提交，不合并。
