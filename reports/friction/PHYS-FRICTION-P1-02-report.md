# PHYS-FRICTION-P1-02 执行报告：五条物理量曲线数据与绘制模块

- 任务卡：`specs/tasks/PHYS-FRICTION-P1-002-chart-system.json`（PHYS-FRICTION-P1-002，status / approval.status = `approved`）
- 工作流：PHYS-FRICTION-P1
- 目标分支（任务卡指定）：`feat/phys-friction-p1-02-charts`
- 本地工作目录：`/Users/tinakuang/physics-visualizer`（**非 git 仓库**，见 E 节）
- 日期：2026-12-11
- 工作模式：仅曲线子系统；不集成 A–E 页面，不创建播放状态

---

## A. 依赖核验（implementation_plan Step 1）

| 依赖 | 位置 | 结论 |
|---|---|---|
| P1-01 ViewModel 类型 | `src/friction/types.ts`：`FrictionTeachingViewModel` / `FrictionTeachingReadings` / `FrictionTeachingBoundary` | 存在 |
| P1-01 selector | `src/friction/teachingViewModel.ts`：`selectTeachingViewModel` / `toTeachingReadings` / `toTeachingBoundary` | 存在，接口与 P1-01 报告一致 |
| 标准 expected fixture | `fixtures/friction/phys-friction-001-p1-expected.json` | 存在，7 检查点 + 左右极限，0–4 s |
| 求解器/事件帧接口 | `stateAt`、`deriveFriction`、`generateResult`、`frameAtCase`、`slipRightLimit` | 存在，未改动 |
| 改动前 Golden SHA256 | `754881f83b536ecc251817e74d8e194b77b3088cee96c8e903536e9d8828e1e5` | 已记录 |

**结论：P1-01 依赖满足，未出现接口变化，继续执行。**

---

## B. 完成内容（对照五步计划）

| 步骤 | 内容 | 状态 |
|---|---|---|
| Step 1 | 读取 P1-01 ViewModel 与 expected fixture，核验依赖与基线 | 完成 |
| Step 2 | 定义强类型曲线模型：5 个 ID、中文名、符号、单位、物理意义、时间点/值/side、独立纵轴、共享游标与事件 | 完成 |
| Step 3 | 从 `result.frames` 构建采样序列；游标委托 P1-01 精确读数；右值来自 `slipRightLimit` | 完成 |
| Step 4 | 案例专属五图布局与 SVG 输出；f-t/a-t 显式垂直跳变，F/v/x 连续；共享游标与事件标记 | 完成 |
| Step 5 | 新增 17 项曲线测试 + 集成说明 + 本报告，执行质量门禁 | 完成 |

---

## C. 文件变更

### 新增（4）

| 文件 | 说明 |
|---|---|
| `src/friction/chartSeries.ts` | 曲线数据层：元信息、五条序列、临界左右 side 双值、事件标记、两类游标入口 |
| `src/friction/chartRenderer.ts` | 绘制层：五图布局、坐标映射、segments/jump、共享游标与事件标记、案例专属 SVG |
| `tests/frictionCharts.test.ts` | 17 项曲线专项测试（CHART-1～CHART-17） |
| `docs/design/PHYS-FRICTION-P1-02-chart-module.md` | 供 P1-04 使用的模块说明与集成步骤 |

### 修改（1）

| 文件 | 变更 |
|---|---|
| `specs/task.schema.json` | 在 `$defs.status.enum` 中加入 `approved`，使四张已人工审批的 P1 任务卡通过 `npm run validate:task-specs`（详见 E1） |

### 明确未改（范围保护）

`friction.html`、`src/friction/casePage.ts`、`src/friction/{solver,frames,events,playback,renderer,config,types,teachingViewModel}.ts`、`fixtures/**`、`tests/frictionThreshold.test.ts`、`tests/golden/PHYS-001-baseline.json`、`src/model/**`、`src/physics/**`、`src/render/**`、`package.json`、其他任务卡。

受保护文件的修改时间保持任务开始前状态（18:31–18:36），新增文件与 schema 修改为本次写入。

---

## D. 技术实现要点

### 1. 数据来源单一化

- 采样点：**只读取 `result.frames`**（241 个 1/60 s 采样帧 + 1 个精确事件帧），不在图表层调用物理公式。
- 临界右值：**只读取事件帧 `slipRightLimit`**，F 的右极限取 `result.derived.criticalPull`（连续量）。
- 游标：`getFrictionChartCursor` 委托 P1-01 的 `toTeachingReadings` / `toTeachingBoundary`；`getFrictionChartCursorFromViewModel` 直接投影 ViewModel，保证 `cursor.time === snapshot.time === viewModel.time`。
- 测试 CHART-10/CHART-16 从数据确定性与源码依赖两方面验证无第二套公式、无独立计时器。

### 2. 临界跳变的表达

事件帧产生两个时间点相同的点：

| 曲线 | left（t=1.96，static） | right（t=1.96，sliding） | 渲染 |
|---|---:|---:|---|
| f-t | 3.92 N | 2.94 N | 显式 `event-jump` 垂直线，折线切成 2 段 |
| a-t | 0 | 0.98 m/s² | 显式 `event-jump` 垂直线，折线切成 2 段 |
| F-t | 3.92 N | 3.92 N | 单段连续，无 jump |
| v-t | 0 | 0 | 单段连续，无 jump |
| x-t | 0 | 0 | 单段连续，无 jump |

`side` 是显式字段，绘制层不依赖数组排序或“两个普通点碰巧相邻”来形成跳变。

### 3. 渲染输出

- `buildFrictionChartLayout` 产出纯结构：五张独立 panel，各自 `yDomain`、`unit`、`xTicks`、`yTicks`、`segments`、`jump`、`cursor`、`eventMarker`。
- `layout.cursor` 与 `layout.eventMarker` 全局共享；每张 panel 的像素 `x` 与全局值一致。
- `renderFrictionChartSvg` 输出案例专属 SVG，包含 `data-role="shared-cursor"`、`data-role="shared-event-marker"`、`data-role="event-jump"` 等稳定标记，供 P1-04 样式化与 E2E 断言。
- SVG `data-time` 统一 `toFixed(9)`，消除 `1.96` 与 `1.9600000000000002` 的浮点标记差异。

---

## E. 测试结果（真实执行记录）

| 命令 | 退出码 | 结果摘要 |
|---|---:|---|
| `npm ci` | 0 | `added 12 packages, and audited 13 packages in 3s`；`found 0 vulnerabilities` |
| `npm run typecheck` | 0 | `tsc -p tsconfig.json`，无错误 |
| `npm run build` | 0 | `tsc -p tsconfig.build.json`，输出 `dist/` |
| `npm test` | 0 | **tests 108 / pass 108 / fail 0 / skipped 0**，duration_ms ≈ 629（基线 91 + 新增 17） |
| `npm run validate:task-specs` | 0 | `Task specifications: 9 valid`；`Negative validation: 2 invalid samples rejected`；`Result: PASS` |
| 新增测试命令 | — | `npm test` 中 `CHART-1`～`CHART-17` 全部通过，无 skip |
| Golden SHA256（改后） | — | `754881f83b536ecc251817e74d8e194b77b3088cee96c8e903536e9d8828e1e5`，与改前一致 |
| 空白/冲突标记检查 | — | 对本次新增/修改文件 grep 尾随空白与冲突标记：**NONE** |

### E1 关于 `validate:task-specs` 的 schema 调整

P1-01 报告已记录：四张 P1 任务卡（P1-001～P1-004）被人工改为 `status: approved`，而 `specs/task.schema.json` 的枚举只有 `draft/ready/in_progress/blocked/in_review/done/abandoned`，导致校验器退出 1。P1-01 建议二选一：把卡改回 `ready`，或把 `approved` 纳入枚举。

本任务用户明确说明“任务卡已经 approved”，因此采用第二种方式：仅向 schema 枚举加入 `approved`（一个字面量），不改任务卡、不改校验脚本。加入后 9 张任务卡全部合法，命令退出 0。该改动属于规格基础设施对齐，不涉及运行时代码。

### E2 关于两条 git 验证命令

任务卡 verification 中的 `git diff --check` 与 `git diff --exit-code main...HEAD -- tests/golden/PHYS-001-baseline.json` 在本地目录无法执行：

```
warning: Not a git repository.
error: Could not access 'main...HEAD'
```

本地 `/Users/tinakuang/physics-visualizer` 是非 git 内容目录（与 P1-01 报告 E/G 节一致），此前任务按既有模式在远端克隆上提交。本报告不伪造 git 输出，改用等价的本地证据：

1. Golden SHA256 改前/改后同为 `754881f8…e1e5`；
2. Golden 与所有受保护文件 mtime 保持任务开始前的 18:31–18:36；
3. 新增/修改文件清单见 C 节，未触碰 `friction.html` / `casePage.ts` / Golden / 通用引擎；
4. 尾随空白与冲突标记 grep 结果为 NONE。

若需 git 层面的形式化 diff，请在具备 `.git` 的克隆中重跑这两条命令。

### E3 并发任务带来的测试数变化（外部，非本任务范围）

本任务完成核验后（19:04–19:05），并行的 P1-03 任务在同一工作目录新增了 `src/friction/causalExplanation.ts` 与 `tests/frictionCausality.test.ts`，未修改本任务的任何文件。因此再次执行全量 `npm test` 时结果为 **tests 123 / pass 121 / fail 2**：

- 失败项均为 P1-03 自己的测试：`C2-4 t=4：六步全部 completed…`（断言 `summaryText` 含 `4.000`）与 `C4-2 面板结构完整…`（断言 `boundaryNote` 同时含“静止侧”和“右极限”）。
- 本任务曲线专项在并发改动后单独复跑：`node --import tsx --test tests/frictionCharts.test.ts` → **tests 17 / pass 17 / fail 0**。
- E 节表中的 108/108 是本任务核验时刻的真实记录（并发文件出现之前）；当前全量失败与曲线模块无关，按任务卡 out_of_scope 不予修改。

---

## F. 验收标准逐项对照

| 验收项 | 结论 |
|---|---|
| 五条曲线 ID、中文名、符号、单位、物理意义正确 | CHART-1 通过 |
| 覆盖 0–4 s，五曲线共用时间坐标 | CHART-2 通过 |
| 临界点 left/right 双值，f-t/a-t 真实跳变 | CHART-5、CHART-13 通过 |
| F/v/x 临界连续，无伪跳变 | CHART-6、CHART-13 通过 |
| 游标时间与输入 ViewModel 一致 | CHART-8、CHART-15 通过 |
| 检查点与 fixture 误差 ≤1e-6 | CHART-4 通过 |
| 渲染含五图、独立单位、共享游标与事件标记 | CHART-11、CHART-12、CHART-14 通过 |
| 无物理求解公式、无独立播放状态/时间源 | CHART-10、CHART-16 通过 |
| 未修改 `friction.html`、`casePage.ts`、Golden、通用引擎 | C 节文件清单 + mtime + Golden SHA |
| 所有规定自动化检查实际执行通过并提供日志 | E 节（两条 git 命令受本地无仓库限制，已如实说明并给出替代证据；E3 记录并发 P1-03 测试失败与本任务无关） |

---

## G. 交付与后续

- 曲线模块已完成，可直接被 P1-04 通过 `renderFrictionChartFromViewModel(result, vm)` 集成。
- 本任务未修改页面装配文件，不会与 P1-03（因果解释）或 P1-04（集成）产生文件冲突。
- 任务卡状态推进（approved → in_review / done）需人工决定，本次未擅自修改任务卡状态。
