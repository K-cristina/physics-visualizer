# PHYS-FRICTION-P2-004-004 执行报告：统一集成与真实浏览器端到端验收

- 任务卡：`specs/tasks/phys-friction-p2-004-004.json`（审批 `approved`；因 001/002/003 已合并，由 `blocked` 解锁为 `ready`）
- 设计基线：`specs/design/PHYS-FRICTION-P2-004-WORKBENCH-MATH-DESIGN-01.md` §7–§8
- 基线：`main` 最新 `0fab539`（Merge PR #31，P2-004-003 精确数值表达）
- 工作分支：`test/phys-friction-p2-004-004-e2e`
- 日期：2026-12-12

---

## A. 前置与范围

- 已确认 PR #29（001 布局）、PR #30（002 KaTeX）、PR #31（003 精确数值）全部合并到 `main`；从 `origin/main 0fab539` 创建验收分支。
- 浏览器环境：Google Chrome `158.0.8127.108`；`playwright-core` 使用本机缓存软链接；本地静态服务 `http://127.0.0.1:8765/friction.html`。未新增 Playwright、Chrome 或其他 E2E 依赖。
- 本任务只更新任务卡状态、E2E 脚本与验收证据；不修改物理模型、solver、案例参数、Golden、页面运行时逻辑或通用物理引擎。
- 本次是**界面与数据流验收**，不宣称正式学习效果验证。

---

## B. 完成内容

| 步骤 | 内容 | 状态 |
|---|---|---|
| Step 1 | 确认前三项合并，核验 Chrome / playwright-core / 本地 HTTP server | 完成 |
| Step 2 | 扩展结构、A 可观察性、B/C 融合、窄屏顺序断言 | 完成（复用并保留前序断言） |
| Step 3 | 在真实浏览器验证 KaTeX、裸 LaTeX、公式降级、分数/根式/小数/近似值 | 完成 |
| Step 4 | 验证四时间状态、播放控制、临界双侧与 A/E/B/C/D 同步 | 完成 |
| Step 5 | 采集截图与日志，输出本报告，执行质量门禁 | 完成 |

---

## C. 文件变更

| 文件 | 内容 |
|---|---|
| `specs/tasks/phys-friction-p2-004-004.json` | `status` 从 `blocked` 改为 `ready`。 |
| `tests/e2e/frictionTeachingWorkbench.spec.mjs` | 默认截图前缀改为 `P2-004-004`；新增浏览器内 KaTeX DOM 检查、裸 LaTeX 与公式溢出检查、formatter 模块实测、非法公式降级实测、临界态 11 条公式计数、窄屏公式无溢出检查；保留全部前序布局/交互/同步断言。 |
| `reports/friction/PHYS-FRICTION-P2-004-004-report.md` | 本报告。 |
| `reports/friction/P2-004-004-e2e-output.txt` | 实际执行日志。 |
| `reports/friction/screenshots/P2-004-004-*.png` | 6 张真实浏览器截图。 |

明确未改：`friction.html`、`src/**`、`package.json` / lockfile、物理模型、Golden、P2-004-001/002/003 报告与截图。

---

## D. 验收覆盖

### 布局与可读性

- 顶部题目条件区跨全宽；桌面 A/E 并列，A 占比约 0.580；Canvas CSS 宽 687px，保持 960:560 比例且不溢出。
- A 内包含控制、时间轴、D 曲线与四角 HUD；无独立 B/C 大面板。B/C 四角完整、中央安全区无遮挡、锚点稳定。
- 窄屏顺序为题目条件→A→E，单列无横向溢出；HUD 四角仍完整且不遮挡中央。
- E 五步桌面宽度约 489px；窄屏约 340px；公式与工作台均无横向溢出。

### KaTeX 与数值表达

- 浏览器 DOM 实测：初始 9 条 display 公式全部含 `.katex`、0 条降级、无可见裸 LaTeX。
- 临界态 DOM 实测：9 条步骤公式 + 2 条边界公式共 11 条均经 KaTeX 排版，0 条降级。
- 页面内动态导入 `numericFormatter.js` / `exactValue.js` 实测：
  - 分数：`1/3` 与 `\frac{1}{3}`；
  - 受控根式：`2√2 m` 与 `2\sqrt{2} \mathrm{m}`；
  - 有限小数：`9.8 m/s²`；
  - 近似值：`≈ 3.23 s` 与 `\approx 3.23 \mathrm{s}`。
- 页面内调用 `renderFormula` 注入 `\write18{bad}`：返回 `rendered=false`，可见文本为转义后的可读降级标签 `降级 <b>可读</b>`，`data-fallback` 记录“不允许的 LaTeX 命令”，且浏览器未生成真实 `<b>` 节点。
- 本案例物理输出：临界 `1.96 / 3.92 / 0 / 2.94 / 0.98` 为精确值；非解析点显示 `≈`；终点显示 `v=6.1608`、`x=4.869072`。

### 时间状态与一致性

- 覆盖 `t=0`、临界前 `1.5`、临界 `1.96`、临界后 `2.5`、终点 `4`。
- 每一状态均断言全局时钟、B/C 读数、E 当前步骤、D 游标与 A Canvas 来自同一 ViewModel。
- 临界帧保留 static 侧 `f=3.92/a=0` 与 sliding right-limit `f=2.94/a=0.98`，两侧独立且不覆盖。
- 播放、暂停、重置、逐帧、倍速、真实拖动、滚动、D 折叠展开、resize 均不改变时间源与播放状态。

---

## E. 验证结果

### 自动化门禁（任务分支实际执行）

| 命令 | 结果 |
|---|---|
| `npm ci` | 通过：`added 14 packages`，`0 vulnerabilities` |
| `npm run validate:task-specs` | 通过：`20 valid`，2 个负向样例被拒 |
| `npm run typecheck` | 通过 |
| `npm run build` | 通过（含本地 KaTeX 资源复制） |
| `npm test` | **199 / 199 pass** |
| `git diff --check` | 通过 |
| `git diff --exit-code main...HEAD -- tests/golden/PHYS-001-baseline.json` | 通过，Golden 无变化 |

### 真实浏览器 E2E

`FRICTION_E2E_SHOT_PREFIX=P2-004-004 node tests/e2e/frictionTeachingWorkbench.spec.mjs` → **103 pass / 0 fail / 103 total**。日志见 `reports/friction/P2-004-004-e2e-output.txt`。

首轮 102/103 的唯一失败是新增降级断言误以为拒绝原因应出现在可见文本中；实际实现把可读标签作为可见文本、把原因记录在 `data-fallback`。修正断言后复跑全通过，未修改运行时代码。

### 截图

- `P2-004-004-desktop-first-screen.png`：首屏结构、A 中央场景、四角 HUD 与 E 五步公式。
- `P2-004-004-before-critical.png` / `at-critical.png` / `after-critical.png` / `end-4s.png`：四状态全页截图。
- `P2-004-004-narrow.png`：390×844 窄屏全页截图。
- 人工核对首屏与终点截图：布局、公式、单位、精确数值与同步状态均正常。

---

## F. 结论与后续

- P2-004 的四项任务已在 `main` 全部集成；本验收未发现需要修改运行时代码的缺陷。
- 未新增浏览器依赖，Golden 无 diff，质量门禁与真实浏览器 E2E 均通过。
- 任务卡 `status` 保持 `ready`，等待人工验收；本报告不记录提交 SHA，避免报告回填造成提交头循环。
