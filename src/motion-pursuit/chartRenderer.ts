import { EVENT_LABELS, mathHtml, math, sig } from "./notation.js";
import type {
  MotionPursuitEvent,
  MotionPursuitResult,
  MotionPursuitTeachingViewModel,
} from "./types.js";

const WIDTH = 640;
const HEIGHT = 180;
const PAD = { left: 54, right: 14, top: 12, bottom: 28 };

interface PanelSpec {
  id: "relative" | "distance";
  title: string;
  hint: string;
  color: string;
  value: (frame: MotionPursuitResult["frames"][number]) => number;
  symbol: string;
}

const PANELS: PanelSpec[] = [
  {
    id: "relative",
    title: "有符号相对位置 r(t)",
    hint: "正值表示 B 在 A 正方向一侧",
    color: "#3370ff",
    value: (frame) => frame.relativePositionM,
    symbol: "r\\;(\\mathrm{m})",
  },
  {
    id: "distance",
    title: "实际距离 d(t)=|r(t)|",
    hint: "非负量，相遇时为零",
    color: "#f53f3f",
    value: (frame) => frame.distanceM,
    symbol: "d\\;(\\mathrm{m})",
  },
];

function pathFor(panel: PanelSpec, result: MotionPursuitResult): { points: string; min: number; max: number } {
  const values = result.frames.map(panel.value);
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (max - min < 1e-9) {
    min -= 1;
    max += 1;
  }
  const pad = (max - min) * 0.08;
  min -= pad;
  max += pad;
  const { initialTimeS, finalTimeS } = result.config;
  const points = result.frames
    .map((frame) => {
      const x = PAD.left + ((frame.timeS - initialTimeS) / (finalTimeS - initialTimeS)) * (WIDTH - PAD.left - PAD.right);
      const y = PAD.top + ((max - panel.value(frame)) / (max - min)) * (HEIGHT - PAD.top - PAD.bottom);
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
  return { points, min, max };
}

function eventLines(events: MotionPursuitEvent[], result: MotionPursuitResult): string {
  const { initialTimeS, finalTimeS } = result.config;
  return events
    .map((event) => {
      const x = PAD.left + ((event.timeS - initialTimeS) / (finalTimeS - initialTimeS)) * (WIDTH - PAD.left - PAD.right);
      return `<line class="event-line" data-event-id="${event.id}" x1="${x.toFixed(2)}" x2="${x.toFixed(2)}" y1="${PAD.top}" y2="${HEIGHT - PAD.bottom}" />`;
    })
    .join("");
}

function cursorX(vm: MotionPursuitTeachingViewModel): number {
  const { initialTimeS, finalTimeS } = vm.config;
  return PAD.left + ((vm.snapshot.timeS - initialTimeS) / (finalTimeS - initialTimeS)) * (WIDTH - PAD.left - PAD.right);
}

function renderPanel(
  panel: PanelSpec,
  result: MotionPursuitResult,
  vm: MotionPursuitTeachingViewModel,
): string {
  const { points, min, max } = pathFor(panel, result);
  const x = cursorX(vm).toFixed(2);
  const value = panel.value(vm.frame);
  const y = (PAD.top + ((max - value) / (max - min)) * (HEIGHT - PAD.top - PAD.bottom)).toFixed(2);
  return `<section class="chart-panel" data-series-id="${panel.id}">
    <header class="chart-panel__head">
      <h5 class="chart-panel__title">${panel.title}</h5>
      <span class="chart-panel__hint">${panel.hint}</span>
    </header>
    <svg viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${panel.title}">
      <line x1="${PAD.left}" x2="${WIDTH - PAD.right}" y1="${HEIGHT - PAD.bottom}" y2="${HEIGHT - PAD.bottom}" class="axis" />
      <line x1="${PAD.left}" x2="${PAD.left}" y1="${PAD.top}" y2="${HEIGHT - PAD.bottom}" class="axis" />
      <text x="${PAD.left - 6}" y="${PAD.top + 10}" class="axis-label" text-anchor="end">${sig(max, 3)}</text>
      <text x="${PAD.left - 6}" y="${HEIGHT - PAD.bottom}" class="axis-label" text-anchor="end">${sig(min, 3)}</text>
      ${eventLines(result.events, result)}
      <polyline points="${points}" fill="none" stroke="${panel.color}" stroke-width="2.2" />
      <line class="cursor-line" x1="${x}" x2="${x}" y1="${PAD.top}" y2="${HEIGHT - PAD.bottom}" />
      <circle class="cursor-dot" data-series-id="${panel.id}" cx="${x}" cy="${y}" r="4" fill="${panel.color}" />
    </svg>
  </section>`;
}

export function renderMotionPursuitCharts(
  result: MotionPursuitResult,
  vm: MotionPursuitTeachingViewModel,
): string {
  const legend = mathHtml(
    math("mp-chart-legend", "r\\;(\\mathrm{m}),\\ d=|r|\\;(\\mathrm{m})", "r（米），d（米），d 非负"),
  );
  const eventText = result.events.length
    ? result.events
        .slice(0, 6)
        .map((event) => `${EVENT_LABELS[event.type]} ${sig(event.timeS)} s`)
        .join("；")
    : result.continuousStates.length
      ? result.continuousStates.map((state) => state.summary).join("；")
      : "当前区间无离散事件";
  return `<div class="chart-wrap" data-chart-time="${sig(vm.snapshot.timeS)}">
    <header class="chart-global-head">
      <h4>相对量变化曲线</h4>
      <div class="chart-legend">${legend}</div>
      <span class="chart-event-tag">事件：${eventText}</span>
    </header>
    ${PANELS.map((panel) => renderPanel(panel, result, vm)).join("")}
  </div>`;
}
