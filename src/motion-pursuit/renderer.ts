import { sig } from "./notation.js";
import type { MotionPursuitFrame, MotionPursuitResult } from "./types.js";

/** Canvas 内部坐标字号；页面缩放后约 14 px，与 E 区正文一致且更易读。 */
const SCENE_TICK_FONT_PX = 20;
const SCENE_LABEL_FONT_PX = 22;
const SCENE_BLOCK_SIZE_PX = 30;

export interface MotionPursuitView {
  minX: number;
  maxX: number;
  axisY: number;
  scale: number;
  toScreenX(positionM: number): number;
}

export function createMotionPursuitView(
  canvas: HTMLCanvasElement,
  result: MotionPursuitResult,
): MotionPursuitView {
  const positions = result.frames.flatMap((frame) => [frame.bodyA.positionM, frame.bodyB.positionM]);
  const rawMin = Math.min(...positions, result.config.ranges.positionM.min);
  const rawMax = Math.max(...positions, result.config.ranges.positionM.max);
  const span = Math.max(4, rawMax - rawMin);
  const padding = Math.max(1, span * 0.08);
  const minX = rawMin - padding;
  const maxX = rawMax + padding;
  const axisY = canvas.height * 0.62;
  const scale = (canvas.width - 140) / (maxX - minX);
  return {
    minX,
    maxX,
    axisY,
    scale,
    toScreenX(positionM: number): number {
      return 70 + (positionM - minX) * scale;
    },
  };
}

function drawAxis(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  view: MotionPursuitView,
): void {
  ctx.strokeStyle = "#d0d3d8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(48, view.axisY);
  ctx.lineTo(canvas.width - 48, view.axisY);
  ctx.stroke();

  ctx.fillStyle = "#86909c";
  ctx.font = `${SCENE_TICK_FONT_PX}px system-ui, sans-serif`;
  const ticks = 5;
  for (let i = 0; i <= ticks; i += 1) {
    const value = view.minX + ((view.maxX - view.minX) * i) / ticks;
    const x = view.toScreenX(value);
    ctx.beginPath();
    ctx.moveTo(x, view.axisY - 5);
    ctx.lineTo(x, view.axisY + 5);
    ctx.stroke();
    const label = `${sig(value, 3)} m`;
    ctx.fillText(label, x - ctx.measureText(label).width / 2, view.axisY + 32);
  }
}

function drawBody(
  ctx: CanvasRenderingContext2D,
  view: MotionPursuitView,
  frame: MotionPursuitFrame,
  id: "A" | "B",
): void {
  const body = id === "A" ? frame.bodyA : frame.bodyB;
  const x = view.toScreenX(body.positionM);
  const y = view.axisY - (id === "A" ? 78 : 34);
  const half = SCENE_BLOCK_SIZE_PX / 2;
  ctx.fillStyle = id === "A" ? "#3370ff" : "#ff8800";
  ctx.fillRect(x - half, y - half, SCENE_BLOCK_SIZE_PX, SCENE_BLOCK_SIZE_PX);
  ctx.strokeStyle = id === "A" ? "#1d4ed8" : "#c96a00";
  ctx.lineWidth = 2;
  ctx.strokeRect(x - half, y - half, SCENE_BLOCK_SIZE_PX, SCENE_BLOCK_SIZE_PX);
  ctx.fillStyle = "#1f2329";
  ctx.font = `${SCENE_LABEL_FONT_PX}px system-ui, sans-serif`;
  const label = `物体${id}`;
  ctx.fillText(label, x - ctx.measureText(label).width / 2, y - half - 10);
}

function drawDistance(
  ctx: CanvasRenderingContext2D,
  view: MotionPursuitView,
  frame: MotionPursuitFrame,
): void {
  const xA = view.toScreenX(frame.bodyA.positionM);
  const xB = view.toScreenX(frame.bodyB.positionM);
  const y = view.axisY + 68;
  ctx.strokeStyle = frame.distanceM < 1e-9 ? "#00b42a" : "#f53f3f";
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(Math.min(xA, xB), y);
  ctx.lineTo(Math.max(xA, xB), y);
  ctx.stroke();
  for (const x of [Math.min(xA, xB), Math.max(xA, xB)]) {
    ctx.beginPath();
    ctx.moveTo(x, y - 6);
    ctx.lineTo(x, y + 6);
    ctx.stroke();
  }
  ctx.font = `${SCENE_LABEL_FONT_PX}px system-ui, sans-serif`;
  const label = `实际距离 d≈${sig(frame.distanceM)} m`;
  ctx.fillText(label, (xA + xB) / 2 - ctx.measureText(label).width / 2, y + 32);
}

export function drawMotionPursuitScene(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  view: MotionPursuitView,
  frame: MotionPursuitFrame,
): void {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  canvas.dataset.sceneFontPx = String(SCENE_LABEL_FONT_PX);
  drawAxis(ctx, canvas, view);
  drawBody(ctx, view, frame, "A");
  drawBody(ctx, view, frame, "B");
  drawDistance(ctx, view, frame);
}
