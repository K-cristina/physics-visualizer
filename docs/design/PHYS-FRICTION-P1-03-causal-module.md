# PHYS-FRICTION-P1-03 因果模块接口说明（供 P1-04 集成）

- 任务：`PHYS-FRICTION-P1-003`
- 适用案例：`PHYS-FRICTION-001`
- 输入契约：P1-01 `FrictionTeachingViewModel`
- 状态：本模块已完成，未修改 `friction.html` / `casePage.ts`，页面装配留给 P1-04

## 1. 定位与边界

```text
DEFAULT_FRICTION_CONFIG → generateResult() → FrictionPlaybackController.snapshot()
  → selectTeachingViewModel(result, snapshot)  [P1-01]
  → buildCausalExplanation(vm)                [P1-03]
  → renderCausalPanel(explanation)            [P1-03]
  → renderCausalPanelHtml(panel)              [P1-03]
  → P1-04 页面装配（A/B/C/D/E 共用同一次 snapshot）
```

模块只消费 P1-01 ViewModel：

- 不接收 `result` / `snapshot` / `controller`；
- 不创建计时器、播放控制器或第二个时间状态；
- 不实现物理公式，不重算任何读数；
- 不访问 DOM，不挂载页面，不改变曲线数据。

## 2. `src/friction/causalExplanation.ts`

### 2.1 主要导出

| 导出 | 类型/签名 | 用途 |
|---|---|---|
| `FRICTION_CAUSAL_STEPS` | `readonly FrictionCausalStepDefinition[]` | 六步固定顺序与静态文案模板 |
| `FrictionCausalStepId` | `"E1" \| ... \| "E6"` | 步骤 ID |
| `FrictionCausalStepStatus` | `"upcoming" \| "active" \| "completed"` | 步骤状态 |
| `FrictionCausalCurveId` | `"force-applied" \| "force-friction" \| "acceleration" \| "velocity" \| "position"` | 与 P1-02 曲线 ID 一致 |
| `getCausalStepEvidence(id, vm)` | `FrictionCausalEvidence[]` | 从 ViewModel 取当前步骤证据（含 source 标记） |
| `mapCausalStepStatuses(vm)` | `Record<StepId, Status>` | 纯函数时间状态映射 |
| `buildCausalExplanation(vm)` | `FrictionCausalExplanation` | 构造完整六步解释对象 |

`FrictionCausalExplanation` 关键字段：

- `time` / `duration` / `criticalTime`：与 ViewModel 同源；
- `stage` / `boundarySide` / `isCriticalBoundary`：当前阶段与临界语义；
- `isSummary` / `summaryText`：仅 `t = 4 s` 为真；
- `boundary`：静止侧读数、滑动侧右极限及两段独立说明；
- `steps[6]`：每步含 `status`、`currentStage`、`boundarySide`、`evidence[]`、结论/原因模板、阶段事件语义与 `curveIds`。

每条证据带 `source`：`readings`（解析读数）、`boundary.staticSide`、`boundary.rightLimit`，便于 P1-04 高亮同源数值或曲线。

### 2.2 状态映射（唯一规则）

| 时间 | E1 | E2 | E3 | E4 | E5 | E6 | 附加 |
|---|---|---|---|---|---|---|---|
| `0 ≤ t < t_c` | active | active | upcoming | upcoming | upcoming | upcoming | E1/E2 时间重叠 |
| `t = t_c = 1.96 s` | completed | completed | active | upcoming | upcoming | upcoming | 静止侧边界 + 右极限对照 |
| `t_c < t < 4 s` | completed | completed | completed | completed | completed | active | E4/E5 紧邻转换已完成 |
| `t = 4 s` | completed | completed | completed | completed | completed | completed | `isSummary=true`，不引入新物理 |

映射直接读取 P1-01 的 `vm.boundary.side`（`before` / `at-critical` / `after`），因此与 C3 边界约定共享同一容差。

### 2.3 文案与数值约定

- 静止阶段表述为“静摩擦力按需平衡拉力”，明确“未达上限前随拉力变化”；不出现“始终/一直等于最大静摩擦力”。
- `t = t_c` 当前帧为静止侧：`f = 3.92 N`、`a = 0`；右极限 `f = 2.94 N`、`a = 0.98 m/s²` 单独保留，不覆盖当前读数。
- 滑动阶段说明 `f_k = 2.94 N`、`F > f_k`、合力向右、`a ≠ 0`。
- 模板中的 `{tc}`、`{duration}`、`{fMax}`、`{fStatic}`、`{aStatic}`、`{fRight}`、`{aRight}`、`{fk}` 由渲染层用解释对象中的数值替换；因果层不内嵌硬编码基准数值。

## 3. `src/friction/causalRenderer.ts`

| 导出 | 用途 |
|---|---|
| `renderCausalPanel(explanation)` | 返回结构化 `FrictionCausalPanelContent`（标题、时间、阶段、边界说明、六步卡片、总结） |
| `renderCausalPanelHtml(panel)` | 返回纯 HTML 字符串片段，无 `<input>` / `<button>` / `<script>` |
| `interpolateCausalText(template, values)` | 占位符替换（未知占位符原样保留，便于发现遗漏） |
| `causalTemplateValues(explanation)` | 生成模板值表 |
| `FRICTION_CAUSAL_CURVES` | 五个曲线 ID 的中文展示名 |

卡片结构固定为：`id` / `title` / `status` / `statusLabel` / `className` / `conclusion` / `reason` / `phaseLabel` / `eventSemantics` / `curveIds` / `curveLabels` / `evidence[]`。状态 class 为 `causal-step causal-step--{status} is-{status}`，HTML 节点带 `data-step` 与 `data-status`，便于 P1-04 加样式或做 E2E 断言。

## 4. P1-04 集成示例

```ts
// 在既有 render() 中，与 A/B/C/D 复用同一个 snapshot：
const snapshot = controller.snapshot();
const vm = selectTeachingViewModel(result, snapshot);

const explanation = buildCausalExplanation(vm);
const panel = renderCausalPanel(explanation);
document.querySelector<HTMLElement>("#causalPanel")!.innerHTML =
  renderCausalPanelHtml(panel);
```

不要在 `buildCausalExplanation` / `renderCausalPanel` 内调用 `controller.snapshot()`，也不要另设 `setInterval`；每次 A–E 更新都从同一次 `render()` 传入 ViewModel。P1-04 若要让步骤卡片高亮 D 通道曲线，可按 `step.curveIds` 与 P1-02 的曲线 ID 对应，但不得改变曲线数据。

## 5. 验收对应关系

- D1/D2：六步完整展示、四类时间状态映射 → `tests/frictionCausality.test.ts` C1/C2。
- D3/D4/D5：按需静摩擦、3.92 N 上限与跳变、2.94 N 与合力 → C3/C5。
- D6：证据与 ViewModel 同源 → C3-1/C3-2/C3-3。
- D7：拒绝错误文案 → C5-1。
- 解释面板无独立计时器/播放器 → C4-2、C3-4。

## 6. 非目标

本模块不实现五条曲线、不改 `friction.html` / `casePage.ts`、不开放参数编辑或学生交互、不修改 P1-01 ViewModel / P1-02 曲线模块 / PHYS-001 Golden / 通用物理引擎。
