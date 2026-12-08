/**
 * 基于统一模型结构的场景绘制
 *
 * 与 legacy `staticScene` / `dynamicScene` 的区别：
 * 不假设斜面或圆弧，视图范围由实际帧轨迹 + 地面 + 原点自动适配，
 * 因此同一套代码可以画抛体、斜面、圆弧等任意配置。
 */
import type {
  ModelSceneConfig,
  ModelSimulationEvent,
  ModelSimulationResult,
  ModelVec2,
} from "../model/types.js";
import type { ModelRenderState } from "./modelFrame.js";

export interface ModelViewTransform {
  scale: number;
  origin: ModelVec2;
  toScreen(point: ModelVec2): ModelVec2;
}

export interface ModelLayerOptions {
  trail: boolean;
  velocity: boolean;
  acceleration: boolean;
  forces: boolean;
}

export const DEFAULT_MODEL_LAYERS: ModelLayerOptions = {
  trail: true,
  velocity: true,
  acceleration: true,
  forces: true,
};

export interface ModelArrowSpec {
  from: ModelVec2;
  to: ModelVec2;
  color: string;
  label: string;
  magnitude: number;
}

interface CanvasSize {
  width: number;
  height: number;
}

const MIN_SPAN = 0.5;

/**
 * 视图范围：所有帧位置 + 地面线 + 原点。
 * 单轴跨度为 0 时补最小跨度，避免除零产生 Infinity。
 */
export function buildModelViewTransform(
  config: ModelSceneConfig,
  result: ModelSimulationResult,
  canvas: CanvasSize,
  padding = 56,
): ModelViewTransform {
  const xs: number[] = [config.frame.origin.x, 0];
  const ys: number[] = [config.frame.origin.y, 0, config.environment.groundY];

  for (const frame of result.frames) {
    xs.push(frame.body.position.x);
    ys.push(frame.body.position.y);
  }
  for (const event of result.events) {
    xs.push(event.position.x);
    ys.push(event.position.y);
  }

  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const spanX = Math.max(MIN_SPAN, maxX - minX);
  const spanY = Math.max(MIN_SPAN, maxY - minY);

  const scale = Math.min(
    (canvas.width - 2 * padding) / spanX,
    (canvas.height - 2 * padding) / spanY,
  );

  // 内容在画布中居中，避免宽画布下轨迹挤在左侧
  const origin = {
    x: (canvas.width - spanX * scale) / 2 - minX * scale,
    y: (canvas.height - spanY * scale) / 2 + maxY * scale,
  };

  return {
    scale,
    origin,
    toScreen(point: ModelVec2): ModelVec2 {
      return {
        x: origin.x + scale * point.x,
        y: origin.y - scale * point.y,
      };
    },
  };
}

export function buildModelArrows(
  view: ModelViewTransform,
  frame: ModelRenderState,
  layers: ModelLayerOptions,
  maxArrowPx = 140,
): ModelArrowSpec[] {
  const origin = view.toScreen(frame.position);
  const arrows: ModelArrowSpec[] = [];

  const push = (vector: ModelVec2, scale: number, color: string, label: string) => {
    const magnitude = Math.hypot(vector.x, vector.y);
    if (magnitude < 1e-12) return;
    const rawLength = magnitude * scale;
    const factor = Math.min(1, maxArrowPx / rawLength);
    arrows.push({
      from: { ...origin },
      to: {
        x: origin.x + vector.x * scale * factor,
        y: origin.y - vector.y * scale * factor,
      },
      color,
      label,
      magnitude,
    });
  };

  if (layers.velocity) push(frame.velocity, 12, "#3370ff", "v");
  if (layers.acceleration) push(frame.acceleration, 8, "#ff8800", "a");
  if (layers.forces) {
    if (frame.forces.gravity) push(frame.forces.gravity, 4, "#f53f3f", "mg");
    if (frame.forces.normal) push(frame.forces.normal, 4, "#00b42a", "N");
    if (frame.forces.friction) push(frame.forces.friction, 4, "#86909c", "f");
  }

  return arrows;
}

export function buildModelTrail(
  view: ModelViewTransform,
  result: ModelSimulationResult,
  frameIndex: number,
): ModelVec2[] {
  const points: ModelVec2[] = [];
  for (let i = 0; i <= frameIndex && i < result.frames.length; i += 1) {
    points.push(view.toScreen(result.frames[i].body.position));
  }
  return points;
}

function line(
  ctx: CanvasRenderingContext2D,
  a: ModelVec2,
  b: ModelVec2,
  color: string,
  width: number,
): void {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function formatCoordinate(value: number): string {
  if (Math.abs(value) < 5e-4) return "0";
  return Number(value.toFixed(3)).toString();
}

/**
 * 标签绘制：越界时翻到另一侧并夹紧到画布内。
 * 事件坐标必须完整可见，不能被画布边缘裁掉。
 */
function drawLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  point: ModelVec2,
  canvas: CanvasSize,
  below = true,
): void {
  const width = ctx.measureText(text).width;
  const margin = 4;

  let x = point.x + 8;
  if (x + width > canvas.width - margin) x = point.x - 8 - width;
  if (x < margin) x = margin;

  let y = below ? point.y + 16 : point.y - 8;
  if (y > canvas.height - margin) y = point.y - 8;
  if (y < 12) y = 12;

  ctx.fillText(text, x, y);
}

function drawArrow(ctx: CanvasRenderingContext2D, arrow: ModelArrowSpec): void {
  const dx = arrow.to.x - arrow.from.x;
  const dy = arrow.to.y - arrow.from.y;
  const angle = Math.atan2(dy, dx);
  const head = 8;

  line(ctx, arrow.from, arrow.to, arrow.color, 2);

  ctx.beginPath();
  ctx.moveTo(arrow.to.x, arrow.to.y);
  ctx.lineTo(
    arrow.to.x - head * Math.cos(angle - Math.PI / 6),
    arrow.to.y - head * Math.sin(angle - Math.PI / 6),
  );
  ctx.lineTo(
    arrow.to.x - head * Math.cos(angle + Math.PI / 6),
    arrow.to.y - head * Math.sin(angle + Math.PI / 6),
  );
  ctx.closePath();
  ctx.fillStyle = arrow.color;
  ctx.fill();

  ctx.font = "12px ui-monospace, monospace";
  ctx.fillStyle = arrow.color;
  ctx.fillText(arrow.label, arrow.to.x + 5, arrow.to.y - 5);
}

/**
 * 轨道几何绘制：直线、圆弧、地面
 *
 * 通用实现，不假设一定是斜面或圆弧。世界 y 向上、屏幕 y 向下，
 * 所以圆弧角度取负，并把方向翻转为 anticlockwise。
 */
export function drawModelGeometry(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  view: ModelViewTransform,
  config: ModelSceneConfig,
  events: readonly ModelSimulationEvent[] = [],
): void {
  ctx.font = "12px ui-monospace, monospace";

  // 与事件点重合的几何端点不再重复标注，避免文字叠在一起
  const occupied = events.map((event) => event.position);
  const isOccupied = (point: ModelVec2): boolean =>
    occupied.some(
      (item) => Math.abs(item.x - point.x) < 1e-6 && Math.abs(item.y - point.y) < 1e-6,
    );

  for (const geometry of config.geometry) {
    if (geometry.kind === "line") {
      const from = view.toScreen(geometry.from);
      const to = view.toScreen(geometry.to);
      line(ctx, from, to, "#1f2329", 3);

      ctx.fillStyle = "#4e5969";
      for (const point of [geometry.from, geometry.to]) {
        if (isOccupied(point)) continue;
        drawLabel(
          ctx,
          `(${formatCoordinate(point.x)}, ${formatCoordinate(point.y)})`,
          view.toScreen(point),
          canvas,
          false,
        );
      }
    } else if (geometry.kind === "circle") {
      const center = view.toScreen(geometry.center);
      const radiusPx = geometry.radius * view.scale;

      ctx.beginPath();
      if (geometry.endAngle === undefined) {
        ctx.arc(center.x, center.y, radiusPx, 0, Math.PI * 2);
      } else {
        ctx.arc(
          center.x,
          center.y,
          radiusPx,
          -geometry.startAngle,
          -geometry.endAngle,
          true,
        );
      }
      ctx.strokeStyle = "#1f2329";
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(center.x, center.y, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = "#86909c";
      ctx.fill();

      ctx.fillStyle = "#4e5969";
      drawLabel(
        ctx,
        `(${formatCoordinate(geometry.center.x)}, ${formatCoordinate(geometry.center.y)})`,
        center,
        canvas,
        false,
      );
    }
  }
}

/** 地面线与坐标轴，原点固定在世界 (0,0) */
export function drawModelFrame(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  view: ModelViewTransform,
  config: ModelSceneConfig,
): void {
  const groundY = view.toScreen({ x: 0, y: config.environment.groundY }).y;
  line(ctx, { x: 16, y: groundY }, { x: canvas.width - 16, y: groundY }, "#d0d3d8", 2);

  const origin = view.toScreen({ x: 0, y: 0 });
  line(ctx, { x: origin.x, y: 16 }, { x: origin.x, y: canvas.height - 16 }, "#c9cdd4", 1);
  line(ctx, { x: 16, y: origin.y }, { x: canvas.width - 16, y: origin.y }, "#c9cdd4", 1);

  ctx.font = "12px ui-monospace, monospace";
  ctx.fillStyle = "#646a73";
  ctx.fillText("O", origin.x + 6, origin.y + 14);
  ctx.fillText("x", canvas.width - 24, origin.y - 8);
  ctx.fillText("y", origin.x + 8, 24);
}

/** 事件位置标注：起止坐标必须可见（outputSpec.showEventCoordinates） */
export function drawModelEvents(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  view: ModelViewTransform,
  events: readonly ModelSimulationEvent[],
): void {
  ctx.font = "12px ui-monospace, monospace";
  for (const event of events) {
    const point = view.toScreen(event.position);
    ctx.beginPath();
    ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#f53f3f";
    ctx.fill();

    const text = `(${formatCoordinate(event.position.x)}, ${formatCoordinate(event.position.y)})`;
    ctx.fillStyle = "#1f2329";
    drawLabel(ctx, text, point, canvas, true);
  }
}

export function drawModelScene(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  view: ModelViewTransform,
  result: ModelSimulationResult,
  frame: ModelRenderState,
  frameIndex: number,
  layers: ModelLayerOptions,
  events: readonly ModelSimulationEvent[] = [],
): void {
  if (layers.trail) {
    // 先画完整轨迹（虚线、浅色），保证暂停在 t=0 时也能看到运动路径
    const full: ModelVec2[] = result.frames.map((item) => view.toScreen(item.body.position));
    if (full.length > 1) {
      ctx.beginPath();
      ctx.moveTo(full[0].x, full[0].y);
      for (let i = 1; i < full.length; i += 1) ctx.lineTo(full[i].x, full[i].y);
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = "#dfe2e6";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const trail = buildModelTrail(view, result, frameIndex);
    if (trail.length > 1) {
      ctx.beginPath();
      ctx.moveTo(trail[0].x, trail[0].y);
      for (let i = 1; i < trail.length; i += 1) ctx.lineTo(trail[i].x, trail[i].y);
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  drawModelEvents(ctx, canvas, view, events);

  const object = view.toScreen(frame.position);
  ctx.beginPath();
  ctx.arc(object.x, object.y, 8, 0, Math.PI * 2);
  ctx.fillStyle = "#3370ff";
  ctx.fill();

  for (const arrow of buildModelArrows(view, frame, layers)) {
    drawArrow(ctx, arrow);
  }
}
