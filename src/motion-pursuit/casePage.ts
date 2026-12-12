import { renderMotionPursuitCharts } from "./chartRenderer.js";
import { createMotionPursuitConfig, MOTION_PURSUIT_PREVIEW_LABEL } from "./config.js";
import { generateMotionPursuitResult } from "./frames.js";
import {
  CONTINUOUS_STATE_LABELS,
  EVENT_LABELS,
  math,
  mathHtml,
  quantity,
  READABLE_SYMBOLS,
  sig,
  SYMBOLS,
  UNITS,
} from "./notation.js";
import {
  applyParameterUpdate,
  buildChangeFeedback,
  createParameterEditorState,
  recomputeFromEditorState,
  setEditorMode,
  type MotionPursuitParameterEditorState,
} from "./parameterEditor.js";
import { renderParameterControls } from "./parameterControls.js";
import { MotionPursuitPlaybackController } from "./playback.js";
import { createMotionPursuitView, drawMotionPursuitScene } from "./renderer.js";
import { renderMotionPursuitSolution } from "./solutionRenderer.js";
import { selectMotionPursuitViewModel } from "./teachingViewModel.js";
import type {
  MotionPursuitEvent,
  MotionPursuitParameterKey,
  MotionPursuitResult,
  MotionPursuitTeachingViewModel,
} from "./types.js";

function must<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`找不到元素 ${selector}`);
  return element;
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
  return quantity(id, symbol, value, readable, unitText, relation, unit);
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function eventText(event: MotionPursuitEvent): string {
  const boundary = event.boundary ? `，区间${event.boundary === "start" ? "起点" : "终点"}` : "";
  return `${EVENT_LABELS[event.type]}${boundary}：${sig(event.timeS)} s`;
}

function renderHud(vm: MotionPursuitTeachingViewModel): string {
  const state = vm.state;
  const events = vm.currentEvents.length
    ? vm.currentEvents.map((event) => EVENT_LABELS[event.type]).join("、")
    : "无离散事件";
  return `
    <div class="hud-corner hud-corner--tl">
      <span>${q("mp-hud-time", SYMBOLS.time, READABLE_SYMBOLS.time, state.timeS, UNITS.second, "s")}</span>
      <span>当前事件：${escapeHtml(events)}</span>
    </div>
    <div class="hud-corner hud-corner--tr">
      <span>${q("mp-hud-xa", SYMBOLS.positionA, READABLE_SYMBOLS.positionA, state.bodyA.positionM, UNITS.meter, "m")}</span>
      <span>${q("mp-hud-xb", SYMBOLS.positionB, READABLE_SYMBOLS.positionB, state.bodyB.positionM, UNITS.meter, "m")}</span>
    </div>
    <div class="hud-corner hud-corner--br">
      <span>${q("mp-hud-va", SYMBOLS.velocityA, READABLE_SYMBOLS.velocityA, state.bodyA.velocityMS, UNITS.meterPerSecond, "m/s")}</span>
      <span>${q("mp-hud-vb", SYMBOLS.velocityB, READABLE_SYMBOLS.velocityB, state.bodyB.velocityMS, UNITS.meterPerSecond, "m/s")}</span>
    </div>
    <div class="hud-corner hud-corner--bl">
      <span>${q("mp-hud-r", SYMBOLS.relativePosition, READABLE_SYMBOLS.relativePosition, state.relativePositionM, UNITS.meter, "m")}</span>
      <span>${q("mp-hud-vr", SYMBOLS.relativeVelocity, READABLE_SYMBOLS.relativeVelocity, state.relativeVelocityMS, UNITS.meterPerSecond, "m/s")}</span>
      <span>${q("mp-hud-d", SYMBOLS.distance, READABLE_SYMBOLS.distance, state.distanceM, UNITS.meter, "m")}</span>
    </div>`;
}

function renderEvents(vm: MotionPursuitTeachingViewModel): string {
  if (!vm.result.events.length && !vm.result.continuousStates.length) {
    return '<p class="empty-note">当前区间无离散事件。</p>';
  }
  const events = vm.result.events
    .map(
      (event) => `<li class="event-row ${vm.currentEvents.some((item) => item.id === event.id) ? "event-row--current" : ""}">
        <button type="button" class="event-jump" data-event-id="${event.id}">${escapeHtml(eventText(event))}</button>
        <span class="event-row__detail">r≈${sig(event.relativePositionM)} m，v_r≈${sig(event.relativeVelocityMS)} m/s，d≈${sig(event.distanceM)} m</span>
      </li>`,
    )
    .join("");
  const continuous = vm.result.continuousStates
    .map(
      (state) =>
        `<li class="event-row event-row--continuous">${CONTINUOUS_STATE_LABELS[state.type]}：${escapeHtml(state.summary)}</li>`,
    )
    .join("");
  return `<ul class="event-list">${events}${continuous}</ul>`;
}

function renderDerived(vm: MotionPursuitTeachingViewModel): string {
  const derived = vm.result.derived;
  return `<div class="derived-grid">
    <span>${q("mp-derived-r0", SYMBOLS.relativePosition, READABLE_SYMBOLS.relativePosition, derived.initialRelativePositionM, UNITS.meter, "m", "=")}</span>
    <span>${q("mp-derived-vr0", SYMBOLS.relativeVelocity, READABLE_SYMBOLS.relativeVelocity, derived.initialRelativeVelocityMS, UNITS.meterPerSecond, "m/s", "=")}</span>
    <span>${q("mp-derived-ar", SYMBOLS.relativeAcceleration, READABLE_SYMBOLS.relativeAcceleration, derived.relativeAccelerationMS2, UNITS.meterPerSecondSquared, "m/s²", "=")}</span>
    <span>${q("mp-derived-duration", "t_1-t_0", "t₁-t₀", derived.durationS, UNITS.second, "s", "=")}</span>
  </div>`;
}

function renderFeedback(vm: MotionPursuitTeachingViewModel): string {
  if (!vm.feedback) return '<p class="empty-note">修改参数后显示变化前后对照与因果说明。</p>';
  const timeList = (times: number[]) => (times.length ? times.map((time) => sig(time)).join("、") : "无");
  return `<div class="feedback-grid">
    <div><strong>变化前</strong><span>相遇：${timeList(vm.feedback.before.meetingTimesS)} s</span><span>最大距离：${sig(vm.feedback.before.maxDistanceM)} m</span></div>
    <div><strong>变化后</strong><span>相遇：${timeList(vm.feedback.after.meetingTimesS)} s</span><span>最大距离：${sig(vm.feedback.after.maxDistanceM)} m</span></div>
  </div><p class="feedback-text">${escapeHtml(vm.feedback.causalText)}</p>`;
}

export interface MotionPursuitPageHandle {
  getController(): MotionPursuitPlaybackController;
  getResult(): MotionPursuitResult;
  getEditorState(): MotionPursuitParameterEditorState;
  rebuild(v0: MotionPursuitParameterKey | null, raw: string): void;
}

export function mountMotionPursuitPage(root: ParentNode = document): MotionPursuitPageHandle {
  const canvas = must<HTMLCanvasElement>(root, "#motionScene");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法获取 2D 绘图上下文");

  const sceneHud = must<HTMLDivElement>(root, "#motionHud");
  const eventsHost = must<HTMLDivElement>(root, "#motionEvents");
  const derivedHost = must<HTMLDivElement>(root, "#motionDerived");
  const feedbackHost = must<HTMLDivElement>(root, "#motionFeedback");
  const parametersHost = must<HTMLDivElement>(root, "#motionParameterFields");
  const validationHost = must<HTMLParagraphElement>(root, "#motionValidationMessage");
  const clock = must<HTMLDivElement>(root, "#globalClock");
  const timeline = must<HTMLInputElement>(root, "#motionTimeline");
  const markers = must<HTMLDivElement>(root, "#motionMarkers");
  const toggle = must<HTMLButtonElement>(root, "#toggle");
  const reset = must<HTMLButtonElement>(root, "#reset");
  const stepBack = must<HTMLButtonElement>(root, "#stepBack");
  const stepForward = must<HTMLButtonElement>(root, "#stepForward");
  const seekMeeting = must<HTMLButtonElement>(root, "#seekMeeting");
  const speed = must<HTMLSelectElement>(root, "#speed");
  const chartDisclosure = must<HTMLDetailsElement>(root, "#motionChartDisclosure");
  const charts = must<HTMLDivElement>(root, "#motionCharts");
  const solutionHost = must<HTMLDivElement>(root, "#motionSolutionPanel");
  const exactMode = must<HTMLInputElement>(root, "#motionModeExact");
  const sliderMode = must<HTMLInputElement>(root, "#motionModeSlider");
  const previewLabel = must<HTMLSpanElement>(root, "#motionPreviewLabel");

  let editorState = createParameterEditorState(createMotionPursuitConfig());
  let result = recomputeFromEditorState(editorState);
  let controller = new MotionPursuitPlaybackController(result);
  let view = createMotionPursuitView(canvas, result);
  let feedback: ReturnType<typeof buildChangeFeedback> | null = null;
  previewLabel.textContent = MOTION_PURSUIT_PREVIEW_LABEL;

  function renderParameters(): void {
    exactMode.checked = editorState.mode === "exact";
    sliderMode.checked = editorState.mode === "slider";
    parametersHost.innerHTML = renderParameterControls(editorState);
    validationHost.textContent = editorState.lastError ?? "";
    validationHost.classList.toggle("parameter-error--visible", Boolean(editorState.lastError));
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
      marker.dataset.label = EVENT_LABELS[event.type];
      marker.title = eventText(event);
      marker.style.left = `${((event.timeS - result.config.initialTimeS) / result.derived.durationS) * 100}%`;
      marker.addEventListener("click", () => {
        controller.seekToEvent(event.id);
        renderDynamic();
      });
      markers.appendChild(marker);
    }
  }

  function renderDynamic(): void {
    const snapshot = controller.snapshot();
    const vm = selectMotionPursuitViewModel(result, snapshot, feedback);
    drawMotionPursuitScene(
      ctx!,
      canvas,
      view,
      vm.frame,
      vm.currentEvents.map((event) => event.type),
    );
    sceneHud.innerHTML = renderHud(vm);
    eventsHost.innerHTML = renderEvents(vm);
    derivedHost.innerHTML = renderDerived(vm);
    feedbackHost.innerHTML = renderFeedback(vm);
    clock.innerHTML = q(
      "mp-clock-time",
      SYMBOLS.time,
      READABLE_SYMBOLS.time,
      snapshot.timeS,
      UNITS.second,
      "s",
    );
    timeline.min = String(result.config.initialTimeS);
    timeline.max = String(result.config.finalTimeS);
    timeline.step = "any";
    timeline.value = String(snapshot.timeS);
    toggle.textContent = snapshot.playing ? "暂停" : "播放";
    seekMeeting.disabled = !result.events.some((event) => event.type === "MEETING");
    solutionHost.innerHTML = renderMotionPursuitSolution(vm);
    charts.innerHTML = chartDisclosure.open ? renderMotionPursuitCharts(result, vm) : "";
  }

  function rebuildFromEditor(
    key: MotionPursuitParameterKey | null,
    raw: string,
    skipParameterRender = false,
  ): void {
    const before = result.summary;
    let update;
    if (key) update = applyParameterUpdate(editorState, key, raw);
    else update = { state: editorState, changed: false, error: null };
    editorState = update.state;
    if (!update.changed) {
      if (!skipParameterRender || update.error) scheduleParameterRender();
      if (update.error) validationHost.textContent = update.error;
      return;
    }
    result = recomputeFromEditorState(editorState);
    feedback = buildChangeFeedback(before, result.summary, key);
    controller = new MotionPursuitPlaybackController(result);
    view = createMotionPursuitView(canvas, result);
    if (!skipParameterRender) scheduleParameterRender();
    else validationHost.textContent = "";
    renderMarkers();
    renderDynamic();
  }

  exactMode.addEventListener("change", () => {
    editorState = setEditorMode(editorState, "exact");
    renderParameters();
  });
  sliderMode.addEventListener("change", () => {
    editorState = setEditorMode(editorState, "slider");
    renderParameters();
  });
  parametersHost.addEventListener("input", (event) => {
    const target = event.target as HTMLInputElement;
    if (!target.matches("input[data-param]") || editorState.mode !== "slider") return;
    const key = target.dataset.param as MotionPursuitParameterKey;
    const output = parametersHost.querySelector<HTMLOutputElement>(`[data-output="${key}"]`);
    if (output) output.textContent = target.value;
    rebuildFromEditor(key, target.value, true);
  });
  parametersHost.addEventListener("change", (event) => {
    const target = event.target as HTMLInputElement;
    if (!target.matches("input[data-param]") || editorState.mode !== "exact") return;
    const key = target.dataset.param as MotionPursuitParameterKey;
    rebuildFromEditor(key, target.value);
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
  seekMeeting.addEventListener("click", () => {
    controller.seekToFirstMeeting();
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
  eventsHost.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>("[data-event-id]");
    if (!button?.dataset.eventId) return;
    controller.seekToEvent(button.dataset.eventId);
    renderDynamic();
  });
  chartDisclosure.addEventListener("toggle", renderDynamic);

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
    getEditorState: () => editorState,
    rebuild: rebuildFromEditor,
  };
}
