import type {
  ModelContext,
  ModelEventDef,
  ModelEventModel,
  ModelVec2,
} from "./types.js";
import { circleResidual } from "./constraints.js";
import { circleNormalScalarFor } from "./forces.js";
import { locateEventTime } from "./eventSystem.js";

const TIME_EPS = 1e-12;
const DOMAIN_EPS = 1e-9;

function geometryIdForEvent(
  ctx: ModelContext,
  eventId: string,
  fallback: string,
): string {
  return (
    ctx.scene.events.find((event) => event.id === eventId)?.geometryId ?? fallback
  );
}

function stageGeometryId(
  ctx: ModelContext,
  stageId: string,
  fallback: string,
): string {
  return (
    ctx.scene.stageGraph.find((stage) => stage.id === stageId)?.geometryId ??
    fallback
  );
}

function sideForGeometry(ctx: ModelContext, geometryId: string): string {
  return (
    ctx.scene.constraints.find((constraint) => constraint.geometryId === geometryId)
      ?.side ?? "unilateral-inner"
  );
}

function dot(a: ModelVec2, b: ModelVec2): number {
  return a.x * b.x + a.y * b.y;
}

function scale(v: ModelVec2, factor: number): ModelVec2 {
  return { x: v.x * factor, y: v.y * factor };
}

function lineGeometry(ctx: ModelContext, id: string) {
  const geometry = ctx.geometry[id];
  if (!geometry || geometry.kind !== "line") {
    throw new Error(`几何 ${id} 不是直线`);
  }
  return geometry;
}

function circleGeometry(ctx: ModelContext, id: string) {
  const geometry = ctx.geometry[id];
  if (!geometry || geometry.kind !== "circle") {
    throw new Error(`几何 ${id} 不是圆弧`);
  }
  return geometry;
}

function thetaFromPosition(ctx: ModelContext, geometryId: string): number {
  const circle = circleGeometry(ctx, geometryId);
  return Math.atan2(
    ctx.state.body.position.y - circle.center.y,
    ctx.state.body.position.x - circle.center.x,
  );
}

function withinTrack(ctx: ModelContext, geometryId: string, theta: number): boolean {
  const circle = circleGeometry(ctx, geometryId);
  return (
    theta >= circle.startAngle - DOMAIN_EPS &&
    (circle.endAngle === undefined || theta <= circle.endAngle + DOMAIN_EPS)
  );
}

function landingTime(ctx: ModelContext): number {
  const { t, y0, vy0 } = ctx.q;
  if (t === undefined || y0 === undefined || vy0 === undefined) {
    return Number.POSITIVE_INFINITY;
  }
  const g = ctx.scene.environment.gravity;
  const height = y0 - ctx.scene.environment.groundY;
  const discriminant = vy0 * vy0 + 2 * g * height;
  if (discriminant < 0) return Number.POSITIVE_INFINITY;
  return (vy0 + Math.sqrt(discriminant)) / g;
}

function hasCircle(ctx: ModelContext, id: string): boolean {
  return ctx.geometry[id]?.kind === "circle";
}

export const enterCircularEvent: ModelEventModel = {
  id: "event.enterCircular",
  type: "ENTER_CIRCULAR_TRACK",
  priority: 10,
  fromStages: ["incline"],
  rebuildNextStage: true,
  guard: (ctx) => {
    const geometryId = geometryIdForEvent(
      ctx,
      "event.enterCircular",
      "geometry.circularTrack",
    );
    return ctx.state.stageId === "incline" && hasCircle(ctx, geometryId);
  },
  condition: (ctx) => {
    const line = lineGeometry(
      ctx,
      stageGeometryId(ctx, "incline", "geometry.incline"),
    );
    const length = Math.hypot(line.to.x - line.from.x, line.to.y - line.from.y);
    return (ctx.q.s ?? 0) >= length - DOMAIN_EPS;
  },
  locate: (probe, h) => locateEventTime(probe, h),
  estimateTime: (ctx) => {
    const line = lineGeometry(
      ctx,
      stageGeometryId(ctx, "incline", "geometry.incline"),
    );
    const length = Math.hypot(line.to.x - line.from.x, line.to.y - line.from.y);
    const v = ctx.q.v ?? 0;
    return v > 1e-12 ? (length - (ctx.q.s ?? 0)) / v : Number.POSITIVE_INFINITY;
  },
  action: () => ({
    activeConstraints: {
      activate: ["constraint.circular"],
      deactivate: ["constraint.incline"],
    },
    stageId: "circular",
  }),
};

export const detachTrackEvent: ModelEventModel = {
  id: "event.detach",
  type: "DETACH_TRACK",
  priority: 30,
  fromStages: ["circular"],
  rebuildNextStage: true,
  guard: (ctx) => {
    const geometryId = geometryIdForEvent(
      ctx,
      "event.detach",
      "geometry.circularTrack",
    );
    return ctx.state.stageId === "circular" && hasCircle(ctx, geometryId);
  },
  condition: (ctx) => {
    const previous = ctx.previous;
    if (!previous || previous.q.dir !== 1 || !(previous.q.N > 0)) return false;
    const geometryId = geometryIdForEvent(
      ctx,
      "event.detach",
      "geometry.circularTrack",
    );
    const theta = ctx.q.theta ?? thetaFromPosition(ctx, geometryId);
    return (
      circleNormalScalarFor(ctx, geometryId, sideForGeometry(ctx, geometryId)) <= 0 &&
      Math.sin(theta) > 0
    );
  },
  locate: (probe, h) => locateEventTime(probe, h),
  locateCondition: (ctx) => {
    const geometryId = geometryIdForEvent(
      ctx,
      "event.detach",
      "geometry.circularTrack",
    );
    return (
      (ctx.q.N ?? 0) <= 0 &&
      circleNormalScalarFor(ctx, geometryId, sideForGeometry(ctx, geometryId)) <= 0
    );
  },
  action: () => ({
    activeConstraints: { deactivate: ["constraint.circular"] },
    stageId: "projectile",
    scalars: { N: 0 },
    forces: { normal: { x: 0, y: 0 } },
  }),
};

export const recontactTrackEvent: ModelEventModel = {
  id: "event.recontact",
  type: "RECONTACT_TRACK",
  priority: 40,
  fromStages: ["projectile"],
  rebuildNextStage: true,
  guard: (ctx) => {
    const geometryId = geometryIdForEvent(
      ctx,
      "event.recontact",
      "geometry.circularTrack",
    );
    return ctx.state.stageId === "projectile" && hasCircle(ctx, geometryId);
  },
  condition: (ctx) => {
    const previous = ctx.previous;
    if (!previous || (previous.q.t ?? 0) <= 1e-9) return false;

    const geometryId = geometryIdForEvent(
      ctx,
      "event.recontact",
      "geometry.circularTrack",
    );
    const circle = circleGeometry(ctx, geometryId);
    const previousResidual = circleResidual(
      previous.state.body.position,
      circle.center,
      circle.radius,
    );
    const currentResidual = circleResidual(
      ctx.state.body.position,
      circle.center,
      circle.radius,
    );
    const theta = Math.atan2(
      ctx.state.body.position.y - circle.center.y,
      ctx.state.body.position.x - circle.center.x,
    );
    return (
      previousResidual < -DOMAIN_EPS &&
      currentResidual >= -DOMAIN_EPS &&
      withinTrack(ctx, geometryId, theta)
    );
  },
  locate: (probe, h) => locateEventTime(probe, h),
  locateCondition: (ctx, previous) => {
    const geometryId = geometryIdForEvent(
      ctx,
      "event.recontact",
      "geometry.circularTrack",
    );
    const circle = circleGeometry(ctx, geometryId);
    const wasInside =
      circleResidual(previous.state.body.position, circle.center, circle.radius) <
      0;
    if (!wasInside) return false;
    return (
      circleResidual(ctx.state.body.position, circle.center, circle.radius) >= 0
    );
  },
  action: (ctx) => {
    const geometryId = geometryIdForEvent(
      ctx,
      "event.recontact",
      "geometry.circularTrack",
    );
    const theta = thetaFromPosition(ctx, geometryId);
    const tangent = { x: -Math.sin(theta), y: Math.cos(theta) };
    const tangential = dot(ctx.state.body.velocity, tangent);
    return {
      velocity: scale(tangent, tangential),
      activeConstraints: { activate: ["constraint.circular"] },
      stageId: "circular",
      scalars: { dir: tangential >= 0 ? 1 : -1 },
    };
  },
};

export const exitTrackEndEvent: ModelEventModel = {
  id: "event.exitTrackEnd",
  type: "EXIT_TRACK_END",
  priority: 20,
  fromStages: ["circular"],
  guard: (ctx) => ctx.state.stageId === "circular",
  condition: (ctx) => {
    const geometryId = geometryIdForEvent(
      ctx,
      "event.exitTrackEnd",
      "geometry.circularTrack",
    );
    const circle = circleGeometry(ctx, geometryId);
    const theta = ctx.q.theta ?? thetaFromPosition(ctx, geometryId);
    const dir = ctx.q.dir ?? 1;
    if (dir === 1) {
      return (
        circle.endAngle !== undefined && theta >= circle.endAngle - TIME_EPS
      );
    }
    return theta <= circle.startAngle + TIME_EPS;
  },
  locate: (probe, h) => locateEventTime(probe, h),
  estimateTime: (ctx) => {
    const geometryId = geometryIdForEvent(
      ctx,
      "event.exitTrackEnd",
      "geometry.circularTrack",
    );
    const circle = circleGeometry(ctx, geometryId);
    const v = ctx.q.v ?? 0;
    const theta = ctx.q.theta ?? thetaFromPosition(ctx, geometryId);
    const dir = ctx.q.dir ?? 1;
    if (v <= 1e-12) return Number.POSITIVE_INFINITY;
    if (dir === 1) {
      if (circle.endAngle === undefined) return Number.POSITIVE_INFINITY;
      const remaining = circle.endAngle - theta;
      return remaining <= 0 ? 0 : (remaining * circle.radius) / v;
    }
    const remaining = theta - circle.startAngle;
    return remaining <= 0 ? 0 : (remaining * circle.radius) / v;
  },
  action: () => ({ stageId: "settled", terminate: true }),
};

export const landingEvent: ModelEventModel = {
  id: "event.landing",
  type: "LANDING",
  priority: 21,
  fromStages: ["projectile"],
  guard: (ctx) => ctx.state.stageId === "projectile",
  condition: (ctx) => (ctx.q.t ?? 0) >= landingTime(ctx) - TIME_EPS,
  locate: (probe, h) => locateEventTime(probe, h),
  estimateTime: (ctx) => {
    const tLand = landingTime(ctx);
    return Number.isFinite(tLand) ? tLand - (ctx.q.t ?? 0) : tLand;
  },
  action: (ctx) => ({
    position: {
      x: ctx.state.body.position.x,
      y: ctx.scene.environment.groundY,
    },
    stageId: "landed",
    terminate: true,
  }),
};

export const MODEL_EVENTS: ModelEventModel[] = [
  enterCircularEvent,
  detachTrackEvent,
  recontactTrackEvent,
  exitTrackEndEvent,
  landingEvent,
];

export interface ModelEventRegistry {
  get(id: string): ModelEventModel | undefined;
  all(): ModelEventModel[];
  forStage(stageId: string): ModelEventModel[];
}

const MODEL_EVENT_BY_ID = new Map(MODEL_EVENTS.map((event) => [event.id, event]));

function isEventModel(
  value: ModelEventDef | ModelEventModel,
): value is ModelEventModel {
  return typeof (value as ModelEventModel).guard === "function";
}

function resolveEventModel(def: ModelEventDef): ModelEventModel | undefined {
  const base = MODEL_EVENT_BY_ID.get(def.id);
  if (!base) return undefined;
  return {
    ...base,
    priority: def.priority ?? base.priority,
    fromStages: def.fromStages ?? base.fromStages,
  };
}

export function createEventRegistry(
  source: ModelEventDef[] | ModelEventModel[] = MODEL_EVENTS,
): ModelEventRegistry {
  const events = source
    .map((item) => (isEventModel(item) ? item : resolveEventModel(item)))
    .filter((event): event is ModelEventModel => event !== undefined);
  const byId = new Map(events.map((event) => [event.id, event]));
  return {
    get(id: string): ModelEventModel | undefined {
      return byId.get(id);
    },
    all(): ModelEventModel[] {
      return [...events];
    },
    forStage(stageId: string): ModelEventModel[] {
      return events.filter((event) => event.fromStages.includes(stageId));
    },
  };
}
