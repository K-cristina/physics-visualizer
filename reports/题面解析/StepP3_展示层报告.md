# Step P3 报告：结果展示层

日期：2026-12-08
范围：把「题面文本 → ProblemIR → ModelSceneConfig → 仿真 → 问项答案 + 事件坐标」的完整链路接到页面上，替换原先写死 PHYS-001 的展示逻辑。

## 1. 本步目标

P2 结束时链路已经能跑通，但只存在于测试里。本步把它变成可见、可交互的页面，并满足两条展示约定：

1. 事件开始与结束位置必须显示坐标（`outputSpec.showEventCoordinates = true`）；
2. 加速度输出绝对值 `|a|`（`outputSpec.accelerationMode = "magnitude"`）。

## 2. 关键设计决定：并行管线，不改 PHYS-001 页面

原 `src/render/` 的 `staticScene / dynamicScene / playback / frameInterpolation` 全部绑定在旧 `PhysicsScene` 与旧 `SimulationResult` 上——它们假设场景一定有斜面与圆弧，阶段名是 `incline/circular/projectile/landed/settled`。

若直接改造这套渲染层去支持任意 `ModelSceneConfig`，会同时冲击里程碑 C 的 10 条验收测试和 PHYS-001 golden。

因此本步新增一条**并行的模型渲染管线**，与旧管线共享 `model/simulator` 内核但互不依赖：

| 新模块 | 对应旧模块 | 差异 |
|---|---|---|
| `modelFrame.ts` | `frameInterpolation.ts` | 输入输出为 `ModelPhysicsState` / `ModelRenderState` |
| `modelPlayback.ts` | `playback.ts` | 事件类型为字符串，帧为模型结构 |
| `modelScene.ts` | `staticScene.ts` + `dynamicScene.ts` | 视图由实际帧轨迹自动适配，不假设斜面/圆弧 |
| `problemPage.ts` | `pageRenderer.ts` | 题目驱动，而非写死 PHYS-001 |

`index.html`（PHYS-001 验收页）保持不变，新增 `problem.html`（题目解析页），两页互相链接。

## 3. 改动内容

### 3.1 `src/render/modelFrame.ts`（新增）

`modelFrameAt(result, t)` / `modelFrameIndexAt` / `snapshotModelFrame` / `modelDuration`：

- 二分查找定位帧区间，线性插值位置、速度、加速度与受力向量；
- 事件时刻精确命中（`TIME_EPS = 1e-12`），不做近似。

### 3.2 `src/render/modelPlayback.ts`（新增）

`ModelPlaybackController`：`play/pause/toggle/reset/step/seek/seekToEvent/setSpeed/tick/snapshot`，行为与旧控制器一致，倍速仍限 `[0.5, 1, 2]`。

### 3.3 `src/render/modelScene.ts`（新增）

**视图自动适配** `buildModelViewTransform`：范围取「全部帧位置 ∪ 事件位置 ∪ 地面 ∪ 原点」，单轴跨度不足 0.5 m 时补最小跨度，避免除零产生 `Infinity`；内容在画布中居中。

**绘制**：

- `drawModelFrame`：地面线（`environment.groundY`）+ 过原点的 x/y 轴；
- `drawModelScene`：先画**完整轨迹虚线**（浅色，保证暂停在 t=0 时也能看到运动路径），再画已走过的实线轨迹、事件点与坐标标注、物体、矢量箭头；
- `buildModelArrows`：`v / a / mg / N / f`，零矢量跳过，长度上限 140 px；
- `drawModelEvents`：每个事件点旁标注 `(x, y)`，满足"事件位置显示坐标"。

### 3.4 `src/render/problemPage.ts`（新增）

页面装配：

```text
textarea 题面
  → RuleProblemParser.parse()
  → status 检查
      ├─ ready_for_simulation → buildSceneConfig → runModelConfigSimulation
      │                        → solveTargets → 答案表 + 事件表 + 画布
      └─ 其他状态            → 警告面板列出 required unknowns
```

输出三块：

1. **问项答案表**：问项 / 结果（数值 + 单位）/ 取值依据；
2. **事件表**：事件 / 时刻 / 坐标 / `|v|` / `|a|`；
3. **画布**：地面、坐标轴、完整轨迹虚线、已走轨迹、事件坐标、矢量箭头。

页面打开时用预填的标准题面自动求解一次，无需先点按钮。

### 3.5 `problem.html` + `src/problemMain.ts`（新增）

独立页面，与 `index.html` 互相链接。

## 4. 验证结果

### 4.1 自动化测试

新增 `tests/milestoneP-step3.test.ts`，10 条：

| 编号 | 用例 | 结果 |
|---|---|---|
| P3-1 | 模型帧插值：端点命中、中点线性 | 通过 |
| P3-2 | 事件时刻精确回放 | 通过 |
| P3-3 | 播放控制：逐帧/拖动/倍速/跳事件 | 通过 |
| P3-4 | 视图自动适配：全部帧与事件在画布内 | 通过 |
| P3-5 | 坐标方向：世界 y 向上、x 向右 | 通过 |
| P3-6 | 矢量箭头标签、方向、长度 | 通过 |
| P3-7 | 图层开关与零矢量不绘制 | 通过 |
| P3-8 | 轨迹点数与当前帧一致 | 通过 |
| P3-9 | 事件表数据来自引擎，`\|a\| = g` | 通过 |
| P3-10 | 退化场景不产生 `Infinity` | 通过 |

完整测试：**85/85 通过**（原 75 条 + 新增 10 条），0 失败。

### 4.2 页面实测（Chrome headless 截图）

标准题面 h=0.8 m / v0=2 m/s / g=10 m/s²：

- 状态条：`解析成功：projectile.horizontal_launch　参数 3 个　问项 3 个　仿真 401 帧 / 1 事件`
- 画布：虚线抛物线与原点、落地红点 `(0.8, -0.8)` 标注均可见
- 答案表：`0.400000 s` / `0.800000 m` / `4.472136 m/s`
- 事件表：`落地 0.400000 (0.8, -0.8) |v|=4.472136 |a|=10.000000`

`index.html`（PHYS-001）回归截图正常：斜面、圆弧、`Pi (-3.464, 2)`、`P0 (0, 0)`、`C (1, 1.732)`、4 个事件标记、读数 `N = 8.487049 N`。

### 4.3 回归门

| 检查 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `npm run build` | 通过 |
| PHYS-001 golden SHA-256 | `ceeea14e…f4bb1e3`，逐字节一致 |
| 帧数 / 事件数 | 3336 / 4，与基线一致 |

## 5. 过程中修掉的展示缺陷

1. **t=0 时看不到轨迹**：原先只画"已走过的轨迹"，初始时刻长度为 1 点。改为先画完整轨迹虚线，再叠加进度轨迹。
2. **内容偏左**：视图原点原按 `padding - minX*scale` 计算，宽画布下轨迹挤在左侧。改为按跨度居中。
3. **末端事件标签溢出**：时间轴 100% 处的 `落地` 标签会越出面板。超过 70% 位置的标记改用左向排布。

## 6. 已知边界

1. 页面只支持水平抛体（受规则解析器与 Builder 限制），其他题型会在状态条明确报 `unsupported_scenario`。
2. 缺参数时页面只展示 `required unknowns`，**输入框尚未提供**——按计划留给 P4。
3. 画布尺寸固定 960×520，未做响应式缩放。
4. 事件表只列事件时刻的 `|a|`；全程 `|a|` 曲线未绘制。

## 7. 下一步（P4）

P4 补两块：**页面补参输入框**（把 `applyUserCorrections()` 接到 `unknowns` 列表，用户填 `g` 后直接重算）与 **LLM 解析器接入**（实现同一 `ProblemParser` 接口，规则版作为兜底）。
