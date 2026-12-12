# PHYS-FRICTION-P2-003-003 执行报告：视觉层级与统一时间状态浏览器验收

- 任务卡：`specs/tasks/phys-friction-p2-003-003.json`（status = `blocked`，approval.status = `approved`）
- 设计基线：`specs/design/PHYS-FRICTION-P2-003-VISUAL-HIERARCHY-DESIGN-01.md` §3–§4、§6
- 基线：`main` 最新 `92928dcee806af29495bc73281f2dd50378c7734`（Merge pull request #26，P2-003-002 已合并）
- 工作分支：`test/phys-friction-p2-003-003-browser-acceptance`
- 日期：2026-12-12

---

## A. 前置与环境（Step 1）

- 已确认 PR #25（P2-003-001）和 PR #26（P2-003-002）均已验收并合并；main 基线为 `92928dc`。
- 任务分支从 `origin/main` 创建，工作区干净。
- 复用本机 Chrome `158.0.8127.108`、Python 静态服务与已缓存 `playwright-core`；未修改 `package.json` / lockfile，未新增依赖、浏览器二进制或测试框架。
- 运行方式仍为本地 HTTP 服务 + 真实 Chrome：E2E 脚本通过 `FRICTION_E2E_BASE`、`FRICTION_E2E_SHOT_DIR`、`FRICTION_E2E_SHOT_PREFIX` 配置，截图路径可移植，无开发机绝对路径。

---

## B. 完成内容（对照实施计划）

| 步骤 | 内容 | 状态 |
|---|---|---|
| Step 1 | 确认 001/002 已合并，核验 Chrome、playwright-core、静态服务与分支 | 完成 |
| Step 2 | 扩展 E2E：顶部控制、桌面 A/E 并列与可读性、窄屏单列、B/C 紧凑与完整、D 默认折叠 | 完成 |
| Step 3 | 验证真实拖动、播放/暂停/重置/逐帧/倍速/SLIP_START、滚动、resize、D 折叠展开与跨通道同步 | 完成 |
| Step 4 | 采集桌面首屏、四关键状态、窄屏截图与执行日志，形成报告 | 完成 |

---

## C. 文件变更

### 修改（1）

| 文件 | 变更 |
|---|---|
| `tests/e2e/frictionTeachingWorkbench.spec.mjs` | 标题与默认截图前缀改为 P2-003-003；新增跨通道同步快照工具、真实鼠标拖动时间轴、滚动不改状态、B/C 次级信息可访问性兼容检查、桌面首屏截图、顶部控制位置、E 可读性、窄屏 B/C 紧凑断言；保留并复用 P2-002-004 / P2-003-001 / P2-003-002 全部验收断言。 |

### 新增（8）

- `reports/friction/PHYS-FRICTION-P2-003-003-report.md`（本报告）
- `reports/friction/P2-003-003-e2e-output.txt`（实际执行日志）
- `reports/friction/screenshots/P2-003-003-{desktop-first-screen,before-critical,at-critical,after-critical,end-4s,narrow}.png`（6 张截图）

### 明确未改

`friction.html`、`src/**`、`tests/*.test.ts`、`tests/golden/**`、`package.json` / lockfile、规格、设计文档与任务卡状态。本任务是浏览器验收，不修改运行时行为。

---

## D. 验收要点

### 布局与可读性

- 桌面实测顶部控制 top=124，A/E top=302；DOM 顺序为 控制→A→E→B/C→D，A/E 并列且 A 在前。
- E 主区域宽 556px、字号 16px，五步内容可读；Canvas 比例 1.710，接近 960/560，未裁切或溢出。
- 窄屏 390×844 实测视觉顺序 202 < 420 < 731 < 1568 < 1766，A/E 单列、无横向溢出；B/C 高 186px，A/E 较小者 287px，仍保持紧凑。

### B/C 次级信息说明

- 任务卡文字提到“B/C disclosure 展开/收起”，但 P2-003-002 的最终实现采用设计 §3.4 允许的“常驻紧凑次级行”，没有新增 details/summary。
- 本任务不修改运行时，因此 E2E 新增兼容检查：若页面存在 B/C details，则验证展开/收起且时间状态不变；当前实现下则验证次级行始终可见、滚动后仍可访问。该解释已在报告中明确，未把 DOM 单测当作浏览器验收。

### 统一时间状态

新增 `syncState()` 快照，同时比较 `#globalClock`、B/C 核心读数的“时间”字段、E 当前高亮步骤标题、D 游标 `x1` 与 A canvas 可绘制性。已在以下状态逐项验证一致：

- 初始 t=0
- 临界前 t=1.5
- 临界时 t=1.96（SLIP_START 跳转）
- 临界后 t=2.5
- 倍速 2x
- 逐帧回到 t=0
- 真实鼠标拖动到 t≈3.2（实测 3.216828）
- 播放中、暂停后、终点 t=4

滚动、窗口 resize、D 折叠/展开均不改时间、播放按钮状态或倍速；D 展开后游标恢复到当前时间。

---

## E. 验证结果

### 自动化门禁（任务分支）

| 命令 | 退出码 | 结果 |
|---|---:|---|
| `npm ci` | 0 | `added 12 packages, found 0 vulnerabilities` |
| `npm run validate:task-specs` | 0 | `16 valid`，2 负向样例被拒，`Result: PASS` |
| `npm run typecheck` | 0 | 无错误 |
| `npm run build` | 0 | 无错误 |
| `npm test` | 0 | **169 / 169 pass** |
| `git diff --check` | 0 | 无尾随空白与冲突标记 |
| `git diff --exit-code main...HEAD -- tests/golden/PHYS-001-baseline.json` | 0 | Golden 无变化 |

### 浏览器 E2E（真实 Chrome + 本地 8765 服务）

`FRICTION_E2E_SHOT_PREFIX=P2-003-003 node tests/e2e/frictionTeachingWorkbench.spec.mjs` → **88 pass / 0 fail / 88 total**，日志见 `reports/friction/P2-003-003-e2e-output.txt`。

相比 P2-003-002 的 68 项，本任务新增 20 项断言，覆盖顶部控制位置、桌面首屏、E 可读性、B/C 次级信息、滚动安全性、真实拖动、跨通道同步与窄屏 B/C 紧凑性；原有四状态、临界双侧、D 折叠/展开、播放控制、窄屏布局与无运行时错误断言全部保留并通过。

### 截图

- `P2-003-003-desktop-first-screen.png`：1280×1000 视口截图，顶部控制、A/E 主区域同屏可见；B/C 与 D 按设计位于主区域之后。
- `P2-003-003-before-critical.png` / `at-critical.png` / `after-critical.png` / `end-4s.png`：桌面四关键状态全页截图。
- `P2-003-003-narrow.png`：390×844 窄屏全页截图，验证单列和 B/C 换行。
- 四状态截图在 E2E 流程后段生成，D 处于已展开状态以便同时观察曲线；D 默认折叠由独立断言验证。

---

## F. 未解决事项与后续

- B/C 当前没有 disclosure 交互，本任务按设计允许选择验证“常驻次级行可访问”；若后续产品要求真正可折叠，应另开任务修改运行时并更新对应断言。
- 用户此前反馈的 A 场景尺寸与公式可读性仍按已确认方案另开无依赖任务处理，本任务未涉及。
- `playwright-core` 仍为本机缓存，未作为仓库依赖；换机复现需另行批准配置。
- 任务卡 status 保持 `blocked`，本任务未擅自推进，等待人工验收后再更新状态与合并。
- 报告不记录提交 SHA，避免报告回填造成提交头循环；PR 以 Draft 提交，不合并。
