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
  // P2-004-001 反馈：把物体轨迹与地面线放进画布中央观察安全区。
  // 起点位于 35% 宽度，整段位移约占 30% 宽度，终点落在 65% 宽度，
  // 避免与四角 HUD 相撞；地面线置于 58% 高度，物体与箭头保持居中可读。
  const duration = config.endTime - config.startTime;
  const maxDisplacement =
    (config.forceGrowthRate / (6 * config.mass)) * duration ** 3;
  const usableWidth = canvas.width * 0.3;
  const scale = Math.max(1, usableWidth / Math.max(maxDisplacement, 1));
  const originPx = { x: canvas.width * 0.35, y: canvas.height * 0.58 };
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

/**
 * 整帧统一力箭头比例尺（px/N）。
 *
 * 先取该帧四个力中的最大幅值，再让最大力恰好落在 maxArrowPx 上限之内；
 * 所有力共用同一个系数，因此任意两个箭头的长度比恒等于其幅值比。
 * 绝不对单个箭头单独截断——那会破坏任意两个力之间的真实大小关系。
 */
export function computeFrameForceScale(
  frame: FrictionThresholdFrame,
  cfg: FrictionVisualConfig = DEFAULT_FRICTION_VISUAL_CONFIG,
): number {
  const magnitudes = [
    Math.hypot(frame.appliedForce.x, frame.appliedForce.y),
    Math.hypot(frame.frictionForce.vector.x, frame.frictionForce.vector.y),
    Math.hypot(frame.normalForce.x, frame.normalForce.y),
    Math.hypot(frame.gravityForce.x, frame.gravityForce.y),
  ];
  const maxMagnitude = Math.max(...magnitudes);
  if (!Number.isFinite(maxMagnitude) || maxMagnitude <= 1e-9) {
    return cfg.forceScale;
  }
  return Math.min(cfg.forceScale, cfg.maxArrowPx / maxMagnitude);
}

function makeArrow(
  origin: Vector2,
  vector: Vector2,
  color: string,
  label: string,
  scale: number,
): FrictionArrow | null {
  const magnitude = Math.hypot(vector.x, vector.y);
  if (magnitude < 1e-9) return null;
  return {
    from: { ...origin },
    to: {
      x: origin.x + vector.x * scale,
      y: origin.y - vector.y * scale,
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
  const scale = computeFrameForceScale(frame, cfg);
  const arrows: FrictionArrow[] = [];
  const candidates: Array<[Vector2, string, string]> = [
    [frame.appliedForce, cfg.colors.applied, "F"],
    [frame.frictionForce.vector, cfg.colors.friction, frame.frictionForce.type === "kinetic" ? "fk" : "fs"],
    [frame.normalForce, cfg.colors.normal, "N"],
    [frame.gravityForce, cfg.colors.gravity, "mg"],
  ];
  for (const [vector, color, label] of candidates) {
    const arrow = makeArrow(origin, vector, color, label, scale);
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

/**
 * 场景内事件注记文案。集中于此便于测试，确保措辞始终声明「时间刻度、
 * 非空间障碍」，避免把事件误读为场景中的竖线障碍。
 */
export function frictionEventAnnotation(
  event: FrictionThresholdEvent,
): { primary: string; secondary: string } {
  return {
    primary: `时间轴事件  SLIP_START @ ${event.time.toFixed(3)} s`,
    secondary: "此标记为时间刻度，不是空间障碍；物体位置见蓝色圆点",
  };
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

  // P2-004-001：事件语义由 A 内四角 HUD 承载，Canvas 不再在左上角 HUD 下方绘制注记，
  // 保留中央观察区干净；临界位置仍由跟随物体的高亮圈标识（见下）。

  // 物体（空间位置完全由帧数据决定）
  const object = view.toScreen(frame.position);
  ctx.beginPath();
  ctx.arc(object.x, object.y, 9, 0, Math.PI * 2);
  ctx.fillStyle = cfg.colors.object;
  ctx.fill();

  // 事件帧：用一圈高亮强调「事件发生时的物体位置」，与上方时间注记区分。
  // 高亮跟随物体，不固定在任何固定 x 坐标上。
  if (options.showEventMarker && frame.isEventBoundary) {
    ctx.beginPath();
    ctx.arc(object.x, object.y, 14, 0, Math.PI * 2);
    ctx.strokeStyle = cfg.colors.event;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = cfg.colors.event;
    ctx.font = "11px ui-monospace, monospace";
    ctx.fillText("事件发生位置", object.x + 16, object.y + 4);
  }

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
