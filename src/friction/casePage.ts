import { DEFAULT_FRICTION_CONFIG, validateFrictionConfig } from "./config.js";
import { generateResult } from "./frames.js";
import { FrictionPlaybackController } from "./playback.js";
import { createFrictionView, drawFrictionScene } from "./renderer.js";

function must<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`找不到元素 ${selector}`);
  return element;
}

export interface FrictionPageHandle {
  controller: FrictionPlaybackController;
}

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
  const speedSelect = must<HTMLSelectElement>("#speed");
  const forcesCheck = must<HTMLInputElement>("#frictionForces");
  const eventCheck = must<HTMLInputElement>("#frictionEvent");

  timeline.max = controller.duration.toString();
  timeline.step = result.meta.dt.toString();
  speedSelect.value = "1";

  function updateReadout(time: number): void {
    const frame = controller.currentFrame();
    const stageClass = frame.stage === "static" ? "stage-static" : "stage-sliding";
    const stageText = frame.stage === "static" ? "static（静止）" : "sliding（滑动）";
    readout.innerHTML = `
      <div>时间：<b>${time.toFixed(6)} s</b>　阶段：<b class="${stageClass}">${stageText}</b>　${frame.isEventBoundary ? "临界事件帧" : ""}</div>
      <div>位置 x：<b>${frame.position.x.toFixed(6)}</b> m　速度 v：<b>${frame.velocity.x.toFixed(6)}</b> m/s　加速度 a：<b>${frame.acceleration.x.toFixed(6)}</b> m/s²</div>
      <div>拉力 F：<b>${frame.appliedForceMagnitude.toFixed(6)}</b> N　摩擦力 f：<b>${frame.frictionMagnitude.toFixed(6)}</b> N（${frame.frictionForce.type}）</div>
      <div>支持力 N：<b>${frame.normalMagnitude.toFixed(6)}</b> N　重力 mg：<b>${Math.abs(frame.gravityForce.y).toFixed(6)}</b> N</div>
    `;
  }

  function render(): void {
    const snapshot = controller.snapshot();
    drawFrictionScene(ctx!, canvas, view, snapshot.frame, {
      showForces: forcesCheck.checked,
      showEventMarker: eventCheck.checked,
      event: result.events[0],
    });
    updateReadout(snapshot.time);
    timeline.value = snapshot.time.toString();
    toggleButton.textContent = snapshot.playing ? "暂停" : "播放";
  }

  for (const event of result.events) {
    const marker = document.createElement("div");
    marker.className = "marker";
    marker.style.left = `${(event.time / controller.duration) * 100}%`;
    marker.dataset.label = "临界";
    marker.title = `SLIP_START @ ${event.time.toFixed(6)} s`;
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
  });
  timeline.addEventListener("input", () => {
    controller.pause();
    controller.seek(Number(timeline.value));
    render();
  });
  forcesCheck.addEventListener("change", render);
  eventCheck.addEventListener("change", render);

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
