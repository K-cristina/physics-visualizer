import { buildScene } from "../scene/sceneConfig.js";
import { simulate } from "../physics/simulator.js";
import { buildStaticDrawPlan } from "./staticScene.js";
import { PlaybackController } from "./playback.js";
import {
  DEFAULT_LAYERS,
  drawDynamicScene,
  type LayerOptions,
} from "./dynamicScene.js";
import { DEFAULT_RENDER_CONFIG, type RenderConfig } from "./renderConfig.js";
import type { SimulationEvent } from "../physics/types.js";
import type { StaticDrawPlan, Vector2 } from "../scene/types.js";

function must<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`找不到元素 ${selector}`);
  return element;
}

function drawLine(
  ctx: CanvasRenderingContext2D,
  a: Vector2,
  b: Vector2,
  color: string,
  width: number,
): void {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function drawAxes(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  plan: StaticDrawPlan,
  config: RenderConfig,
): void {
  const { origin, xEnd, yEnd } = plan.axes;
  const colors = config.colors;
  drawLine(ctx, { x: 16, y: origin.y }, { x: canvas.width - 16, y: origin.y }, colors.axes, 1);
  drawLine(ctx, { x: origin.x, y: 16 }, { x: origin.x, y: canvas.height - 16 }, colors.axes, 1);
  drawLine(ctx, origin, xEnd, colors.axisTip, 1.5);
  drawLine(ctx, origin, yEnd, colors.axisTip, 1.5);
  ctx.fillStyle = colors.axisText;
  ctx.font = "13px system-ui";
  ctx.fillText("X", xEnd.x + 6, xEnd.y + 4);
  ctx.fillText("Y", yEnd.x + 6, yEnd.y - 4);
}

function drawTrack(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  plan: StaticDrawPlan,
  config: RenderConfig,
): void {
  const colors = config.colors;
  drawLine(ctx, plan.incline.from, plan.incline.to, colors.track, 3);
  ctx.beginPath();
  ctx.arc(
    plan.arc.center.x,
    plan.arc.center.y,
    plan.arc.radiusPx,
    plan.arc.startCanvasAngle,
    plan.arc.endCanvasAngle,
    plan.arc.anticlockwise,
  );
  ctx.strokeStyle = colors.track;
  ctx.lineWidth = 3;
  ctx.stroke();
  drawLine(
    ctx,
    { x: 24, y: plan.groundScreenY },
    { x: canvas.width - 24, y: plan.groundScreenY },
    colors.ground,
    1,
  );
}

function drawGeometryLabels(
  ctx: CanvasRenderingContext2D,
  plan: StaticDrawPlan,
  config: RenderConfig,
): void {
  ctx.font = "12px ui-monospace, monospace";
  for (const label of plan.labels) {
    ctx.fillStyle = config.colors.labelText;
    ctx.fillText(label.text, label.point.x + 10, label.point.y - 10);
    ctx.beginPath();
    ctx.arc(label.point.x, label.point.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = config.colors.labelDot;
    ctx.fill();
  }
}

function formatVector(vector: Vector2): string {
  return `(${vector.x.toFixed(6)}, ${vector.y.toFixed(6)})`;
}

export function mountPage(
  config: RenderConfig = DEFAULT_RENDER_CONFIG,
): PlaybackController {
  const canvas = must<HTMLCanvasElement>("#scene");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法获取 2D 绘图上下文");

  const scene = buildScene();
  const result = simulate(scene, { dt: 0.001 });
  const controller = new PlaybackController(result, config.allowedSpeeds);
  const plan = buildStaticDrawPlan(
    scene,
    { width: canvas.width, height: canvas.height },
    48,
    config,
  );
  const layers: LayerOptions = { ...DEFAULT_LAYERS };

  const timeline = must<HTMLInputElement>("#timeline");
  const toggleButton = must<HTMLButtonElement>("#toggle");
  const markers = must<HTMLDivElement>("#markers");
  const readout = must<HTMLDivElement>("#readout");
  const speedSelect = must<HTMLSelectElement>("#speed");

  timeline.max = controller.duration.toString();
  timeline.step = result.meta.dt.toString();
  speedSelect.innerHTML = config.allowedSpeeds
    .map((speed) => `<option value="${speed}">${speed}×</option>`)
    .join("");
  speedSelect.value = "1";

  function updateReadout(time: number): void {
    const snapshot = controller.snapshot();
    const frame = snapshot.frame;
    const speed = Math.hypot(frame.velocity.x, frame.velocity.y);
    const normal = frame.forces.normal
      ? Math.hypot(frame.forces.normal.x, frame.forces.normal.y)
      : 0;
    const gravity = Math.hypot(frame.forces.gravity.x, frame.forces.gravity.y);
    readout.innerHTML = `
      <div>阶段：<b>${config.stageLabels[frame.stage]}</b>　时间：<b>${time.toFixed(6)} s</b>　帧号：<b>${snapshot.frameIndex}</b></div>
      <div>位置：${formatVector(frame.position)} m　速度：${formatVector(frame.velocity)} m/s，|v| = <b>${speed.toFixed(6)}</b> m/s</div>
      <div>加速度：${formatVector(frame.acceleration)} m/s²　支持力 N = <b>${normal.toFixed(6)}</b> N　重力 = ${gravity.toFixed(6)} N</div>
    `;
  }

  function render(): void {
    const snapshot = controller.snapshot();
    ctx!.clearRect(0, 0, canvas.width, canvas.height);
    drawAxes(ctx!, canvas, plan, config);
    drawTrack(ctx!, canvas, plan, config);
    drawGeometryLabels(ctx!, plan, config);
    drawDynamicScene(
      ctx!,
      plan.view,
      result,
      snapshot.frame,
      snapshot.frameIndex,
      layers,
      config,
    );
    updateReadout(snapshot.time);
    timeline.value = snapshot.time.toString();
    toggleButton.textContent = snapshot.playing ? "暂停" : "播放";
  }

  function addMarker(event: SimulationEvent): void {
    const marker = document.createElement("div");
    const label = config.eventLabels[event.type] ?? event.type;
    marker.className = "marker";
    marker.style.left = `${(event.time / controller.duration) * 100}%`;
    marker.dataset.label = label;
    marker.title = `${label} @ ${event.time.toFixed(6)} s`;
    marker.addEventListener("click", () => {
      controller.seekToEvent(event.type);
      render();
    });
    markers.appendChild(marker);
  }

  for (const event of controller.events) addMarker(event);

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
  speedSelect.addEventListener("change", (event) => {
    controller.setSpeed(Number((event.target as HTMLSelectElement).value));
  });
  timeline.addEventListener("input", () => {
    controller.pause();
    controller.seek(Number(timeline.value));
    render();
  });

  const seekButtons: Array<[string, SimulationEvent["type"]]> = [
    ["#seekEnter", "ENTER_CIRCULAR_TRACK"],
    ["#seekDetach", "DETACH_TRACK"],
    ["#seekRecontact", "RECONTACT_TRACK"],
    ["#seekExit", "EXIT_TRACK_END"],
  ];
  for (const [selector, type] of seekButtons) {
    must<HTMLButtonElement>(selector).addEventListener("click", () => {
      controller.seekToEvent(type);
      render();
    });
  }

  function bindLayer(selector: string, key: keyof LayerOptions): void {
    must<HTMLInputElement>(selector).addEventListener("change", (event) => {
      layers[key] = (event.target as HTMLInputElement).checked;
      render();
    });
  }
  bindLayer("#layerTrail", "trail");
  bindLayer("#layerVelocity", "velocity");
  bindLayer("#layerAcceleration", "acceleration");
  bindLayer("#layerForces", "forces");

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
  return controller;
}
