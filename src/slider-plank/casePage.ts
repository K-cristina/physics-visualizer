import { renderSliderPlankCharts } from "./chartRenderer.js";
import { createSliderPlankConfig, validateSliderPlankConfig } from "./config.js";
import {
  EVENT_LABEL_FIRST_COMMON,
  math,
  mathHtml,
  quantity,
  READABLE_SYMBOLS,
  sig,
  SYMBOLS,
  UNITS,
} from "./notation.js";
import { generateSliderPlankResult } from "./frames.js";
import { SliderPlankPlaybackController } from "./playback.js";
import { createSliderPlankView, drawSliderPlankScene } from "./renderer.js";
import { renderSliderPlankSolution } from "./solutionRenderer.js";
import { selectSliderPlankViewModel } from "./teachingViewModel.js";
import type {
  SliderPlankConfig,
  SliderPlankResult,
  SliderPlankTeachingViewModel,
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

export interface SliderPlankPageHandle {
  getController(): SliderPlankPlaybackController;
  getConfig(): SliderPlankConfig;
  getResult(): SliderPlankResult;
  rebuild(v0: number): void;
}

function readoutHtml(vm: SliderPlankTeachingViewModel): string {
  const s = vm.state;
  const stage = vm.isInitialCommon
    ? "初始已共速"
    : vm.isAtFirstCommon
      ? "首次共速（仿真终止）"
      : "相对滑动";
  const eventText = vm.event
    ? `${q("sp-hud-tc", SYMBOLS.commonTime, READABLE_SYMBOLS.commonTime, vm.event.timeS, UNITS.second, "s")} · ${q("sp-hud-vc", SYMBOLS.commonVelocity, READABLE_SYMBOLS.commonVelocity, vm.event.velocityMS, UNITS.meterPerSecond, "m/s")} · ${q("sp-hud-srel", SYMBOLS.relativePosition, READABLE_SYMBOLS.relativePosition, vm.event.relativeDisplacementM, UNITS.meter, "m")}`
    : mathHtml(
        math(
          "sp-hud-initial-common",
          `v_0 = 0,\\ t_c = 0,\\ v_c = 0,\\ s_{\\mathrm{rel}} = 0`,
          "v₀=0，初始已共速，tc=0，vc=0，s_rel=0",
        ),
      );
  return `
    <div class="hud-corner hud-corner--tl readout__primary">
      <span>时间 ${q("sp-hud-time", SYMBOLS.time, READABLE_SYMBOLS.time, vm.timeS, UNITS.second, "s")}</span>
      <span class="${vm.isAtFirstCommon || vm.isInitialCommon ? "stage-common" : "stage-sliding"}">阶段：<b>${stage}</b></span>
    </div>
    <div class="hud-corner hud-corner--tr readout__motion">
      <span>${q("sp-hud-vm", SYMBOLS.blockVelocity, READABLE_SYMBOLS.blockVelocity, s.blockVelocityMS, UNITS.meterPerSecond, "m/s")}</span>
      <span>${q("sp-hud-vM", SYMBOLS.plankVelocity, READABLE_SYMBOLS.plankVelocity, s.plankVelocityMS, UNITS.meterPerSecond, "m/s")}</span>
      <span>${q("sp-hud-am", SYMBOLS.blockAcceleration, READABLE_SYMBOLS.blockAcceleration, s.blockAccelerationMS2, UNITS.meterPerSecondSquared, "m/s²")} · ${q("sp-hud-aM", SYMBOLS.plankAcceleration, READABLE_SYMBOLS.plankAcceleration, s.plankAccelerationMS2, UNITS.meterPerSecondSquared, "m/s²")}</span>
    </div>
    <div class="hud-corner hud-corner--br readout__secondary">
      <span>${q("sp-hud-fk", SYMBOLS.friction, READABLE_SYMBOLS.friction, s.frictionMagnitudeN, UNITS.newton, "N")}</span>
      <span>${q("sp-hud-xm", SYMBOLS.blockPosition, READABLE_SYMBOLS.blockPosition, s.blockPositionM, UNITS.meter, "m")}（滑块对地）</span>
      <span>${q("sp-hud-xM", SYMBOLS.plankPosition, READABLE_SYMBOLS.plankPosition, s.plankPositionM, UNITS.meter, "m")}（木板对地）</span>
      <span>${q("sp-hud-srel", SYMBOLS.relativePosition, READABLE_SYMBOLS.relativePosition, s.relativePositionM, UNITS.meter, "m")}（滑块相对木板）</span>
    </div>
    <div class="hud-corner hud-corner--bl readout__boundary">
      <span>${eventText}</span>
      ${vm.isAtFirstCommon ? `<span class="readout__event">${EVENT_LABEL_FIRST_COMMON}事件</span>` : ""}
    </div>
  `;
}

export function mountSliderPlankPage(root: ParentNode = document): SliderPlankPageHandle {
  const canvas = must<HTMLCanvasElement>(root, "#sliderPlankScene");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法获取 2D 绘图上下文");

  const velocityInput = must<HTMLInputElement>(root, "#initialVelocitySlider");
  const velocityValue = must<HTMLOutputElement>(root, "#initialVelocityValue");
  const paramsSummary = must<HTMLDivElement>(root, "#paramsSummary");
  const eventSummary = must<HTMLDivElement>(root, "#eventSummary");
  const timeline = must<HTMLInputElement>(root, "#sliderPlankTimeline");
  const markers = must<HTMLDivElement>(root, "#sliderPlankMarkers");
  const readout = must<HTMLDivElement>(root, "#sliderPlankReadout");
  const globalClock = must<HTMLDivElement>(root, "#globalClock");
  const toggleButton = must<HTMLButtonElement>(root, "#toggle");
  const resetButton = must<HTMLButtonElement>(root, "#reset");
  const stepBack = must<HTMLButtonElement>(root, "#stepBack");
  const stepForward = must<HTMLButtonElement>(root, "#stepForward");
  const seekCommon = must<HTMLButtonElement>(root, "#seekCommon");
  const speedSelect = must<HTMLSelectElement>(root, "#speed");
  const chartDisclosure = must<HTMLDetailsElement>(root, "#chartDisclosure");
  const charts = must<HTMLDivElement>(root, "#sliderPlankCharts");
  const solutionPanel = must<HTMLDivElement>(root, "#sliderPlankSolutionPanelHost");

  let config = createSliderPlankConfig(Number(velocityInput.value));
  validateSliderPlankConfig(config);
  let result = generateSliderPlankResult(config);
  let controller = new SliderPlankPlaybackController(result);
  let view = createSliderPlankView(canvas);

  timeline.step = "any";
  velocityInput.min = "0";
  velocityInput.max = "10";
  velocityInput.step = "0.1";

  function applyConfig(): void {
    timeline.min = "0";
    timeline.max = sig(result.derived.durationS);
    timeline.value = "0";
    velocityValue.value = sig(config.initialBlockVelocityMS);
    paramsSummary.innerHTML = [
      q("sp-params-m", SYMBOLS.blockMass, READABLE_SYMBOLS.blockMass, config.blockMassKg, UNITS.kilogram, "kg", "="),
      q("sp-params-M", SYMBOLS.plankMass, READABLE_SYMBOLS.plankMass, config.plankMassKg, UNITS.kilogram, "kg", "="),
      q("sp-params-mu", SYMBOLS.mu, READABLE_SYMBOLS.mu, config.kineticFrictionCoefficient, "", "", "="),
      q("sp-params-g", SYMBOLS.gravity, READABLE_SYMBOLS.gravity, config.gravityMS2, UNITS.meterPerSecondSquared, "m/s²", "="),
      mathHtml(
        math(
          "sp-params-v0",
          `v_0 = ${sig(config.initialBlockVelocityMS)}\\,${UNITS.meterPerSecond}`,
          `v₀=${sig(config.initialBlockVelocityMS)} m/s`,
        ),
      ),
      mathHtml(
        math(
          "sp-params-window",
          `0 \\le t \\le ${sig(result.derived.durationS)}\\,${UNITS.second}`,
          `0≤t≤${sig(result.derived.durationS)} s`,
        ),
      ),
    ].join(" · ");
    eventSummary.innerHTML = result.events.length
      ? `首次共速：${q("sp-event-tc", SYMBOLS.commonTime, READABLE_SYMBOLS.commonTime, result.derived.commonTimeS, UNITS.second, "s")}，${q("sp-event-vc", SYMBOLS.commonVelocity, READABLE_SYMBOLS.commonVelocity, result.derived.commonVelocityMS, UNITS.meterPerSecond, "m/s")}，${q("sp-event-srel", SYMBOLS.relativePosition, READABLE_SYMBOLS.relativePosition, result.derived.relativeDisplacementM, UNITS.meter, "m")}。`
      : mathHtml(
          math(
            "sp-event-initial",
            `v_0 = 0,\\ t_c = 0,\\ v_c = 0,\\ s_{\\mathrm{rel}} = 0`,
            "初始已共速：v₀=0，tc=0，vc=0，s_rel=0",
          ),
        );

    markers.replaceChildren();
    for (const event of result.events) {
      const marker = document.createElement("div");
      marker.className = "marker";
      marker.style.left = `${(event.timeS / Math.max(result.derived.durationS, 1e-9)) * 100}%`;
      marker.dataset.label = "共速";
      marker.title = `${EVENT_LABEL_FIRST_COMMON}：t_c≈${sig(event.timeS)} s`;
      marker.addEventListener("click", () => {
        controller.seekToEvent("FIRST_COMMON_VELOCITY");
        render();
      });
      markers.appendChild(marker);
    }
    seekCommon.disabled = result.events.length === 0;
    toggleButton.disabled = result.derived.durationS <= 1e-9;
  }

  function render(): void {
    const snapshot = controller.snapshot();
    const vm = selectSliderPlankViewModel(result, snapshot);

    drawSliderPlankScene(
      ctx!,
      canvas,
      view,
      vm.frame,
      { showFriction: vm.frame.frictionMagnitudeN > 1e-9, showEventMarker: true },
    );
    readout.innerHTML = readoutHtml(vm);
    globalClock.innerHTML = q("sp-clock-time", SYMBOLS.time, READABLE_SYMBOLS.time, vm.timeS, UNITS.second, "s");
    timeline.value = sig(vm.timeS);
    timeline.disabled = vm.durationS <= 1e-9;
    toggleButton.textContent = vm.playing ? "暂停" : "播放";
    solutionPanel.innerHTML = renderSliderPlankSolution(vm);

    if (chartDisclosure.open) charts.innerHTML = renderSliderPlankCharts(result, vm);
    else if (charts.childElementCount > 0) charts.replaceChildren();
  }

  function rebuild(v0: number): void {
    const next = createSliderPlankConfig(v0);
    validateSliderPlankConfig(next);
    config = next;
    result = generateSliderPlankResult(config);
    controller = new SliderPlankPlaybackController(result);
    view = createSliderPlankView(canvas);
    speedSelect.value = "1";
    applyConfig();
    render();
  }

  toggleButton.addEventListener("click", () => {
    controller.toggle();
    render();
  });
  resetButton.addEventListener("click", () => {
    controller.reset();
    render();
  });
  stepBack.addEventListener("click", () => {
    controller.step(-1);
    render();
  });
  stepForward.addEventListener("click", () => {
    controller.step(1);
    render();
  });
  seekCommon.addEventListener("click", () => {
    controller.seekToEvent("FIRST_COMMON_VELOCITY");
    render();
  });
  speedSelect.addEventListener("change", () => {
    controller.setSpeed(Number(speedSelect.value));
    render();
  });
  timeline.addEventListener("input", () => {
    controller.pause();
    controller.seek(Number(timeline.value));
    render();
  });
  velocityInput.addEventListener("input", () => {
    const v0 = Number(velocityInput.value);
    if (Number.isFinite(v0)) rebuild(v0);
  });
  chartDisclosure.addEventListener("toggle", render);

  applyConfig();
  render();

  let lastFrameTime = performance.now();
  function loop(now: number): void {
    const delta = Math.min(0.1, (now - lastFrameTime) / 1000);
    lastFrameTime = now;
    controller.tick(delta);
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  return {
    getController: () => controller,
    getConfig: () => config,
    getResult: () => result,
    rebuild,
  };
}
