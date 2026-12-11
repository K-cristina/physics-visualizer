# PHYS-FRICTION-P2-002-001 执行报告：五步规范解题内容模型

- 任务卡：`specs/tasks/PHYS-FRICTION-P2-002-001-solution-model.json`（status = `ready`，approval.status = `approved`）
- 设计基线：`specs/design/PHYS-FRICTION-P2-002-TEACHING-WORKBENCH-DESIGN-01.md` §4.1–§4.4、§5.2–§5.3
- 任务卡基线提交：`3fc3cf5a43b6f044b130300f545ac5abda924eb5`
- 实际交付基线（远端 `main` 最新）：`89e46d534ea39abf7657ecd205432c68187859cf`
- 目标分支：`feat/phys-friction-p2-002-01-solution-model`
- 日期：2026-12-11
- 范围：只建立内容模型；不改页面装配、E 面板渲染、旧因果模块、物理求解器、Golden 与通用引擎

---

## A. 前置核验

| 依赖 | 位置 | 结论 |
|---|---|---|
| 统一教学 ViewModel | `src/friction/types.ts`：`FrictionTeachingViewModel` | 已提供 `time` / `readings` / `boundary` / `duration`，但缺少固定案例参数 |
| ViewModel 选择器 | `src/friction/teachingViewModel.ts`：`selectTeachingViewModel` | 纯派生，可原样投影 `result.config` |
| 案例配置 | `src/friction/config.ts`：`DEFAULT_FRICTION_CONFIG` | `m=1`、`g=9.8`、`μs=0.4`、`μk=0.3`、`k=2 N/s`、0–4 s |
| 临界语义 | `boundary.staticSide` / `boundary.rightLimit` / `isCriticalBoundary` | 静止侧与滑动侧右极限已分离，C3/T10 约定明确 |
| 基线差异 | 远端 `main` 相对任务卡基线仅新增 4 张 P2-002 任务卡，无源码变化 | 可在最新 `main` 上实施 |

**结论：依赖满足；ViewModel 参数字段确有必要扩展，其余接口保持不变。**

---

## B. 完成内容（对照实施计划）

| 步骤 | 内容 | 状态 |
|---|---|---|
| Step 1 | 核对设计五步文案、ViewModel 与 `FrictionThresholdConfig`；确认仅缺案例参数 | 完成 |
| Step 2 | `types.ts` 新增只读 `FrictionCaseParameters`，`teachingViewModel.ts` 从 `result.config` 原样投影 | 完成 |
| Step 3 | `solutionSteps.ts` 实现五步内容、四状态映射与纯函数入口 | 完成 |
| Step 4 | 临界 static / sliding-right-limit 双侧结构（带 side 标签）与终点总结 | 完成 |
| Step 5 | 新增 14 项专项测试 `tests/frictionSolutionSteps.test.ts` | 完成 |
| Step 6 | 全部门禁、范围保护核验、本报告与 Draft PR | 完成 |

---

## C. 文件变更

### 新增（3）

| 文件 | 说明 |
|---|---|
| `src/friction/solutionSteps.ts` | 五步规范解题内容模型：步骤定义、插值文案、状态映射、临界双侧读数、终点总结（306 行） |
| `tests/frictionSolutionSteps.test.ts` | 14 项专项测试（SOL-1～SOL-14，376 行） |
| `reports/friction/PHYS-FRICTION-P2-002-001-report.md` | 本报告 |

### 修改（2）

| 文件 | 变更 |
|---|---|
| `src/friction/types.ts` | 新增 `FrictionCaseParameters`（7 个只读字段）与 `FrictionTeachingViewModel.parameters` 字段；不改既有字段 |
| `src/friction/teachingViewModel.ts` | `selectTeachingViewModel` 从 `result.config` 原样投影 7 个参数，不计算新物理量，调用方无需改动 |

### 明确未改（范围保护）

`friction.html`、`src/friction/casePage.ts`、`src/friction/causalExplanation.ts`、`src/friction/causalRenderer.ts`、`src/friction/{solver,frames,events,playback,renderer,config}.ts`、`tests/golden/PHYS-001-baseline.json`、`tests/frictionWorkbench.test.ts`、`tests/frictionCausality.test.ts`、`tests/e2e/**`、`src/model/**`、`src/physics/**`、`src/render/**`、`package.json`、其他任务卡。

核验方式：逐文件计算本地 Git blob SHA-1 并与远端 `main` 的 tree 对比，`missing=0 / extra=2 / modified=2`（额外与修改项恰为本次四个源码/测试文件，报告为新增交付物）；在克隆仓库中 `git diff main -- <受保护路径>` 为空。

---

## D. 技术实现要点

### 1. 五步内容与插值

步骤 ID/顺序/标题固定为 `S1 研究对象与受力分析 → S2 静止阶段 → S3 临界条件 → S4 滑动阶段 → S5 运动分析`，文案基线逐条对应设计 §4.3。模板内的 `{normalForce|fMax|fk|tc}` 全部由 ViewModel 插值：

| 占位符 | 来源字段 | 标准案例值 |
|---|---|---:|
| `{normalForce}` | `vm.readings.normalForce` | 9.8 N |
| `{fMax}` | `vm.boundary.staticSide.friction` | 3.92 N |
| `{fk}` | `vm.boundary.rightLimit.friction` | 2.94 N |
| `{tc}` | `vm.boundary.criticalTime` | 1.96 s |

数值统一经 `fmt()`（最多 6 位小数、去尾零）格式化；模块内不含任何案例基线数值常量。消费者应读取 `*Text` 字段（插值后），模板字段保留便于溯源。

### 2. 时间状态与步骤突出

| 时间 | `timeState` | S1 | S2 | S3 | S4 | S5 |
|---|---|---|---|---|---|---|
| `0 ≤ t < t_c` | `before-critical` | prerequisite | focus | upcoming | upcoming | upcoming |
| `t = t_c` | `at-critical` | prerequisite | established | focus | upcoming | upcoming |
| `t_c < t < 4` | `sliding` | prerequisite | established | established | focus | focus |
| `t = 4` | `endpoint` | prerequisite | established | established | established | focus |

`t = t_c` 的 `stage` 遵循 static 侧约定；`t = 4` 额外生成终点总结（v=6.1608 m/s、x=4.869072 m），非终点 `summary` 为 `null`。步骤 1 在任何时刻保持 prerequisite。判定容差 `1e-9`，与设计 §5.3 一致。

### 3. 临界双侧与数值证据

`SolutionBoundary` 显式给出 `staticSide.side = "static"` / `sideLabel = "临界静止侧"`（f=3.92 N，a=0）与 `slidingRightLimit.side = "sliding"` / `sideLabel = "滑动侧右极限"`（f=2.94 N，a=0.98 m/s²），两组读数不合并、不覆盖当前帧。每步的 `values` 为精简证据并带 `source` 标签（`parameters` / `readings` / `boundary.staticSide` / `boundary.rightLimit`），不含工程字段、事件关联或曲线 ID。

### 4. 边界约束

- 唯一输入是 `FrictionTeachingViewModel`；不接收 result / snapshot / config，不创建求解器，不重算物理，不含播放状态与计时器（SOL-8/12/13 从行为与源码两方面验证）。
- 不写“静摩擦力始终等于最大静摩擦力”；S4 明确标注 `N=mg`、`f_k` 恒定为本案例特例而非普遍结论（SOL-11）。
- `rightLimit` 缺失时（仅合成 VM 场景）文案降级为“不可用”，`f_k` 证据回退 `readings` 并改标注来源，不抛错（SOL-14）。

---

## E. 质量门禁（真实执行记录）

在远端 `main` 的纯净克隆 `/tmp/pv-p2-001` 上复制四个交付文件后执行：

| 命令 | 退出码 | 结果摘要 |
|---|---:|---|
| `npm ci` | 0 | `added 12 packages`、`found 0 vulnerabilities` |
| `npm run validate:task-specs` | 0 | `13 valid`、2 个负向样例被拒、`Result: PASS` |
| `npm run typecheck` | 0 | `tsc -p tsconfig.json` 无错误 |
| `npm run build` | 0 | `tsc -p tsconfig.build.json` 无错误 |
| `npm test` | 0 | **145 / 145 pass，0 fail**（基线 131 + 新增 14） |
| `git diff --check` / `git diff --cached --check` | 0 | 无尾随空白、无冲突标记 |
| `git diff --exit-code main -- tests/golden/PHYS-001-baseline.json` | 0 | Golden 无 diff |
| 受保护路径 diff | 0 | 页面/旧因果/求解器/配置/播放/E2E 均无 diff |

Golden 文件内容 SHA-256 仍为 `754881f83b536ecc251817e74d8e194b77b3088cee96c8e903536e9d8828e1e5`，内部 `integrity.sha256` 仍为 `ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3`。

本地工作目录 `/Users/tinakuang/physics-visualizer` 仍为非 git 仓库，因此两条 git 门禁在克隆仓库中执行；本地同样跑通 `npm ci` / `typecheck` / `build` / `npm test`（145/145）/ `validate:task-specs`，结果与克隆一致。

---

## F. 未解决事项与后续

- 本任务只交付数据契约，**没有**接入 `friction.html` / `casePage.ts`；页面当前仍呈现 P1 六步因果面板。E 面板 HTML/CSS 渲染与工作台布局分别属于 P2-002-002 / P2-002-003，须在各自任务中实施。
- 任务卡状态 `ready` 未被本任务推进，仍待人工验收。
- 本模型未验证学生学习效果；设计中的教学有效性属于 P2-002-004 E2E 与后续研究范围。
- 报告不记录提交 SHA，避免报告回填引发提交头循环；PR 以 Draft 形式提交，不合并。
