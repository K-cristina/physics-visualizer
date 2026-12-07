import type { PhysicsScene, StaticDrawPlan, Vector2, ViewTransform } from "../scene/types.js";
import { DEFAULT_RENDER_CONFIG, type RenderConfig } from "./renderConfig.js";

interface CanvasSize {
  width: number;
  height: number;
}

function arcBoundaryPoints(
  scene: PhysicsScene,
  startTheta: number,
  endTheta: number,
): Vector2[] {
  const { center, radius } = scene.circularTrack;
  const lo = Math.min(startTheta, endTheta);
  const hi = Math.max(startTheta, endTheta);
  const candidates = [startTheta, endTheta, -Math.PI / 2, 0, Math.PI / 2, Math.PI];

  return candidates
    .filter((theta) => theta >= lo - 1e-12 && theta <= hi + 1e-12)
    .map((theta) => ({
      x: center.x + radius * Math.cos(theta),
      y: center.y + radius * Math.sin(theta),
    }));
}

export function buildViewTransform(
  scene: PhysicsScene,
  canvas: CanvasSize,
  padding = 48,
): ViewTransform {
  const { derived, circularTrack, environment } = scene;
  const arcPoints = arcBoundaryPoints(
    scene,
    circularTrack.startAngle,
    derived.displayEndAngle,
  );
  const worldPoints = [
    derived.inclineStart,
    derived.inclineEnd,
    ...arcPoints,
    { x: 0, y: environment.groundY },
  ];

  const minX = Math.min(...worldPoints.map((p) => p.x));
  const maxX = Math.max(...worldPoints.map((p) => p.x));
  const minY = Math.min(...worldPoints.map((p) => p.y));
  const maxY = Math.max(...worldPoints.map((p) => p.y));

  const scale = Math.min(
    (canvas.width - 2 * padding) / (maxX - minX),
    (canvas.height - 2 * padding) / (maxY - minY),
  );
  const origin = {
    x: padding - minX * scale,
    y: padding + maxY * scale,
  };

  return {
    scale,
    origin,
    toScreen(point: Vector2): Vector2 {
      return {
        x: origin.x + scale * point.x,
        y: origin.y - scale * point.y,
      };
    },
  };
}

export function buildStaticDrawPlan(
  scene: PhysicsScene,
  canvas: CanvasSize,
  padding = 48,
  config: RenderConfig = DEFAULT_RENDER_CONFIG,
): StaticDrawPlan {
  const view = buildViewTransform(scene, canvas, padding);
  const { derived, circularTrack, environment } = scene;
  const toScreen = view.toScreen;

  const startCanvasAngle = -circularTrack.startAngle;
  const endCanvasAngle = -derived.displayEndAngle;

  return {
    view,
    incline: {
      from: toScreen(derived.inclineStart),
      to: toScreen(derived.inclineEnd),
    },
    arc: {
      center: toScreen(circularTrack.center),
      radiusPx: circularTrack.radius * view.scale,
      startCanvasAngle,
      endCanvasAngle,
      anticlockwise: true,
    },
    groundScreenY: toScreen({ x: 0, y: environment.groundY }).y,
    objectStart: toScreen(derived.inclineStart),
    axes: {
      origin: toScreen({ x: 0, y: 0 }),
      xEnd: toScreen({ x: 1, y: 0 }),
      yEnd: toScreen({ x: 0, y: 1 }),
    },
    labels: [
      {
        point: toScreen(derived.inclineStart),
        text: config.labels.initial(derived.inclineStart),
      },
      {
        point: toScreen(derived.inclineEnd),
        text: config.labels.entry(derived.inclineEnd),
      },
      {
        point: toScreen(circularTrack.center),
        text: config.labels.center(circularTrack.center),
      },
    ],
  };
}
