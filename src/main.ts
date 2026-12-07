import { buildScene } from "./scene/sceneConfig.js";
import { buildStaticDrawPlan } from "./render/staticScene.js";
import type { StaticDrawPlan, Vector2 } from "./scene/types.js";

const canvas = document.querySelector<HTMLCanvasElement>("#scene");
if (!canvas) {
  throw new Error("找不到 canvas#scene");
}
const ctx = canvas.getContext("2d");
if (!ctx) {
  throw new Error("无法获取 2D 绘图上下文");
}

const scene = buildScene();
const plan = buildStaticDrawPlan(scene, {
  width: canvas.width,
  height: canvas.height,
});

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
  const toScreen = drawPlan.view.toScreen;
  drawLine({ x: 16, y: origin.y }, { x: canvas!.width - 16, y: origin.y }, "#c9cdd4", 1);
  drawLine({ x: origin.x, y: 16 }, { x: origin.x, y: canvas!.height - 16 }, "#c9cdd4", 1);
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
    { x: canvas!.width - 24, y: drawPlan.groundScreenY },
    "#d0d3d8",
    1,
  );
}

function drawObjectAndLabels(drawPlan: StaticDrawPlan): void {
  ctx!.beginPath();
  ctx!.arc(drawPlan.objectStart.x, drawPlan.objectStart.y, 8, 0, Math.PI * 2);
  ctx!.fillStyle = "#3370ff";
  ctx!.fill();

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

drawAxes(plan);
drawTrack(plan);
drawObjectAndLabels(plan);
