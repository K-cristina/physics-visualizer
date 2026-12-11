import type { Vector2 } from "../scene/types.js";
import type {
  FrictionThresholdConfig,
  FrictionThresholdEvent,
  FrictionThresholdFrame,
} from "./types.js";

export interface FrictionView {
  scale: number;
  originPx: Vector2;
  groundY: number;
  toScreen(point: Vector2): Vector2;
}

export interface FrictionArrow {
  from: Vector2;
  to: Vector2;
  color: string;
  label: string;
  magnitude: number;
}

export interface FrictionVisualConfig {
  colors: {
    ground: string;
    object: string;
    applied: string;
    friction: string;
    normal: string;
    gravity: string;
    event: string;
    text: string;
  };
  forceScale: number;
  maxArrowPx: number;
}

export const DEFAULT_FRICTION_VISUAL_CONFIG: FrictionVisualConfig = {
  colors: {
    ground: "#d0d3d8",
    object: "#3370ff",
    applied: "#ff8800",
    friction: "#86909c",
    normal: "#00b42a",
    gravity: "#f53f3f",
    event: "#f53f3f",
    text: "#4e5969",
  },
  forceScale: 10,
  maxArrowPx: 110,
};

export function createFrictionView(
  canvas: HTMLCanvasElement,
  config: FrictionThresholdConfig,
): FrictionView {
  // 让整个仿真位移占画面约 70% 宽度。
  const duration = config.endTime - config.startTime;
  const maxDisplacement =
    (config.forceGrowthRate / (6 * config.mass)) * duration ** 3;
  const usableWidth = canvas.width - 180;
  const scale = Math.max(1, usableWidth / Math.max(maxDisplacement, 1));
  const originPx = { x: 80, y: canvas.height - 120 };
  return {
    scale,
    originPx,
    groundY: originPx.y,
    toScreen(point: Vector2): Vector2 {
      return {
        x: originPx.x + point.x * scale,
        y: originPx.y - point.y * scale,
      };
    },
  };
}

function makeArrow(
  origin: Vector2,
  vector: Vector2,
  color: string,
  label: string,
  cfg: FrictionVisualConfig,
): FrictionArrow | null {
  const magnitude = Math.hypot(vector.x, vector.y);
  if (magnitude < 1e-9) return null;
  const raw = magnitude * cfg.forceScale;
  const factor = Math.min(1, cfg.maxArrowPx / raw);
  return {
    from: { ...origin },
    to: {
      x: origin.x + vector.x * cfg.forceScale * factor,
      y: origin.y - vector.y * cfg.forceScale * factor,
    },
    color,
    label,
    magnitude,
  };
}

/** 四力箭头：拉力、摩擦力、支持力、重力。数值全部来自帧数据。 */
export function buildFrictionArrows(
  view: FrictionView,
  frame: FrictionThresholdFrame,
  cfg: FrictionVisualConfig = DEFAULT_FRICTION_VISUAL_CONFIG,
): FrictionArrow[] {
  const origin = view.toScreen(frame.position);
  const arrows: FrictionArrow[] = [];
  const candidates: Array<[Vector2, string, string]> = [
    [frame.appliedForce, cfg.colors.applied, "F"],
    [frame.frictionForce.vector, cfg.colors.friction, frame.frictionForce.type === "kinetic" ? "fk" : "fs"],
    [frame.normalForce, cfg.colors.normal, "N"],
    [frame.gravityForce, cfg.colors.gravity, "mg"],
  ];
  for (const [vector, color, label] of candidates) {
    const arrow = makeArrow(origin, vector, color, label, cfg);
    if (arrow) arrows.push(arrow);
  }
  return arrows;
}

function drawArrow(ctx: CanvasRenderingContext2D, arrow: FrictionArrow): void {
  const dx = arrow.to.x - arrow.from.x;
  const dy = arrow.to.y - arrow.from.y;
  const angle = Math.atan2(dy, dx);
  const head = 8;
  ctx.beginPath();
  ctx.moveTo(arrow.from.x, arrow.from.y);
  ctx.lineTo(arrow.to.x, arrow.to.y);
  ctx.strokeStyle = arrow.color;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(arrow.to.x, arrow.to.y);
  ctx.lineTo(arrow.to.x - head * Math.cos(angle - Math.PI / 6), arrow.to.y - head * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(arrow.to.x - head * Math.cos(angle + Math.PI / 6), arrow.to.y - head * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fillStyle = arrow.color;
  ctx.fill();
  ctx.font = "12px ui-monospace, monospace";
  ctx.fillText(arrow.label, arrow.to.x + 5, arrow.to.y - 5);
}

export interface FrictionDrawOptions {
  showForces: boolean;
  showEventMarker: boolean;
  event?: FrictionThresholdEvent;
}

/** 绘制水平面动态场景。只读帧数据，不重算物理。 */
export function drawFrictionScene(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  view: FrictionView,
  frame: FrictionThresholdFrame,
  options: FrictionDrawOptions,
  cfg: FrictionVisualConfig = DEFAULT_FRICTION_VISUAL_CONFIG,
): void {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // 水平面
  ctx.beginPath();
  ctx.moveTo(24, view.groundY + 10);
  ctx.lineTo(canvas.width - 24, view.groundY + 10);
  ctx.strokeStyle = cfg.colors.ground;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.font = "12px ui-monospace, monospace";
  ctx.fillStyle = cfg.colors.text;
  ctx.fillText("x →", view.originPx.x + 4, view.groundY + 34);

  // 临界事件标记（时间轴之外，在场景里标出 tc 位置）
  if (options.showEventMarker && options.event) {
    const markerX = view.toScreen({ x: 0, y: 0 }).x;
    ctx.beginPath();
    ctx.moveTo(markerX, view.groundY - 60);
    ctx.lineTo(markerX, view.groundY + 10);
    ctx.strokeStyle = cfg.colors.event;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = cfg.colors.event;
    ctx.fillText(`SLIP_START @ ${options.event.time.toFixed(3)} s`, markerX + 6, view.groundY - 66);
  }

  // 物体
  const object = view.toScreen(frame.position);
  ctx.beginPath();
  ctx.arc(object.x, object.y, 9, 0, Math.PI * 2);
  ctx.fillStyle = cfg.colors.object;
  ctx.fill();

  // 状态文字
  ctx.font = "13px system-ui";
  ctx.fillStyle = cfg.colors.text;
  ctx.fillText(
    frame.stage === "static" ? "静止（静摩擦自适应）" : "滑动（动摩擦）",
    object.x + 14,
    object.y - 16,
  );

  if (options.showForces) {
    for (const arrow of buildFrictionArrows(view, frame, cfg)) {
      drawArrow(ctx, arrow);
    }
  }
}
