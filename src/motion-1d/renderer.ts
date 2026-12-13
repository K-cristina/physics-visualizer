import { sig } from "./notation.js";
import type { Motion1DEvent, Motion1DResult, Motion1DState } from "./types.js";

const TICK_FONT_PX = 20;
const LABEL_FONT_PX = 22;
const BLOCK_SIZE_PX = 30;

export interface Motion1DView {
  minX: number;
  maxX: number;
  axisY: number;
  scale: number;
  toScreenX(positionM: number): number;
}

export function createMotion1DView(
  canvas: HTMLCanvasElement,
  result: Motion1DResult,
): Motion1DView {
  let minX = result.derived.minPositionM;
  let maxX = result.derived.maxPositionM;
  if (maxX - minX < 1) {
    const center = (minX + maxX) / 2;
    minX = center - 0.5;
    maxX = center + 0.5;
  }
  const padding = Math.max(0.5, (maxX - minX) * 0.12);
  minX -= padding;
  maxX += padding;
  const axisY = canvas.height * 0.62;
  const scale = (canvas.width - 160) / (maxX - minX);
  return {
    minX,
    maxX,
    axisY,
    scale,
    toScreenX(positionM: number): number {
      return 80 + (positionM - minX) * scale;
    },
  };
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  startX: number,
  y: number,
  lengthPx: number,
  color: string,
): void {
  const direction = Math.sign(lengthPx);
  if (direction === 0) return;
  const endX = startX + lengthPx;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(startX, y);
  ctx.lineTo(endX, y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(endX, y);
  ctx.lineTo(endX - direction * 12, y - 7);
  ctx.lineTo(endX - direction * 12, y + 7);
  ctx.closePath();
  ctx.fill();
}

function drawAxis(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, view: Motion1DView): void {
  const left = 48;
  const right = canvas.width - 48;
  ctx.strokeStyle = "#d0d3d8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, view.axisY);
  ctx.lineTo(right, view.axisY);
  ctx.stroke();
  drawArrow(ctx, right - 34, view.axisY, 30, "#86909c");

  ctx.fillStyle = "#86909c";
  ctx.font = `${TICK_FONT_PX}px system-ui, sans-serif`;
  for (let index = 0; index <= 5; index += 1) {
    const value = view.minX + ((view.maxX - view.minX) * index) / 5;
    const x = view.toScreenX(value);
    ctx.beginPath();
    ctx.moveTo(x, view.axisY - 6);
    ctx.lineTo(x, view.axisY + 6);
    ctx.stroke();
    const label = `${sig(value, 3)} m`;
    ctx.fillText(label, x - ctx.measureText(label).width / 2, view.axisY + 34);
  }
  ctx.fillStyle = "#1f2329";
  ctx.font = `${LABEL_FONT_PX}px system-ui, sans-serif`;
  ctx.fillText("x 正方向 →", right - 170, view.axisY - 18);
}

function drawEventMarker(
  ctx: CanvasRenderingContext2D,
  view: Motion1DView,
  event: Motion1DEvent | null,
): void {
  if (!event) return;
  const x = view.toScreenX(event.positionM);
  ctx.strokeStyle = "#f53f3f";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(x, view.axisY - 116);
  ctx.lineTo(x, view.axisY + 12);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#f53f3f";
  ctx.font = `${LABEL_FONT_PX}px system-ui, sans-serif`;
  const label = "方向反转";
  ctx.fillText(label, x - ctx.measureText(label).width / 2, view.axisY - 126);
}

export function drawMotion1DScene(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  view: Motion1DView,
  state: Motion1DState,
  event: Motion1DEvent | null,
): void {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  canvas.dataset.sceneFontPx = String(LABEL_FONT_PX);
  drawAxis(ctx, canvas, view);
  drawEventMarker(ctx, view, event);

  const x = view.toScreenX(state.positionM);
  const y = view.axisY - 34;
  const half = BLOCK_SIZE_PX / 2;
  ctx.fillStyle = "#3370ff";
  ctx.fillRect(x - half, y - half, BLOCK_SIZE_PX, BLOCK_SIZE_PX);
  ctx.strokeStyle = "#1d4ed8";
  ctx.lineWidth = 2;
  ctx.strokeRect(x - half, y - half, BLOCK_SIZE_PX, BLOCK_SIZE_PX);

  ctx.fillStyle = "#1f2329";
  ctx.font = `${LABEL_FONT_PX}px system-ui, sans-serif`;
  const positionLabel = `x≈${sig(state.positionM)} m`;
  ctx.fillText(positionLabel, x - ctx.measureText(positionLabel).width / 2, y - half - 12);

  drawArrow(ctx, x, view.axisY - 86, state.direction * 76, "#00b42a");
  if (state.direction !== 0) {
    ctx.fillStyle = "#00b42a";
    const velocityLabel = `v≈${sig(state.velocityMS)} m/s`;
    ctx.fillText(velocityLabel, x - ctx.measureText(velocityLabel).width / 2, view.axisY - 100);
  } else {
    ctx.fillStyle = "#874d00";
    const restLabel = state.motionState === "STATIONARY" ? "静止" : "瞬时静止";
    ctx.fillText(restLabel, x - ctx.measureText(restLabel).width / 2, view.axisY - 100);
  }

  drawArrow(ctx, x, view.axisY - 150, Math.sign(state.accelerationMS2) * 62, "#ff8800");
  ctx.fillStyle = "#ff8800";
  const accelerationLabel = `a=${sig(state.accelerationMS2)} m/s²`;
  ctx.fillText(accelerationLabel, x - ctx.measureText(accelerationLabel).width / 2, view.axisY - 164);
}
