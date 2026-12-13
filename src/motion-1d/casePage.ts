import { renderMotion1DCharts } from "./chartRenderer.js";
import { createMotion1DConfig, MOTION_1D_PREVIEW_LABEL, MOTION_1D_UI_LIMITS } from "./config.js";
import { generateMotion1DResult } from "./frames.js";
import {
  EVENT_LABELS,
  math,
  mathHtml,
  MOTION_STATE_LABELS,
  quantity,
  READABLE_SYMBOLS,
  sig,
  SYMBOLS,
  UNITS,
} from "./notation.js";
import {
  applyMotion1DParameterUpdate,
  buildMotion1DParameterDescriptors,
} from "./parameterEditor.js";
import { renderMotion1DParameterControls } from "./parameterControls.js";
import { Motion1DPlaybackController } from "./playback.js";
import { createMotion1DView, drawMotion1DScene } from "./renderer.js";
import { renderMotion1DSolution } from "./solutionRenderer.js";
import { selectMotion1DViewModel } from "./teachingViewModel.js";
import type { Motion1DConfig, Motion1DParameterKey, Motion1DResult } from "./types.js";

function must<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`找不到元素 ${selector}`);
  return element;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function q(
  id: string,
  symbol: string,
  readable: string,
  value: number,
  unit: string,
  unitText: string,
  relation: "=" | "\\approx" = "\\approx",
): string {
  return quantity(id, symbol, readable, value, unit, unitText, relation);
}

function renderProblemStatement(): string {
  const position = mathHtml(
    math("m1d-problem-x", `x(t)=x_0+v_0 t+\\frac{1}{2}a t^2`, "位置随时间为二次函数"),
  );
  const velocity = mathHtml(
    math("m1d-problem-v", `v(t)=v_0+a t`, "速度随时间为线性函数"),
  );
  const acceleration = mathHtml(
    math("m1d-problem-a", `a(t)=a`, "加速度恒定"),
  );
  return `质点沿固定 x 轴做一维恒加速度运动。解析规律：${position}，${velocity}，${acceleration}。观察方向、速率变化、速度过零、方向反转，以及位移与路程的区别。`;
}

function renderHud(vm: ReturnType<typeof selectMotion1DViewModel>): string {
  const state = vm.state;
  return `
    <div class="hud-corner hud-corner--tl">
      <span>${q("m1d-hud-time", SYMBOLS.time, READABLE_SYMBOLS.time, state.timeS, UNITS.second, "s")}</span>
    </div>
    <div class="hud-corner hud-corner--tr">
      <span>${q("m1d-hud-x", SYMBOLS.position, READABLE_SYMBOLS.position, state.positionM, UNITS.meter, "m")}</span>
      <span>${q("m1d-hud-v", SYMBOLS.velocity, READABLE_SYMBOLS.velocity, state.velocityMS, UNITS.meterPerSecond, "m/s")}</span>
    </div>
    <div class="hud-corner hud-corner--br">
      <span>${q("m1d-hud-a", SYMBOLS.acceleration, READABLE_SYMBOLS.acceleration, state.accelerationMS2, UNITS.meterPerSecondSquared, "m/s²", "=")}</span>
      <span class="hud-text">${MOTION_STATE_LABELS[state.motionState]}</span>
    </div>
    <div class="hud-corner hud-corner--bl">
      <span>${q("m1d-hud-dx", SYMBOLS.displacement, READABLE_SYMBOLS.displacement, state.displacementM, UNITS.meter, "m")}</span>
      <span>${q("m1d-hud-distance", SYMBOLS.distance, READABLE_SYMBOLS.distance, vm.result.summary.distanceM, UNITS.meter, "m", "=")}</span>
    </div>`;
}

function renderDerived(vm: ReturnType<typeof selectMotion1DViewModel>): string {
  const derived = vm.result.derived;
  const stopText =
    derived.stopTimeS === null
      ? "无速度过零候选"
      : `t=${sig(derived.stopTimeS)} s`;
  return `<div class="derived-grid">
    <span>${q("m1d-derived-x-range", "x_{min}", "最小位置", derived.minPositionM, UNITS.meter, "m", "=")}</span>
    <span>${q("m1d-derived-x-max", "x_{max}", "最大位置", derived.maxPositionM, UNITS.meter, "m", "=")}</span>
    <span>${q("m1d-derived-duration", "T", "仿真时长", derived.durationS, UNITS.second, "s", "=")}</span>
    <span class="derived-text">速度过零候选：${escapeHtml(stopText)}</span>
  </div>`;
}

function renderFeedback(
  before: Motion1DResult | null,
  after: Motion1DResult,
  key: Motion1DParameterKey | null,
): string {
  if (!before || !key) return '<p class="empty-note">修改 x₀、v₀、a 或 T 后显示变化前后对照。</p>';
  const labels: Record<Motion1DParameterKey, string> = {
    initialPositionM: "初始位置 x₀",
    initialVelocityMS: "初速度 v₀",
    accelerationMS2: "加速度 a",
    finalTimeS: "仿真时长 T",
  };
  const eventText = (result: Motion1DResult) =>
    result.events.length
      ? result.events.map((event) => `${EVENT_LABELS[event.type]} ${sig(event.timeS)} s`).join("、")
      : "无内部反转";
  return `<div class="feedback-grid">
    <div><strong>变化前</strong><span>位移 ${sig(before.summary.displacementM)} m</span><span>路程 ${sig(before.summary.distanceM)} m</span><span>${escapeHtml(eventText(before))}</span></div>
    <div><strong>变化后</strong><span>位移 ${sig(after.summary.displacementM)} m</span><span>路程 ${sig(after.summary.distanceM)} m</span><span>${escapeHtml(eventText(after))}</span></div>
  </div><p class="feedback-text">${escapeHtml(labels[key])} 改变后，解析结果、事件、三张图像、场景与说明已同步重算。</p>`;
}

export interface Motion1DPageHandle {
  getController(): Motion1DPlaybackController;
  getResult(): Motion1DResult;
  rebuild(key: Motion1DParameterKey | null, raw: string): void;
}

export function mountMotion1DPage(root: ParentNode = document): Motion1DPageHandle {
  const canvas = must<HTMLCanvasElement>(root, "#motion1dScene");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法获取 2D 绘图上下文");

  const problemHost = must<HTMLParagraphElement>(root, "#motion1dProblem");
  const sceneHud = must<HTMLDivElement>(root, "#motion1dHud");
  const parameterHost = must<HTMLDivElement>(root, "#motion1dParameterFields");
  const validationHost = must<HTMLParagraphElement>(root, "#motion1dValidationMessage");
  const derivedHost = must<HTMLDivElement>(root, "#motion1dDerived");
  const feedbackHost = must<HTMLDivElement>(root, "#motion1dFeedback");
  const solutionHost = must<HTMLDivElement>(root, "#motion1dSolutionPanel");
  const chartsHost = must<HTMLDivElement>(root, "#motion1dCharts");
  const chartDisclosure = must<HTMLDetailsElement>(root, "#motion1dChartDisclosure");
  const clock = must<HTMLDivElement>(root, "#motion1dClock");
  const timeline = must<HTMLInputElement>(root, "#motion1dTimeline");
  const markers = must<HTMLDivElement>(root, "#motion1dMarkers");
  const toggle = must<HTMLButtonElement>(root, "#motion1dToggle");
  const reset = must<HTMLButtonElement>(root, "#motion1dReset");
  const stepBack = must<HTMLButtonElement>(root, "#motion1dStepBack");
  const stepForward = must<HTMLButtonElement>(root, "#motion1dStepForward");
  const seekReversal = must<HTMLButtonElement>(root, "#motion1dSeekReversal");
  const speed = must<HTMLSelectElement>(root, "#motion1dSpeed");
  const previewLabel = must<HTMLSpanElement>(root, "#motion1dPreviewLabel");

  let config = createMotion1DConfig();
  let result = generateMotion1DResult(config);
  let controller = new Motion1DPlaybackController(result);
  let view = createMotion1DView(canvas, result);
  let previousResult: Motion1DResult | null = null;
  let lastChangedKey: Motion1DParameterKey | null = null;
  previewLabel.textContent = MOTION_1D_PREVIEW_LABEL;

  function renderParameters(): void {
    parameterHost.innerHTML = renderMotion1DParameterControls(config);
  }

  function scheduleParameterRender(): void {
    setTimeout(renderParameters, 0);
  }

  function renderMarkers(): void {
    markers.replaceChildren();
    for (const event of result.events) {
      const marker = document.createElement("button");
      marker.type = "button";
      marker.className = "marker";
      marker.dataset.eventId = event.id;
      marker.title = `${EVENT_LABELS[event.type]}：t=${sig(event.timeS)} s，x=${sig(event.positionM)} m`;
      marker.style.left = `${result.config.finalTimeS ? (event.timeS / result.config.finalTimeS) * 100 : 0}%`;
      marker.addEventListener("click", () => {
        controller.seekToEvent(event.id);
        renderDynamic();
      });
      markers.appendChild(marker);
    }
  }

  function renderDynamic(): void {
    const snapshot = controller.snapshot();
    const vm = selectMotion1DViewModel(result, snapshot);
    drawMotion1DScene(ctx!, canvas, view, vm.state, vm.currentEvent);
    sceneHud.innerHTML = renderHud(vm);
    derivedHost.innerHTML = renderDerived(vm);
    feedbackHost.innerHTML = renderFeedback(previousResult, result, lastChangedKey);
    solutionHost.innerHTML = renderMotion1DSolution(vm);
    clock.innerHTML = q(
      "m1d-clock-time",
      SYMBOLS.time,
      READABLE_SYMBOLS.time,
      snapshot.timeS,
      UNITS.second,
      "s",
    );
    timeline.min = "0";
    timeline.max = String(result.config.finalTimeS);
    timeline.step = "any";
    timeline.value = String(snapshot.timeS);
    timeline.disabled = result.config.finalTimeS <= 0;
    toggle.disabled = result.config.finalTimeS <= 0;
    toggle.textContent = snapshot.playing ? "暂停" : "播放";
    seekReversal.disabled = result.events.length === 0;
    chartsHost.innerHTML = chartDisclosure.open ? renderMotion1DCharts(result, vm) : "";
  }

  function rebuildFromEditor(key: Motion1DParameterKey | null, raw: string): void {
    const update = key
      ? applyMotion1DParameterUpdate(config, key, raw)
      : { config, changed: false, error: null };
    if (!update.changed) {
      validationHost.textContent = update.error ?? "";
      validationHost.classList.toggle("parameter-error--visible", Boolean(update.error));
      scheduleParameterRender();
      return;
    }
    previousResult = result;
    lastChangedKey = key;
    config = update.config;
    result = generateMotion1DResult(config);
    controller = new Motion1DPlaybackController(result);
    view = createMotion1DView(canvas, result);
    validationHost.textContent = "";
    validationHost.classList.remove("parameter-error--visible");
    renderMarkers();
    renderDynamic();
    scheduleParameterRender();
  }

  parameterHost.addEventListener("change", (event) => {
    const target = event.target as HTMLInputElement;
    if (!target.matches("input[data-param]")) return;
    rebuildFromEditor(target.dataset.param as Motion1DParameterKey, target.value);
  });
  toggle.addEventListener("click", () => {
    controller.toggle();
    renderDynamic();
  });
  reset.addEventListener("click", () => {
    controller.reset();
    renderDynamic();
  });
  stepBack.addEventListener("click", () => {
    controller.step(-1);
    renderDynamic();
  });
  stepForward.addEventListener("click", () => {
    controller.step(1);
    renderDynamic();
  });
  seekReversal.addEventListener("click", () => {
    if (result.events[0]) controller.seekToEvent(result.events[0].id);
    renderDynamic();
  });
  speed.addEventListener("change", () => {
    controller.setSpeed(Number(speed.value));
    renderDynamic();
  });
  timeline.addEventListener("input", () => {
    controller.pause();
    controller.seek(Number(timeline.value));
    renderDynamic();
  });
  chartDisclosure.addEventListener("toggle", renderDynamic);

  problemHost.innerHTML = renderProblemStatement();
  renderParameters();
  renderMarkers();
  renderDynamic();

  let lastFrameTime = 0;
  const animate = (now: number): void => {
    if (controller.snapshot().playing) {
      const delta = lastFrameTime ? (now - lastFrameTime) / 1000 : 0;
      controller.tick(delta);
      renderDynamic();
    }
    lastFrameTime = now;
    requestAnimationFrame(animate);
  };
  requestAnimationFrame(animate);

  return {
    getController: () => controller,
    getResult: () => result,
    rebuild: rebuildFromEditor,
  };
}
