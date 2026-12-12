import {
  EVENT_LABEL_FIRST_COMMON,
  math,
  mathHtml,
  quantity,
  sig,
  SYMBOLS,
  UNITS,
} from "./notation.js";
import type {
  SliderPlankResult,
  SliderPlankTeachingViewModel,
} from "./types.js";

type SeriesId =
  | "block-velocity"
  | "plank-velocity"
  | "block-position"
  | "plank-position"
  | "relative-position";

interface ChartSeries {
  id: SeriesId;
  points: Array<[number, number]>;
  color: string;
}

interface ChartPanel {
  id: "velocity" | "position" | "relative";
  title: MathTitle;
  series: ChartSeries[];
}

interface MathTitle {
  source: string;
  text: string;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function formatTick(value: number): string {
  if (Object.is(value, -0) || value === 0) return "0";
  return sig(value);
}

function buildPanels(result: SliderPlankResult): ChartPanel[] {
  const frames = result.frames;
  const velocity: Array<[number, number]> = frames.map((frame) => [frame.timeS, frame.blockVelocityMS]);
  const plankVelocity: Array<[number, number]> = frames.map((frame) => [frame.timeS, frame.plankVelocityMS]);
  const blockPosition: Array<[number, number]> = frames.map((frame) => [frame.timeS, frame.blockPositionM]);
  const plankPosition: Array<[number, number]> = frames.map((frame) => [frame.timeS, frame.plankPositionM]);
  const relative: Array<[number, number]> = frames.map((frame) => [frame.timeS, frame.relativePositionM]);
  return [
    {
      id: "velocity",
      title: {
        source: `v_m,\\ v_M\\;(${UNITS.meterPerSecond})`,
        text: "滑块与木板速度，单位 m/s",
      },
      series: [
        { id: "block-velocity", points: velocity, color: "#3370ff" },
        { id: "plank-velocity", points: plankVelocity, color: "#ff8800" },
      ],
    },
    {
      id: "position",
      title: {
        source: `x_m,\\ x_M\\;(${UNITS.meter})`,
        text: "滑块与木板对地位移，单位 m",
      },
      series: [
        { id: "block-position", points: blockPosition, color: "#3370ff" },
        { id: "plank-position", points: plankPosition, color: "#ff8800" },
      ],
    },
    {
      id: "relative",
      title: {
        source: `s_{\\mathrm{rel}}\\;(${UNITS.meter})`,
        text: "滑块相对木板位移，单位 m",
      },
      series: [
        { id: "relative-position", points: relative, color: "#722ed1" },
      ],
    },
  ];
}

function valueForSeries(id: SeriesId, vm: SliderPlankTeachingViewModel): { value: number; symbol: string; readable: string; unit: string; unitText: string } {
  const s = vm.state;
  switch (id) {
    case "block-velocity":
      return { value: s.blockVelocityMS, symbol: SYMBOLS.blockVelocity, readable: "v_m", unit: UNITS.meterPerSecond, unitText: "m/s" };
    case "plank-velocity":
      return { value: s.plankVelocityMS, symbol: SYMBOLS.plankVelocity, readable: "v_M", unit: UNITS.meterPerSecond, unitText: "m/s" };
    case "block-position":
      return { value: s.blockPositionM, symbol: SYMBOLS.blockPosition, readable: "x_m", unit: UNITS.meter, unitText: "m" };
    case "plank-position":
      return { value: s.plankPositionM, symbol: SYMBOLS.plankPosition, readable: "x_M", unit: UNITS.meter, unitText: "m" };
    case "relative-position":
      return { value: s.relativePositionM, symbol: SYMBOLS.relativePosition, readable: "s_rel", unit: UNITS.meter, unitText: "m" };
  }
}

function domain(points: Array<[number, number]>): { min: number; max: number } {
  const values = points.map((point) => point[1]);
  const min = Math.min(0, ...values);
  const max = Math.max(...values, min + 1e-6);
  return { min, max };
}

function renderLegend(vm: SliderPlankTeachingViewModel): string {
  const series: SeriesId[] = [
    "block-velocity",
    "plank-velocity",
    "block-position",
    "plank-position",
    "relative-position",
  ];
  return `<div class="chart-legend" aria-label="全部曲线读数">${series
    .map((id) => {
      const item = valueForSeries(id, vm);
      return `<span class="chart-legend__item chart-legend__item--${id}" data-series="${id}">${quantity(
        `sp-chart-${id}`,
        item.symbol,
        item.value,
        item.readable,
        item.unitText,
        "\\approx",
        item.unit,
      )}</span>`;
    })
    .join("")}</div>`;
}

function renderPanel(
  panel: ChartPanel,
  vm: SliderPlankTeachingViewModel,
  legendIndex: number,
): string {
  const width = 960;
  const height = 140;
  const left = 70;
  const right = 24;
  const top = 18;
  const bottom = 30;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const duration = Math.max(vm.durationS, 1e-9);
  const all = panel.series.flatMap((series) => series.points);
  const y = domain(all);
  const mapX = (time: number): number => left + (time / duration) * plotWidth;
  const mapY = (value: number): number => top + plotHeight - ((value - y.min) / (y.max - y.min)) * plotHeight;

  const titleHtml = mathHtml(
    math(`sp-chart-title-${panel.id}`, panel.title.source, panel.title.text),
  );

  const seriesLines = panel.series
    .map((series, index) => {
      const path = series.points
        .map((point, pointIndex) => `${pointIndex === 0 ? "M" : "L"}${mapX(point[0]).toFixed(3)},${mapY(point[1]).toFixed(3)}`)
        .join(" ");
      const seriesValue = valueForSeries(series.id, vm);
      const currentY = mapY(seriesValue.value);
      return `<path class="series-line" data-series="${series.id}" d="${path}" stroke="${series.color}" />
        <circle class="cursor-dot" data-series="${series.id}" cx="${mapX(vm.state.timeS).toFixed(3)}" cy="${currentY.toFixed(3)}" r="4" fill="${series.color}" stroke="#fff" stroke-width="1.5" />`;
    })
    .join("");

  const xTicks = [0, 0.25, 0.5, 0.75, 1]
    .map((ratio) => {
      const time = duration * ratio;
      return `<line class="axis" x1="${mapX(time).toFixed(3)}" y1="${top}" x2="${mapX(time).toFixed(3)}" y2="${top + plotHeight}" />
        <text class="tick-x" x="${mapX(time).toFixed(3)}" y="${top + plotHeight + 16}" text-anchor="middle">${formatTick(time)}</text>`;
    })
    .join("");
  const yTicks = [0, 0.5, 1]
    .map((ratio) => {
      const value = y.min + (y.max - y.min) * ratio;
      return `<line class="axis" x1="${left}" y1="${mapY(value).toFixed(3)}" x2="${left + plotWidth}" y2="${mapY(value).toFixed(3)}" />
        <text class="tick-y" x="${left - 8}" y="${(mapY(value) + 4).toFixed(3)}" text-anchor="end">${formatTick(value)}</text>`;
    })
    .join("");
  const eventLine = vm.event
    ? `<line class="event-line" x1="${mapX(vm.event.timeS).toFixed(3)}" y1="${top}" x2="${mapX(vm.event.timeS).toFixed(3)}" y2="${top + plotHeight}" />`
    : "";

  return `<section class="chart-panel" data-series-id="${panel.id}">
    <header class="chart-panel__head">
      <h4 class="chart-panel__title">${titleHtml}</h4>
      <span class="chart-panel__hint">游标读数为当前时刻 t</span>
    </header>
    <svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(panel.title.text)}">
      ${xTicks}${yTicks}${seriesLines}${eventLine}
    </svg>
  </section>`;
}

export function renderSliderPlankCharts(
  result: SliderPlankResult,
  vm: SliderPlankTeachingViewModel,
): string {
  const panels = buildPanels(result);
  const eventText = vm.event
    ? quantity(
        "sp-chart-event-tc",
        SYMBOLS.commonTime,
        vm.event.timeS,
        "t_c",
        "s",
        "\\approx",
        UNITS.second,
      )
    : mathHtml(
        math(
          "sp-chart-event-initial",
          `v_0 = 0,\\ t_c = 0`,
          "初速度为零，初始已共速，tc=0",
        ),
      );
  return `<div class="chart-wrap" data-chart-time="${sig(vm.timeS)}">
    <header class="chart-global-head">
      <h4>物理量变化曲线</h4>
      ${renderLegend(vm)}
      <span class="chart-event-tag">${EVENT_LABEL_FIRST_COMMON}：${eventText}</span>
    </header>
    ${panels.map((panel, index) => renderPanel(panel, vm, index)).join("")}
  </div>`;
}
