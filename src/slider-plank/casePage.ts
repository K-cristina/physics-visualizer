import { renderSliderPlankCharts } from "./chartRenderer.js";
import { createSliderPlankConfig, validateSliderPlankConfig } from "./config.js";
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

function n(value: number, digits = 6): string {
  return Number(value.toFixed(digits)).toString();
}

export interface SliderPlankPageHandle {
  getController(): SliderPlankPlaybackController;
  getConfig(): SliderPlankConfig;
  getResult(): SliderPlankResult;
  rebuild(v0: number): void;
}

function readoutHtml(vm: SliderPlankTeachingViewModel): string {
  const s = vm.state;
  const d = vm.derived;
  const stage = vm.isInitialCommon
    ? "初始已共速"
    : vm.isAtFirstCommon
      ? "首次共速（仿真终止）"
      : "相对滑动";
  const eventText = vm.event
    ? `tc=${n(vm.event.timeS)} s · vc=${n(vm.event.velocityMS)} m/s · s_rel=${n(vm.event.relativeDisplacementM)} m`
    : "v0=0：初始已共速 · tc=0 · vc=0 · s_rel=0";
  return `
    <div class="hud-corner hud-corner--tl readout__primary">
      <span>时间：<b>${n(vm.timeS)} s</b></span>
      <span class="${vm.isAtFirstCommon || vm.isInitialCommon ? "stage-common" : "stage-sliding"}">阶段：<b>${stage}</b></span>
    </div>
    <div class="hud-corner hud-corner--tr readout__motion">
      <span>滑块 v <b>${n(s.blockVelocityMS)}</b> m/s</span>
      <span>木板 v <b>${n(s.plankVelocityMS)}</b> m/s</span>
      <span>a块 <b>${n(s.blockAccelerationMS2)}</b> · a板 <b>${n(s.plankAccelerationMS2)}</b> m/s²</span>
    </div>
    <div class="hud-corner hud-corner--br readout__secondary">
      <span>fk <b>${n(s.frictionMagnitudeN)}</b> N</span>
      <span>滑块对地位移 <b>${n(s.blockPositionM)}</b> m</span>
      <span>木板对地位移 <b>${n(s.plankPositionM)}</b> m</span>
      <span><b>滑块相对木板位移</b> <b>${n(s.relativePositionM)}</b> m</span>
    </div>
    <div class="hud-corner hud-corner--bl readout__boundary">
      <span>${eventText}</span>
      ${vm.isAtFirstCommon ? '<span class="readout__event">FIRST_COMMON_VELOCITY</span>' : ""}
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
  let view = createSliderPlankView(canvas, config, result.derived);

  timeline.step = "any";
  velocityInput.min = "0";
  velocityInput.max = "10";
  velocityInput.step = "0.1";

  function applyConfig(): void {
    timeline.min = "0";
    timeline.max = n(result.derived.durationS);
    timeline.value = "0";
    velocityValue.value = n(config.initialBlockVelocityMS, 1);
    paramsSummary.textContent = `固定：m=1 kg，M=2 kg，μk=0.3，g=9.8 m/s²；v0=${n(config.initialBlockVelocityMS, 1)} m/s；仿真窗口 0–${n(result.derived.durationS)} s。`;
    eventSummary.textContent = result.events.length
      ? `首次共速 tc≈${n(result.derived.commonTimeS)} s，vc≈${n(result.derived.commonVelocityMS)} m/s，滑块相对木板位移≈${n(result.derived.relativeDisplacementM)} m。`
      : "v0=0：初始已共速，tc=0、vc=0、滑块相对木板位移=0；不生成虚假滑动事件。";

    markers.replaceChildren();
    for (const event of result.events) {
      const marker = document.createElement("div");
      marker.className = "marker";
      marker.style.left = `${(event.timeS / Math.max(result.derived.durationS, 1e-9)) * 100}%`;
      marker.dataset.label = "共速";
      marker.title = `FIRST_COMMON_VELOCITY @ ${n(event.timeS)} s`;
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
    globalClock.innerHTML = `t = <b>${n(vm.timeS)}</b> s`;
    timeline.value = n(vm.timeS);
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
    view = createSliderPlankView(canvas, config, result.derived);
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
