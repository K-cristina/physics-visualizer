import { EVENT_LABELS, sig } from "./notation.js";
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

function currentEventLabel(events: readonly MotionVerticalEvent[]): string | null {
  if (!events.length) return null;
  const hasReturn = events.some((event) => event.type === "RETURN_TO_INITIAL_HEIGHT");
  const hasGround = events.some((event) => event.type === "GROUND_IMPACT");
  if (hasReturn && hasGround) return "返回初始高度并到达地面";
  const labels = events
    .map((event) => EVENT_LABELS[event.type])
    .filter((label, index, all) => all.indexOf(label) === index);
  return labels.join("、") || null;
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

  ctx.fillStyle = "#3370ff";
  ctx.fillRect(objectX - half, objectY - half, BLOCK_SIZE_PX, BLOCK_SIZE_PX);
  ctx.strokeStyle = "#1d4ed8";
  ctx.lineWidth = 2;
  ctx.strokeRect(objectX - half, objectY - half, BLOCK_SIZE_PX, BLOCK_SIZE_PX);

  ctx.fillStyle = "#1f2329";
  ctx.font = `${LABEL_FONT_PX}px system-ui, sans-serif`;
  const heightLabel = `y≈${sig(state.heightM)} m`;
  ctx.fillText(
    heightLabel,
    objectX - ctx.measureText(heightLabel).width / 2,
    Math.min(canvas.height - 16, objectY + half + 34),
  );

  if (state.direction !== 0) {
    const startY = objectY - state.direction * 22;
    const endY = Math.min(
      view.groundY - 12,
      Math.max(topPx + 12, objectY - state.direction * 90),
    );
    drawVerticalArrow(ctx, objectX, startY, endY, "#00b42a");
    ctx.fillStyle = "#00b42a";
    const velocityLabel = `v≈${sig(state.velocityMS)} m/s`;
    const labelY =
      state.direction > 0
        ? Math.max(topPx + 6, endY - 14)
        : Math.min(canvas.height - 18, endY + 30);
    ctx.fillText(velocityLabel, objectX - ctx.measureText(velocityLabel).width / 2, labelY);
  } else {
    ctx.fillStyle = "#874d00";
    const restLabel = "v=0（瞬时静止）";
    ctx.fillText(
      restLabel,
      objectX - ctx.measureText(restLabel).width / 2,
      Math.max(topPx + 6, objectY - half - 18),
    );
  }

  const accelerationX = objectX + 86;
  const accelerationStartY = Math.max(topPx + 70, objectY - 54);
  const accelerationEndY = Math.min(view.groundY - 12, accelerationStartY + 74);
  drawVerticalArrow(ctx, accelerationX, accelerationStartY, accelerationEndY, "#ff8800");
  ctx.fillStyle = "#ff8800";
  const accelerationLabel = `a=-g≈${sig(state.accelerationMS2)} m/s²`;
  ctx.fillText(
    accelerationLabel,
    accelerationX - ctx.measureText(accelerationLabel).width / 2,
    Math.min(canvas.height - 16, accelerationEndY + 28),
  );

  const eventLabel = currentEventLabel(events);
  if (eventLabel) {
    ctx.fillStyle = "#f53f3f";
    ctx.font = `${LABEL_FONT_PX}px system-ui, sans-serif`;
    ctx.fillText(`当前：${eventLabel}`, objectX - 168, Math.max(topPx + 58, objectY - 118));
  }
}
