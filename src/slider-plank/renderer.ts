import { EVENT_LABEL_FIRST_COMMON, sig } from "./notation.js";
import type {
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

/**
 * 固定视觉契约：物体尺寸、木板长度与 m→px 比例对所有 v0 都相同。
 * v0=10 的滑块对地位移约 15.1 m，木板对地位移约 3.78 m，
 * 取 18 m 世界跨度足以覆盖全域，避免调节初速度时物体“变长”。
 */
export const SLIDER_PLANK_VIEW_SPAN_M = 18;
export const SLIDER_PLANK_PLANK_LENGTH_M = 13;
export const SLIDER_PLANK_BLOCK_SIZE_PX = 38;

export function createSliderPlankView(canvas: HTMLCanvasElement): SliderPlankView {
  const scale = (canvas.width * 0.78) / SLIDER_PLANK_VIEW_SPAN_M;
  const originPx = { x: canvas.width * 0.1, y: canvas.height * 0.6 };
  return {
    scale,
    originPx,
    groundY: originPx.y,
    plankLengthM: SLIDER_PLANK_PLANK_LENGTH_M,
    toScreenX(positionM: number): number {
      return originPx.x + positionM * scale;
    },
  };
}

/** 供纯计算测试使用：固定比例不依赖 DOM。 */
export function createSliderPlankViewFromSize(
  width: number,
  height: number,
): SliderPlankView {
  const scale = (width * 0.78) / SLIDER_PLANK_VIEW_SPAN_M;
  const originPx = { x: width * 0.1, y: height * 0.6 };
  return {
    scale,
    originPx,
    groundY: originPx.y,
    plankLengthM: SLIDER_PLANK_PLANK_LENGTH_M,
    toScreenX(positionM: number): number {
      return originPx.x + positionM * scale;
    },
  };
}

export function sliderPlankEventAnnotation(tc: number): string {
  return `时间轴事件  ${EVENT_LABEL_FIRST_COMMON}：t_c≈${sig(tc)} s`;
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
  const blockY = plankTop - SLIDER_PLANK_BLOCK_SIZE_PX;
  const half = SLIDER_PLANK_BLOCK_SIZE_PX / 2;
  ctx.fillStyle = cfg.colors.block;
  ctx.fillRect(blockX - half, blockY, SLIDER_PLANK_BLOCK_SIZE_PX, SLIDER_PLANK_BLOCK_SIZE_PX);
  ctx.strokeStyle = "#1d4ed8";
  ctx.strokeRect(blockX - half, blockY, SLIDER_PLANK_BLOCK_SIZE_PX, SLIDER_PLANK_BLOCK_SIZE_PX);

  ctx.font = "13px ui-monospace, monospace";
  ctx.fillStyle = cfg.colors.text;
  ctx.fillText("m", blockX - 4, blockY - 8);
  ctx.fillText("M", plankLeft + plankWidth / 2 - 5, view.groundY + 34);

  if (options.showFriction && frame.frictionMagnitudeN > 1e-9) {
    const arrowY = blockY + 19;
    const length = Math.min(90, 30 + frame.frictionMagnitudeN * 8);
    ctx.strokeStyle = cfg.colors.friction;
    ctx.fillStyle = cfg.colors.friction;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(blockX - half, arrowY);
    ctx.lineTo(blockX - half - length, arrowY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(blockX - half - length, arrowY);
    ctx.lineTo(blockX - half - length + 9, arrowY - 5);
    ctx.lineTo(blockX - half - length + 9, arrowY + 5);
    ctx.closePath();
    ctx.fill();
    ctx.font = "12px ui-monospace, monospace";
    ctx.fillText("f_k", blockX - half - length - 22, arrowY - 8);
  }

  if (options.showEventMarker && frame.isEventBoundary) {
    ctx.beginPath();
    ctx.arc(blockX, blockY + half, 28, 0, Math.PI * 2);
    ctx.strokeStyle = cfg.colors.event;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = cfg.colors.event;
    ctx.font = "12px system-ui, sans-serif";
    ctx.fillText(EVENT_LABEL_FIRST_COMMON, blockX + 30, blockY + half + 4);
  }
}
