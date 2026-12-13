import { eventSummaryText, sig } from "./notation.js";
import { sameTime } from "./numeric.js";
import type {
  MotionVerticalEvent,
  MotionVerticalResult,
  MotionVerticalState,
  MotionVerticalTeachingViewModel,
} from "./types.js";

type ChartKind = "height" | "velocity" | "acceleration";

interface Scale {
  x(timeS: number): number;
  y(value: number): number;
}

const WIDTH = 760;
const HEIGHT = 220;
const PAD = { left: 64, right: 24, top: 18, bottom: 42 };

function valueFor(kind: ChartKind, state: MotionVerticalState): number {
  if (kind === "height") return state.heightM;
  if (kind === "velocity") return state.velocityMS;
  return state.accelerationMS2;
}

function makeScale(result: MotionVerticalResult, minValue: number, maxValue: number): Scale {
  const duration = Math.max(result.derived.durationS, 1e-6);
  const low = Number.isFinite(minValue) ? minValue : -1;
  const high = Number.isFinite(maxValue) ? maxValue : 1;
  const padding = Math.max(0.5, (high - low) * 0.12);
  const yMin = low - padding;
  const yMax = high + padding;
  return {
    x: (timeS) => PAD.left + (timeS / duration) * (WIDTH - PAD.left - PAD.right),
    y: (value) =>
      HEIGHT -
      PAD.bottom -
      ((value - yMin) / (yMax - yMin || 1)) * (HEIGHT - PAD.top - PAD.bottom),
  };
}

function polyline(result: MotionVerticalResult, scale: Scale, kind: ChartKind): string {
  return result.frames
    .map((frame) => `${scale.x(frame.timeS).toFixed(2)},${scale.y(valueFor(kind, frame)).toFixed(2)}`)
    .join(" ");
}

function uniqueEventTimes(
  events: readonly MotionVerticalEvent[],
  durationS: number,
): number[] {
  const times: number[] = [];
  for (const event of events) {
    if (!times.some((time) => sameTime(time, event.timeS, durationS))) times.push(event.timeS);
  }
  return times.sort((left, right) => left - right);
}

function chartPanel(
  result: MotionVerticalResult,
  vm: MotionVerticalTeachingViewModel,
  kind: ChartKind,
  title: string,
  hint: string,
  lineColor: string,
  minValue: number,
  maxValue: number,
  yLabel: string,
): string {
  const scale = makeScale(result, minValue, maxValue);
  const points = polyline(result, scale, kind);
  const eventLines = uniqueEventTimes(result.events, result.derived.durationS)
    .map(
      (time) =>
        `<line class="event-line" x1="${scale.x(time)}" y1="${PAD.top}" x2="${scale.x(time)}" y2="${HEIGHT - PAD.bottom}" />`,
    )
    .join("");
  const cursorX = scale.x(vm.state.timeS);
  const cursorY = scale.y(valueFor(kind, vm.state));
  const axisY = scale.y(0);

  return `<section class="chart-panel" data-chart-kind="${kind}">
    <div class="chart-panel__head"><h4 class="chart-panel__title">${title}</h4><span class="chart-panel__hint">${hint}</span></div>
    <svg viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${title}">
      <line class="axis" x1="${PAD.left}" y1="${HEIGHT - PAD.bottom}" x2="${WIDTH - PAD.right}" y2="${HEIGHT - PAD.bottom}" />
      <line class="axis" x1="${PAD.left}" y1="${PAD.top}" x2="${PAD.left}" y2="${HEIGHT - PAD.bottom}" />
      ${Math.abs(axisY - (HEIGHT - PAD.bottom)) > 1 ? `<line class="axis" x1="${PAD.left}" y1="${axisY}" x2="${WIDTH - PAD.right}" y2="${axisY}" />` : ""}
      <polyline fill="none" stroke="${lineColor}" stroke-width="2.5" points="${points}" />
      ${eventLines}
      <line class="cursor-line" x1="${cursorX}" y1="${PAD.top}" x2="${cursorX}" y2="${HEIGHT - PAD.bottom}" />
      <circle class="cursor-dot" cx="${cursorX}" cy="${cursorY}" r="5" fill="${lineColor}" />
      <text class="axis-label" x="${PAD.left}" y="${PAD.top - 4}">${yLabel}</text>
      <text class="axis-label" x="${WIDTH - PAD.right}" y="${HEIGHT - 10}" text-anchor="end">t / s</text>
      <text class="axis-label" x="${PAD.left - 8}" y="${HEIGHT - PAD.bottom}" text-anchor="end">0</text>
      <text class="axis-label" x="${WIDTH - PAD.right}" y="${HEIGHT - PAD.bottom}" text-anchor="end">${sig(result.derived.durationS)}</text>
    </svg>
  </section>`;
}

export function renderMotionVerticalCharts(
  result: MotionVerticalResult,
  vm: MotionVerticalTeachingViewModel,
): string {
  const acceleration = -result.config.gravityMS2;
  const eventText = eventSummaryText(result.events) || "当前配置未生成事件";
  return `<div class="chart-wrap" data-chart-time="${sig(vm.state.timeS)}">
    <div class="chart-global-head">
      <h4>运动学图像（与分析状态共享时间游标）</h4>
      <div class="chart-legend"><span class="legend-swatch legend-height"></span>y-t　<span class="legend-swatch legend-velocity"></span>v-t　<span class="legend-swatch legend-acceleration"></span>a-t</div>
      <div class="chart-event-tag">${eventText}</div>
    </div>
    ${chartPanel(result, vm, "height", "y-t 高度—时间", "斜率表示速度；最高点切线水平", "#3370ff", result.derived.minHeightM, result.derived.maxHeightM, "y / m")}
    ${chartPanel(result, vm, "velocity", "v-t 速度—时间", "斜率为 -g；与时间轴交点对应最高点", "#00b42a", result.derived.minVelocityMS, result.derived.maxVelocityMS, "v / (m/s)")}
    ${chartPanel(result, vm, "acceleration", "a-t 加速度—时间", "恒为 -g 的水平线", "#ff8800", acceleration, acceleration, "a / (m/s²)")}
  </div>`;
}
