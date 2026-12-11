# PHYS-FRICTION-P2-002-002 执行报告：五步规范解题面板渲染器

- 任务卡：`specs/tasks/PHYS-FRICTION-P2-002-002-solution-panel.json`（status = `approved`）
- 设计基线：`specs/design/PHYS-FRICTION-P2-002-TEACHING-WORKBENCH-DESIGN-01.md` §4–§5、§8-B/C
- 依赖任务：PHYS-FRICTION-P2-002-001（**已验收并合并**，PR #20，合并后 main = `b5f9556681453c10a80ef7996c696d7f9858e0de`）
- 目标分支：`feat/phys-friction-p2-002-02-solution-panel`
- 日期：2026-12-11
- 范围：只建立 E 面板渲染器；不接入页面、不改页面信息架构、不折叠 D 曲线

---

## A. 前置核验（implementation_plan Step 1）

| 依赖 | 核验方式 | 结论 |
|---|---|---|
| `src/friction/solutionSteps.ts` | 合并后 main 实存；导出 `SolutionStepsModel` / `SolutionStepStatus` / `SolutionTimeState` | 满足 |
| 五步文案基线 | `SOLUTION_STEPS` 与 §4.1/§4.3 逐条比对 | 满足，未改动 001 模型 |
| 临界双侧语义 | `boundary.staticSide` / `boundary.rightLimit` 带 `sideLabel` | 满足 |
| 用户验收 | PR #20 已由 Draft 转 ready 并 merge 到 main | 满足，任务卡“依赖合并后方可启动”已解除 |

**结论：可以启动 002。**

---

## B. 完成内容（对照实施计划）

| 步骤 | 内容 | 状态 |
|---|---|---|
| Step 1 | 核对已合并的 solutionSteps 接口与设计文案基线 | 完成 |
| Step 2 | 定义结构化面板内容：五步短标题 + 结论 + 关键公式 + 一句解释 | 完成 |
| Step 3 | 实现 HTML 输出与 escaping；临界双侧独立展示；普通状态不堆叠 B/C 数值 | 完成 |
| Step 4 | 新增 11 项测试（SR-1～SR-11） | 完成 |
| Step 5 | 全部门禁、范围保护核验、本报告与 Draft PR | 完成 |

---

## C. 文件变更

### 新增（3）

| 文件 | 说明 |
|---|---|
| `src/friction/solutionRenderer.ts` | 纯展示层：结构化面板投影 + HTML 片段 + 动态文本 escaping（178 行） |
| `tests/frictionSolutionRenderer.test.ts` | 11 项渲染器测试（SR-1～SR-11，230 行） |
| `reports/friction/PHYS-FRICTION-P2-002-002-report.md` | 本报告 |

### 修改

无。特别是以下文件均未改动：

`friction.html`、`src/friction/casePage.ts`、`src/friction/causalExplanation.ts`、`src/friction/causalRenderer.ts`、`src/friction/solutionSteps.ts`、`src/friction/{types,teachingViewModel,config,solver,frames,events,playback}.ts`、`tests/frictionWorkbench.test.ts`、`tests/e2e/**`、`tests/golden/PHYS-001-baseline.json`、`package.json`、全部任务卡。

核验方式：在合并后 main 的克隆中新建分支，`git diff --name-only main -- <受保护路径>` 为空；Golden 文件 `git diff --exit-code` 退出 0。

---

## D. 技术实现要点

### 1. 严格精简的展示结构

`renderSolutionPanel(model)` 只从五步模型取 `title` / `status` / `conclusionText` / `formulasText` / `explanationText`，输出：`heading` + 五步 + 可选 `boundary` + 可选 `summary`。不读取也不输出 `values` 证据数组、`caseId`、`time`、阶段字段、曲线 ID、事件语义或 `source` 标签。HTML 使用语义化 `<section>/<ol>/<li>/<h4>` 与 `aria-current="step"`，无 `<input>/<button>/<script>/<form>`。

### 2. 四状态突出（与模型一致，不在渲染层重算）

| 时间 | S1 | S2 | S3 | S4 | S5 |
|---|---|---|---|---|---|
| t<tc | 前置分析 | 当前步骤 | 后续分析 | 后续分析 | 后续分析 |
| t=tc | 前置分析 | 已建立 | 当前步骤 | 后续分析 | 后续分析 |
| tc<t<4 | 前置分析 | 已建立 | 已建立 | 当前步骤 | 当前步骤 |
| t=4 | 前置分析 | 已建立 | 已建立 | 已建立 | 当前步骤 + 终点总结 |

状态标签与 CSS 类名由 `SolutionStepStatus` 映射得出；渲染层不重新判定时间、不访问播放器。

### 3. 临界双侧独立展示

仅在 `timeState === "at-critical"` 时，于 S3 下方生成 `solution-step__boundary`，其中两个 `<div>` 分别标注：

- `临界静止侧`：f = 3.92 N，a = 0 m/s²
- `滑动侧右极限`：f = 2.94 N，a = 0.98 m/s²

两侧读数来自模型 `boundary.staticSide` 与 `boundary.rightLimit`，数值仅做展示格式化（最多 6 位小数去尾零），不合并、不覆盖。其他时刻不输出该辅助行，避免与 B/C 当前读数重复堆叠。

### 4. HTML 安全

所有动态文本（标题、结论、公式、解释、侧别标签、数值文本、总结）统一经 `escapeSolutionHtml` 处理 `& < > " '`。测试 SR-9 向结构化模型注入 `<script>` / `<img onerror>` 文本，断言输出只剩实体、不产生可执行标签；同时验证结构化面板保留原文、仅输出时转义。

---

## E. 质量门禁（真实执行记录）

在合并后 main `b5f9556` 的纯净克隆中执行：

| 命令 | 退出码 | 结果摘要 |
|---|---:|---|
| `npm ci` | 0 | `found 0 vulnerabilities` |
| `npm run validate:task-specs` | 0 | `13 valid`，2 个负向样例被拒，`Result: PASS` |
| `npm run typecheck` | 0 | 无错误 |
| `npm run build` | 0 | 无错误 |
| `npm test` | 0 | **156 / 156 pass，0 fail**（合并后基线 145 + 新增 11） |
| `git diff --check`（含暂存） | 0 | 无尾随空白、无冲突标记 |
| `git diff --exit-code main -- tests/golden/PHYS-001-baseline.json` | 0 | Golden 无 diff |
| 受保护路径 diff | 0 | 页面、旧因果、001 模型、求解/播放/配置、E2E 均未改动 |

Golden 文件内容 SHA-256 仍为 `754881f83b536ecc251817e74d8e194b77b3088cee96c8e903536e9d8828e1e5`。本地工作区同样跑通 `typecheck` / `build` / `npm test`（156/156），结果与克隆一致。

---

## F. 未解决事项与后续

- 本任务只交付渲染器，**没有**接入 `casePage.ts` / `friction.html`；页面当前仍显示 P1 六步因果面板。页面集成与 E/D 顺序调整属于 P2-002-003。
- 渲染器输出的 class 名为语义钩子（`solution-panel`、`solution-step--focus`、`solution-boundary__side--static` 等），具体样式与窄屏布局须由页面集成任务提供；本任务未新增或改动 CSS。
- 未做浏览器 E2E 与截图；这属于 P2-002-004 端到端验收范围。
- 任务卡状态 `approved` 未被本任务推进，仍待人工验收。
- 报告不记录提交 SHA，避免报告回填造成提交头循环；PR 以 Draft 提交，不合并。
