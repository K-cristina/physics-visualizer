# PHYS-FRICTION-P1-02 曲线模块使用说明（供 P1-04 集成）

- 任务：`PHYS-FRICTION-P1-002`（approved）
- 模块：`src/friction/chartSeries.ts`、`src/friction/chartRenderer.ts`
- 依赖：`src/friction/teachingViewModel.ts`（P1-01 已验收接口）、`fixtures/friction/phys-friction-001-p1-expected.json`
- 范围：只提供曲线数据与绘制输出，**不集成页面**、不创建计时器、不修改 `friction.html` / `casePage.ts`

---

## 1. 一句话说明

把 `FrictionThresholdResult` 与 P1-01 的统一教学 ViewModel 转成五张 small multiples 的绘制结构与 SVG 字符串；在 1.96 s 处用显式 `side="left" | "right"` 双值表达摩擦力、加速度的真实跳变，其余三条曲线保持连续。

---

## 2. 数据契约

### 2.1 曲线清单

| ID | 名称（中文） | 符号 | 单位 | 物理意义 | 临界跳变 |
|---|---|---|---|---|---|
| `force-applied` | 拉力 | `F` | `N` | 外加水平拉力 | 无 |
| `force-friction` | 摩擦力 | `f` | `N` | 摩擦力大小 | **有：3.92 → 2.94 N** |
| `acceleration` | 加速度 | `a` | `m/s²` | 水平加速度 | **有：0 → 0.98 m/s²** |
| `velocity` | 速度 | `v` | `m/s` | 水平速度 | 无（0 连续） |
| `position` | 位置 | `x` | `m` | 相对初始位置的位移 | 无（0 连续） |

元数据常量：`FRICTION_CHART_SERIES_META`、`FRICTION_CHART_SERIES_IDS`。中文名称、符号、单位、图题、物理意义集中定义，禁止在 UI 里另写一套标签。

### 2.2 关键点结构

```ts
interface FrictionChartPoint {
  time: number;                 // 与结果帧严格同源
  value: number;                // 只来自帧或 slipRightLimit，不插值
  side: "normal" | "left" | "right";
  stage: "static" | "sliding";
  isEventBoundary: boolean;
}
```

- `normal`：普通采样点（1/60 s 网格，共 241 个）。
- `left`：t=1.96 s 的静止侧点，取事件帧原值（f=3.92 N、a=0）。
- `right`：t=1.96 s 的滑动侧点，取事件帧 `slipRightLimit`（f=2.94 N、a=0.98）。
- 两条 `left/right` 点**时间完全相同**，靠 `side` 区分，不依赖数组排序偶然形成垂直线。
- 每条曲线按自身数值范围派生独立 `yDomain`（含 0 基线，10% 上边距），五条曲线不共享纵轴。横轴来自 `result.config` 的 0–4 s。

---

## 3. API 参考

### 3.1 `src/friction/chartSeries.ts`（数据层）

| 导出 | 作用 |
|---|---|
| `buildFrictionChartSeries(result)` | 返回 `FrictionChartSeriesSet`：`{ timeDomain, criticalTime, series[5] }`，每条 series 含 `points`、`yDomain`、`hasEventJump` |
| `getFrictionChartSeries(set, id)` | 按 ID 取单条曲线（找不到时抛错） |
| `getFrictionChartEvents(result)` | 返回临界事件标记数组，含 `left`/`right` 双值记录与 `jumpSeriesIds` |
| `getFrictionChartCursor(result, time)` | 任意时刻精确游标，数值来自 P1-01 `toTeachingReadings` / `toTeachingBoundary` |
| `getFrictionChartCursorFromViewModel(result, viewModel)` | 从 P1-01 ViewModel 直接投影游标，**推荐集成入口** |

游标结构：

```ts
interface FrictionChartCursor {
  time: number;                      // === snapshot.time === viewModel.time
  side: "before" | "at-critical" | "after";
  isCriticalBoundary: boolean;
  criticalTime: number;
  values: Record<SeriesId, number>;  // 当前精确读数
  criticalRightValues: Record<SeriesId, number> | null; // tc 滑动侧右极限
}
```

> `criticalRightValues` 的时间恒为 `criticalTime`，非临界时刻也保留供左右对照；拉力在临界点连续，其右极限取 `result.derived.criticalPull`。

### 3.2 `src/friction/chartRenderer.ts`（绘制层）

| 导出 | 作用 |
|---|---|
| `buildFrictionChartLayout(set, cursor, events, options?)` | 纯绘制结构：五张 panel、坐标映射、刻度、segments、jump、共享游标/事件标记 |
| `renderFrictionChartSvg(layout)` | 把结构序列化为案例专属 SVG 字符串 |
| `renderFrictionChart(result, time, options?)` | 一步渲染（游标经 P1-01 selector） |
| `renderFrictionChartFromViewModel(result, viewModel, options?)` | **推荐**：从统一 ViewModel 渲染，天然与 snapshot 同帧 |
| `renderFrictionChartFromSeries(set, cursor, events, options?)` | 已持有中间结构时的渲染入口 |
| `DEFAULT_FRICTION_CHART_RENDER_OPTIONS` | 默认尺寸：宽 960、每张高 112、间距 18、四边 padding、横轴 4 格、纵轴 3 格 |

布局关键字段：

- `layout.panels[5]`：每张含 `seriesId`、`title`、`name`、`symbol`、`unit`、`meaning`、`xDomain`、`yDomain`、`segments`、`jump`、`xTicks`、`yTicks`、`cursor`、`eventMarker`。
- `layout.cursor` 与 `layout.eventMarker`：全局共享，含 `time` 与像素 `x`；每张 panel 的对应 `x` 与全局值相同。
- `panel.jump`：`{ x, fromY, toY, fromValue, toValue, fromSide: "left", toSide: "right" }`；仅 `force-friction` 与 `acceleration` 非空。
- `panel.segments`：连续曲线为 1 段；f-t / a-t 被临界点切成 2 段，jump 单独表达。

SVG 中可供样式或断言的标记：

- `g.chart-panel[data-series-id][data-unit]`
- `g[data-role="shared-cursor"][data-time]`
- `g[data-role="shared-event-marker"][data-time][data-label]`
- `line[data-role="event-jump"][data-series-id]`
- `polyline[data-role="series-segment"]`
- `text.panel-unit`、`text.cursor-readout`、`text.event-label`

SVG 的 `data-time` 统一用 `toFixed(9)` 输出，避免 `1.96` 与 `1.9600000000000002` 造成同一时刻的标记差异。

---

## 4. P1-04 集成步骤（推荐做法）

1. 页面仍由 `FrictionPlaybackController` 作为唯一时间源。
2. 每次 `seek` / `step` / `tick` / `seekToEvent` 后，只调用一次：
   ```ts
   const snapshot = controller.snapshot();
   const vm = selectTeachingViewModel(result, snapshot);
   const { layout, svg } = renderFrictionChartFromViewModel(result, vm);
   ```
3. 把 `svg` 插入 D 通道容器；需要自定义读数面板时读取 `layout.panels` 与 `vm.readings`。
4. 禁止在集成层再次调用 `stateAt` 计算曲线读数，也禁止为曲线新建 `requestAnimationFrame` / `setInterval`。
5. 临界时刻（`vm.boundary.isCriticalBoundary === true`）展示 `vm.boundary.staticSide` 作为当前读数，并另列 `cursor.criticalRightValues`；不要把右极限写回当前读数。
6. 窄屏时纵向堆叠五个 `g.chart-panel`，不得把不同量纲归一化到同一个纵轴。

---

## 5. 不变量与禁止事项

- 横轴严格 0–4 s；五条曲线共用同一时间坐标序列。
- 采样点只来自 `result.frames`；临界右值只来自 `slipRightLimit`；游标读数只来自 P1-01 selector。
- 不得跨阶段对摩擦力/加速度做线性插值；绘制层的 jump 是显式线段，不是插值产物。
- 不得引入通用图表库、第二套物理公式、独立播放状态或独立时间源。
- 本模块不修改 `friction.html`、`casePage.ts`、`PHYS-001 Golden` 或通用引擎。

---

## 6. 验证

```bash
npm run typecheck
node --import tsx --test tests/frictionCharts.test.ts   # 曲线专项 17/17
npm test              # 全量；若 P1-03 并发测试未通过，先单独确认曲线专项
npm run validate:task-specs
```

曲线专项测试位于 `tests/frictionCharts.test.ts`，覆盖 0、1、1.96 左/右、2、2.5、3、4 s 检查点、左右双值、连续性、游标同源、渲染结构与模块边界。数值断言绝对误差 ≤ 1e-6，基准为 `fixtures/friction/phys-friction-001-p1-expected.json`。
