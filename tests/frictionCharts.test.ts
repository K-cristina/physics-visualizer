import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  FRICTION_CHART_SERIES_IDS,
  buildFrictionChartSeries,
  getFrictionChartCursor,
  getFrictionChartCursorFromViewModel,
  getFrictionChartEvents,
  getFrictionChartSeries,
} from "../src/friction/chartSeries.js";
import type {
  FrictionChartSeriesId,
  FrictionChartPointSide,
} from "../src/friction/chartSeries.js";
import {
  buildFrictionChartLayout,
  renderFrictionChart,
  renderFrictionChartFromViewModel,
  renderFrictionChartSvg,
} from "../src/friction/chartRenderer.js";
import { DEFAULT_FRICTION_CONFIG } from "../src/friction/config.js";
import { generateResult } from "../src/friction/frames.js";
import { FrictionPlaybackController } from "../src/friction/playback.js";
import { selectTeachingViewModel } from "../src/friction/teachingViewModel.js";

const CFG = DEFAULT_FRICTION_CONFIG;
const RESULT = generateResult(CFG);
const SET = buildFrictionChartSeries(RESULT);
const EVENTS = getFrictionChartEvents(RESULT);
const TC = 1.96;
const TOL = 1e-6;
const TIME_TOL = 1e-9;

interface ExpectedFixture {
  checkpoints: Array<{
    t_s: number;
    pull_N: number;
    friction_N: number;
    acceleration_m_s2: number;
    velocity_m_s: number;
    position_m: number;
    stage: string;
    is_event_boundary?: boolean;
  }>;
  critical_boundary: {
    position_velocity_continuous: boolean;
    static_side: {
      friction_N: number;
      acceleration_m_s2: number;
      velocity_m_s: number;
      position_m: number;
    };
    sliding_side_right_limit: {
      friction_N: number;
      acceleration_m_s2: number;
      velocity_m_s: number;
      position_m: number;
    };
  };
}

const EXPECTED = JSON.parse(
  readFileSync(
    new URL("../fixtures/friction/phys-friction-001-p1-expected.json", import.meta.url),
    "utf8",
  ),
) as ExpectedFixture;

function near(actual: number, expected: number, tol = TOL): boolean {
  return Math.abs(actual - expected) <= tol;
}

function assertNear(
  actual: number,
  expected: number,
  label: string,
  tol = TOL,
): void {
  assert.ok(near(actual, expected, tol), `${label}: 期望 ${expected}，实际 ${actual}`);
}

function valueAt(
  id: FrictionChartSeriesId,
  time: number,
  side?: FrictionChartPointSide,
): number {
  const series = getFrictionChartSeries(SET, id);
  const matches = series.points.filter(
    (point) =>
      Math.abs(point.time - time) <= TIME_TOL &&
      (side === undefined || point.side === side),
  );
  assert.equal(matches.length, 1, `${id} @ ${time} side=${side ?? "any"} 应恰有一个点`);
  return matches[0].value;
}

// ---------- 数据契约：五条曲线元数据 ----------

test("CHART-1 五条曲线 ID、中文名称、符号、单位与物理意义正确", () => {
  assert.deepEqual([...FRICTION_CHART_SERIES_IDS], [
    "force-applied",
    "force-friction",
    "acceleration",
    "velocity",
    "position",
  ]);

  const expectations: Array<[FrictionChartSeriesId, string, string, string, string, string]> = [
    ["force-applied", "拉力", "F", "N", "外加水平拉力", "拉力 F–t"],
    ["force-friction", "摩擦力", "f", "N", "摩擦力大小", "摩擦力 f–t"],
    ["acceleration", "加速度", "a", "m/s²", "水平加速度", "加速度 a–t"],
    ["velocity", "速度", "v", "m/s", "水平速度", "速度 v–t"],
    ["position", "位置", "x", "m", "相对初始位置的位移", "位置 x–t"],
  ];

  assert.equal(SET.series.length, 5);
  for (const [id, name, symbol, unit, meaning, title] of expectations) {
    const meta = SET.series.find((item) => item.id === id);
    assert.ok(meta, `存在曲线 ${id}`);
    assert.equal(meta!.name, name, `${id} 中文名称`);
    assert.equal(meta!.symbol, symbol, `${id} 符号`);
    assert.equal(meta!.unit, unit, `${id} 单位`);
    assert.equal(meta!.meaning, meaning, `${id} 物理意义`);
    assert.equal(meta!.title, title, `${id} 图题`);
  }
});

test("CHART-2 五条曲线共用 0–4 s 横轴，时间序列严格一致", () => {
  assert.deepEqual(SET.timeDomain, { min: 0, max: 4 });
  assertNear(SET.criticalTime, TC, "临界时间");

  const reference = SET.series[0].points.map((point) => point.time);
  for (const series of SET.series) {
    assert.deepEqual(
      series.points.map((point) => point.time),
      reference,
      `${series.id} 与其他曲线共用时间坐标`,
    );
    assertNear(series.points[0].time, 0, `${series.id} 起点 0 s`, TIME_TOL);
    assertNear(
      series.points[series.points.length - 1].time,
      4,
      `${series.id} 终点 4 s`,
      TIME_TOL,
    );
    for (const point of series.points) {
      assert.ok(point.time >= 0 && point.time <= 4, `${series.id} 时间点在窗口内`);
    }
  }

  // 241 个普通采样帧 + 临界点 left/right 两个显式点。
  assert.equal(reference.length, 243, "采样点数量（含临界双值）");
});

test("CHART-3 五条曲线各自独立纵轴范围，不共享量纲", () => {
  const domains = SET.series.map((series) => series.yDomain);
  const keys = new Set(domains.map((domain) => `${domain.min.toFixed(6)}:${domain.max.toFixed(6)}`));
  assert.equal(keys.size, 5, "五条曲线纵轴范围互不相同");

  const maxima: Record<FrictionChartSeriesId, number> = {
    "force-applied": 8,
    "force-friction": 3.92,
    acceleration: 5.06,
    velocity: 6.1608,
    position: 4.869072,
  };
  for (const series of SET.series) {
    assert.equal(series.yDomain.min, 0, `${series.id} 纵轴含 0 基线`);
    assert.ok(
      series.yDomain.max > maxima[series.id],
      `${series.id} 纵轴上界留出余量`,
    );
  }
});

// ---------- 数据契约：检查点与临界双值 ----------

test("CHART-4 七个标准检查点与 expected fixture 一致（误差 ≤1e-6）", () => {
  for (const cp of EXPECTED.checkpoints) {
    const side: FrictionChartPointSide | undefined = cp.is_event_boundary
      ? "left"
      : undefined;
    assertNear(valueAt("force-applied", cp.t_s, side), cp.pull_N, `t=${cp.t_s} F`);
    assertNear(valueAt("force-friction", cp.t_s, side), cp.friction_N, `t=${cp.t_s} f`);
    assertNear(
      valueAt("acceleration", cp.t_s, side),
      cp.acceleration_m_s2,
      `t=${cp.t_s} a`,
    );
    assertNear(valueAt("velocity", cp.t_s, side), cp.velocity_m_s, `t=${cp.t_s} v`);
    assertNear(valueAt("position", cp.t_s, side), cp.position_m, `t=${cp.t_s} x`);
  }
});

test("CHART-5 f-t/a-t 在同一横坐标有 side 标记的左右双值", () => {
  const friction = getFrictionChartSeries(SET, "force-friction");
  const acceleration = getFrictionChartSeries(SET, "acceleration");

  for (const [series, leftValue, rightValue] of [
    [friction, 3.92, 2.94],
    [acceleration, 0, 0.98],
  ] as const) {
    const left = series.points.filter((point) => point.side === "left");
    const right = series.points.filter((point) => point.side === "right");
    assert.equal(left.length, 1, `${series.id} 恰有一个 left 点`);
    assert.equal(right.length, 1, `${series.id} 恰有一个 right 点`);
    assert.equal(left[0].time, right[0].time, `${series.id} 双值同一横坐标`);
    assertNear(left[0].time, TC, `${series.id} 双值位于 1.96 s`, TIME_TOL);
    assertNear(left[0].value, leftValue, `${series.id} left 值`);
    assertNear(right[0].value, rightValue, `${series.id} right 值`);
    assert.equal(series.hasEventJump, true, `${series.id} 标记真实跳变`);
  }

  // 临界后摩擦力恒为动摩擦 2.94 N：不存在跨阶段平滑过渡值。
  for (const point of friction.points) {
    if (point.time > TC + TIME_TOL) {
      assertNear(point.value, 2.94, `t=${point.time} 滑动段摩擦力`);
    }
  }
});

test("CHART-6 F-t/v-t/x-t 在临界点连续，不产生伪跳变", () => {
  for (const id of ["force-applied", "velocity", "position"] as const) {
    const series = getFrictionChartSeries(SET, id);
    const left = series.points.find((point) => point.side === "left");
    const right = series.points.find((point) => point.side === "right");
    assert.ok(left && right, `${id} 仍保留左右标记`);
    assertNear(left!.value, right!.value, `${id} 左右数值连续`, TIME_TOL);
    assert.equal(series.hasEventJump, false, `${id} 无跳变`);
  }

  const boundary = EXPECTED.critical_boundary;
  assert.equal(
    boundary.position_velocity_continuous,
    true,
    "fixture 声明位置/速度连续",
  );
  assertNear(
    boundary.sliding_side_right_limit.velocity_m_s,
    boundary.static_side.velocity_m_s,
    "右极限速度连续",
  );
  assertNear(
    boundary.sliding_side_right_limit.position_m,
    boundary.static_side.position_m,
    "右极限位置连续",
  );
});

test("CHART-7 临界事件标记给出左右双值与跳变曲线清单", () => {
  assert.equal(EVENTS.length, 1);
  const event = EVENTS[0];
  assert.equal(event.type, "SLIP_START");
  assertNear(event.time, TC, "事件时间", TIME_TOL);
  assert.deepEqual([...event.jumpSeriesIds], ["force-friction", "acceleration"]);
  assertNear(event.left["force-applied"], 3.92, "事件左拉力");
  assertNear(event.left["force-friction"], 3.92, "事件左摩擦");
  assertNear(event.left.acceleration, 0, "事件左加速度");
  assertNear(event.right["force-applied"], 3.92, "事件右拉力");
  assertNear(event.right["force-friction"], 2.94, "事件右摩擦");
  assertNear(event.right.acceleration, 0.98, "事件右加速度");
  assertNear(event.right.velocity, event.left.velocity, "事件左右速度连续");
  assertNear(event.right.position, event.left.position, "事件左右位置连续");
});

// ---------- 数据契约：游标 ----------

test("CHART-8 游标读数与 P1-01 ViewModel / snapshot 严格同源", () => {
  const controller = new FrictionPlaybackController(RESULT);
  for (const cp of EXPECTED.checkpoints) {
    controller.seek(cp.t_s);
    const snapshot = controller.snapshot();
    const viewModel = selectTeachingViewModel(RESULT, snapshot);
    const fromVm = getFrictionChartCursorFromViewModel(RESULT, viewModel);
    const fromTime = getFrictionChartCursor(RESULT, cp.t_s);

    assertNear(fromVm.time, snapshot.time, `t=${cp.t_s} 游标时间`, TIME_TOL);
    assertNear(fromVm.time, viewModel.time, `t=${cp.t_s} 与 VM 时间一致`, TIME_TOL);
    assertNear(fromVm.values["force-applied"], cp.pull_N, `t=${cp.t_s} F`);
    assertNear(fromVm.values["force-friction"], cp.friction_N, `t=${cp.t_s} f`);
    assertNear(fromVm.values.acceleration, cp.acceleration_m_s2, `t=${cp.t_s} a`);
    assertNear(fromVm.values.velocity, cp.velocity_m_s, `t=${cp.t_s} v`);
    assertNear(fromVm.values.position, cp.position_m, `t=${cp.t_s} x`);

    assertNear(fromTime.time, fromVm.time, `t=${cp.t_s} 两种游标入口一致`, TIME_TOL);
    assert.deepEqual(fromTime.values, fromVm.values, `t=${cp.t_s} 读数一致`);
    assert.deepEqual(
      fromTime.criticalRightValues,
      fromVm.criticalRightValues,
      `t=${cp.t_s} 右极限一致`,
    );
  }
});

test("CHART-9 临界游标显示静止侧，右极限独立保留", () => {
  const cursor = getFrictionChartCursor(RESULT, TC);
  assert.equal(cursor.isCriticalBoundary, true);
  assert.equal(cursor.side, "at-critical");
  assertNear(cursor.criticalTime, TC, "criticalTime", TIME_TOL);
  assertNear(cursor.values["force-friction"], 3.92, "当前摩擦取静止侧");
  assertNear(cursor.values.acceleration, 0, "当前加速度取静止侧");
  assertNear(cursor.values.velocity, 0, "当前速度静止侧");
  assertNear(cursor.values.position, 0, "当前位置静止侧");

  assert.ok(cursor.criticalRightValues, "右极限独立存在");
  assertNear(cursor.criticalRightValues!["force-friction"], 2.94, "右极限摩擦");
  assertNear(cursor.criticalRightValues!.acceleration, 0.98, "右极限加速度");
  assertNear(cursor.criticalRightValues!.velocity, cursor.values.velocity, "右极限速度连续");
  assertNear(cursor.criticalRightValues!.position, cursor.values.position, "右极限位置连续");
});

test("CHART-10 曲线模块纯派生：重复构建结果一致且不修改输入", () => {
  const resultBefore = JSON.stringify(RESULT);
  const rebuilt = buildFrictionChartSeries(RESULT);
  assert.deepEqual(rebuilt, SET, "相同输入产出相同序列");
  assert.equal(JSON.stringify(RESULT), resultBefore, "result 未被修改");

  const first = renderFrictionChart(RESULT, 2.5);
  const second = renderFrictionChart(RESULT, 2.5);
  assert.deepEqual(first, second, "渲染输出确定");
  assert.equal(JSON.stringify(RESULT), resultBefore, "渲染未修改 result");
});

// ---------- 渲染结构 ----------

test("CHART-11 渲染结构包含五张独立小图、独立纵轴单位", () => {
  const { layout } = renderFrictionChart(RESULT, 1);
  assert.equal(layout.panels.length, 5);
  assert.deepEqual(layout.xDomain, { min: 0, max: 4 });

  for (const [index, panel] of layout.panels.entries()) {
    assert.equal(panel.seriesId, FRICTION_CHART_SERIES_IDS[index]);
    assert.ok(panel.title.length > 0, `${panel.seriesId} 有图题`);
    assert.ok(panel.unit.length > 0, `${panel.seriesId} 有单位`);
    assert.deepEqual(panel.xDomain, { min: 0, max: 4 }, `${panel.seriesId} 共用横轴`);
    assert.deepEqual(panel.yDomain, SET.series[index].yDomain, `${panel.seriesId} 独立纵轴`);
    assert.ok(panel.height > 0 && panel.top > 0, `${panel.seriesId} 有独立绘图区`);
    assert.ok(panel.xTicks.length >= 2, `${panel.seriesId} 有横轴刻度`);
    assert.ok(panel.yTicks.length >= 2, `${panel.seriesId} 有纵轴刻度`);
  }
});

test("CHART-12 五图共享当前游标与临界事件标记", () => {
  const { layout } = renderFrictionChart(RESULT, TC);
  assertNear(layout.cursor.time, TC, "布局游标时间", TIME_TOL);
  assert.ok(layout.eventMarker, "存在事件标记");
  assertNear(layout.eventMarker!.time, TC, "事件标记时间", TIME_TOL);
  assertNear(layout.eventMarker!.x, layout.cursor.x, "t=tc 时游标与事件标记同 x", TIME_TOL);

  for (const panel of layout.panels) {
    assertNear(panel.cursor!.x, layout.cursor.x, `${panel.seriesId} 共享游标 x`, TIME_TOL);
    assertNear(panel.cursor!.time, layout.cursor.time, `${panel.seriesId} 共享游标时间`, TIME_TOL);
    assert.ok(panel.eventMarker, `${panel.seriesId} 含事件标记`);
    assertNear(panel.eventMarker!.x, layout.eventMarker!.x, `${panel.seriesId} 共享事件 x`, TIME_TOL);
  }

  const early = renderFrictionChart(RESULT, 1).layout;
  const late = renderFrictionChart(RESULT, 3).layout;
  assertNear(early.eventMarker!.x, late.eventMarker!.x, "事件标记位置不随游标移动", TIME_TOL);
  assert.ok(late.cursor.x > early.cursor.x, "游标随时间右移");
});

test("CHART-13 f-t/a-t 渲染显式垂直跳变，F/v/x 保持单段连续", () => {
  const { layout } = renderFrictionChart(RESULT, TC);
  const byId = new Map(layout.panels.map((panel) => [panel.seriesId, panel]));

  const friction = byId.get("force-friction")!;
  assert.ok(friction.jump, "f-t 存在 jump 段");
  assertNear(friction.jump!.fromValue, 3.92, "f-t 跳变起点");
  assertNear(friction.jump!.toValue, 2.94, "f-t 跳变终点");
  assert.equal(friction.jump!.fromSide, "left");
  assert.equal(friction.jump!.toSide, "right");
  assertNear(friction.jump!.x, friction.eventMarker!.x, "f-t 跳变位于事件标记处", TIME_TOL);
  assert.equal(friction.segments.length, 2, "f-t 被切成临界前后两段");

  const acceleration = byId.get("acceleration")!;
  assert.ok(acceleration.jump, "a-t 存在 jump 段");
  assertNear(acceleration.jump!.fromValue, 0, "a-t 跳变起点");
  assertNear(acceleration.jump!.toValue, 0.98, "a-t 跳变终点");
  assert.equal(acceleration.segments.length, 2, "a-t 被切成临界前后两段");

  for (const id of ["force-applied", "velocity", "position"] as const) {
    const panel = byId.get(id)!;
    assert.equal(panel.jump, null, `${id} 无 jump 段`);
    assert.equal(panel.segments.length, 1, `${id} 保持单条连续折线`);
  }
});

test("CHART-14 SVG 输出含五图、单位、共享游标/事件与两条跳变线", () => {
  const { svg } = renderFrictionChart(RESULT, TC);
  assert.match(svg, /^<svg /);

  for (const id of FRICTION_CHART_SERIES_IDS) {
    assert.ok(svg.includes(`data-series-id="${id}"`), `SVG 含 ${id}`);
  }
  for (const unit of ["N", "m/s²", "m/s", "m"]) {
    assert.ok(svg.includes(`单位: ${unit}`), `SVG 显示单位 ${unit}`);
  }
  assert.ok(svg.includes('data-role="shared-cursor"'), "SVG 含共享游标");
  assert.ok(svg.includes('data-role="shared-event-marker"'), "SVG 含共享事件标记");
  assert.equal(
    (svg.match(/data-role="event-jump"/g) ?? []).length,
    2,
    "SVG 恰有两条跳变线（f-t 与 a-t）",
  );
  assert.ok(
    (svg.match(/data-role="series-segment"/g) ?? []).length >= 5,
    "SVG 含五条以上曲线段",
  );
  assert.ok(svg.includes("1.960 s"), "SVG 显示 1.960 s 事件/游标时间");
});

test("CHART-15 ViewModel 渲染入口与 snapshot 时间同源", () => {
  const controller = new FrictionPlaybackController(RESULT);
  controller.seekToEvent("SLIP_START");
  const viewModel = selectTeachingViewModel(RESULT, controller.snapshot());
  const fromVm = renderFrictionChartFromViewModel(RESULT, viewModel);
  const fromTime = renderFrictionChart(RESULT, 1.96);

  assertNear(fromVm.layout.cursor.time, viewModel.time, "游标时间取 ViewModel", TIME_TOL);
  assertNear(fromVm.layout.cursor.time, controller.snapshot().time, "游标时间取 snapshot", TIME_TOL);
  assert.equal(fromVm.svg, fromTime.svg, "同一时刻两种入口输出一致");
});

test("CHART-16 曲线模块不含物理求解公式与独立播放状态", () => {
  const chartSeriesSource = readFileSync(
    new URL("../src/friction/chartSeries.ts", import.meta.url),
    "utf8",
  );
  const chartRendererSource = readFileSync(
    new URL("../src/friction/chartRenderer.ts", import.meta.url),
    "utf8",
  );

  for (const [label, source] of [
    ["chartSeries", chartSeriesSource],
    ["chartRenderer", chartRendererSource],
  ] as const) {
    assert.equal(
      /from\s+"\.\/(solver|playback)\.js"/.test(source),
      false,
      `${label} 不直接依赖 solver/playback`,
    );
    assert.equal(
      /setTimeout|setInterval|requestAnimationFrame|performance\.now|new Date/.test(source),
      false,
      `${label} 不含独立计时器`,
    );
  }
});

// 保留布局基础构造的显式覆盖测试，便于 P1-04 自定义尺寸时回归。
test("CHART-17 布局支持自定义尺寸且事件/游标仍共享", () => {
  const { layout } = renderFrictionChart(RESULT, 2.5, {
    width: 640,
    panelHeight: 90,
    padding: { left: 60, right: 20, top: 24, bottom: 24 },
  });
  const direct = buildFrictionChartLayout(
    SET,
    getFrictionChartCursor(RESULT, 2.5),
    EVENTS,
    { width: 640, panelHeight: 90, padding: { left: 60, right: 20, top: 24, bottom: 24 } },
  );
  assert.deepEqual(layout, direct, "自定义尺寸输出与显式构造一致");
  assert.equal(layout.width, 640);
  assert.equal(layout.panels.length, 5);
});
