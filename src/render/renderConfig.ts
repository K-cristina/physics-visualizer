import type { StageName } from "../physics/types.js";
import type { PhysicsScene, Vector2 } from "../scene/types.js";

export interface ArrowStyle {
  scale: number;
  color: string;
  label: string;
}

export interface RenderConfig {
  labels: {
    initial(point: Vector2): string;
    entry(point: Vector2): string;
    center(point: Vector2): string;
  };
  colors: {
    axes: string;
    axisTip: string;
    axisText: string;
    track: string;
    ground: string;
    labelText: string;
    labelDot: string;
    trail: string;
    object: string;
  };
  arrowStyles: {
    velocity: ArrowStyle;
    acceleration: ArrowStyle;
    gravity: ArrowStyle;
    normal: ArrowStyle;
    friction: ArrowStyle;
  };
  maxArrowPx: number;
  allowedSpeeds: number[];
  stageLabels: Record<StageName, string>;
  eventLabels: Record<string, string>;
}

function formatCoordinate(value: number, digits = 3): string {
  if (Math.abs(value) < 0.5 * 10 ** -digits) return "0";
  return Number(value.toFixed(digits)).toString();
}

export function defaultStaticLabels(scene: PhysicsScene): {
  initial: string;
  entry: string;
  center: string;
} {
  const { derived, circularTrack } = scene;
  return {
    initial: `Pi (${formatCoordinate(derived.inclineStart.x)}, ${formatCoordinate(derived.inclineStart.y)})`,
    entry: `P0 (${formatCoordinate(derived.inclineEnd.x)}, ${formatCoordinate(derived.inclineEnd.y)})`,
    center: `C (${formatCoordinate(circularTrack.center.x)}, ${formatCoordinate(circularTrack.center.y)})`,
  };
}

export const DEFAULT_RENDER_CONFIG: RenderConfig = {
  labels: {
    initial: (point) => `Pi (${formatCoordinate(point.x)}, ${formatCoordinate(point.y)})`,
    entry: (point) => `P0 (${formatCoordinate(point.x)}, ${formatCoordinate(point.y)})`,
    center: (point) => `C (${formatCoordinate(point.x)}, ${formatCoordinate(point.y)})`,
  },
  colors: {
    axes: "#c9cdd4",
    axisTip: "#8f959e",
    axisText: "#646a73",
    track: "#1f2329",
    ground: "#d0d3d8",
    labelText: "#4e5969",
    labelDot: "#86909c",
    trail: "#94a3b8",
    object: "#3370ff",
  },
  arrowStyles: {
    velocity: { scale: 12, color: "#3370ff", label: "v" },
    acceleration: { scale: 8, color: "#ff8800", label: "a" },
    gravity: { scale: 4, color: "#f53f3f", label: "mg" },
    normal: { scale: 4, color: "#00b42a", label: "N" },
    friction: { scale: 4, color: "#86909c", label: "f" },
  },
  maxArrowPx: 140,
  allowedSpeeds: [0.5, 1, 2],
  stageLabels: {
    incline: "斜面下滑",
    circular: "圆弧运动",
    projectile: "抛体运动",
    landed: "已落地",
    settled: "已沿轨道滑回",
  },
  eventLabels: {
    ENTER_CIRCULAR_TRACK: "入弧",
    DETACH_TRACK: "脱离",
    RECONTACT_TRACK: "撞回",
    EXIT_TRACK_END: "滑回终点",
    LANDING: "落地",
  },
};
