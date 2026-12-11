# PHYS-FRICTION-P2-002-003 执行报告：教学工作台信息架构与 D 折叠

- 任务卡：`specs/tasks/PHYS-FRICTION-P2-002-003-workbench-layout.json`（原始 status = `blocked`，approval.status = `approved`）
- 设计基线：`specs/design/PHYS-FRICTION-P2-002-TEACHING-WORKBENCH-DESIGN-01.md` §5.4–§5.5、§8-B/C/D
- 前置任务：P2-002-001（PR #20）、P2-002-002（PR #21）均已验收并合并；本任务基于合并后 main `c31fd1375f0b1ce6da5ca8b1adb915e7b25b69b0`
- 目标分支：`feat/phys-friction-p2-002-03-workbench-layout`
- 日期：2026-12-11

---

## A. 前置核验（implementation_plan Step 1）

| 依赖 | 核验方式 | 结论 |
|---|---|---|
| `solutionSteps.ts` | 合并后 main 实存，导出 `buildSolutionSteps` / `SolutionStepsModel` | 满足 |
| `solutionRenderer.ts` | 合并后 main 实存，导出 `renderSolutionHtmlFromModel` | 满足 |
| 两项 PR 合并状态 | #20、#21 均已 merge 到 main | 满足 |

**结论：前置满足，可以启动。**

---

## B. 完成内容（对照实施计划）

| 步骤 | 内容 | 状态 |
|---|---|---|
| Step 1 | 核对 001/002 合并状态与 renderer API | 完成 |
| Step 2 | 重组 `friction.html`：A → 全局时间控制 → B/C → E → D | 完成 |
| Step 3 | D 改为原生 `details/summary`，默认折叠、键盘可操作 | 完成 |
| Step 4 | `casePage.ts` 从同一 ViewModel 派生新 E；D 仅展开时绘制 | 完成 |
| Step 5 | 桌面/390px 窄屏、键盘折叠、时间不变的浏览器实测 | 完成 |
| Step 6 | 更新 `frictionWorkbench.test.ts`，新增 7 项结构/管线测试 | 完成 |
| Step 7 | 质量门禁、报告与 Draft PR | 完成 |

---

## C. 文件变更

### 修改（3）

| 文件 | 变更 |
|---|---|
| `friction.html` | DOM 顺序改为 A→时间控制→B/C→E→D；E 插槽由 `causalPanel` 改为 `solutionPanel`；D 改为 `<details id="chartDisclosure">` + 指定文案 summary；新增五步面板与折叠区域 CSS，窄屏边界读数改单列 |
| `src/friction/casePage.ts` | 移除旧因果导入，改用 `buildSolutionSteps` + `renderSolutionHtmlFromModel`；D 仅在 `chartDisclosure.open` 时更新 SVG；新增 `toggle` 监听只调用 `render` |
| `tests/frictionWorkbench.test.ts` | 更新页面插槽断言，新增 W2-1～W2-7（DOM 顺序、D 默认折叠、E 默认可见、单次 snapshot/ViewModel、折叠不改时间、E/D 同源、五图跳变） |

### 新增（1）

`reports/friction/PHYS-FRICTION-P2-002-003-report.md`（本报告）

### 明确未改

`src/friction/{solver,frames,events,playback,config,types,teachingViewModel,solutionSteps,solutionRenderer,causalExplanation,causalRenderer,chartRenderer,chartSeries}.ts`、`tests/golden/PHYS-001-baseline.json`、`tests/e2e/**`、`src/model/**`、`src/physics/**`、`src/render/**`、`package.json`、全部任务卡。旧因果模块代码保留未删（仅页面不再引用）。

---

## D. 技术实现要点

### 1. DOM 顺序与布局

`channelA` → `globalControls` → `channelBC` → `channelE` → `channelD`，顺序由 DOM 决定，未使用 CSS `order`。A 场景仍在首屏视觉中心（`.scene-wrap` 限制最大宽度 760px）；B/C 保持紧凑读数；E 默认可见；D 在末尾。窄屏（≤640px）仅将临界双侧读数改单列，不改变阅读顺序。

### 2. 单一时间源保持

`render()` 仍只调用一次 `controller.snapshot()` 与一次 `selectTeachingViewModel(result, snapshot)`，A/B/C/E/D 全部消费同一 `vm`。E 由 `buildSolutionSteps(vm)` → `renderSolutionHtmlFromModel` 派生；D 由 `renderFrictionChartFromViewModel(result, vm)` 派生。`toggle` 监听仅调用 `render()`，不执行 seek / pause / reset / setSpeed，也不创建 controller 或 timer。

### 3. D 折叠行为

使用原生 `<details>`/`<summary>`，无 `open` 属性故默认折叠。summary 文案严格为“查看物理量变化曲线（辅助理解）”，下附设计指定说明。折叠时跳过图表 SVG 重绘；展开时 `toggle` 事件与后续动画帧都会用当前 `vm.time` 重绘，游标即时恢复。五图、1.96 s 事件标记、f/a 真实跳变沿用 P1 数据与算法，未重写。

---

## E. 验证结果

### 自动化门禁（合并后 main 的纯净克隆）

| 命令 | 退出码 | 结果摘要 |
|---|---:|---|
| `npm ci` | 0 | `found 0 vulnerabilities` |
| `npm run validate:task-specs` | 0 | `13 valid`，2 负向样例被拒，`Result: PASS` |
| `npm run typecheck` | 0 | 无错误 |
| `npm run build` | 0 | 无错误 |
| `npm test` | 0 | **163 / 163 pass**（合并后基线 156 + 新增 7） |
| `git diff --cached --check` | 0 | 无尾随空白与冲突标记 |
| `git diff --exit-code main -- tests/golden/PHYS-001-baseline.json` | 0 | Golden 无 diff |
| 受保护路径 diff | 0 | 求解器/播放/配置/001/002/因果/曲线/Golden/依赖/任务卡均未改动 |

Golden 内容 SHA-256 仍为 `754881f83b536ecc251817e74d8e194b77b3088cee96c8e903536e9d8828e1e5`。

### 浏览器实测（本机 Chrome headless + playwright-core@1.49.0 离线缓存）

临时脚本对生产构建页面实测，全部通过：

- 桌面 1280×900 与窄屏 390×844 的五个区域视觉顺序均为 A→控制→B/C→E→D；
- D 默认 `open=false`，summary 文案正确；E 五步默认可见，A 场景可见；
- 聚焦 summary 后按 Enter 可展开/折叠（键盘可操作）；展开后 `.chart-panel` 数量为 5；
- 展开与折叠前后 `#globalClock` 与 `#frictionTimeline` 值完全不变；
- 折叠时 `#frictionCharts svg` 数量为 0，展开后为 1（内含五图）；
- 无运行时错误（favicon 404 已过滤）。

### 证据路径

- 页面结构：`friction.html`
- 渲染管线：`src/friction/casePage.ts`
- 结构测试：`tests/frictionWorkbench.test.ts`（W2-1～W2-7）
- 临时浏览器检查脚本：`/tmp/pv-e2e003/check.mjs`（一次性验证，不纳入仓库）

---

## F. 未解决事项与后续

- 既有 `tests/e2e/frictionTeachingWorkbench.spec.mjs` 仍使用旧 `#causalPanel` 与六步断言；`npm test` 不执行该目录，本任务按范围未改它。更新与完整端到端验收属于 P2-002-004。
- 本任务未验证学生学习效果，也未做截图归档；截图/录屏属于 P2-002-004 的验收项 D6/D7。
- 任务卡 status 仍为 `blocked`，本任务未擅自推进（审批方应在依赖合并后改为 ready/done）。
- 报告不记录提交 SHA，避免报告回填造成提交头循环；PR 以 Draft 提交，不合并。
