import { buildScene } from "./scene/sceneConfig.js";
import { buildStaticDrawPlan } from "./render/staticScene.js";
import { simulate } from "./physics/simulator.js";
import { PlaybackController } from "./render/playback.js";
import {
  DEFAULT_LAYERS,
  drawDynamicScene,
  type LayerOptions,
} from "./render/dynamicScene.js";
import type { StaticDrawPlan, Vector2 } from "./scene/types.js";
import type { StageName } from "./physics/types.js";

function must<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`找不到元素 ${selector}`);
  return element;
}

const canvas = must<HTMLCanvasElement>("#scene");
const ctx = canvas.getContext("2d");
if (!ctx) throw new Error("无法获取 2D 绘图上下文");

const scene = buildScene();
const result = simulate(scene, { dt: 0.001 });
const controller = new PlaybackController(result);
const plan = buildStaticDrawPlan(scene, {
  width: canvas.width,
  height: canvas.height,
});
const layers: LayerOptions = { ...DEFAULT_LAYERS };

const timeline = must<HTMLInputElement>("#timeline");
const toggleButton = must<HTMLButtonElement>("#toggle");
const markers = must<HTMLDivElement>("#markers");
const readout = must<HTMLDivElement>("#readout");

timeline.max = controller.duration.toString();
timeline.step = result.meta.dt.toString();

const STAGE_LABELS: Record<StageName, string> = {
  incline: "斜面下滑",
  circular: "圆弧运动",
  projectile: "抛体运动",
  landed: "已落地",
  settled: "已沿轨道滑回",
};

const EVENT_LABELS: Record<string, string> = {
  ENTER_CIRCULAR_TRACK: "入弧",
  DETACH_TRACK: "脱离",
  LANDING: "落地",
  RECONTACT_TRACK: "撞回",
  EXIT_TRACK_END: "滑回终点",
};

function drawLine(a: Vector2, b: Vector2, color: string, width: number): void {
  ctx!.beginPath();
  ctx!.moveTo(a.x, a.y);
  ctx!.lineTo(b.x, b.y);
  ctx!.strokeStyle = color;
  ctx!.lineWidth = width;
  ctx!.stroke();
}

function drawAxes(drawPlan: StaticDrawPlan): void {
  const { origin, xEnd, yEnd } = drawPlan.axes;
  drawLine({ x: 16, y: origin.y }, { x: canvas.width - 16, y: origin.y }, "#c9cdd4", 1);
  drawLine({ x: origin.x, y: 16 }, { x: origin.x, y: canvas.height - 16 }, "#c9cdd4", 1);
  drawLine(origin, xEnd, "#8f959e", 1.5);
  drawLine(origin, yEnd, "#8f959e", 1.5);
  ctx!.fillStyle = "#646a73";
  ctx!.font = "13px system-ui";
  ctx!.fillText("X", xEnd.x + 6, xEnd.y + 4);
  ctx!.fillText("Y", yEnd.x + 6, yEnd.y - 4);
}

function drawTrack(drawPlan: StaticDrawPlan): void {
  drawLine(drawPlan.incline.from, drawPlan.incline.to, "#1f2329", 3);
  ctx!.beginPath();
  ctx!.arc(
    drawPlan.arc.center.x,
    drawPlan.arc.center.y,
    drawPlan.arc.radiusPx,
    drawPlan.arc.startCanvasAngle,
    drawPlan.arc.endCanvasAngle,
    drawPlan.arc.anticlockwise,
  );
  ctx!.strokeStyle = "#1f2329";
  ctx!.lineWidth = 3;
  ctx!.stroke();
  drawLine(
    { x: 24, y: drawPlan.groundScreenY },
    { x: canvas.width - 24, y: drawPlan.groundScreenY },
    "#d0d3d8",
    1,
  );
}

function drawGeometryLabels(drawPlan: StaticDrawPlan): void {
  ctx!.font = "12px ui-monospace, monospace";
  for (const label of drawPlan.labels) {
    ctx!.fillStyle = "#4e5969";
    ctx!.fillText(label.text, label.point.x + 10, label.point.y - 10);
    ctx!.beginPath();
    ctx!.arc(label.point.x, label.point.y, 3, 0, Math.PI * 2);
    ctx!.fillStyle = "#86909c";
    ctx!.fill();
  }
}

function formatVector(vector: Vector2): string {
  return `(${vector.x.toFixed(6)}, ${vector.y.toFixed(6)})`;
}

function updateReadout(time: number, snapshot: ReturnType<PlaybackController["snapshot"]>): void {
  const frame = snapshot.frame;
  const speed = Math.hypot(frame.velocity.x, frame.velocity.y);
  const normal = frame.forces.normal
    ? Math.hypot(frame.forces.normal.x, frame.forces.normal.y)
    : 0;
  const gravity = Math.hypot(frame.forces.gravity.x, frame.forces.gravity.y);
  readout.innerHTML = `
    <div>阶段：<b>${STAGE_LABELS[frame.stage]}</b>　时间：<b>${time.toFixed(6)} s</b>　帧号：<b>${snapshot.frameIndex}</b></div>
    <div>位置：${formatVector(frame.position)} m　速度：${formatVector(frame.velocity)} m/s，|v| = <b>${speed.toFixed(6)}</b> m/s</div>
    <div>加速度：${formatVector(frame.acceleration)} m/s²　支持力 N = <b>${normal.toFixed(6)}</b> N　重力 = ${gravity.toFixed(6)} N</div>
  `;
}

function render(): void {
  const snapshot = controller.snapshot();
  ctx!.clearRect(0, 0, canvas.width, canvas.height);
  drawAxes(plan);
  drawTrack(plan);
  drawGeometryLabels(plan);
  drawDynamicScene(ctx!, plan.view, result, snapshot.frame, snapshot.frameIndex, layers);
  updateReadout(snapshot.time, snapshot);
  timeline.value = snapshot.time.toString();
  toggleButton.textContent = snapshot.playing ? "暂停" : "播放";
}

for (const event of controller.events) {
  const marker = document.createElement("div");
  marker.className = "marker";
  marker.style.left = `${(event.time / controller.duration) * 100}%`;
  marker.dataset.label = EVENT_LABELS[event.type] ?? event.type;
  marker.title = `${marker.dataset.label} @ ${event.time.toFixed(6)} s`;
  marker.addEventListener("click", () => {
    controller.seekToEvent(event.type);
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
must<HTMLSelectElement>("#speed").addEventListener("change", (event) => {
  controller.setSpeed(Number((event.target as HTMLSelectElement).value));
});
timeline.addEventListener("input", () => {
  controller.pause();
  controller.seek(Number(timeline.value));
  render();
});
must<HTMLButtonElement>("#seekEnter").addEventListener("click", () => {
  controller.seekToEvent("ENTER_CIRCULAR_TRACK");
  render();
});
must<HTMLButtonElement>("#seekDetach").addEventListener("click", () => {
  controller.seekToEvent("DETACH_TRACK");
  render();
});
must<HTMLButtonElement>("#seekRecontact").addEventListener("click", () => {
  controller.seekToEvent("RECONTACT_TRACK");
  render();
});
must<HTMLButtonElement>("#seekExit").addEventListener("click", () => {
  controller.seekToEvent("EXIT_TRACK_END");
  render();
});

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
