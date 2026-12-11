import {
  buildFrictionChartSeries,
  getFrictionChartCursor,
  getFrictionChartCursorFromViewModel,
  getFrictionChartEvents,
} from "./chartSeries.js";
import type {
  FrictionChartCursor,
  FrictionChartEventMarker,
  FrictionChartPointSide,
  FrictionChartSeries,
  FrictionChartSeriesId,
  FrictionChartSeriesSet,
  FrictionNumericDomain,
} from "./chartSeries.js";
import type { FrictionTeachingViewModel, FrictionThresholdResult } from "./types.js";

/**
 * 案例专属五图渲染输出（P1-02）。
 *
 * 本模块只做坐标映射、线段/跳变、游标、事件标记与 SVG 序列化。
 * 所有物理数值来自 chartSeries（进而来自 result.frames 与 P1-01 selector），
 * 不含物理公式、播放状态或独立时间源，也不引入任何通用图表库。
 */

export interface FrictionChartRenderOptions {
  width: number;
  panelHeight: number;
  gap: number;
  padding: { left: number; right: number; top: number; bottom: number };
  xTickCount: number;
  yTickCount: number;
}

export const DEFAULT_FRICTION_CHART_RENDER_OPTIONS: FrictionChartRenderOptions = {
  width: 960,
  panelHeight: 112,
  gap: 18,
  padding: { left: 78, right: 28, top: 34, bottom: 34 },
  xTickCount: 4,
  yTickCount: 3,
};

export interface FrictionChartPixelPoint {
  x: number;
  y: number;
  time: number;
  value: number;
  side: FrictionChartPointSide;
}

export interface FrictionChartSegment {
  points: FrictionChartPixelPoint[];
}

/** 同一横坐标上的显式垂直跳变，仅 f-t / a-t 存在。 */
export interface FrictionChartJumpSegment {
  x: number;
  fromY: number;
  toY: number;
  fromValue: number;
  toValue: number;
  fromSide: "left";
  toSide: "right";
}

export interface FrictionChartTick {
  value: number;
  position: number;
  label: string;
}

export interface FrictionChartPanel {
  seriesId: FrictionChartSeriesId;
  title: string;
  symbol: string;
  name: string;
  unit: string;
  meaning: string;
  xDomain: FrictionNumericDomain;
  yDomain: FrictionNumericDomain;
  top: number;
  height: number;
  plotLeft: number;
  plotRight: number;
  segments: FrictionChartSegment[];
  jump: FrictionChartJumpSegment | null;
  xTicks: FrictionChartTick[];
  yTicks: FrictionChartTick[];
  cursor: { time: number; x: number; y: number; value: number } | null;
  eventMarker: { time: number; x: number; label: string } | null;
}

export interface FrictionChartLayout {
  width: number;
  height: number;
  xDomain: FrictionNumericDomain;
  panels: FrictionChartPanel[];
  cursor: { time: number; x: number };
  eventMarker: { time: number; x: number; label: string } | null;
  events: FrictionChartEventMarker[];
}

export interface FrictionChartRenderResult {
  layout: FrictionChartLayout;
  svg: string;
}

function resolveOptions(
  options: Partial<FrictionChartRenderOptions> = {},
): FrictionChartRenderOptions {
  const base = DEFAULT_FRICTION_CHART_RENDER_OPTIONS;
  return {
    ...base,
    ...options,
    padding: { ...base.padding, ...(options.padding ?? {}) },
  };
}

function formatTick(value: number): string {
  const rounded = Number(value.toFixed(3));
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

/** SVG 属性时间统一精度，避免 1.96 与 1.9600000000000002 产生不同标记。 */
function formatSvgTime(time: number): string {
  return time.toFixed(9);
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

interface AxisMapper {
  plotLeft: number;
  plotRight: number;
  top: number;
  height: number;
  xDomain: FrictionNumericDomain;
  yDomain: FrictionNumericDomain;
}

function mapX(time: number, axis: AxisMapper): number {
  const span = axis.xDomain.max - axis.xDomain.min || 1;
  const ratio = (time - axis.xDomain.min) / span;
  return axis.plotLeft + ratio * (axis.plotRight - axis.plotLeft);
}

function mapY(value: number, axis: AxisMapper): number {
  const span = axis.yDomain.max - axis.yDomain.min || 1;
  const ratio = (value - axis.yDomain.min) / span;
  return axis.top + axis.height - ratio * axis.height;
}

function buildXAxisTicks(axis: AxisMapper, count: number): FrictionChartTick[] {
  const ticks: FrictionChartTick[] = [];
  const countSafe = Math.max(1, Math.floor(count));
  for (let i = 0; i <= countSafe; i += 1) {
    const time =
      axis.xDomain.min +
      ((axis.xDomain.max - axis.xDomain.min) * i) / countSafe;
    ticks.push({
      value: time,
      position: mapX(time, axis),
      label: formatTick(time),
    });
  }
  return ticks;
}

function buildYAxisTicks(axis: AxisMapper, count: number): FrictionChartTick[] {
  const ticks: FrictionChartTick[] = [];
  const countSafe = Math.max(1, Math.floor(count));
  for (let i = 0; i <= countSafe; i += 1) {
    const value =
      axis.yDomain.min +
      ((axis.yDomain.max - axis.yDomain.min) * i) / countSafe;
    ticks.push({
      value,
      position: mapY(value, axis),
      label: formatTick(value),
    });
  }
  return ticks;
}

interface PanelGeometry {
  segments: FrictionChartSegment[];
  jump: FrictionChartJumpSegment | null;
}

/**
 * 把一条序列切成绘制段。
 * - f-t / a-t：临界 left 点结束前段，right 点开启后段，并生成显式垂直 jump；
 * - F-t / v-t / x-t：left 与 right 数值相同，保持单条连续折线，不制造伪跳变。
 */
function buildPanelGeometry(
  series: FrictionChartSeries,
  axis: AxisMapper,
): PanelGeometry {
  const segments: FrictionChartSegment[] = [];
  let current: FrictionChartPixelPoint[] = [];
  let jump: FrictionChartJumpSegment | null = null;
  let leftPixel: FrictionChartPixelPoint | null = null;

  for (const point of series.points) {
    const pixel: FrictionChartPixelPoint = {
      x: mapX(point.time, axis),
      y: mapY(point.value, axis),
      time: point.time,
      value: point.value,
      side: point.side,
    };

    if (point.side === "left") {
      leftPixel = pixel;
    }

    if (point.side === "right" && series.hasEventJump && leftPixel) {
      segments.push({ points: current });
      current = [];
      jump = {
        x: pixel.x,
        fromY: leftPixel.y,
        toY: pixel.y,
        fromValue: leftPixel.value,
        toValue: pixel.value,
        fromSide: "left",
        toSide: "right",
      };
    }

    current.push(pixel);
  }

  if (current.length > 0) segments.push({ points: current });
  return { segments, jump };
}

function buildPanel(
  series: FrictionChartSeries,
  index: number,
  set: FrictionChartSeriesSet,
  cursor: FrictionChartCursor,
  events: readonly FrictionChartEventMarker[],
  options: FrictionChartRenderOptions,
): FrictionChartPanel {
  const top = options.padding.top + index * (options.panelHeight + options.gap);
  const axis: AxisMapper = {
    plotLeft: options.padding.left,
    plotRight: options.width - options.padding.right,
    top,
    height: options.panelHeight,
    xDomain: set.timeDomain,
    yDomain: series.yDomain,
  };

  const geometry = buildPanelGeometry(series, axis);
  const event = events[0] ?? null;
  const cursorValue = cursor.values[series.id];

  return {
    seriesId: series.id,
    title: series.title,
    symbol: series.symbol,
    name: series.name,
    unit: series.unit,
    meaning: series.meaning,
    xDomain: { ...set.timeDomain },
    yDomain: { ...series.yDomain },
    top,
    height: options.panelHeight,
    plotLeft: axis.plotLeft,
    plotRight: axis.plotRight,
    segments: geometry.segments,
    jump: geometry.jump,
    xTicks: buildXAxisTicks(axis, options.xTickCount),
    yTicks: buildYAxisTicks(axis, options.yTickCount),
    cursor: {
      time: cursor.time,
      x: mapX(cursor.time, axis),
      y: mapY(cursorValue, axis),
      value: cursorValue,
    },
    eventMarker: event
      ? {
          time: event.time,
          x: mapX(event.time, axis),
          label: event.label,
        }
      : null,
  };
}

/** 构建五张 small multiples 的绘制结构（纯数据，可独立断言）。 */
export function buildFrictionChartLayout(
  set: FrictionChartSeriesSet,
  cursor: FrictionChartCursor,
  events: readonly FrictionChartEventMarker[],
  options: Partial<FrictionChartRenderOptions> = {},
): FrictionChartLayout {
  const resolved = resolveOptions(options);
  const panels = set.series.map((series, index) =>
    buildPanel(series, index, set, cursor, events, resolved),
  );
  const event = events[0] ?? null;
  const cursorX = mapX(cursor.time, {
    plotLeft: resolved.padding.left,
    plotRight: resolved.width - resolved.padding.right,
    top: 0,
    height: resolved.panelHeight,
    xDomain: set.timeDomain,
    yDomain: { min: 0, max: 1 },
  });
  const height =
    resolved.padding.top +
    panels.length * resolved.panelHeight +
    Math.max(0, panels.length - 1) * resolved.gap +
    resolved.padding.bottom;

  return {
    width: resolved.width,
    height,
    xDomain: { ...set.timeDomain },
    panels,
    cursor: { time: cursor.time, x: cursorX },
    eventMarker: event
      ? {
          time: event.time,
          x: mapX(event.time, {
            plotLeft: resolved.padding.left,
            plotRight: resolved.width - resolved.padding.right,
            top: 0,
            height: resolved.panelHeight,
            xDomain: set.timeDomain,
            yDomain: { min: 0, max: 1 },
          }),
          label: event.label,
        }
      : null,
    events: [...events],
  };
}

function renderPanel(panel: FrictionChartPanel): string {
  const parts: string[] = [];
  const bottom = panel.top + panel.height;
  parts.push(
    `<g class="chart-panel" data-series-id="${escapeXml(panel.seriesId)}" data-unit="${escapeXml(panel.unit)}">`,
  );
  parts.push(
    `<text class="panel-title" x="${panel.plotLeft}" y="${panel.top - 10}">${escapeXml(panel.title)}</text>`,
  );
  parts.push(
    `<text class="panel-unit" x="${panel.plotRight}" y="${panel.top - 10}" text-anchor="end">单位: ${escapeXml(panel.unit)}</text>`,
  );
  parts.push(
    `<line class="axis" x1="${panel.plotLeft}" y1="${bottom}" x2="${panel.plotRight}" y2="${bottom}"/>`,
  );
  parts.push(
    `<line class="axis" x1="${panel.plotLeft}" y1="${panel.top}" x2="${panel.plotLeft}" y2="${bottom}"/>`,
  );

  for (const tick of panel.yTicks) {
    parts.push(
      `<text class="tick-y" x="${panel.plotLeft - 8}" y="${tick.position + 4}" text-anchor="end">${escapeXml(tick.label)}</text>`,
    );
  }
  for (const tick of panel.xTicks) {
    parts.push(
      `<text class="tick-x" x="${tick.position}" y="${bottom + 16}" text-anchor="middle">${escapeXml(tick.label)}</text>`,
    );
  }

  for (const segment of panel.segments) {
    const points = segment.points
      .map((pixel) => `${pixel.x.toFixed(3)},${pixel.y.toFixed(3)}`)
      .join(" ");
    parts.push(
      `<polyline class="series-line" data-role="series-segment" points="${points}"/>`,
    );
  }

  if (panel.jump) {
    parts.push(
      `<line class="event-jump" data-role="event-jump" data-series-id="${escapeXml(panel.seriesId)}" data-from-side="left" data-to-side="right" x1="${panel.jump.x.toFixed(3)}" y1="${panel.jump.fromY.toFixed(3)}" x2="${panel.jump.x.toFixed(3)}" y2="${panel.jump.toY.toFixed(3)}"/>`,
    );
  }

  if (panel.cursor) {
    parts.push(
      `<circle class="cursor-dot" cx="${panel.cursor.x.toFixed(3)}" cy="${panel.cursor.y.toFixed(3)}" r="3"/>`,
    );
    parts.push(
      `<text class="cursor-readout" x="${panel.plotRight}" y="${panel.top + 15}" text-anchor="end">t=${panel.cursor.time.toFixed(3)} s · ${escapeXml(panel.symbol)}=${panel.cursor.value.toFixed(3)} ${escapeXml(panel.unit)}</text>`,
    );
  }

  parts.push("</g>");
  return parts.join("");
}

/** 将绘制结构序列化为案例专属 SVG 字符串（无第三方图表库）。 */
export function renderFrictionChartSvg(layout: FrictionChartLayout): string {
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${layout.width} ${layout.height}" width="${layout.width}" height="${layout.height}" role="img" aria-label="PHYS-FRICTION-001 五条同步物理量曲线">`,
    `<rect class="chart-bg" x="0" y="0" width="${layout.width}" height="${layout.height}"/>`,
  ];

  for (const panel of layout.panels) {
    parts.push(renderPanel(panel));
  }

  if (layout.eventMarker) {
    parts.push(
      `<g class="shared-event-marker" data-role="shared-event-marker" data-time="${formatSvgTime(layout.eventMarker.time)}" data-label="${escapeXml(layout.eventMarker.label)}">`,
    );
    for (const panel of layout.panels) {
      if (!panel.eventMarker) continue;
      parts.push(
        `<line class="event-line" x1="${panel.eventMarker.x.toFixed(3)}" y1="${panel.top}" x2="${panel.eventMarker.x.toFixed(3)}" y2="${panel.top + panel.height}"/>`,
      );
    }
    parts.push(
      `<text class="event-label" x="${layout.eventMarker.x.toFixed(3)}" y="${layout.height - 10}" text-anchor="middle">${escapeXml(layout.eventMarker.label)}</text>`,
    );
    parts.push("</g>");
  }

  parts.push(
    `<g class="shared-cursor" data-role="shared-cursor" data-time="${formatSvgTime(layout.cursor.time)}">`,
  );
  for (const panel of layout.panels) {
    parts.push(
      `<line class="cursor-line" x1="${layout.cursor.x.toFixed(3)}" y1="${panel.top}" x2="${layout.cursor.x.toFixed(3)}" y2="${panel.top + panel.height}"/>`,
    );
  }
  parts.push("</g>");
  parts.push("</svg>");
  return parts.join("");
}

/** 从 result + 任意时间直接渲染（游标数值经 P1-01 精确读数）。 */
export function renderFrictionChart(
  result: FrictionThresholdResult,
  time: number,
  options: Partial<FrictionChartRenderOptions> = {},
): FrictionChartRenderResult {
  const set = buildFrictionChartSeries(result);
  const events = getFrictionChartEvents(result);
  const cursor = getFrictionChartCursor(result, time);
  const layout = buildFrictionChartLayout(set, cursor, events, options);
  return { layout, svg: renderFrictionChartSvg(layout) };
}

/** 从 P1-01 ViewModel 渲染，确保游标与 snapshot.time 同源。 */
export function renderFrictionChartFromViewModel(
  result: FrictionThresholdResult,
  viewModel: FrictionTeachingViewModel,
  options: Partial<FrictionChartRenderOptions> = {},
): FrictionChartRenderResult {
  const set = buildFrictionChartSeries(result);
  const events = getFrictionChartEvents(result);
  const cursor = getFrictionChartCursorFromViewModel(result, viewModel);
  const layout = buildFrictionChartLayout(set, cursor, events, options);
  return { layout, svg: renderFrictionChartSvg(layout) };
}

/** 已构建 series set 的渲染入口，events 由调用方一并传入。 */
export function renderFrictionChartFromSeries(
  set: FrictionChartSeriesSet,
  cursor: FrictionChartCursor,
  events: readonly FrictionChartEventMarker[],
  options: Partial<FrictionChartRenderOptions> = {},
): FrictionChartRenderResult {
  const layout = buildFrictionChartLayout(set, cursor, events, options);
  return { layout, svg: renderFrictionChartSvg(layout) };
}
