# PHYS-FRICTION-P2-002-004 执行报告：P2-002 工作台浏览器端到端验收

- 任务卡：`specs/tasks/PHYS-FRICTION-P2-002-004-workbench-e2e.json`（原始 status = `blocked`，approval.status = `approved`）
- 设计基线：`specs/design/PHYS-FRICTION-P2-002-TEACHING-WORKBENCH-DESIGN-01.md` §8-A/B/C/D
- 前置任务：P2-002-001 / 002 / 003 均已验收并合并；本任务基于合并后 main `ef46e2cf087414fa57070749dc540880677ec8f0`
- 目标分支：`test/phys-friction-p2-002-04-workbench-e2e`
- 日期：2026-12-11

---

## A. 前置与环境核验（implementation_plan Step 1）

| 项目 | 核验结果 | 结论 |
|---|---|---|
| 三项前置 PR | #20 / #21 / #22 均已 merge 到 main | 满足启动条件 |
| `playwright-core` | 仓库 `node_modules` **未安装**；本机缓存 `/tmp/pv-e2e003/node_modules/playwright-core@1.49.0` 可用 | 复用已有缓存，未向仓库新增依赖 |
| Chrome | `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` 存在，`channel: "chrome"` 可启动 | 可用 |
| HTTP 服务 | `python3 -m http.server 8765 --bind 127.0.0.1`，`GET /friction.html` 返回 HTTP 200 | 可用 |
| 模块解析 | ESM 不识别 `NODE_PATH`；在**临时克隆的 gitignored node_modules** 中建立指向缓存模块的软链接 | 仅影响临时验证环境，`package.json` / lockfile 未变 |

按任务约束，未安装或新增任何浏览器依赖；若缓存不可用本应停止并标记 blocked，本次核验通过，故继续执行。

---

## B. 完成内容（对照实施计划）

| 步骤 | 内容 | 状态 |
|---|---|---|
| Step 1 | 核对三项前置合并与浏览器运行时 | 完成 |
| Step 2 | 更新页面结构断言：A→控制→B/C→E→D、E 五步可见、D 默认折叠 | 完成 |
| Step 3 | 增加 D 点击/键盘展开与折叠断言，时间/播放/速度不变，游标恢复 | 完成 |
| Step 4 | 更新四类时间状态、临界双侧、全部播放交互断言 | 完成 |
| Step 5 | 截图路径改为仓库相对路径 + 环境变量；输出 5 张截图 | 完成 |
| Step 6 | 实际启动浏览器与 HTTP 服务运行 E2E，修复真实失败后全绿 | 完成 |
| Step 7 | 全量质量门禁、日志/截图/报告与 Draft PR | 完成 |

---

## C. 文件变更

### 修改（3）

| 文件 | 变更 |
|---|---|
| `tests/e2e/frictionTeachingWorkbench.spec.mjs` | 由旧六步因果断言改为 P2-002 五步面板断言；新增页面顺序、D disclosure、四状态、播放交互、键盘与窄屏覆盖；截图路径改为 `resolve(process.cwd(), "reports/friction/screenshots")`，可用 `FRICTION_E2E_SHOT_DIR` / `FRICTION_E2E_BASE` 覆盖 |
| `src/friction/casePage.ts` | **真实 E2E 失败修复**：D 折叠时清空既有图表 DOM（`charts.replaceChildren()`），避免二次折叠后残留 SVG；展开逻辑与单一时间源不变 |
| `reports/friction/P2-002-004-e2e-output.txt` | 实际执行日志（54 PASS / 0 FAIL） |

### 新增（6）

| 文件 | 说明 |
|---|---|
| `reports/friction/PHYS-FRICTION-P2-002-004-report.md` | 本报告 |
| `reports/friction/screenshots/P2-002-004-before-critical.png` | t=1.50 s 临界前 |
| `reports/friction/screenshots/P2-002-004-at-critical.png` | t=1.96 s 临界边界 |
| `reports/friction/screenshots/P2-002-004-after-critical.png` | t=2.50 s 临界后 |
| `reports/friction/screenshots/P2-002-004-end-4s.png` | t=4.00 s 终点 |
| `reports/friction/screenshots/P2-002-004-narrow.png` | 390×844 窄屏 + 键盘展开 D |

### 明确未改

物理求解器、事件、播放控制器、配置、ViewModel、001/002 模型与 renderer、旧因果模块、曲线算法、`friction.html`、Golden、`package.json` / lockfile、任务卡。

---

## D. E2E 实测结果

### 运行命令与证据

- 服务：`python3 -m http.server 8765 --bind 127.0.0.1`（克隆目录，生产构建）
- 测试：`node tests/e2e/frictionTeachingWorkbench.spec.mjs`
- 日志：`reports/friction/P2-002-004-e2e-output.txt`
- 汇总：**54 pass / 0 fail / 54 total**，无页面运行时错误（favicon 404 已过滤）

### 关键断言摘要

| 分组 | 结果 |
|---|---|
| 页面结构 | DOM 顺序 A→控制→B/C→E→D；E 五步默认可见且无旧六步编号；D 默认折叠、折叠时无 SVG；无参数编辑入口；时间轴 step=any/max=4 |
| D disclosure | 点击展开出现 1 个 SVG / 5 张子图 / 临界标记；二次折叠后 SVG 清空；键盘 Enter 可展开；折叠/展开前后 clock、播放按钮文字、倍速均不变；展开后游标 x1 恢复 `611.750` |
| 临界前 t=1.5 | clock=1.500000、stage=static、突出“静止阶段”，截图已存 |
| 临界 t=1.96 | 事件跳转精确；B/C 当前读数 static 侧 f=3.92/a=0、右极限 f=2.94/a=0.98；E 突出“临界条件”并分别显示两侧标签与数值，截图已存 |
| 临界后 t=2.5 | stage=sliding、突出“滑动阶段、运动分析”、含牛顿第二定律；D 游标随 1.5→2.5 由 398.250 变至 611.750，截图已存 |
| 播放交互 | 重置、逐帧前进/后退、2× 倍速、播放推进（0.600000）、暂停后时间稳定（0.666600）全部通过 |
| 终点 t=4 | v=6.160800 / x=4.869072，突出“运动分析”，E 总结含 6.1608/4.869072，截图已存 |
| 窄屏 390×844 | 顺序一致、E 五步可见、D 默认折叠、键盘展开后五图可见，截图已存 |

### E2E 发现的真实缺陷与修复

首轮运行 53 pass / 1 fail：`折叠后图表隐藏` 失败（二次折叠后 `#frictionCharts svg` 仍为 1）。原因是 `casePage.ts` 仅在 D 展开时写入 SVG，折叠时未清理旧 DOM。修复方式是在折叠且容器非空时调用 `charts.replaceChildren()`；未降低或删除断言。修复后 54/54 通过。

---

## E. 质量门禁（真实执行记录）

在合并后 main `ef46e2c` 的纯净克隆中执行：

| 命令 | 退出码 | 结果摘要 |
|---|---:|---|
| `npm ci` | 0 | `found 0 vulnerabilities` |
| `npm run validate:task-specs` | 0 | `13 valid`，2 负向样例被拒，`Result: PASS` |
| `npm run typecheck` | 0 | 无错误 |
| `npm run build` | 0 | 无错误 |
| `npm test` | 0 | **163 / 163 pass，0 fail** |
| E2E | 0 | **54 / 54 pass，0 fail** |
| `git diff --check`（含暂存） | 0 | 无尾随空白与冲突标记 |
| `git diff --exit-code main -- tests/golden/PHYS-001-baseline.json` | 0 | Golden 无 diff |
| 受保护路径 diff | 0 | 求解器/播放/配置/ViewModel/001/002/因果/曲线/页面结构测试/Golden/依赖/任务卡均未改动 |

Golden 内容 SHA-256 仍为 `754881f83b536ecc251817e74d8e194b77b3088cee96c8e903536e9d8828e1e5`。

---

## F. 未解决事项与后续

- `playwright-core` 仍是本机缓存中的既有依赖，未进入仓库 `package.json`；若换机复现 E2E，需要先由人工批准并配置该依赖，本任务未擅自引入。
- CI `quality-gate` 仍未纳入 E2E（任务卡背景已说明现状）；是否纳入需单独决策。
- 本任务不验证学生学习效果或知识迁移；截图仅作为界面与时间状态证据。
- 任务卡 status 仍为 `blocked`，本任务未擅自推进（审批方应在依赖满足后调整）。
- 报告不记录提交 SHA，避免报告回填造成提交头循环；PR 以 Draft 提交，不合并。
