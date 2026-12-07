import type { Vector2 } from "../scene/types.js";
import type { SimulationResult } from "../physics/types.js";
import type { ViewTransform } from "../scene/types.js";
import type { RenderState } from "./frameInterpolation.js";
import { DEFAULT_RENDER_CONFIG, type ArrowStyle, type RenderConfig } from "./renderConfig.js";

export interface LayerOptions {
  trail: boolean;
  velocity: boolean;
  acceleration: boolean;
  forces: boolean;
}

export interface ArrowSpec {
  from: Vector2;
  to: Vector2;
  color: string;
  label: string;
  magnitude: number;
}

export const DEFAULT_LAYERS: LayerOptions = {
  trail: true,
  velocity: true,
  acceleration: true,
  forces: true,
};

function makeArrow(
  origin: Vector2,
  vector: Vector2,
  style: ArrowStyle,
  maxArrowPx: number,
): ArrowSpec | null {
  const magnitude = Math.hypot(vector.x, vector.y);
  if (magnitude < 1e-12) return null;

  const rawLength = magnitude * style.scale;
  const factor = Math.min(1, maxArrowPx / rawLength);
  return {
    from: { ...origin },
    to: {
      x: origin.x + vector.x * style.scale * factor,
      y: origin.y - vector.y * style.scale * factor,
    },
    color: style.color,
    label: style.label,
    magnitude,
  };
}

export function buildArrows(
  view: ViewTransform,
  frame: RenderState,
  layers: LayerOptions,
  config: RenderConfig = DEFAULT_RENDER_CONFIG,
): ArrowSpec[] {
  const origin = view.toScreen(frame.position);
  const arrows: ArrowSpec[] = [];
  const styles = config.arrowStyles;

  if (layers.velocity) {
    const arrow = makeArrow(
      origin,
      frame.velocity,
      styles.velocity,
      config.maxArrowPx,
    );
    if (arrow) arrows.push(arrow);
  }

  if (layers.acceleration) {
    const arrow = makeArrow(
      origin,
      frame.acceleration,
      styles.acceleration,
      config.maxArrowPx,
    );
    if (arrow) arrows.push(arrow);
  }

  if (layers.forces) {
    const gravity = makeArrow(
      origin,
      frame.forces.gravity,
      styles.gravity,
      config.maxArrowPx,
    );
    if (gravity) arrows.push(gravity);

    if (frame.forces.normal) {
      const normal = makeArrow(
        origin,
        frame.forces.normal,
        styles.normal,
        config.maxArrowPx,
      );
      if (normal) arrows.push(normal);
    }

    if (frame.forces.friction) {
      const friction = makeArrow(
        origin,
        frame.forces.friction,
        styles.friction,
        config.maxArrowPx,
      );
      if (friction) arrows.push(friction);
    }
  }

  return arrows;
}

export function buildTrail(
  view: ViewTransform,
  result: SimulationResult,
  frameIndex: number,
): Vector2[] {
  const points: Vector2[] = [];
  for (let i = 0; i <= frameIndex; i += 1) {
    points.push(view.toScreen(result.frames[i].position));
  }
  return points;
}

function drawArrow(ctx: CanvasRenderingContext2D, arrow: ArrowSpec): void {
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
  ctx.fillText(arrow.label, arrow.to.x + 5, arrow.to.y - 5);
}

export function drawDynamicScene(
  ctx: CanvasRenderingContext2D,
  view: ViewTransform,
  result: SimulationResult,
  frame: RenderState,
  frameIndex: number,
  layers: LayerOptions,
  config: RenderConfig = DEFAULT_RENDER_CONFIG,
): void {
  if (layers.trail) {
    const trail = buildTrail(view, result, frameIndex);
    if (trail.length > 1) {
      ctx.beginPath();
      ctx.moveTo(trail[0].x, trail[0].y);
      for (let i = 1; i < trail.length; i += 1) {
        ctx.lineTo(trail[i].x, trail[i].y);
      }
      ctx.strokeStyle = config.colors.trail;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  const object = view.toScreen(frame.position);
  ctx.beginPath();
  ctx.arc(object.x, object.y, 8, 0, Math.PI * 2);
  ctx.fillStyle = config.colors.object;
  ctx.fill();

  for (const arrow of buildArrows(view, frame, layers, config)) {
    drawArrow(ctx, arrow);
  }
}
