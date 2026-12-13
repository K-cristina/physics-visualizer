import { sig } from "./notation.js";
import type {
  MotionVerticalEvent,
  MotionVerticalResult,
  MotionVerticalState,
} from "./types.js";

const TICK_FONT_PX = 20;
const LABEL_FONT_PX = 22;
const BLOCK_SIZE_PX = 30;

export interface MotionVerticalView {
  minHeightM: number;
  maxHeightM: number;
  groundY: number;
  scale: number;
  toScreenY(heightM: number): number;
}

export function createMotionVerticalView(
  canvas: HTMLCanvasElement,
  result: MotionVerticalResult,
): MotionVerticalView {
  const low = result.derived.minHeightM;
  const high = result.derived.maxHeightM;
  const span = Math.max(high - low, 0.5);
  const padding = Math.max(0.25, span * 0.12);
  const minHeightM = low - padding;
  const maxHeightM = high + padding;
  const topPx = 44;
  const bottomPx = canvas.height - 56;
  const scale = (bottomPx - topPx) / (maxHeightM - minHeightM || 1);
  return {
    minHeightM,
    maxHeightM,
    groundY: bottomPx,
    scale,
    toScreenY(heightM: number): number {
      return bottomPx - (heightM - minHeightM) * scale;
    },
  };
}

function drawVerticalArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  startY: number,
  endY: number,
  color: string,
): void {
  const direction = Math.sign(endY - startY);
  if (direction === 0) return;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, startY);
  ctx.lineTo(x, endY);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, endY);
  ctx.lineTo(x - 8, endY - direction * 14);
  ctx.lineTo(x + 8, endY - direction * 14);
  ctx.closePath();
  ctx.fill();
}

function drawAxis(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  result: MotionVerticalResult,
  view: MotionVerticalView,
): void {
  const axisX = 72;
  const topPx = 44;
  ctx.strokeStyle = "#d0d3d8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(axisX, view.groundY);
  ctx.lineTo(axisX, topPx);
  ctx.stroke();
  drawVerticalArrow(ctx, axisX, topPx + 42, topPx, "#86909c");

  ctx.fillStyle = "#86909c";
  ctx.font = `${TICK_FONT_PX}px system-ui, sans-serif`;
  for (let index = 0; index <= 4; index += 1) {
    const value = view.minHeightM + ((view.maxHeightM - view.minHeightM) * index) / 4;
    const y = view.toScreenY(value);
    ctx.beginPath();
    ctx.moveTo(axisX - 6, y);
    ctx.lineTo(axisX + 6, y);
    ctx.stroke();
    ctx.fillText(`${sig(value)} m`, 10, y + 7);
  }

  ctx.strokeStyle = "#86909c";
  ctx.beginPath();
  ctx.moveTo(48, view.groundY);
  ctx.lineTo(canvas.width - 48, view.groundY);
  ctx.stroke();
  ctx.fillStyle = "#646a73";
  ctx.font = `${LABEL_FONT_PX}px system-ui, sans-serif`;
  ctx.fillText("地面", 84, Math.min(canvas.height - 18, view.groundY + 30));

  ctx.fillStyle = "#1f2329";
  ctx.fillText("y 正方向 ↑", 92, topPx + 24);

  const initialY = view.toScreenY(result.config.initialHeightM);
  ctx.strokeStyle = "#3370ff";
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(58, initialY);
  ctx.lineTo(canvas.width - 48, initialY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#3370ff";
  ctx.fillText("初始位置", canvas.width * 0.62, Math.max(topPx + 20, initialY - 10));
}

function drawTopMarker(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  result: MotionVerticalResult,
  view: MotionVerticalView,
): void {
  if (result.config.scene === "FREE_FALL" || result.derived.topHeightM === null) return;
  const y = view.toScreenY(result.derived.topHeightM);
  ctx.strokeStyle = "#ff8800";
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(58, y);
  ctx.lineTo(canvas.width - 48, y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#ff8800";
  ctx.font = `${LABEL_FONT_PX}px system-ui, sans-serif`;
  ctx.fillText("最高点", canvas.width * 0.62, Math.max(44, y - 10));
}

function drawReadoutPanel(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  state: MotionVerticalState,
): void {
  const panelX = canvas.width * 0.7;
  const panelY = canvas.height * 0.36;
  const panelW = 220;
  const panelH = 108;
  ctx.fillStyle = "rgba(255,255,255,.94)";
  ctx.strokeStyle = "#dfe2e6";
  ctx.lineWidth = 1;
  ctx.fillRect(panelX, panelY, panelW, panelH);
  ctx.strokeRect(panelX, panelY, panelW, panelH);

  ctx.textAlign = "left";
  ctx.font = `${TICK_FONT_PX}px system-ui, sans-serif`;
  ctx.fillStyle = "#646a73";
  ctx.fillText("速度", panelX + 12, panelY + 24);
  ctx.fillStyle = "#00b42a";
  ctx.fillText(`v≈${sig(state.velocityMS)} m/s`, panelX + 12, panelY + 52);
  ctx.fillStyle = "#646a73";
  ctx.fillText("加速度", panelX + 12, panelY + 74);
  ctx.fillStyle = "#ff8800";
  ctx.fillText(`a=-g≈${sig(state.accelerationMS2)} m/s²`, panelX + 12, panelY + 98);
}

export function drawMotionVerticalScene(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  view: MotionVerticalView,
  result: MotionVerticalResult,
  state: MotionVerticalState,
  events: readonly MotionVerticalEvent[],
): void {
  const topPx = 44;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  canvas.dataset.sceneFontPx = String(LABEL_FONT_PX);
  drawAxis(ctx, canvas, result, view);
  drawTopMarker(ctx, canvas, result, view);

  const objectX = canvas.width * 0.45;
  const half = BLOCK_SIZE_PX / 2;
  const objectY = Math.min(
    view.groundY - half - 8,
    Math.max(topPx + half + 8, view.toScreenY(state.heightM)),
  );

  if (events.length > 0) {
    ctx.strokeStyle = "#f53f3f";
    ctx.lineWidth = 3;
    ctx.strokeRect(
      objectX - half - 5,
      objectY - half - 5,
      BLOCK_SIZE_PX + 10,
      BLOCK_SIZE_PX + 10,
    );
  }

  ctx.fillStyle = "#3370ff";
  ctx.fillRect(objectX - half, objectY - half, BLOCK_SIZE_PX, BLOCK_SIZE_PX);
  ctx.strokeStyle = "#1d4ed8";
  ctx.lineWidth = 2;
  ctx.strokeRect(objectX - half, objectY - half, BLOCK_SIZE_PX, BLOCK_SIZE_PX);

  ctx.fillStyle = "#1f2329";
  ctx.font = `${LABEL_FONT_PX}px system-ui, sans-serif`;
  ctx.textAlign = "right";
  ctx.fillText(`y≈${sig(state.heightM)} m`, objectX - 26, objectY + 7);
  ctx.textAlign = "left";

  if (state.direction !== 0) {
    const startY = objectY - state.direction * 22;
    const endY = Math.min(
      view.groundY - 12,
      Math.max(topPx + 12, objectY - state.direction * 90),
    );
    drawVerticalArrow(ctx, objectX, startY, endY, "#00b42a");
    ctx.fillStyle = "#00b42a";
    ctx.fillText("v", objectX + 14, (startY + endY) / 2 + 7);
  } else {
    ctx.fillStyle = "#874d00";
    ctx.fillText(
      "v=0",
      objectX - 18,
      Math.max(topPx + 6, objectY - half - 14),
    );
  }

  const accelerationX = objectX + 86;
  const accelerationStartY = Math.max(topPx + 70, objectY - 54);
  const accelerationEndY = Math.min(view.groundY - 12, accelerationStartY + 74);
  drawVerticalArrow(ctx, accelerationX, accelerationStartY, accelerationEndY, "#ff8800");
  ctx.fillStyle = "#ff8800";
  ctx.fillText("a", accelerationX + 12, (accelerationStartY + accelerationEndY) / 2 + 7);

  drawReadoutPanel(ctx, canvas, state);
}
