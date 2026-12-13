# MOT-004 一维单物体完整运动过程实施与验证报告

## 1. 交付标识

- Repository：`K-cristina/physics-visualizer`
- Working branch：`feat/mot-004-one-dimensional-motion`
- Base：`main`
- Baseline：`aa8abb1f78a434ba9cdb0043745557a21fa756d8`（PR #59 合入 MOT-003、PR #60 合入 MOT-004 规格后的最新 main）
- Implementation HEAD：`9db79873b076252764b1029ac85d7e30a257afed`
- PR：https://github.com/K-cristina/physics-visualizer/pull/61 ，Draft / Open，保持打开等待独立审查，未合并
- 任务卡：`docs/tasks/MOT-004-implementation-task-card.md`
- 前置规格：`docs/physics-units/MOT-004-one-dimensional-motion.md`、`docs/physics-units/MOT-004-test-set.md`

## 2. 开发前检查与范围决策

- 已拉取最新远端 main，记录 HEAD `aa8abb1`，工作区干净。
- 已审计 MOT-003 独立案例实现，复用其“解析结果 + 播放快照 + 唯一教学 ViewModel + 单一 render 管线”的架构模式。
- 已审计 friction / slider-plank 工作台的页面、模型与测试组织方式。
- 复用组件：统一 KaTeX 安全渲染入口 `src/friction/mathRenderer.ts`、静态资源复制脚本、Playwright E2E 运行约定、仓库既有 test/typecheck/build/validate 命令。
- 新增独立模块 `src/motion-1d/` 与独立页面 `one-dimensional-motion.html`，未复用 MOT-003 的求解器、事件类型或物理状态。
- 任务卡“实施顺序”要求 CP1 审查通过后再进入 UI，但“PR 必须包含”要求完整交付。经用户明确选择“一次完成 CP1-CP3”，本轮一次性完成模型、UI、E2E 与报告；这是对分阶段审查门的有意跨越，记录于此。

## 3. 模型与事件实现

解析模型：

```text
x(t) = x0 + v0*t + 0.5*a*t²
v(t) = v0 + a*t
a(t) = a
Δx(t) = x(t) - x0
speed(t) = |v(t)|
```

状态分类：

- `STATIONARY`：v=0 且 a=0
- `FORWARD_UNIFORM` / `BACKWARD_UNIFORM`：a=0 且 v≠0
- `FORWARD_SPEED_UP` / `FORWARD_SPEED_DOWN`
- `BACKWARD_SPEED_UP` / `BACKWARD_SPEED_DOWN`
- `INSTANTANEOUS_REST`：v=0 且 a≠0

速率增减由 `v` 与 `a` 的符号关系判断，不由加速度正负单独决定。

事件规则：

- `a=0` 时独立处理，不计算 `-v0/a`。
- `t_stop = -v0/a` 仅在 `[0,T]` 内作为速度过零候选。
- 只有 `t_stop ∈ (0,T)` 且前后速度符号相反时，生成一个 `DIRECTION_REVERSAL` 事件；事件同时带有 `VELOCITY_ZERO` 与 `DIRECTION_REVERSAL` 语义，不重复计数。
- `t=0` 从静止开始、`t=T` 结束边界瞬时静止均不生成内部反转事件。
- 事件时间、位置、速度来自解析式；事件帧按精确时刻插入，不依赖最近采样帧近似。

位移与路程：

```text
Δx = x(T) - x0
无内部反转：s = |x(T) - x0|
有内部反转：s = |x(t_stop) - x0| + |x(T) - x(t_stop)|
```

保证 `s >= 0` 且 `s >= |Δx|`。

## 4. 新增与修改文件

新增独立模块：

- `src/motion-1d/types.ts`：配置、状态、事件、帧、结果、snapshot、ViewModel、参数更新类型。
- `src/motion-1d/numeric.ts`：集中数值容差、开闭区间判断与方向工具。
- `src/motion-1d/config.ts`：默认配置、有限数值/T>=0 校验、UI 提示范围、参数顺序。
- `src/motion-1d/solver.ts`：解析位置/速度/加速度、状态分类、速度过零候选、路程。
- `src/motion-1d/events.ts`：内部方向反转事件检测。
- `src/motion-1d/frames.ts`：采样帧 + 精确事件帧、结果摘要、任意时刻状态查询。
- `src/motion-1d/playback.ts`：播放/暂停/重置/步进/定位/倍速/事件定位。
- `src/motion-1d/teachingViewModel.ts`：唯一教学 ViewModel 与区间文字说明。
- `src/motion-1d/notation.ts`：标准符号、SI 单位、三位有效数字、中文状态/事件标签。
- `src/motion-1d/parameterEditor.ts`、`parameterControls.ts`：四参数编辑、错误反馈、只读派生量。
- `src/motion-1d/renderer.ts`：一维坐标轴、正方向、物体、速度/加速度箭头、反转事件标记。
- `src/motion-1d/chartRenderer.ts`：x-t / v-t / a-t 三图、共享游标、事件竖线。
- `src/motion-1d/solutionRenderer.ts`：五步运动过程说明、当前事件与关键事件摘要。
- `src/motion-1d/casePage.ts`、`main.ts`：页面装配、唯一 render 管线、动画循环与参数交互。
- `one-dimensional-motion.html`：独立页面入口。

新增测试：

- `tests/motion1d.test.ts`：12 个标准案例 + 通用解析断言 + 端点事件 + 精确事件帧。
- `tests/motion1dEvents.test.ts`：a=0、T=0、边界速度为零、负向反转、非法输入、错误回滚、播放钳制。
- `tests/motion1dIntegration.test.ts`：展示通道同源、参数重算一致、事件说明一致、区间说明正确。
- `tests/e2e/motion1dWorkbench.spec.mjs`：真实浏览器工作台验收。

修改文件：

- `docs/product/interactive-unit-registry.md`：新增 MOT-004 行，状态 `in_progress`。
- `docs/domain/physics-mechanism-map.md`：在资产表新增 MOT-004 → MECH-01 映射。
- `reports/motion-1d/MOT-004-report.md`：本报告。
- `reports/motion-1d/screenshots/MOT-004-workbench.png`：浏览器验收截图。

## 5. 12 个标准案例结果

| ID | 终态 x / v | 位移 | 路程 | 事件 | 结果 |
|---|---|---:|---:|---|---|
| MOT004-T01 | 14 m / 3 m/s | 12 m | 12 m | 无 | PASS |
| MOT004-T02 | 4 m / -2 m/s | -6 m | 6 m | 无 | PASS |
| MOT004-T03 | 9 m / 6 m/s | 9 m | 9 m | 无（起始静止） | PASS |
| MOT004-T04 | 5 m / -4 m/s | 5 m | 13 m | t=3 s，x=9 m 反转 | PASS |
| MOT004-T05 | 4 m / 4 m/s | 0 m | 8 m | t=2 s，x=0 m 反转 | PASS |
| MOT004-T06 | 3 m / 0 m/s | 2 m | 2 m | 无（结束边界静止） | PASS |
| MOT004-T07 | 5 m / 0 m/s | 0 m | 0 m | 无（全程静止） | PASS |
| MOT004-T08 | -4 m / -1 m/s | -4 m | 4 m | 无 | PASS |
| MOT004-T09 | 0 m / -1 m/s | 0 m | 0.5 m | t=0.5 s，x=0.25 m 反转 | PASS |
| MOT004-T10 | 0.25 m / 0 m/s | 0.25 m | 0.25 m | 无（结束边界静止） | PASS |
| MOT004-T11 | 7 m / -2 m/s | 0 m | 0 m | 无（T=0） | PASS |
| MOT004-T12 | -10.5 m / -5 m/s | -10.5 m | 10.5 m | 无（负向速率增大） | PASS |

每个案例同时验证：`x(0)=x0`、`v(0)=v0`、`a(t)=a`、`x(T)` 与 `v(T)` 解析式、位移定义、路程不等式、事件时间落在 `[0,T]`、事件位置同源、反转前后速度符号相反、端点不误报。

## 6. 交互与同步设计

- 参数编辑器只暴露 `x0, v0, a, T`；派生量只读。
- 非法输入（非有限数值、`T<0`）显示明确反馈，保留最近一次有效配置。
- 参数变化后重新生成完整解析结果，场景、HUD、三图、事件、位移/路程、变化反馈与说明统一刷新；时间游标与播放状态重置到 0，所有通道一致。
- 每次 render 只取一次 `controller.snapshot()`，并派生唯一 `Motion1DTeachingViewModel`。
- 三图标题、图例、事件标签位于 SVG 上方，避免与曲线或事件线重叠。
- 页面事件名称、运动状态与说明全部中文；内部事件 ID 不暴露。

## 7. 实际执行命令与结果

所有命令在 `/tmp/pv-p2-001` 实际执行。

| 命令 | 退出码 | 结果摘要 |
| --- | ---: | --- |
| `npm ci` | 0 | 安装依赖成功，0 vulnerabilities（本轮前序环境校验） |
| `npm run validate:task-specs` | 0 | Task Schema valid；24 valid；2 negative rejected；PASS |
| `npm run typecheck` | 0 | `tsc -p tsconfig.json` PASS |
| `npm test` | 0 | 330 tests / 330 pass / 0 fail |
| `npm run build` | 0 | `tsc -p tsconfig.build.json` 与 KaTeX 资源复制 PASS |
| `git diff --check` | 0 | 无空白错误 |
| `git diff --exit-code aa8abb1..HEAD -- tests/golden/PHYS-001-baseline.json` | 0 | Golden 无变化 |
| `git diff --exit-code aa8abb1..HEAD -- src/friction/` | 0 | friction 无变化 |
| `git diff --exit-code aa8abb1..HEAD -- src/slider-plank/` | 0 | slider-plank 无变化 |
| `git diff --exit-code aa8abb1..HEAD -- src/motion-pursuit/` | 0 | MOT-003 无变化 |
| `git diff --exit-code aa8abb1..HEAD -- motion-pursuit.html` | 0 | MOT-003 页面无变化 |
| `git diff --exit-code aa8abb1..HEAD -- package.json package-lock.json` | 0 | 依赖清单无变化 |
| `MOTION_1D_E2E_SHOT_DIR=... node tests/e2e/motion1dWorkbench.spec.mjs` | 0 | 17/17 browser checks passed |

浏览器脚本使用环境已缓存的 `playwright-core`，以临时 symlink 方式挂到 `node_modules`；不提交该 symlink，不修改依赖清单。页面地址：`http://127.0.0.1:8765/one-dimensional-motion.html`。

## 8. 已知问题与边界

- 默认参数 `x0=0, v0=6, a=-2, T=5` 是工程验收预览案例，页面已明确标注“非产品默认案例”；不等同于产品首屏决策。
- 本单元不支持二维运动、自由落体/竖直上抛、平抛、变加速度、受力求解、碰撞、多物体或自然语言题目解析。
- 规格文档状态仍为“待规格审查 / Definition v1.0”；本实现按已批准的 Test Set v1.0 执行，未自行扩展物理范围。
- 机制地图资产表原为“文档基线，待 AUD-001 代码审计”；本轮只新增 MOT-004 映射，未重构该表或补录其他既有案例。
- 本轮工程验收不代表学习价值验证；真实错题与学生研究仍属产品验证范围。

## 9. Reviewer 交接说明

建议重点审查：

1. 速度过零候选 `t_stop` 的开区间判定是否严格，端点是否不误报内部反转。
2. 路程在方向反转案例中的分段相加是否正确，尤其 T05/T09 位移为 0 但路程非零。
3. 参数非法输入是否不污染最近有效配置，参数变化后所有视图是否共享同一结果。
4. 三张图与动画、HUD、事件说明是否共用同一 snapshot 时间。
5. 事件与运动状态可见文本是否全部中文，内部英文 ID 是否未泄漏。
6. PHYS-001 Golden、friction、slider-plank、MOT-003 与依赖清单是否保持无回归。

本报告绑定实现提交 `9db79873b076252764b1029ac85d7e30a257afed`；PR head 后续包含报告提交，以 GitHub PR 页面显示为准。
