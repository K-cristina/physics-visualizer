import type { Vector2 } from "../scene/types.js";
import type { SimulationResult } from "../physics/types.js";
import type { ViewTransform } from "../scene/types.js";
import type { RenderState } from "./frameInterpolation.js";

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

const VELOCITY_SCALE = 12;
const ACCELERATION_SCALE = 8;
const FORCE_SCALE = 4;
const MAX_ARROW_PX = 140;

function makeArrow(
  origin: Vector2,
  vector: Vector2,
  scale: number,
  color: string,
  label: string,
): ArrowSpec | null {
  const magnitude = Math.hypot(vector.x, vector.y);
  if (magnitude < 1e-12) return null;

  const rawLength = magnitude * scale;
  const factor = Math.min(1, MAX_ARROW_PX / rawLength);
  return {
    from: { ...origin },
    to: {
      x: origin.x + vector.x * scale * factor,
      y: origin.y - vector.y * scale * factor,
    },
    color,
    label,
    magnitude,
  };
}

export function buildArrows(
  view: ViewTransform,
  frame: RenderState,
  layers: LayerOptions,
): ArrowSpec[] {
  const origin = view.toScreen(frame.position);
  const arrows: ArrowSpec[] = [];

  if (layers.velocity) {
    const arrow = makeArrow(
      origin,
      frame.velocity,
      VELOCITY_SCALE,
      "#3370ff",
      "v",
    );
    if (arrow) arrows.push(arrow);
  }

  if (layers.acceleration) {
    const arrow = makeArrow(
      origin,
      frame.acceleration,
      ACCELERATION_SCALE,
      "#ff8800",
      "a",
    );
    if (arrow) arrows.push(arrow);
  }

  if (layers.forces) {
    const gravity = makeArrow(
      origin,
      frame.forces.gravity,
      FORCE_SCALE,
      "#f53f3f",
      "mg",
    );
    if (gravity) arrows.push(gravity);

    if (frame.forces.normal) {
      const normal = makeArrow(
        origin,
        frame.forces.normal,
        FORCE_SCALE,
        "#00b42a",
        "N",
      );
      if (normal) arrows.push(normal);
    }

    if (frame.forces.friction) {
      const friction = makeArrow(
        origin,
        frame.forces.friction,
        FORCE_SCALE,
        "#86909c",
        "f",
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
): void {
  if (layers.trail) {
    const trail = buildTrail(view, result, frameIndex);
    if (trail.length > 1) {
      ctx.beginPath();
      ctx.moveTo(trail[0].x, trail[0].y);
      for (let i = 1; i < trail.length; i += 1) {
        ctx.lineTo(trail[i].x, trail[i].y);
      }
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  const object = view.toScreen(frame.position);
  ctx.beginPath();
  ctx.arc(object.x, object.y, 8, 0, Math.PI * 2);
  ctx.fillStyle = "#3370ff";
  ctx.fill();

  for (const arrow of buildArrows(view, frame, layers)) {
    drawArrow(ctx, arrow);
  }
}
