# PHYS-FRICTION-P1-03 执行报告：六步动态因果解释

- 任务卡：`specs/tasks/PHYS-FRICTION-P1-003-causal-explanation.json`（已批准）
- 工作流：PHYS-FRICTION-P1
- 目标分支：`feat/phys-friction-p1-03-causality`
- 基线提交：`8147e80b84eed40cd15076a1f4ff6c31d0d69f1f`（任务卡声明）
- 日期：2026-12-11
- 范围：仅因果数据层 + 独立展示内容；不集成页面、不实现曲线、不改 Golden

## A. implementation_plan 对照

| 步骤 | 内容 | 状态 |
|---|---|---|
| Step 1 | 读取 P1-01 `teachingViewModel.ts` / `types.ts`、临界 fixture 与教学设计；确认 ViewModel 依赖已满足、tc=1.96 的 static 侧与 `slipRightLimit` 语义 | 完成 |
| Step 2 | 新增 `causalExplanation.ts`：六步强类型常量、证据模型、阶段/事件语义 | 完成 |
| Step 3 | 实现纯函数状态映射，覆盖临界前 / 临界边界 / 临界后 / 4 s 终点四类时间状态 | 完成 |
| Step 4 | 新增 `causalRenderer.ts`：结构化面板内容 + HTML 字符串，无页面装配与播放控件 | 完成 |
| Step 5 | 新增 15 项因果测试、集成说明文档、本报告；执行全部验证命令 | 完成（见 E 节环境说明） |

## B. 文件变更

### 新增（5）

| 文件 | 说明 |
|---|---|
| `src/friction/causalExplanation.ts` | 六步内容常量、证据解析、`mapCausalStepStatuses`、`buildCausalExplanation` |
| `src/friction/causalRenderer.ts` | `renderCausalPanel` / `renderCausalPanelHtml` / 模板插值与曲线展示名 |
| `tests/frictionCausality.test.ts` | C1-1～C5-2 共 15 项测试 |
| `docs/design/PHYS-FRICTION-P1-03-causal-module.md` | 供 P1-04 使用的接口说明与集成示例 |
| `reports/friction/PHYS-FRICTION-P1-03-report.md` | 本报告 |

### 修改（0，本任务）

未修改任何既有源码、测试、规格或页面文件。

### 明确未改（范围保护）

`friction.html`、`src/friction/casePage.ts`、`src/friction/teachingViewModel.ts`、`src/friction/chartSeries.ts`、`src/friction/chartRenderer.ts`、`src/friction/{solver,frames,playback,events,renderer,config,types}.ts`、`tests/golden/PHYS-001-baseline.json`、通用引擎（`src/model/**`、`src/physics/**`、`src/render/**`）、`package.json`。

## C. 实现要点

### 六步内容与证据同源

步骤顺序与 P1 Teaching Design v0.1 第 5.1 节一致（E1 拉力增加 → E6 开始加速）。每步含结论、原因、`phase` / `eventSemantics`、`curveIds` 和数值证据。证据由 `getCausalStepEvidence` 从 P1-01 ViewModel 的 `readings` / `boundary.staticSide` / `boundary.rightLimit` 直接读取，每条带 `source` 标记；因果模块不接收 `result`/`snapshot`，不重算物理公式，不修改输入。

### 时间状态映射

`mapCausalStepStatuses(vm)` 直接使用 `vm.boundary.side` 与 `vm.duration`，与 C3 边界约定同容差：

- `0 ≤ t < t_c`：E1/E2 active（时间重叠），E3–E6 upcoming；
- `t = t_c`：E1/E2 completed、E3 active、E4–E6 upcoming；
- `t_c < t < 4`：E1–E5 completed、E6 active（E4/E5 紧邻转换已发生）；
- `t = 4`：六步 completed，`isSummary=true`，总结明确“不引入仿真结束后的新物理过程”。

### 临界边界语义

`t = 1.96 s` 当前帧按静止侧展示 `f=3.92 N`、`a=0`；同一横坐标的滑动侧右极限 `f=2.94 N`、`a=0.98 m/s²` 在 `boundary.rightLimit` 与面板 `boundaryNote` 中独立列出，不覆盖当前帧读数。滑动阶段 E5/E6 说明摩擦力降至 2.94 N、拉力大于滑动摩擦力、合力向右且 `a≠0`。静止阶段文案强调“按需平衡拉力”“上限”，并通过测试拒绝“始终等于最大静摩擦力”类错误表述。

### 展示层独立性

`renderCausalPanel` 返回结构化内容；`renderCausalPanelHtml` 输出带 `data-step` / `data-status` 与状态 class 的 HTML 片段，不含 `<input>` / `<button>` / `<script>`、不含计时或播放器字段。P1-04 只需在既有 `render()` 中用同一次 `snapshot` 派生 ViewModel 并替换 `#causalPanel` 内容，接口见 `docs/design/PHYS-FRICTION-P1-03-causal-module.md`。

## D. 验证结果（实际执行）

| 命令 | 结果 |
|---|---|
| `npm ci` | 退出 0；`added 12 packages`、`found 0 vulnerabilities` |
| `npm run typecheck` | 退出 0，无错误 |
| `npm run build` | 退出 0，`dist/` 重新生成（被 `.gitignore` 忽略） |
| `npm test` | 退出 0：**tests 123 / pass 123 / fail 0 / skipped 0**，duration_ms ≈ 503.45（基线 108 + 本任务 15） |
| `npm run validate:task-specs` | 退出 0；`Task Schema: valid`、`Task specifications: 9 valid`、`Negative validation: 2 invalid samples rejected`、`Result: PASS` |
| Golden 校验 | `tests/golden/PHYS-001-baseline.json` 与执行前快照 `cmp` 一致（退出 0），SHA-256 `754881f83b536ecc251817e74d8e194b77b3088cee96c8e903536e9d8828e1e5` |
| 空白/冲突标记 | 三个新增文件 `git diff --no-index --check /dev/null <file>` 的诊断输出为空；行尾空白扫描无匹配 |

测试覆盖：临界前（0/0.5/1/1.95）、临界边界（1.96）、临界后（1.97/2/2.5/3/3.999）、4 s 终点；证据与 ViewModel 数值集合逐条比对；曲线 ID 映射、面板结构、错误文案拒绝、纯函数性均有断言。

## E. 环境说明与并发变更（非本任务修改）

1. **无本地 Git 仓库**：`/Users/tinakuang/physics-visualizer` 没有 `.git`，因此任务卡列出的 `git diff --check` 和 `git diff --exit-code main...HEAD -- tests/golden/PHYS-001-baseline.json` 无法按原样执行（后者报 `fatal: not a git repository`，退出 128）。已用上表等价检查替代：新增文件空白检查、Golden 逐字节 `cmp` + SHA-256、执行前后 100 个受控文件的 SHA-256 清单比对。
2. **校验器状态前后变化**：本任务开始时执行 `npm run validate:task-specs` 曾退出 1，原因是 `status: approved` 不在当时 schema 枚举中；执行期间外部进程把 `specs/task.schema.json` 的 status 枚举扩充为包含 `approved`，最终验证运行已通过。该 schema 改动及 `src/friction/chartRenderer.ts` 的并发变更均非本任务所为，未纳入本任务文件清单。
3. **任务卡状态**：`PHYS-FRICTION-P1-003` 保持 `approved`（任务卡声明已批准），未擅自推进状态；页面集成仍由 P1-04 完成。

## F. 结论

六步因果链、四类时间状态、临界左右侧分离文案、ViewModel 同源证据与独立渲染模块均已实现并通过全部可执行验证。未修改 `friction.html`、`casePage.ts`、P1-01/P1-02 模块、PHYS-001 Golden 或通用物理引擎；无新增依赖。
