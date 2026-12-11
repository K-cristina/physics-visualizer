# PHYS-FRICTION-P2-003-001 执行报告：顶部时间控制与 A/E 主区域布局

- 任务卡：`specs/tasks/phys-friction-p2-003-001.json`（status = `ready`，approval.status = `approved`）
- 设计基线：`specs/design/PHYS-FRICTION-P2-003-VISUAL-HIERARCHY-DESIGN-01.md` §3.1–§3.3、§6
- 基线：`main` 最新 `def81823d69265e39ca7bef5a70dae14b4aac264`（含 P2-003 设计与三张任务卡）
- 工作分支：`feat/phys-friction-p2-003-001-primary-layout`
- 日期：2026-12-11

---

## A. 前置与基线（Step 1）

- 已将远端 main `def8182` 同步到本地与克隆，新增 1 份设计 + 3 张 P2-003 任务卡；`npm run validate:task-specs` 基线为 16 valid。
- 核对当前页面顺序：A → 全局时间控制 → B/C → E → D（`friction.html`）。
- 与设计差异：需要把全局时间控制移到顶部，并让 A/E 成为桌面并列主区域；B/C 紧凑化属于 P2-003-002，本任务未做。

---

## B. 完成内容（对照实施计划）

| 步骤 | 内容 | 状态 |
|---|---|---|
| Step 1 | 同步 main 并核对设计/页面/测试/装配 | 完成 |
| Step 2 | 全局时间控制移到主内容顶部；A/E 放入同一主区域 | 完成 |
| Step 3 | 桌面 A/E 并列（1.1:1）、窄屏单列；Canvas 保持比例不裁切 | 完成 |
| Step 4 | 更新结构测试与 E2E：DOM 顺序、并列/单列、无横向溢出、resize 不改状态 | 完成 |
| Step 5 | 全量门禁、真实浏览器 E2E、桌面/窄屏截图与本报告 | 完成 |

---

## C. 文件变更

### 修改（3）

| 文件 | 变更 |
|---|---|
| `friction.html` | `<div id="globalControls">` 移到最顶部；新增 `<div class="main-grid" id="mainGrid">` 包裹 A 与 E；桌面 grid `minmax(0,1.1fr) minmax(0,1fr)`，`@media (max-width:860px)` 单列；`.wrap` 1000→1180px；Canvas 加 `max-width:100%` 防溢出；未使用 CSS `order` |
| `tests/frictionWorkbench.test.ts` | W2-1 顺序改为 控制→A→E→B/C→D；新增 W3-1（控制先于所有区域、A/E 同属主区域）与 W3-2（桌面两列比例、窄屏单列、Canvas 比例、无 CSS order） |
| `tests/e2e/frictionTeachingWorkbench.spec.mjs` | 顺序断言改为 DOM 文档顺序判断（桌面并列时 A/E 的 `top` 相同）；新增桌面 A/E 并列、Canvas 比例与不溢出、无横向溢出、resize 不改时间/播放/倍速、窄屏 A/E 单列断言；截图前缀可用 `FRICTION_E2E_SHOT_PREFIX` 覆盖，避免覆盖 P2-002-004 证据 |

### 新增（7）

`reports/friction/P2-003-001-e2e-output.txt`（E2E 日志）与 5 张截图：`P2-003-001-{before-critical,at-critical,after-critical,end-4s,narrow}.png`；本报告。

### 明确未改

`src/friction/**`（含 casePage、ViewModel、E 模型与 renderer、曲线与因果模块）、`src/model/**`、`src/physics/**`、`src/render/**`、`tests/golden/**`、`package.json` / lockfile、全部规格与任务卡。B/C 紧凑化留待 P2-003-002。

---

## D. 布局实现要点

- **DOM 阅读顺序**：全局时间控制 → `mainGrid`（A → E）→ B/C → D。桌面并列与窄屏单列都由同一 DOM 结构配合 CSS grid 断点实现，不靠 `order` 重排。
- **桌面**：`.main-grid` 两列约 1.1:1，A 略宽；`.wrap` 放宽到 1180px 以保证 E 五步文案可读。实测 A.right=661.8、E.left=673.8，两区域并列且无重叠。
- **窄屏**：≤860px 时 `.main-grid` 单列；实测 `top` 顺序 202（控制）< 420（A）< 731（E）< 1572（B/C）< 1828（D），A/E 左边缘一致，无横向溢出。
- **Canvas**：保持 `width:100%; height:auto`，新增 `max-width:100%`；实测宽高比 1.710（960/560≈1.714），未变形或裁切。
- **时间源不变**：未修改 `casePage.ts`；仍是单次 snapshot → 单个 ViewModel。E2E 证实窗口 resize 前后时钟、播放按钮、倍速均不变。

---

## E. 验证结果

### 自动化门禁（基线 `def8182` 克隆）

| 命令 | 退出码 | 结果 |
|---|---:|---|
| `npm ci` | 0 | `found 0 vulnerabilities` |
| `npm run validate:task-specs` | 0 | `16 valid`，2 负向样例被拒，`Result: PASS` |
| `npm run typecheck` | 0 | 无错误 |
| `npm run build` | 0 | 无错误 |
| `npm test` | 0 | **165 / 165 pass**（基线 163 + 新增 W3-1/W3-2） |
| `git diff --check`（含暂存） | 0 | 无尾随空白与冲突标记 |
| Golden diff | 0 | `tests/golden/PHYS-001-baseline.json` 无变化 |
| 受保护路径 diff | 0 | `src/**`、Golden、依赖、规格、任务卡均未改动 |

### 浏览器 E2E（真实 Chrome + 本地 8765 服务）

`FRICTION_E2E_SHOT_PREFIX=P2-003-001 node tests/e2e/frictionTeachingWorkbench.spec.mjs` → **62 pass / 0 fail / 62 total**，日志见 `reports/friction/P2-003-001-e2e-output.txt`。

覆盖：顶部控制与 DOM 顺序、桌面 A/E 并列、Canvas 比例与防溢出、四时间状态与临界双侧、D 折叠/展开与键盘操作、播放/暂停/重置/逐帧/倍速/事件跳转、窗口 resize 与窄屏单列、无横向溢出与无运行时错误。

### E2E 断言修正说明

首轮 61/62：`DOM 顺序…` 失败，因为桌面 A/E 并列导致两者 `top` 完全相同，旧的“top 严格递增”检查把并列误判为顺序错误。改为用 `compareDocumentPosition` 直接验证 **DOM 文档顺序**，并列视觉关系由新增的 A/E 并列断言覆盖；未删除或弱化任何验收场景，重跑 62/62 通过。

### 截图

- `P2-003-001-before-critical.png` / `at-critical.png` / `after-critical.png` / `end-4s.png`：桌面 1280×1000，验证顶部控制、A/E 并列和 E 内容可读。
- `P2-003-001-narrow.png`：390×844，验证单列顺序与无溢出。
- 说明：截图在 E2E 流程后段生成，D 处于已展开状态以便同时观察曲线；D 默认折叠由独立断言验证。

---

## F. 未解决事项与后续

- B/C 紧凑化（设计 §3.4）属于 P2-003-002，本任务未改；当前 B/C 仍沿用 P2-002 的面板高度与字号。
- `playwright-core` 仍为本机既有缓存，未作为仓库依赖；换机复现需人工批准后再配置。
- 任务卡 status 保持 `ready`，本任务未擅自推进，等待人工验收。
- 报告不记录提交 SHA，避免报告回填造成提交头循环；PR 以 Draft 提交，不合并。
