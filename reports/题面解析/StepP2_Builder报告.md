# Step P2 报告：ProblemIR → ModelSceneConfig Builder

日期：2026-12-08
范围：把已解析、已补齐参数的 `ProblemIR` 转成引擎可直接执行的 `ModelSceneConfig`，并把模拟结果映射回题目问项。

## 1. 本步目标

P1 结束后，`ProblemIR` 已经能表达题目，但它与引擎之间还缺一层翻译：

- 引擎要的是 `stageGraph / geometry / forces / constraints / events`；
- 题目给的是 `givens / bodies / geometry / relations / targets`。

本步补上这层翻译，并让引擎的**配置级入口**可以执行任意 Builder 产物，而不只是 PHYS-001 场景。

## 2. 改动内容

### 2.1 `src/problem/builder.ts`（新增）

`buildSceneConfig(ir): ModelSceneConfig`，首期只处理 `projectile.horizontal_launch`：

| IR 字段 | 配置字段 | 说明 |
|---|---|---|
| `frame.origin` | `frame.origin` | 桌面边缘抛出点为原点 |
| `givens.h` | `environment.groundY = -h` | 与 `geometry.ground.y` 一致 |
| `givens.g` | `environment.gravity` | 不做 9.8 兜底 |
| `bodies[0].initial.velocity` | `initial.body.velocity` | 水平抛体为 `(v0, 0)` |
| `targets[]` | `outputs[]` | 求解目标 → 引擎量的映射声明 |

配置只含一个 `ground` 几何、一个重力、一个地面约束，阶段图为：

```text
projectile (motion.projectile) --event.landing--> landed (motion.none)
```

参数不兜底：缺 `h / v0 / g` 直接抛 `ProblemBuildError("missing_parameter")`，
调用方必须先走 P1.5 的 `applyUserCorrections()` 补参。

### 2.2 `src/model/types.ts`

- 新增可选字段 `ModelSceneConfig.outputs?: ModelOutputDef[]`。
- 新增 `ModelOutputSource` 联合类型：`event_time / event_position / event_speed / event_acceleration_magnitude`。
- `outputs` 对物理内核不可见，仅结果层读取，保证内核与题目语义解耦。

### 2.3 `src/model/simulator.ts`

- 抽出 `simulateConfig(config, options, makeInitial)`，主循环与 PHYS-001 完全共用。
- 新增 `runModelConfigSimulation(config, options)`：配置级入口，初始状态由**初始阶段的运动模型** `initialize()` 生成，不再依赖斜面几何。
- 保留 `runModelSimulation(scene)` 作为 legacy 入口，仍走原 `initialModelState()`，保证 PHYS-001 逐字节不变。

### 2.4 `src/model/events.ts`

修了一个真实的健壮性缺陷：`event.recontact`（以及 `event.enterCircular`、`event.detach`）的 `guard` 只判断阶段名，一旦场景里没有圆弧几何，`condition` 会抛 `几何 geometry.circularTrack 不是圆弧`。

现在三者的 `guard` 都额外要求对应几何存在：

```ts
const hasCircle = (ctx) => ctx.geometry["geometry.circularTrack"]?.kind === "circle";
```

这是纯防御性修改，对含圆弧的 PHYS-001 无行为变化（golden 已验证）。

### 2.5 `src/problem/solve.ts`（新增）

`solveTargets(ir, outputs, result): TargetAnswer[]`，按 `targets` 顺序输出：

```ts
{ id, label, value, unit, basis }
```

- 全部取值来自引擎事件与帧，不做二次物理推导；
- `basis` 记录取值依据（如 `LANDING@t=0.4`、`LANDING@(0.8, -0.8)`），便于页面标注与复核；
- 加速度按 `outputSpec.accelerationMode = "magnitude"` 输出绝对值 `|a|`。

### 2.6 `src/problem/index.ts`

补齐导出：`builder`、`solve`、`parser/index`。

## 3. 验证结果

### 3.1 解析解对照（h=0.8 m，v0=2 m/s，g=10 m/s²）

| 物理量 | 解析解 | 引擎输出 | 偏差 |
|---|---|---|---|
| 空中运动时间 t | 0.4 s | 0.400000 s | < 1e-6 |
| 水平距离 x | 0.8 m | 0.800000 m | < 1e-6 |
| 落地竖直分速度 | −4 m/s | −4.000000 m/s | < 1e-6 |
| 落地速度大小 \|v\| | √20 ≈ 4.472135955 m/s | 4.472135955 m/s | < 1e-6 |

落地坐标 `(0.8, −0.8)` 与 `groundY = −h` 一致。

### 3.2 测试

新增 `tests/milestoneP-step2.test.ts`，7 条：

| 编号 | 用例 | 结果 |
|---|---|---|
| P2-1 | IR 构建出可执行配置（阶段/几何/输出映射） | 通过 |
| P2-2 | 引擎结果与解析解一致 | 通过 |
| P2-3 | 问项答案映射、单位与 basis | 通过 |
| P2-4 | 缺 g 时拒绝构建 | 通过 |
| P2-5 | 补参后可构建并求解 | 通过 |
| P2-6 | 非水平抛体场景拒绝构建 | 通过 |
| P2-7 | cm 单位换算后结果一致 | 通过 |

完整测试：**75/75 通过**（原 68 条 + 新增 7 条），0 失败。

### 3.3 回归门

| 检查 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `npm run build` | 通过 |
| PHYS-001 golden SHA-256 | `ceeea14e…f4bb1e3`，逐字节一致 |
| 帧数 / 事件数 | 3336 / 4，与基线一致 |

## 4. 已知边界

1. **只支持水平抛体**。斜面、圆弧、连接体场景的 Builder 未实现，`buildSceneConfig` 会明确抛 `unsupported_scenario`。
2. **无弧线路径**。当前配置级入口只生成 `ground` 几何，抛体阶段不参与接触判定；这是题目本身的物理事实（抛出后只受重力）。
3. **质量默认 1 kg**。题目未给质量时取 1 kg，不影响抛体运动学结果；后续涉及能量或冲量时需改为 required 参数。
4. **`outputs` 是声明式映射**，不支持任意表达式。新增题型时需扩展 `ModelOutputSource`。

## 5. 下一步（P3）

P3 建议做**结果展示层**：把 `TargetAnswer[]`、事件序列（含起止坐标）与 `|a|` 接到现有页面，替换当前写死 PHYS-001 的展示逻辑。这样用户可以在浏览器里直接看到"输入题目 → 出动画 + 答案"的完整链路，再进入 P4 的补参输入框与 LLM 解析器接入。
