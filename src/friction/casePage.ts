import { renderFrictionChartFromViewModel } from "./chartRenderer.js";
import { DEFAULT_FRICTION_CONFIG, validateFrictionConfig } from "./config.js";
import { buildExactFrictionCase, caseDisplayValues } from "./exactFrictionCase.js";
import { exactDecimal } from "./exactValue.js";
import { generateResult } from "./frames.js";
import { formatExactText } from "./numericFormatter.js";
import { FrictionPlaybackController } from "./playback.js";
import { createFrictionView, drawFrictionScene } from "./renderer.js";
import { renderSolutionHtmlFromModel } from "./solutionRenderer.js";
import { buildSolutionSteps } from "./solutionSteps.js";
import { selectTeachingViewModel } from "./teachingViewModel.js";
import type { FrictionTeachingViewModel } from "./types.js";

function must<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`找不到元素 ${selector}`);
  return element;
}

export interface FrictionPageHandle {
  controller: FrictionPlaybackController;
}

/**
 * P1-04 教学工作台装配。
 *
 * 单一 render/update 管线：每次界面更新只取一次 controller.snapshot()，
 * 从该 snapshot 派生唯一 ViewModel，再把同一个 ViewModel 传给 A/B/C/D/E。
 * 任何通道都不得自行 seek/tick 或读取第二个时间源。
 */
export function mountFrictionPage(): FrictionPageHandle {
  validateFrictionConfig(DEFAULT_FRICTION_CONFIG);
  const config = DEFAULT_FRICTION_CONFIG;
  const result = generateResult(config);
  const controller = new FrictionPlaybackController(result);

  const canvas = must<HTMLCanvasElement>("#frictionScene");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法获取 2D 绘图上下文");
  const view = createFrictionView(canvas, config);

  const timeline = must<HTMLInputElement>("#frictionTimeline");
  const toggleButton = must<HTMLButtonElement>("#toggle");
  const markers = must<HTMLDivElement>("#frictionMarkers");
  const readout = must<HTMLDivElement>("#frictionReadout");
  const globalClock = must<HTMLDivElement>("#globalClock");
  const speedSelect = must<HTMLSelectElement>("#speed");
  const forcesCheck = must<HTMLInputElement>("#frictionForces");
  const eventCheck = must<HTMLInputElement>("#frictionEvent");
  const charts = must<HTMLDivElement>("#frictionCharts");
  const solutionPanel = must<HTMLDivElement>("#solutionPanel");
  const chartDisclosure = must<HTMLDetailsElement>("#chartDisclosure");

  // 时间轴严格覆盖标准窗口 0–4 s；step=any 避免把 1.96 s 事件时间量化到 1/60 网格。
  timeline.min = config.startTime.toString();
  timeline.max = config.endTime.toString();
  timeline.step = "any";
  speedSelect.value = "1";

  function renderReadout(vm: FrictionTeachingViewModel): void {
    const frame = vm.frame;
    const stageClass = vm.readings.stage === "static" ? "stage-static" : "stage-sliding";
    const stageText = vm.readings.stage === "static" ? "static（静止）" : "sliding（滑动）";
    const r = vm.readings;
    const exactCase = buildExactFrictionCase(vm);
    const display = caseDisplayValues(vm, exactCase);
    const num = (value: Parameters<typeof formatExactText>[0]) => formatExactText(value);
    const showBoundary = vm.boundary.isCriticalBoundary || vm.boundary.side === "after";
    const boundaryLine = showBoundary
      ? `<span>临界边界（static 侧）：f=${num(display.staticFriction)} N，a=${num(display.staticAcceleration)} m/s²；滑动侧右极限 f=${num(display.slidingFriction)} N，a=${num(display.slidingAcceleration)} m/s²</span>`
      : "";
    // P2-004-003：B/C 全部数值经统一 ExactValue formatter；近似读数带 ≈ 标记，不再固定补六位小数。
    readout.innerHTML = `
      <div class="hud-corner hud-corner--tl readout__primary">
        <span>时间：<b>${num(display.time)} s</b></span>
        <span class="${stageClass}">阶段：<b>${stageText}</b></span>
      </div>
      <div class="hud-corner hud-corner--tr readout__motion">
        <span>x <b>${num(display.position)}</b> m</span>
        <span>v <b>${num(display.velocity)}</b> m/s</span>
        <span>a <b>${num(display.acceleration)}</b> m/s²</span>
      </div>
      <div class="hud-corner hud-corner--br readout__secondary">
        <span>拉力 F <b>${num(display.appliedForce)}</b> N</span>
        <span>摩擦力 f <b>${num(display.friction)}</b> N（${r.frictionType}）</span>
        <span>支持力 N <b>${num(display.normalForce)}</b> N</span>
        <span>重力 mg <b>${num(display.gravity)}</b> N</span>
      </div>
      <div class="hud-corner hud-corner--bl readout__boundary">
        ${boundaryLine || '<span class="hud-idle">辅助观察区 · 中央物理画面保持无遮挡</span>'}
        ${frame.isEventBoundary ? '<span class="readout__event">临界事件帧</span>' : ""}
      </div>
    `;
    globalClock.innerHTML = `t = <b>${num(display.time)}</b> s`;
  }

  /** 唯一渲染入口：所有通道共用同一个 vm。 */
  function render(): void {
    const snapshot = controller.snapshot();
    const vm = selectTeachingViewModel(result, snapshot);

    // A 场景：读动画帧。
    drawFrictionScene(ctx!, canvas, view, vm.frame, {
      showForces: forcesCheck.checked,
      showEventMarker: eventCheck.checked,
      event: result.events[0],
    });

    // B/C 读数：读精确教学读数。
    renderReadout(vm);

    // D 曲线：仅展开时渲染，游标仍从同一 ViewModel 投影；折叠时清空旧图表避免残留。
    if (chartDisclosure.open) {
      charts.innerHTML = renderFrictionChartFromViewModel(result, vm).svg;
    } else if (charts.childElementCount > 0) {
      charts.replaceChildren();
    }

    // E 规范解题：从同一 ViewModel 派生五步面板，不读取第二时间源。
    solutionPanel.innerHTML = renderSolutionHtmlFromModel(buildSolutionSteps(vm));

    timeline.value = vm.time.toString();
    toggleButton.textContent = vm.playing ? "暂停" : "播放";
  }

  for (const event of result.events) {
    const marker = document.createElement("div");
    marker.className = "marker";
    marker.style.left = `${(event.time / controller.duration) * 100}%`;
    marker.dataset.label = "临界";
    marker.title = `SLIP_START @ ${formatExactText(exactDecimal(event.time, 6, "analytic-reading"))} s`;
    marker.addEventListener("click", () => {
      controller.seekToEvent("SLIP_START");
      render();
    });
    markers.appendChild(marker);
  }

  toggleButton.addEventListener("click", () => {
    controller.toggle();
    render();
  });
  must<HTMLButtonElement>("#reset").addEventListener("click", () => {
    controller.reset();
    render();
  });
  must<HTMLButtonElement>("#stepBack").addEventListener("click", () => {
    controller.step(-1);
    render();
  });
  must<HTMLButtonElement>("#stepForward").addEventListener("click", () => {
    controller.step(1);
    render();
  });
  must<HTMLButtonElement>("#seekSlip").addEventListener("click", () => {
    controller.seekToEvent("SLIP_START");
    render();
  });
  speedSelect.addEventListener("change", (event) => {
    controller.setSpeed(Number((event.target as HTMLSelectElement).value));
    render();
  });
  timeline.addEventListener("input", () => {
    controller.pause();
    controller.seek(Number(timeline.value));
    render();
  });
  forcesCheck.addEventListener("change", render);
  eventCheck.addEventListener("change", render);
  // 仅刷新展示：不 seek / pause / reset / setSpeed，仿真时间与播放状态保持不变。
  chartDisclosure.addEventListener("toggle", render);

  let lastFrameTime = performance.now();
  function loop(now: number): void {
    const realDelta = Math.min(0.1, (now - lastFrameTime) / 1000);
    lastFrameTime = now;
    controller.tick(realDelta);
    render();
    requestAnimationFrame(loop);
  }

  render();
  requestAnimationFrame(loop);
  return { controller };
}
