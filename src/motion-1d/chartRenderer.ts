import { EVENT_LABELS, sig } from "./notation.js";
import type { Motion1DResult, Motion1DTeachingViewModel } from "./types.js";

interface Scale {
  x(timeS: number): number;
  y(value: number): number;
}

const WIDTH = 760;
const HEIGHT = 220;
const PAD = { left: 64, right: 24, top: 18, bottom: 42 };

function makeScale(result: Motion1DResult, minValue: number, maxValue: number): Scale {
  const duration = Math.max(result.config.finalTimeS, 1e-9);
  const low = Number.isFinite(minValue) ? minValue : -1;
  const high = Number.isFinite(maxValue) ? maxValue : 1;
  const padding = Math.max(0.5, (high - low) * 0.12);
  const yMin = low - padding;
  const yMax = high + padding;
  return {
    x: (timeS) => PAD.left + (timeS / duration) * (WIDTH - PAD.left - PAD.right),
    y: (value) => HEIGHT - PAD.bottom - ((value - yMin) / (yMax - yMin || 1)) * (HEIGHT - PAD.top - PAD.bottom),
  };
}

function polyline(result: Motion1DResult, scale: Scale, pick: (index: number) => number): string {
  return result.frames
    .map((frame, index) => `${scale.x(frame.timeS).toFixed(2)},${scale.y(pick(index)).toFixed(2)}`)
    .join(" ");
}

function chartPanel(
  title: string,
  hint: string,
  lineColor: string,
  points: string,
  scale: Scale,
  result: Motion1DResult,
  vm: Motion1DTeachingViewModel,
  yLabel: string,
): string {
  const event = result.events[0];
  const eventLine = event
    ? `<line class="event-line" x1="${scale.x(event.timeS)}" y1="${PAD.top}" x2="${scale.x(event.timeS)}" y2="${HEIGHT - PAD.bottom}" />`
    : "";
  const cursorX = scale.x(vm.state.timeS);
  const cursorY = scale.y(
    title.startsWith("x-t")
      ? vm.state.positionM
      : title.startsWith("v-t")
        ? vm.state.velocityMS
        : vm.state.accelerationMS2,
  );
  const axisY = scale.y(0);
  return `<section class="chart-panel">
    <div class="chart-panel__head"><h4 class="chart-panel__title">${title}</h4><span class="chart-panel__hint">${hint}</span></div>
    <svg viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${title}">
      <line class="axis" x1="${PAD.left}" y1="${HEIGHT - PAD.bottom}" x2="${WIDTH - PAD.right}" y2="${HEIGHT - PAD.bottom}" />
      <line class="axis" x1="${PAD.left}" y1="${PAD.top}" x2="${PAD.left}" y2="${HEIGHT - PAD.bottom}" />
      ${Math.abs(axisY - (HEIGHT - PAD.bottom)) > 1 ? `<line class="axis" x1="${PAD.left}" y1="${axisY}" x2="${WIDTH - PAD.right}" y2="${axisY}" />` : ""}
      <polyline fill="none" stroke="${lineColor}" stroke-width="2.5" points="${points}" />
      ${eventLine}
      <line class="cursor-line" x1="${cursorX}" y1="${PAD.top}" x2="${cursorX}" y2="${HEIGHT - PAD.bottom}" />
      <circle class="cursor-dot" cx="${cursorX}" cy="${cursorY}" r="5" fill="${lineColor}" />
      <text class="axis-label" x="${PAD.left}" y="${PAD.top - 4}">${yLabel}</text>
      <text class="axis-label" x="${WIDTH - PAD.right}" y="${HEIGHT - 10}" text-anchor="end">t / s</text>
      <text class="axis-label" x="${PAD.left - 8}" y="${HEIGHT - PAD.bottom}" text-anchor="end">0</text>
      <text class="axis-label" x="${WIDTH - PAD.right}" y="${HEIGHT - PAD.bottom}" text-anchor="end">${sig(result.config.finalTimeS)}</text>
    </svg>
  </section>`;
}

export function renderMotion1DCharts(
  result: Motion1DResult,
  vm: Motion1DTeachingViewModel,
): string {
  const positionScale = makeScale(result, result.derived.minPositionM, result.derived.maxPositionM);
  const velocityScale = makeScale(result, result.derived.minVelocityMS, result.derived.maxVelocityMS);
  const accelerationValue = result.config.accelerationMS2;
  const accelerationScale = makeScale(result, accelerationValue, accelerationValue);
  const event = result.events[0];
  const eventText = event
    ? `${EVENT_LABELS[event.type]}：t=${sig(event.timeS)} s，x=${sig(event.positionM)} m`
    : "当前区间无内部方向反转事件";
  return `<div class="chart-wrap" data-chart-time="${sig(vm.state.timeS)}">
    <div class="chart-global-head">
      <h4>运动学图像（与分析状态共享时间游标）</h4>
      <div class="chart-legend"><span class="legend-swatch legend-position"></span>x-t　<span class="legend-swatch legend-velocity"></span>v-t　<span class="legend-swatch legend-acceleration"></span>a-t</div>
      <div class="chart-event-tag">${eventText}</div>
    </div>
    ${chartPanel("x-t 位置—时间", "斜率表示速度", "#3370ff", polyline(result, positionScale, (index) => result.frames[index].positionM), positionScale, result, vm, "x / m")}
    ${chartPanel("v-t 速度—时间", "斜率表示加速度", "#00b42a", polyline(result, velocityScale, (index) => result.frames[index].velocityMS), velocityScale, result, vm, "v / (m/s)")}
    ${chartPanel("a-t 加速度—时间", "恒定加速度为水平线", "#ff8800", polyline(result, accelerationScale, () => accelerationValue), accelerationScale, result, vm, "a / (m/s²)")}
  </div>`;
}
