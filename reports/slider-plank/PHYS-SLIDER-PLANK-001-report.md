# PHYS-SLIDER-PLANK-001 实施与验证报告

## 1. 交付标识

- Repository：`K-cristina/physics-visualizer`
- Working branch：`feat/phys-slider-plank-001`
- Base：`main`
- Task card baseline：`cef904a945a8fdc730aac4f0f6ed3bb90035703b`
- Actual implementation HEAD：`e0603f91cf040556b7587b7502ee53ec1cccd006`
- Task card status：`in_review`
- PR：待创建 / Draft，保持打开等待人工审核，未合并

## 2. 基线说明

实际从远端最新 `main` `1e44a808edec302c5dfc06f19b3472b7a2a26640` 创建实施分支。`1e44a80` 与任务卡 pinned baseline `cef904a` 的差异仅为任务卡提交 `1271d3e`，没有运行时代码、测试 Golden 或依赖变化。因此实现仍满足任务卡的物理与仓库边界。

## 3. 任务卡数值冲突与处理

任务卡的 `physics_contract` 给出：

```text
tc = M*v0 / (mu_k*g*(M+m))
vc = m*v0 / (M+m)
s_rel = M*v0^2 / (2*mu_k*g*(M+m))
```

代入 `m=1 kg, M=2 kg, μk=0.3, g=9.8 m/s², v0=5 m/s`：

- `tc = 10 / 8.82 ≈ 1.133786848 s`
- `vc = 5 / 3 ≈ 1.666666667 m/s`
- `s_rel = 50 / 17.64 ≈ 2.834467120 m`

验收标准中 `tc ≈ 3.401360544 s` 与上述解析式、动量守恒和同一行给出的 `s_rel` 均不一致；`3.401360544 = v0/(μk·g)`，对应木板静止时滑块单独减速至零的时间，不是首次共速时间。经用户确认，实现按物理公式与守恒关系执行，验收文本错误记录于本报告，未擅自改写任务卡验收条款。

对应 `v0=10 m/s` 的正确首次共速时间为 `20/8.82 ≈ 2.267573696 s`；中间值 `v0=3.7 m/s` 为 `7.4/8.82 ≈ 0.839002268 s`。

## 4. 实现范围

新增独立案例模块 `src/slider-plank/`：

- `config.ts`：固定参数与唯一可调初速度；固定 `m=1, M=2, μk=0.3, g=9.8`；`v0∈[0,10]`，步长 `0.1`。
- `types.ts`：独立案例 ID、配置、派生量、状态、事件、帧、结果、snapshot 与 ViewModel 类型。
- `solver.ts`：相对运动解析求解；摩擦、双物体加速度、共速时间/速度、相对位移、动量与能量检查。
- `events.ts`：`FIRST_COMMON_VELOCITY` 事件；`v0=0` 返回空事件数组，不生成虚假事件。
- `frames.ts`：按当前 `tc` 动态生成 `0–tc` 帧，精确事件帧在末帧。
- `playback.ts`：动态时长播放控制，共速后停止，不推进到共速之后。
- `teachingViewModel.ts`：从 `result + snapshot` 派生唯一 ViewModel。
- `renderer.ts`：滑块/木板双物体 Canvas 场景；视野随位移动态适配。
- `chartRenderer.ts`：速度、对地位移、滑块相对木板位移三组 SVG 曲线。
- `solutionRenderer.ts`：相对运动五步解题说明，公式经现有 KaTeX 安全渲染入口输出。
- `casePage.ts` / `main.ts`：页面装配、唯一 render 管线与初速度交互。

新增页面：`slider-plank.html`。题目区与初速度调参区并排，A/E 主区继承 friction 工作台的信息层级；调参区只有一个初速度滑块。

## 5. 物理与展示一致性

- 正方向为滑块初速度方向，木板初速度为 0，地面光滑。
- 滑块加速度 `-μg = -2.94 m/s²`；木板加速度 `μmg/M = 1.47 m/s²`；相对加速度 `-4.41 m/s²`。
- 首次共速时总动量守恒；机械能减少量等于 `fk·s_rel`。
- `stateAt(t ≥ tc)` 固定返回共速终点，动画、时间轴、HUD、曲线游标和说明均不越过首次共速。
- HUD 分别列出滑块对地位移、木板对地位移和滑块相对木板位移，未把相对位移标为对地位移。
- `v0=0` 显示“初始已共速”，`tc=0`、`vc=0`、`s_rel=0`，播放/事件跳转禁用，无 NaN / Infinity。

## 6. 测试覆盖

新增 `tests/sliderPlankSolver.test.ts`（7 项）：

- `SP-SOLVER-01` 标准案例解析值
- `SP-SOLVER-02` `v0=0` 边界
- `SP-SOLVER-03` 事件时间与共速终止
- `SP-SOLVER-04` `v0=10` 动态时间轴
- `SP-SOLVER-05` 动量与能量守恒
- `SP-SOLVER-06` 参数校验
- `SP-SOLVER-07` 相对位移不等于对地位移

新增 `tests/sliderPlankViewModel.test.ts`（5 项）：

- `SP-VM-01` snapshot 与 ViewModel 同时间源
- `SP-VM-02` 共速后停止
- `SP-VM-03` `v0=0` 页面投影
- `SP-VM-04` 曲线/解题/游标同源
- `SP-VM-05` 时间轴动态变化

新增浏览器验收 `tests/e2e/sliderPlankWorkbench.spec.mjs`：12/12 检查通过，覆盖并排布局、唯一滑块、标准值、相对位移标注、跳事件、`v0=0`、`v0=10`、中间值和曲线同步。截图：

- `reports/slider-plank/screenshots/PHYS-SLIDER-PLANK-001-v0-5.png`
- `reports/slider-plank/screenshots/PHYS-SLIDER-PLANK-001-v0-0.png`

## 7. 实际执行命令与结果

所有命令均在 `/tmp/pv-p2-001` 实际执行。

| 命令 | 退出码 | 结果摘要 |
| --- | ---: | --- |
| `npm ci` | 0 | added 14 packages, audited 15 packages, found 0 vulnerabilities |
| `npm run validate:task-specs` | 0 | Task Schema valid；23 valid；2 negative rejected；PASS |
| `npm run typecheck` | 0 | `tsc -p tsconfig.json` 通过 |
| `npm test` | 0 | 269 tests / 269 pass / 0 fail；duration_ms 1748.4505 |
| `npm run build` | 0 | `tsc -p tsconfig.build.json` 与 KaTeX 资源复制通过 |
| `git diff --check` | 0 | 无空白错误 |
| `git diff --exit-code cef904a..HEAD -- tests/golden/PHYS-001-baseline.json` | 0 | Golden 无变化 |
| `git diff --exit-code cef904a..HEAD -- src/friction/` | 0 | 生产 friction 代码无变化 |
| `git diff --exit-code cef904a..HEAD -- package.json package-lock.json` | 0 | 无依赖变化 |
| `node tests/e2e/sliderPlankWorkbench.spec.mjs` | 0 | 12/12 browser checks passed |

浏览器脚本使用环境中已缓存的 `playwright-core`（临时 symlink 到 `node_modules`，不提交、不改依赖清单），连接本机 `127.0.0.1:8765` 静态服务。

## 8. 边界确认

- 未修改 `src/friction/**`、PHYS-001 Golden 或现有 friction 行为。
- 未修改通用物理引擎或通用事件注册表。
- 未新增依赖，未接入 OCR / LLM / 外部 CAS。
- 未实现地面摩擦、共速后运动、反向初速度或碰撞。
- 未改变全局页面导航；仅新增独立 `slider-plank.html`。
- 未将任务标记为 `done`；任务卡状态为 `in_review`。
- PR 将保持 Draft / Open，等待用户与独立 Reviewer 审核，不合并。

## 9. Reviewer 交接

Reviewer 应 checkout `e0603f91cf040556b7587b7502ee53ec1cccd006`，重点复核：

1. 物理公式是否严格采用首次共速口径，而非任务卡错误的 `v0/(μk·g)`；
2. `v0=0` 是否无虚假事件、无 NaN / Infinity；
3. 共速后是否停止推进；
4. HUD 与曲线是否明确区分相对位移和对地位移；
5. 所有展示通道是否读取同一 snapshot / ViewModel；
6. Golden、`src/friction/**` 和依赖清单是否保持不变；
7. 浏览器证据与本报告数值是否一致。

## 10. 已知限制

- 任务卡验收文本中的 `v0=5, tc≈3.401360544 s` 和 `v0=10, tc≈6.802721088 s` 未被执行；它们与任务卡自身物理公式矛盾。本次按用户确认的物理公式实现。
- 浏览器验收依赖本机 Chrome 与缓存的 `playwright-core`，未写入仓库依赖。
- 静态预览服务仅用于本地验收，未部署到公网。
