import { renderMotionVerticalCharts } from "./chartRenderer.js";
import {
  createMotionVerticalConfig,
  MOTION_VERTICAL_PREVIEW_LABEL,
} from "./config.js";
import { generateMotionVerticalResult } from "./frames.js";
import {
  eventSummaryText,
  math,
  mathHtml,
  PHASE_LABELS,
  quantity,
  READABLE_SYMBOLS,
  SCENE_LABELS,
  sig,
  SYMBOLS,
  UNITS,
} from "./notation.js";
import {
  applyMotionVerticalParameterUpdate,
} from "./parameterEditor.js";
import {
  renderMotionVerticalParameterControls,
  renderMotionVerticalSceneControl,
} from "./parameterControls.js";
import { MotionVerticalPlaybackController } from "./playback.js";
import { createMotionVerticalView, drawMotionVerticalScene } from "./renderer.js";
import { renderMotionVerticalSolution } from "./solutionRenderer.js";
import { selectMotionVerticalViewModel } from "./teachingViewModel.js";
import type {
  MotionVerticalConfig,
  MotionVerticalEvent,
  MotionVerticalParameterKey,
  MotionVerticalResult,
} from "./types.js";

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

function renderProblemStatement(config: MotionVerticalConfig): string {
  const height = mathHtml(
    math(
      "vertical-problem-height",
      config.scene === "FREE_FALL"
        ? `y(t)=y_0-\\frac{1}{2}g t^2`
        : `y(t)=y_0+v_0 t-\\frac{1}{2}g t^2`,
      "高度随时间为二次函数",
    ),
  );
  const velocity = mathHtml(
    math(
      "vertical-problem-velocity",
      config.scene === "FREE_FALL" ? `v(t)=-g t` : `v(t)=v_0-g t`,
      "速度随时间为线性函数",
    ),
  );
  const acceleration = mathHtml(
    math("vertical-problem-acceleration", `a(t)=-g`, "加速度恒为负的重力加速度"),
  );
  return `${SCENE_LABELS[config.scene]}：取竖直向上为正方向。解析规律：${height}，${velocity}，${acceleration}。观察速度方向、最高点、返回初始高度和地面终止，并注意最高点速度为零而加速度仍向下。`;
}

function renderHud(vm: ReturnType<typeof selectMotionVerticalViewModel>): string {
  const { state, result, config } = vm;
  const topText =
    result.derived.topTimeS !== null && result.derived.topHeightM !== null
      ? `<span>${q("vertical-hud-top-time", SYMBOLS.topTime, READABLE_SYMBOLS.topTime, result.derived.topTimeS, UNITS.second, "s")}</span>
         <span>${q("vertical-hud-top-height", SYMBOLS.topHeight, READABLE_SYMBOLS.topHeight, result.derived.topHeightM, UNITS.meter, "m")}</span>`
      : `<span>${q("vertical-hud-duration", SYMBOLS.duration, READABLE_SYMBOLS.duration, result.derived.durationS, UNITS.second, "s", "=")}</span>
         <span>${q("vertical-hud-ground", SYMBOLS.groundHeight, READABLE_SYMBOLS.groundHeight, config.groundHeightM, UNITS.meter, "m", "=")}</span>`;
  return `
    <div class="hud-corner hud-corner--tl">
      <span>${q("vertical-hud-time", SYMBOLS.time, READABLE_SYMBOLS.time, state.timeS, UNITS.second, "s")}</span>
    </div>
    <div class="hud-corner hud-corner--tr">
      <span>${q("vertical-hud-y", SYMBOLS.height, READABLE_SYMBOLS.height, state.heightM, UNITS.meter, "m")}</span>
      <span>${q("vertical-hud-v", SYMBOLS.velocity, READABLE_SYMBOLS.velocity, state.velocityMS, UNITS.meterPerSecond, "m/s")}</span>
    </div>
    <div class="hud-corner hud-corner--br">
      <span>${q("vertical-hud-a", SYMBOLS.acceleration, READABLE_SYMBOLS.acceleration, state.accelerationMS2, UNITS.meterPerSecondSquared, "m/s²", "=")}</span>
      <span class="hud-text">${PHASE_LABELS[state.phase]}</span>
    </div>
    <div class="hud-corner hud-corner--bl">
      ${topText}
    </div>`;
}

function renderDerived(vm: ReturnType<typeof selectMotionVerticalViewModel>): string {
  const derived = vm.result.derived;
  const topContent =
    derived.topTimeS === null || derived.topHeightM === null
      ? '<span class="derived-text">无最高点事件（自由落体）</span>'
      : `<span>${q("vertical-derived-top-time", SYMBOLS.topTime, READABLE_SYMBOLS.topTime, derived.topTimeS, UNITS.second, "s")}，${q("vertical-derived-top-height", SYMBOLS.topHeight, READABLE_SYMBOLS.topHeight, derived.topHeightM, UNITS.meter, "m")}</span>`;
  const returnContent =
    derived.returnTimeS === null
      ? '<span class="derived-text">无返回事件</span>'
      : `<span>${q("vertical-derived-return", SYMBOLS.returnTime, READABLE_SYMBOLS.returnTime, derived.returnTimeS, UNITS.second, "s")}</span>`;
  return `<div class="derived-grid">
    <span>${q("vertical-derived-duration", SYMBOLS.duration, READABLE_SYMBOLS.duration, derived.durationS, UNITS.second, "s", "=")}</span>
    <span>${q("vertical-derived-impact", SYMBOLS.velocity, "到达地面速度", derived.impactVelocityMS, UNITS.meterPerSecond, "m/s", "=")}</span>
    ${topContent}
    ${returnContent}
  </div>`;
}

function renderFeedback(
  before: MotionVerticalResult | null,
  after: MotionVerticalResult,
  key: MotionVerticalParameterKey | null,
  note: string,
): string {
  if (!before || !key) {
    return '<p class="empty-note">修改初始高度、地面高度、重力加速度或初速度，或切换场景后显示变化前后对照。</p>';
  }
  const labels: Record<MotionVerticalParameterKey, string> = {
    scene: "场景",
    initialHeightM: "初始高度",
    groundHeightM: "地面高度",
    gravityMS2: "重力加速度",
    initialVelocityMS: "初速度",
  };
  const eventText = (result: MotionVerticalResult) =>
    result.events.length ? eventSummaryText(result.events) : "无事件";
  return `<div class="feedback-grid">
    <div><strong>变化前</strong><span>${escapeHtml(SCENE_LABELS[before.config.scene])}</span><span>T≈${sig(before.derived.durationS)} s</span><span>${escapeHtml(eventText(before))}</span></div>
    <div><strong>变化后</strong><span>${escapeHtml(SCENE_LABELS[after.config.scene])}</span><span>T≈${sig(after.derived.durationS)} s</span><span>${escapeHtml(eventText(after))}</span></div>
  </div><p class="feedback-text">${escapeHtml(labels[key])} 改变后，解析结果、事件、三张图像、场景与说明已同步重算，播放游标归零并暂停。</p>${note ? `<p class="feedback-note">${escapeHtml(note)}</p>` : ""}`;
}

function eventGroups(
  events: readonly MotionVerticalEvent[],
  durationS: number,
): MotionVerticalEvent[][] {
  const groups: MotionVerticalEvent[][] = [];
  for (const event of events) {
    const group = groups.find((items) =>
      items.some((item) => Math.abs(item.timeS - event.timeS) <= 1e-10 * Math.max(1e-6, durationS)),
    );
    if (group) group.push(event);
    else groups.push([event]);
  }
  return groups;
}

export interface MotionVerticalPageHandle {
  getController(): MotionVerticalPlaybackController;
  getResult(): MotionVerticalResult;
  rebuild(key: MotionVerticalParameterKey | null, raw: string): void;
  setScene(scene: string): void;
}

export function mountMotionVerticalPage(root: ParentNode = document): MotionVerticalPageHandle {
  const canvas = must<HTMLCanvasElement>(root, "#verticalSceneCanvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法获取 2D 绘图上下文");

  const problemHost = must<HTMLParagraphElement>(root, "#verticalProblem");
  const sceneControlHost = must<HTMLDivElement>(root, "#verticalSceneControl");
  const sceneHud = must<HTMLDivElement>(root, "#verticalHud");
  const parameterHost = must<HTMLDivElement>(root, "#verticalParameterFields");
  const validationHost = must<HTMLParagraphElement>(root, "#verticalValidationMessage");
  const derivedHost = must<HTMLDivElement>(root, "#verticalDerived");
  const feedbackHost = must<HTMLDivElement>(root, "#verticalFeedback");
  const solutionHost = must<HTMLDivElement>(root, "#verticalSolutionPanel");
  const chartsHost = must<HTMLDivElement>(root, "#verticalCharts");
  const chartDisclosure = must<HTMLDetailsElement>(root, "#verticalChartDisclosure");
  const clock = must<HTMLDivElement>(root, "#verticalClock");
  const timeline = must<HTMLInputElement>(root, "#verticalTimeline");
  const markers = must<HTMLDivElement>(root, "#verticalMarkers");
  const toggle = must<HTMLButtonElement>(root, "#verticalToggle");
  const reset = must<HTMLButtonElement>(root, "#verticalReset");
  const stepBack = must<HTMLButtonElement>(root, "#verticalStepBack");
  const stepForward = must<HTMLButtonElement>(root, "#verticalStepForward");
  const seekTop = must<HTMLButtonElement>(root, "#verticalSeekTop");
  const seekReturn = must<HTMLButtonElement>(root, "#verticalSeekReturn");
  const seekGround = must<HTMLButtonElement>(root, "#verticalSeekGround");
  const speed = must<HTMLSelectElement>(root, "#verticalSpeed");
  const previewLabel = must<HTMLSpanElement>(root, "#verticalPreviewLabel");

  let config = createMotionVerticalConfig();
  let result = generateMotionVerticalResult(config);
  let controller = new MotionVerticalPlaybackController(result);
  let view = createMotionVerticalView(canvas, result);
  let previousResult: MotionVerticalResult | null = null;
  let lastChangedKey: MotionVerticalParameterKey | null = null;
  let lastNote = "";
  previewLabel.textContent = MOTION_VERTICAL_PREVIEW_LABEL;

  function renderParameters(): void {
    problemHost.innerHTML = renderProblemStatement(config);
    sceneControlHost.innerHTML = renderMotionVerticalSceneControl(config);
    parameterHost.innerHTML = renderMotionVerticalParameterControls(config);
  }

  function scheduleParameterRender(): void {
    setTimeout(renderParameters, 0);
  }

  function renderMarkers(): void {
    markers.replaceChildren();
    for (const group of eventGroups(result.events, result.derived.durationS)) {
      const event = group[0];
      const marker = document.createElement("button");
      marker.type = "button";
      marker.className = "marker";
      marker.dataset.eventId = event.id;
      marker.title = eventSummaryText(group);
      marker.style.left = `${result.derived.durationS ? (event.timeS / result.derived.durationS) * 100 : 0}%`;
      marker.addEventListener("click", () => {
        controller.seekToEvent(event.id);
        renderDynamic();
      });
      markers.appendChild(marker);
    }
  }

  function renderDynamic(): void {
    const snapshot = controller.snapshot();
    const vm = selectMotionVerticalViewModel(result, snapshot);
    drawMotionVerticalScene(ctx!, canvas, view, result, vm.state, vm.currentEvents);
    sceneHud.innerHTML = renderHud(vm);
    derivedHost.innerHTML = renderDerived(vm);
    feedbackHost.innerHTML = renderFeedback(previousResult, result, lastChangedKey, lastNote);
    solutionHost.innerHTML = renderMotionVerticalSolution(vm);
    clock.innerHTML = q(
      "vertical-clock-time",
      SYMBOLS.time,
      READABLE_SYMBOLS.time,
      snapshot.timeS,
      UNITS.second,
      "s",
    );
    timeline.min = "0";
    timeline.max = String(result.derived.durationS);
    timeline.step = "any";
    timeline.value = String(snapshot.timeS);
    timeline.disabled = result.derived.durationS <= 0;
    toggle.disabled = result.derived.durationS <= 0;
    toggle.textContent = snapshot.playing ? "暂停" : "播放";
    seekTop.disabled = !result.events.some((event) => event.type === "MAX_HEIGHT");
    seekReturn.disabled = !result.events.some((event) => event.type === "RETURN_TO_INITIAL_HEIGHT");
    seekGround.disabled = !result.events.some((event) => event.type === "GROUND_IMPACT");
    chartsHost.innerHTML = chartDisclosure.open ? renderMotionVerticalCharts(result, vm) : "";
  }

  function rebuildFromEditor(key: MotionVerticalParameterKey | null, raw: string): void {
    if (!key) return;
    const update = applyMotionVerticalParameterUpdate(config, key, raw);
    if (!update.changed) {
      validationHost.textContent = update.error ?? "";
      validationHost.classList.toggle("parameter-error--visible", Boolean(update.error));
      scheduleParameterRender();
      return;
    }

    let nextResult: MotionVerticalResult;
    try {
      nextResult = generateMotionVerticalResult(update.config);
    } catch (error) {
      validationHost.textContent =
        error instanceof Error ? error.message : "参数计算失败";
      validationHost.classList.add("parameter-error--visible");
      scheduleParameterRender();
      return;
    }

    previousResult = result;
    lastChangedKey = key;
    lastNote = update.note ?? "";
    const previousSpeed = controller.snapshot().speed;
    config = update.config;
    result = nextResult;
    controller = new MotionVerticalPlaybackController(result);
    controller.setSpeed(previousSpeed);
    view = createMotionVerticalView(canvas, result);
    validationHost.textContent = "";
    validationHost.classList.remove("parameter-error--visible");
    renderMarkers();
    renderDynamic();
    scheduleParameterRender();
  }

  sceneControlHost.addEventListener("change", (event) => {
    const target = event.target as HTMLSelectElement;
    if (!target.matches("[data-scene-selector]")) return;
    rebuildFromEditor("scene", target.value);
  });
  parameterHost.addEventListener("change", (event) => {
    const target = event.target as HTMLInputElement;
    if (!target.matches("input[data-param]")) return;
    rebuildFromEditor(target.dataset.param as MotionVerticalParameterKey, target.value);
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
  seekTop.addEventListener("click", () => {
    const event = result.events.find((item) => item.type === "MAX_HEIGHT");
    if (event) controller.seekToEvent(event.id);
    renderDynamic();
  });
  seekReturn.addEventListener("click", () => {
    const event = result.events.find((item) => item.type === "RETURN_TO_INITIAL_HEIGHT");
    if (event) controller.seekToEvent(event.id);
    renderDynamic();
  });
  seekGround.addEventListener("click", () => {
    const event = result.events.find((item) => item.type === "GROUND_IMPACT");
    if (event) controller.seekToEvent(event.id);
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
    setScene: (scene: string) => rebuildFromEditor("scene", scene),
  };
}
