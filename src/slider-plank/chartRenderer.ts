import type { SliderPlankFrame, SliderPlankResult, SliderPlankTeachingViewModel } from "./types.js";

interface ChartPanel {
  id: string;
  title: string;
  unit: string;
  series: Array<{ id: string; label: string; color: string; points: Array<[number, number]> }>;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function fmt(value: number): string {
  return Number(value.toFixed(6)).toString();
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
      title: "速度（块 / 板）",
      unit: "m/s",
      series: [
        { id: "block-velocity", label: "滑块", color: "#3370ff", points: velocity },
        { id: "plank-velocity", label: "木板", color: "#ff8800", points: plankVelocity },
      ],
    },
    {
      "id": "position",
      title: "对地位移（块 / 板）",
      unit: "m",
      series: [
        { id: "block-position", label: "滑块", color: "#3370ff", points: blockPosition },
        { id: "plank-position", label: "木板", color: "#ff8800", points: plankPosition },
      ],
    },
    {
      id: "relative",
      title: "滑块相对木板位移",
      unit: "m",
      series: [
        { id: "relative-position", label: "s_rel", color: "#722ed1", points: relative },
      ],
    },
  ];
}

function scale(points: Array<[number, number]>, domainMax: number): { min: number; max: number } {
  const values = points.map((point) => point[1]);
  const min = Math.min(0, ...values);
  const max = Math.max(...values, min + 1e-6);
  return { min, max: domainMax > 0 ? max : 1 };
}

function renderPanel(panel: ChartPanel, vm: SliderPlankTeachingViewModel): string {
  const width = 960;
  const height = 170;
  const left = 70;
  const right = 24;
  const top = 34;
  const bottom = 32;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const duration = Math.max(vm.durationS, 1e-9);
  const all = panel.series.flatMap((series) => series.points);
  const y = scale(all, duration);
  const mapX = (time: number): number => left + (time / duration) * plotWidth;
  const mapY = (value: number): number => top + plotHeight - ((value - y.min) / (y.max - y.min)) * plotHeight;

  const seriesLines = panel.series
    .map((series) => {
      const path = series.points
        .map((point, index) => `${index === 0 ? "M" : "L"}${fmt(mapX(point[0]))},${fmt(mapY(point[1]))}`)
        .join(" ");
      const current = currentValue(series.points, vm.state.timeS);
      return `<path class="series-line" data-series="${escapeXml(series.id)}" d="${path}" stroke="${series.color}" />
        <circle class="cursor-dot" cx="${fmt(mapX(vm.state.timeS))}" cy="${fmt(mapY(current))}" r="3" fill="${series.color}" />
        <text class="series-label" x="${left + 6}" y="${top + 14}" fill="${series.color}">${escapeXml(series.label)} = ${fmt(current)} ${escapeXml(panel.unit)}</text>`;
    })
    .join("");

  const xTicks = [0, 0.25, 0.5, 0.75, 1]
    .map((ratio) => {
      const time = duration * ratio;
      return `<line class="axis" x1="${fmt(mapX(time))}" y1="${top}" x2="${fmt(mapX(time))}" y2="${top + plotHeight}" />
        <text class="tick-x" x="${fmt(mapX(time))}" y="${top + plotHeight + 16}" text-anchor="middle">${fmt(time)}</text>`;
    })
    .join("");
  const yTicks = [0, 0.5, 1]
    .map((ratio) => {
      const value = y.min + (y.max - y.min) * ratio;
      return `<line class="axis" x1="${left}" y1="${fmt(mapY(value))}" x2="${left + plotWidth}" y2="${fmt(mapY(value))}" />
        <text class="tick-y" x="${left - 8}" y="${fmt(mapY(value)) + 4}" text-anchor="end">${fmt(value)}</text>`;
    })
    .join("");
  const eventLine = vm.event
    ? `<line class="event-line" x1="${fmt(mapX(vm.event.timeS))}" y1="${top}" x2="${fmt(mapX(vm.event.timeS))}" y2="${top + plotHeight}" />
       <text class="event-label" x="${fmt(mapX(vm.event.timeS)) + 6}" y="${top + 12}">共速</text>`
    : "";

  return `<g class="chart-panel" data-series-id="${escapeXml(panel.id)}" transform="translate(0,0)">
    <rect class="chart-bg" x="0" y="0" width="${width}" height="${height}" />
    <text class="panel-title" x="${left}" y="20">${escapeXml(panel.title)}</text>
    ${xTicks}${yTicks}${seriesLines}${eventLine}
  </g>`;
}

function currentValue(points: Array<[number, number]>, time: number): number {
  if (points.length === 0) return 0;
  let best = points[0];
  for (const point of points) {
    if (Math.abs(point[0] - time) < Math.abs(best[0] - time)) best = point;
  }
  return best[1];
}

export function renderSliderPlankCharts(
  result: SliderPlankResult,
  vm: SliderPlankTeachingViewModel,
): string {
  const panels = buildPanels(result);
  const panelHeight = 170;
  const gap = 12;
  const height = panels.length * panelHeight + (panels.length - 1) * gap;
  return `<svg viewBox="0 0 960 ${height}" width="960" height="${height}" role="img" aria-label="滑块滑板物理量变化曲线">
    ${panels.map((panel, index) => `<g transform="translate(0,${index * (panelHeight + gap)})">${renderPanel(panel, vm)}</g>`).join("")}
  </svg>`;
}
