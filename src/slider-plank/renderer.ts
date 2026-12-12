import type {
  SliderPlankConfig,
  SliderPlankDerived,
  SliderPlankFrame,
} from "./types.js";

export interface SliderPlankView {
  scale: number;
  originPx: { x: number; y: number };
  groundY: number;
  plankLengthM: number;
  toScreenX(positionM: number): number;
}

export interface SliderPlankVisualConfig {
  colors: {
    ground: string;
    plank: string;
    block: string;
    friction: string;
    event: string;
    text: string;
  };
}

export const DEFAULT_SLIDER_PLANK_VISUAL_CONFIG: SliderPlankVisualConfig = {
  colors: {
    ground: "#d0d3d8",
    plank: "#d6b656",
    block: "#3370ff",
    friction: "#f53f3f",
    event: "#f53f3f",
    text: "#4e5969",
  },
};

function plankLengthM(derived: SliderPlankDerived): number {
  return Math.max(2.5, derived.relativeDisplacementM + 0.8);
}

/** 视野随初速度对应的位移动态适配，避免高初速度出画。 */
export function createSliderPlankView(
  canvas: HTMLCanvasElement,
  config: SliderPlankConfig,
  derived: SliderPlankDerived,
): SliderPlankView {
  const length = plankLengthM(derived);
  const span = Math.max(1, derived.blockDisplacementM + length + 0.5);
  const scale = (canvas.width * 0.76) / span;
  const originPx = { x: canvas.width * 0.12, y: canvas.height * 0.6 };
  return {
    scale,
    originPx,
    groundY: originPx.y,
    plankLengthM: length,
    toScreenX(positionM: number): number {
      return originPx.x + positionM * scale;
    },
  };
}

export function sliderPlankEventAnnotation(tc: number): string {
  return `时间轴事件  FIRST_COMMON_VELOCITY @ ${tc.toFixed(3)} s`;
}

/** 绘制双物体相对运动场景；只读帧数据，不重算物理。 */
export function drawSliderPlankScene(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  view: SliderPlankView,
  frame: SliderPlankFrame,
  options: { showFriction: boolean; showEventMarker: boolean },
  cfg: SliderPlankVisualConfig = DEFAULT_SLIDER_PLANK_VISUAL_CONFIG,
): void {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.beginPath();
  ctx.moveTo(24, view.groundY + 12);
  ctx.lineTo(canvas.width - 24, view.groundY + 12);
  ctx.strokeStyle = cfg.colors.ground;
  ctx.lineWidth = 3;
  ctx.stroke();

  const plankLeft = view.toScreenX(frame.plankPositionM);
  const plankWidth = view.plankLengthM * view.scale;
  const plankTop = view.groundY - 14;
  ctx.fillStyle = cfg.colors.plank;
  ctx.fillRect(plankLeft, plankTop, plankWidth, 14);
  ctx.strokeStyle = "#9a7d27";
  ctx.lineWidth = 1;
  ctx.strokeRect(plankLeft, plankTop, plankWidth, 14);

  const blockX = view.toScreenX(frame.blockPositionM);
  const blockY = plankTop - 38;
  ctx.fillStyle = cfg.colors.block;
  ctx.fillRect(blockX - 19, blockY, 38, 38);
  ctx.strokeStyle = "#1d4ed8";
  ctx.strokeRect(blockX - 19, blockY, 38, 38);

  ctx.font = "12px ui-monospace, monospace";
  ctx.fillStyle = cfg.colors.text;
  ctx.fillText("滑块 m", blockX - 22, blockY - 8);
  ctx.fillText("木板 M", plankLeft + plankWidth / 2 - 24, view.groundY + 34);

  if (options.showFriction && frame.frictionMagnitudeN > 1e-9) {
    const arrowY = blockY + 19;
    const length = Math.min(90, 30 + frame.frictionMagnitudeN * 8);
    ctx.strokeStyle = cfg.colors.friction;
    ctx.fillStyle = cfg.colors.friction;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(blockX - 19, arrowY);
    ctx.lineTo(blockX - 19 - length, arrowY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(blockX - 19 - length, arrowY);
    ctx.lineTo(blockX - 19 - length + 9, arrowY - 5);
    ctx.lineTo(blockX - 19 - length + 9, arrowY + 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillText("fk", blockX - 19 - length - 18, arrowY - 8);
  }

  if (options.showEventMarker && frame.isEventBoundary) {
    ctx.beginPath();
    ctx.arc(blockX, blockY + 19, 28, 0, Math.PI * 2);
    ctx.strokeStyle = cfg.colors.event;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = cfg.colors.event;
    ctx.fillText("首次共速", blockX + 30, blockY + 22);
  }
}
