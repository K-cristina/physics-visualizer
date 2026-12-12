# PHYS-FRICTION-P2-003-002 执行报告：B/C 紧凑状态读数

- 任务卡：`specs/tasks/phys-friction-p2-003-002.json`（status = `blocked`，approval.status = `approved`）
- 设计基线：`specs/design/PHYS-FRICTION-P2-003-VISUAL-HIERARCHY-DESIGN-01.md` §3.1–§3.4、§4、§6
- 基线：`main` 最新 `1133cb6`（Merge pull request #25，P2-003-001 已合并）
- 工作分支：`feat/phys-friction-p2-003-002-compact-readout`
- 日期：2026-12-11

---

## A. 前置与范围（Step 1）

- 已确认 P2-003-001 在远端 `main` 合并；本地与交付克隆均同步到 `1133cb6`。
- 当前页面顺序保持为：全局时间控制 → A/E 主区域 → B/C → D。本任务只调整 B/C 的视觉层级和数据排版。
- 明确不在本任务范围：A 场景绘制与尺寸、E 五步内容/公式展示、D 曲线数据与折叠行为、物理模型、ViewModel 数值、案例参数、Golden、依赖及任务卡状态。
- 用户针对 `P2-003-001-at-critical.png` 提出的“A 场景太小”和“公式希望 LaTeX 化”已记录；经确认采用**无依赖方案**另开任务处理，本任务不引入 KaTeX/MathJax，也不改 A/E。

---

## B. 完成内容（对照实施计划）

| 步骤 | 内容 | 状态 |
|---|---|---|
| Step 1 | 确认依赖已合并，核对 B/C DOM、ViewModel 字段与任务边界 | 完成 |
| Step 2 | 设计“核心运动读数 + 受力明细”两级分层，避开与 E 推导文案重复 | 完成 |
| Step 3 | 更新 `casePage.ts` 渲染结构与 `friction.html` 样式，所有数值继续来自同一 ViewModel | 完成 |
| Step 4 | 新增 W4-1～W4-4 DOM/结构测试，并扩展浏览器 E2E 覆盖字段完整性、精度和临界双侧 | 完成 |
| Step 5 | 全量门禁、真实浏览器 E2E、截图与本报告 | 完成 |

---

## C. 文件变更

### 修改（4）

| 文件 | 变更 |
|---|---|
| `src/friction/casePage.ts` | `renderReadout(vm)` 改为 `.readout__primary` 与 `.readout__secondary` 两级；核心层展示时间、阶段、x、v、a，次级层展示拉力、摩擦力、支持力、重力；临界事件帧标签独立为 `.readout__event`；临界双侧边界行改为 `.readout__boundary`。所有值仍来自传入的单一 `vm`，仍用 `toFixed(6)`，未新增 snapshot/ViewModel/物理计算。 |
| `friction.html` | `#channelBC` padding 8px 12px、标题 12px、hint 11px；`.readout` 12px / line-height 1.5 / padding 6px 10px；两级读数用 `display:flex; flex-wrap:wrap; min-width:0` 防止窄屏横向溢出；受力明细与边界行 11px，视觉权重低于核心读数。未使用 `order`，未改 DOM 阅读顺序。 |
| `tests/frictionWorkbench.test.ts` | 新增 W4-1（两层级与全部字段/单位/精度保留）、W4-2（临界 static 与 sliding right-limit 独立标注）、W4-3（B/C 不重复 E 推导文案，不自取 snapshot、不派生第二 ViewModel）、W4-4（样式更低调、可换行、窄屏不溢出）。 |
| `tests/e2e/frictionTeachingWorkbench.spec.mjs` | 新增 B/C 两级结构、高度对比、核心字段/受力字段可见、6 位小数仍存在、临界双侧标签断言；截图前缀保持可通过 `FRICTION_E2E_SHOT_PREFIX` 覆盖。 |

### 新增（7）

- `reports/friction/PHYS-FRICTION-P2-003-002-report.md`（本报告）
- `reports/friction/P2-003-002-e2e-output.txt`（E2E 日志）
- `reports/friction/screenshots/P2-003-002-{before-critical,at-critical,after-critical,end-4s,narrow}.png`（5 张截图）

### 明确未改

`src/friction/teachingViewModel.ts`、`src/friction/solutionSteps.ts`、`src/friction/solutionRenderer.ts`、`src/friction/chart*`、`src/model/**`、`src/physics/**`、`src/render/**`、`tests/golden/**`、`package.json` / lockfile、全部规格与设计文档、任务卡状态。A/E/D 与全局时间控制的结构和行为保持 P2-003-001 合并后的状态。

---

## D. 实现要点

- **信息分层**：第一层直接对应设计 §3.4 的默认优先级（时间/阶段、位置、速度、加速度）；第二层放拉力、摩擦力、支持力、重力，仍始终可见，不做隐藏，避免新增交互态。
- **数据同源**：`renderReadout(vm)` 只消费唯一渲染入口传入的 `FrictionTeachingViewModel`；没有读取 `result`、`snapshot` 或第二套配置。
- **临界语义不变**：`showBoundary` 仍由 `vm.boundary.isCriticalBoundary || vm.boundary.side === "after"` 决定；当前读数取 static 侧，`rightLimit` 仅作为“滑动侧右极限”并列展示。
- **响应式**：读数使用 flex-wrap 与 `min-width:0`；窄屏实测无横向溢出，次级信息仍可读。
- **视觉权重**：浏览器实测 B/C 高度 112px，A/E 主区域较小者高度 423px，B/C 约为主区域的 26.5%，明显低于 A/E。

---

## E. 验证结果

### 自动化门禁（基线 `1133cb6` 克隆）

| 命令 | 退出码 | 结果 |
|---|---:|---|
| `npm ci` | 0 | `added 12 packages, found 0 vulnerabilities` |
| `npm run validate:task-specs` | 0 | `16 valid`，2 负向样例被拒，`Result: PASS` |
| `npm run typecheck` | 0 | 无错误 |
| `npm run build` | 0 | 无错误 |
| `npm test` | 0 | **169 / 169 pass**（基线 165 + 新增 W4-1～W4-4） |
| `git diff --check` | 0 | 无尾随空白与冲突标记 |
| `git diff --exit-code main...HEAD -- tests/golden/PHYS-001-baseline.json` | 0 | Golden 无变化 |

### 浏览器 E2E（真实 Chrome + 本地 8765 服务）

`FRICTION_E2E_SHOT_PREFIX=P2-003-002 node tests/e2e/frictionTeachingWorkbench.spec.mjs` → **68 pass / 0 fail / 68 total**，日志见 `reports/friction/P2-003-002-e2e-output.txt`。

新增 6 项 B/C 断言结果：

- `B/C 采用两级读数分层`：primary=1，secondary=1。
- `B/C 高度明显低于 A/E 主区域`：BC=112px，main=423px。
- `B/C 核心运动读数全部保留`：时间、阶段、x、v、a 均可见。
- `B/C 受力明细全部保留`：拉力 F、摩擦力 f、支持力 N、重力 mg 均可见。
- `B/C 数值仍保持 6 位小数`：核心层 4 个、次级层 4 个 6 位小数。
- `B/C 临界边界仍独立标注 static 与 sliding right-limit`：临界读数 `f=3.920000 N, a=0.000000 m/s²`，右极限 `f=2.940000 N, a=0.980000 m/s²`。

原有 P2-002-004 / P2-003-001 场景全部保持通过：四时间状态与 E 高亮、播放/暂停/重置/逐帧/倍速/事件跳转、D 折叠/展开/键盘操作、D 游标随时间更新且不改播放状态、桌面 A/E 并列、窄屏单列、无横向溢出与无运行时错误。

### 截图

- `P2-003-002-before-critical.png` / `at-critical.png` / `after-critical.png` / `end-4s.png`：桌面 1280×1000，展示紧凑 B/C 与 A/E 主区域。
- `P2-003-002-narrow.png`：窄屏 390×844，展示单列与读数换行。
- 截图在 E2E 流程后段生成，D 处于已展开状态以便同时观察曲线；D 默认折叠由独立断言验证。

---

## F. 未解决事项与后续

- **A 场景偏小、看不清**：用户已反馈，确认由后续任务处理；本任务严格不改 A。
- **公式可读性 / LaTeX 化**：用户希望界面公式更易懂；已确认走**无依赖方案**，后续用浏览器原生 MathML/CSS 改善，不引入 KaTeX/MathJax。本任务未改 E 内容。
- `playwright-core` 仍为本机既有缓存，未作为仓库依赖；换机复现需另行批准配置。
- 任务卡 status 保持 `blocked`，本任务未擅自推进，等待人工验收后再更新状态与合并。
- 报告不记录提交 SHA，避免报告回填造成提交头循环；PR 以 Draft 提交，不合并。
