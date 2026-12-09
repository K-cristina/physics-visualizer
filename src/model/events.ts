import type {
  ModelBody,
  ModelContext,
  ModelEventDef,
  ModelPhysicsState,
  ModelEventModel,
  ModelVec2,
} from "./types.js";
import { circleResidual, lineResidual } from "./constraints.js";
import { contactBodyIds, unitAxis } from "./contact.js";
import { circleNormalScalarFor, springDeformation } from "./forces.js";
import { springEquilibriumDeformation } from "./motions.js";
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

function eventDef(ctx: ModelContext, eventId: string) {
  return ctx.scene.events.find((event) => event.id === eventId);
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

function surfaceResidual(
  ctx: ModelContext,
  geometryId: string,
  point: ModelVec2,
): number {
  const geometry = ctx.geometry[geometryId];
  if (!geometry) throw new Error(`场景缺少几何 ${geometryId}`);
  if (geometry.kind === "line") {
    return lineResidual(point, geometry.from, geometry.normal);
  }
  if (geometry.kind === "ground") {
    return point.y - geometry.y;
  }
  if (geometry.kind === "vertical_plane") {
    const normal = geometry.normal ?? { x: 1, y: 0 };
    return normal.x * (point.x - geometry.x) + normal.y * point.y;
  }
  if (geometry.kind === "circle") {
    return circleResidual(point, geometry.center, geometry.radius);
  }
  if (geometry.kind === "spring") {
    return springDeformation(point, geometry);
  }
  throw new Error(`几何 ${geometryId} 不支持到达面判定`);
}

function crossesSurface(
  ctx: ModelContext,
  previous: { state: { body: { position: ModelVec2 } } },
  geometryId: string,
): boolean {
  const before = surfaceResidual(ctx, geometryId, previous.state.body.position);
  const now = surfaceResidual(ctx, geometryId, ctx.state.body.position);
  if (Math.abs(before) <= DOMAIN_EPS) return false;
  return (
    (before > DOMAIN_EPS && now <= DOMAIN_EPS) ||
    (before < -DOMAIN_EPS && now >= -DOMAIN_EPS)
  );
}

function dot(a: ModelVec2, b: ModelVec2): number {
  return a.x * b.x + a.y * b.y;
}

function scale(v: ModelVec2, factor: number): ModelVec2 {
  return { x: v.x * factor, y: v.y * factor };
}

function add(a: ModelVec2, b: ModelVec2): ModelVec2 {
  return { x: a.x + b.x, y: a.y + b.y };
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
    if (!previous || !(previous.q.N > 0)) return false;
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
  action: (ctx) => ({
    activeConstraints: { deactivate: ["constraint.circular"] },
    stageId: eventDef(ctx, "event.detach")?.nextStageId ?? "projectile",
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

export const turningPointEvent: ModelEventModel = {
  id: "event.turningPoint",
  type: "TURNING_POINT",
  priority: 35,
  fromStages: ["circular", "incline"],
  locate: (probe, h) => locateEventTime(probe, h),
  guard: (ctx) => ctx.state.stageId === "circular" || ctx.state.stageId === "incline",
  condition: (ctx) => {
    const previous = ctx.previous;
    if (!previous) return false;
    const before = previous.q.v ?? 0;
    const now = ctx.q.v ?? 0;
    if (!(before > 1e-9) || now > 1e-9) return false;
    return ctx.state.stageId !== "circular" || (ctx.q.N ?? 0) > 0;
  },
  locateCondition: (ctx, previous) => {
    const before = previous.q.v ?? 0;
    const now = ctx.q.v ?? 0;
    return before > 1e-9 && now <= 1e-9;
  },
  action: (ctx) => {
    const dir = ctx.q.dir === -1 ? -1 : 1;
    return {
      q: { v: 0, dir: -dir },
      velocity: { x: -ctx.state.body.velocity.x, y: -ctx.state.body.velocity.y },
      stageId: eventDef(ctx, "event.turningPoint")?.nextStageId ?? ctx.state.stageId,
    };
  },
};

export const reachSurfaceEvent: ModelEventModel = {
  id: "event.reachSurface",
  type: "REACH_SURFACE",
  priority: 25,
  fromStages: ["projectile"],
  guard: (ctx) => {
    const geometryId = eventDef(ctx, "event.reachSurface")?.geometryId;
    return geometryId !== undefined && ctx.geometry[geometryId] !== undefined;
  },
  condition: (ctx) => {
    const previous = ctx.previous;
    const geometryId = eventDef(ctx, "event.reachSurface")?.geometryId;
    if (!previous || !geometryId) return false;
    return crossesSurface(ctx, previous, geometryId);
  },
  locate: (probe, h) => locateEventTime(probe, h),
  locateCondition: (ctx, previous) => {
    const geometryId = eventDef(ctx, "event.reachSurface")?.geometryId;
    if (!geometryId) return false;
    return crossesSurface(ctx, previous, geometryId);
  },
  action: (ctx) => ({
    stageId:
      eventDef(ctx, "event.reachSurface")?.nextStageId ?? "landed",
    terminate: true,
  }),
};

function springGeometryId(
  ctx: ModelContext,
  eventId: string,
  fallback = "geometry.spring",
): string {
  return geometryIdForEvent(ctx, eventId, fallback);
}

function isSpringGeometry(ctx: ModelContext, geometryId: string): boolean {
  return ctx.geometry[geometryId]?.kind === "spring";
}

function isSpringStage(ctx: ModelContext): boolean {
  return (
    ctx.scene.stageGraph.find((stage) => stage.id === ctx.state.stageId)
      ?.motionId === "motion.spring"
  );
}

function springConstraintIds(ctx: ModelContext, geometryId: string): string[] {
  return ctx.scene.constraints
    .filter((constraint) => constraint.geometryId === geometryId)
    .map((constraint) => constraint.id);
}

function deformationAt(
  ctx: ModelContext,
  state: ModelContext["state"],
  geometryId: string,
): number {
  const geometry = ctx.geometry[geometryId];
  if (!geometry || geometry.kind !== "spring") return Number.NaN;
  return springDeformation(state.body.position, geometry);
}

/** 自由落体/平动中首次接触弹簧原长端。 */
export const springContactEvent: ModelEventModel = {
  id: "event.springContact",
  type: "SPRING_CONTACT",
  priority: 26,
  fromStages: ["projectile", "free_fall"],
  rebuildNextStage: true,
  guard: (ctx) =>
    isSpringGeometry(ctx, springGeometryId(ctx, "event.springContact")),
  condition: (ctx) => {
    const previous = ctx.previous;
    if (!previous) return false;
    return crossesSurface(
      ctx,
      previous,
      springGeometryId(ctx, "event.springContact"),
    );
  },
  locate: (probe, h) => locateEventTime(probe, h),
  locateCondition: (ctx, previous) =>
    crossesSurface(ctx, previous, springGeometryId(ctx, "event.springContact")),
  action: (ctx) => {
    const geometryId = springGeometryId(ctx, "event.springContact");
    return {
      stageId:
        eventDef(ctx, "event.springContact")?.nextStageId ?? "spring_compression",
      activeConstraints: { activate: springConstraintIds(ctx, geometryId) },
    };
  },
};

/** 压缩弹簧回弹到原长，接触约束失效，进入自由运动。 */
export const springSeparationEvent: ModelEventModel = {
  id: "event.springSeparation",
  type: "SPRING_SEPARATION",
  priority: 27,
  fromStages: ["spring_compression", "accelerated_by_spring"],
  rebuildNextStage: true,
  guard: (ctx) =>
    isSpringStage(ctx) &&
    isSpringGeometry(ctx, springGeometryId(ctx, "event.springSeparation")),
  condition: (ctx) => {
    const previous = ctx.previous;
    if (!previous) return false;
    const geometryId = springGeometryId(ctx, "event.springSeparation");
    return (
      deformationAt(ctx, previous.state, geometryId) < -DOMAIN_EPS &&
      deformationAt(ctx, ctx.state, geometryId) >= -DOMAIN_EPS
    );
  },
  locate: (probe, h) => locateEventTime(probe, h),
  locateCondition: (ctx, previous) => {
    const geometryId = springGeometryId(ctx, "event.springSeparation");
    return (
      deformationAt(ctx, previous.state, geometryId) < -DOMAIN_EPS &&
      deformationAt(ctx, ctx.state, geometryId) >= -DOMAIN_EPS
    );
  },
  action: (ctx) => {
    const geometryId = springGeometryId(ctx, "event.springSeparation");
    return {
      stageId: eventDef(ctx, "event.springSeparation")?.nextStageId ?? "free_motion",
      activeConstraints: { deactivate: springConstraintIds(ctx, geometryId) },
    };
  },
};

/** 弹簧合力为零的位置（重力/外力与弹力平衡）。 */
export const springEquilibriumEvent: ModelEventModel = {
  id: "event.springEquilibrium",
  type: "SPRING_EQUILIBRIUM",
  priority: 28,
  fromStages: ["spring_compression", "fall_and_compress", "oscillation"],
  guard: (ctx) =>
    isSpringStage(ctx) &&
    isSpringGeometry(ctx, springGeometryId(ctx, "event.springEquilibrium")),
  condition: (ctx) => {
    const previous = ctx.previous;
    if (!previous) return false;
    const geometryId = springGeometryId(ctx, "event.springEquilibrium");
    const equilibrium = springEquilibriumDeformation(ctx, geometryId);
    const before = deformationAt(ctx, previous.state, geometryId) - equilibrium;
    const now = deformationAt(ctx, ctx.state, geometryId) - equilibrium;
    return Math.abs(before) > DOMAIN_EPS && before * now <= 0;
  },
  locate: (probe, h) => locateEventTime(probe, h),
  locateCondition: (ctx, previous) => {
    const geometryId = springGeometryId(ctx, "event.springEquilibrium");
    const equilibrium = springEquilibriumDeformation(ctx, geometryId);
    const before = deformationAt(ctx, previous.state, geometryId) - equilibrium;
    const now = deformationAt(ctx, ctx.state, geometryId) - equilibrium;
    return Math.abs(before) > DOMAIN_EPS && before * now <= 0;
  },
  action: (ctx) => ({
    stageId: eventDef(ctx, "event.springEquilibrium")?.nextStageId ?? ctx.state.stageId,
  }),
};

/** 弹簧运动转折点：轴向速度过零，可同时覆盖最大压缩与最大伸长。 */
export const springTurningPointEvent: ModelEventModel = {
  id: "event.springTurningPoint",
  type: "TURNING_POINT",
  priority: 36,
  fromStages: ["spring_compression", "fall_and_compress", "oscillation"],
  guard: (ctx) =>
    isSpringStage(ctx) &&
    isSpringGeometry(ctx, springGeometryId(ctx, "event.springTurningPoint")),
  condition: (ctx) => {
    const previous = ctx.previous;
    if (!previous) return false;
    const before = previous.q.v ?? 0;
    const now = ctx.q.v ?? 0;
    return Math.abs(before) > 1e-9 && before * now <= 0;
  },
  locate: (probe, h) => locateEventTime(probe, h),
  locateCondition: (ctx, previous) => {
    const before = previous.q.v ?? 0;
    const now = ctx.q.v ?? 0;
    return Math.abs(before) > 1e-9 && before * now <= 0;
  },
  action: (ctx) => ({
    q: { v: 0 },
    velocity: { x: 0, y: 0 },
    stageId: eventDef(ctx, "event.springTurningPoint")?.nextStageId ?? ctx.state.stageId,
  }),
};

/** 连接体释放：记录 t=0 的起点坐标，不改变阶段。 */
export const ropeReleaseEvent: ModelEventModel = {
  id: "event.ropeRelease",
  type: "RELEASE",
  priority: 5,
  fromStages: ["joint_acceleration", "connected"],
  guard: (ctx) =>
    ctx.scene.stageGraph.find((stage) => stage.id === ctx.state.stageId)
      ?.motionId === "motion.rope_link",
  condition: (ctx) =>
    ctx.previous !== undefined && ctx.previous.q.released === undefined,
  locate: (probe, h) => locateEventTime(probe, h),
  estimateTime: (ctx) =>
    ctx.state.q.released === undefined ? 0 : Number.POSITIVE_INFINITY,
  action: (ctx) => ({
    stageId: ctx.state.stageId,
    q: { released: 1 },
  }),
};

function contactDef(ctx: ModelContext) {
  const def = ctx.scene.constraints.find(
    (constraint) => constraint.kind === "contact",
  );
  if (!def) throw new Error("场景缺少 contact 约束");
  return def;
}

function contactBodies(
  ctx: ModelContext,
  state: ModelPhysicsState = ctx.state,
) {
  const def = contactDef(ctx);
  const ids = contactBodyIds(ctx, def);
  const axis = unitAxis(def.direction);
  return {
    ids,
    axis,
    a:
      state.bodies?.[ids.bodyId] ??
      ctx.scene.bodies.find((body) => body.id === ids.bodyId) ??
      state.body,
    b:
      state.bodies?.[ids.otherBodyId] ??
      ctx.scene.bodies.find((body) => body.id === ids.otherBodyId) ??
      state.body,
  };
}

function collisionGap(pair: ReturnType<typeof contactBodies>): number {
  const { a, b, axis } = pair;
  return dot(
    { x: b.position.x - a.position.x, y: b.position.y - a.position.y },
    axis,
  );
}

function relativeVelocity(ctx: ModelContext, state: ModelPhysicsState): number {
  const { a, b, axis } = contactBodies(ctx, state);
  return dot(a.velocity, axis) - dot(b.velocity, axis);
}

/** 相对滑动结束：按动量守恒把两物体速度归并为共同速度。 */
export const relativeRestEvent: ModelEventModel = {
  id: "event.relativeRest",
  type: "RELATIVE_REST",
  priority: 38,
  fromStages: ["relative_slip", "contact"],
  guard: (ctx) =>
    ctx.scene.stageGraph.find((stage) => stage.id === ctx.state.stageId)
      ?.motionId === "motion.contact_pair",
  condition: (ctx) => {
    const previous = ctx.previous;
    if (!previous) return false;
    const before = relativeVelocity(ctx, previous.state);
    const now = relativeVelocity(ctx, ctx.state);
    return (
      (before > 1e-9 && now <= 1e-9) || (before < -1e-9 && now >= -1e-9)
    );
  },
  locate: (probe, h) => locateEventTime(probe, h),
  locateCondition: (ctx, previous) => {
    const before = relativeVelocity(ctx, previous.state);
    const now = relativeVelocity(ctx, ctx.state);
    return (
      (before > 1e-9 && now <= 1e-9) || (before < -1e-9 && now >= -1e-9)
    );
  },
  action: (ctx) => {
    const { ids, a, b } = contactBodies(ctx);
    const common = (a.mass * a.velocity.x + b.mass * b.velocity.x) / (a.mass + b.mass);
    const velocity = { x: common, y: 0 };
    return {
      q: { v: 0 },
      bodyPatches: {
        [ids.bodyId]: { velocity, acceleration: { x: 0, y: 0 } },
        [ids.otherBodyId]: { velocity, acceleration: { x: 0, y: 0 } },
      },
      stageId: eventDef(ctx, "event.relativeRest")?.nextStageId ?? ctx.state.stageId,
      scalars: { commonSpeed: common },
    };
  },
};

/** 一维碰撞冲量：恢复系数由事件声明给出，缺省完全非弹性。 */
export const collisionEvent: ModelEventModel = {
  id: "event.collision",
  type: "COLLISION",
  priority: 45,
  fromStages: ["approach", "contact"],
  guard: (ctx) => ctx.scene.constraints.some((def) => def.kind === "contact"),
  condition: (ctx) => {
    const previous = ctx.previous;
    if (!previous) return false;
    const before = contactBodies(ctx, previous.state);
    const now = contactBodies(ctx, ctx.state);
    return (
      collisionGap(before) > DOMAIN_EPS &&
      collisionGap(now) <= DOMAIN_EPS &&
      relativeVelocity(ctx, previous.state) > 0
    );
  },
  locate: (probe, h) => locateEventTime(probe, h),
  locateCondition: (ctx, previous) =>
    collisionGap(contactBodies(ctx, previous.state)) > DOMAIN_EPS &&
    collisionGap(contactBodies(ctx, ctx.state)) <= DOMAIN_EPS &&
    relativeVelocity(ctx, previous.state) > 0,
  action: (ctx) => {
    const { ids, a, b, axis } = contactBodies(ctx);
    const restitution = eventDef(ctx, "event.collision")?.restitution ?? 0;
    const total = a.mass + b.mass;
    const uA = dot(a.velocity, axis);
    const uB = dot(b.velocity, axis);
    const velocityA =
      ((a.mass - restitution * b.mass) * uA + (1 + restitution) * b.mass * uB) /
      total;
    const velocityB =
      ((b.mass - restitution * a.mass) * uB + (1 + restitution) * a.mass * uA) /
      total;
    const patchVelocity = (body: ModelBody, value: number): ModelVec2 => {
      const perpendicular = {
        x: body.velocity.x - axis.x * dot(body.velocity, axis),
        y: body.velocity.y - axis.y * dot(body.velocity, axis),
      };
      return add(scale(axis, value), perpendicular);
    };
    return {
      bodyPatches: {
        [ids.bodyId]: {
          velocity: patchVelocity(a, velocityA),
          acceleration: { x: 0, y: 0 },
        },
        [ids.otherBodyId]: {
          velocity: patchVelocity(b, velocityB),
          acceleration: { x: 0, y: 0 },
        },
      },
      stageId: eventDef(ctx, "event.collision")?.nextStageId ?? ctx.state.stageId,
      scalars: {
        restitution,
        vABefore: a.velocity.y,
        vBBefore: b.velocity.y,
        speedABefore: uA,
        speedBBefore: uB,
      },
    };
  },
};

/** 通用释放事件：记录 t=0 起点，不依赖具体运动模型。 */
export const launchEvent: ModelEventModel = {
  id: "event.launch",
  type: "RELEASE",
  priority: 5,
  fromStages: ["relative_slide", "approach", "A_fall", "relative_slip"],
  guard: () => true,
  condition: (ctx) => ctx.state.q.released === undefined,
  locate: (probe, h) => locateEventTime(probe, h),
  estimateTime: (ctx) =>
    ctx.state.q.released === undefined ? 0 : Number.POSITIVE_INFINITY,
  action: () => ({ q: { released: 1 } }),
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

/**
 * 事件模型按 id 注册。注意：MODEL_EVENTS（默认 5 个旧事件）保持不变，
 * 新事件只进这张表，由 config.events 显式引用，避免污染 golden 默认集合。
 */
export const MODEL_EVENT_BY_ID = new Map<string, ModelEventModel>();

export function registerEventModel(model: ModelEventModel): void {
  if (MODEL_EVENT_BY_ID.has(model.id)) {
    throw new Error(`事件模型 ${model.id} 已注册，不能重复注册`);
  }
  MODEL_EVENT_BY_ID.set(model.id, model);
}

export function registeredEventIds(): string[] {
  return [...MODEL_EVENT_BY_ID.keys()];
}

for (const event of [
  ...MODEL_EVENTS,
  turningPointEvent,
  reachSurfaceEvent,
  springContactEvent,
  springSeparationEvent,
  springEquilibriumEvent,
  springTurningPointEvent,
  ropeReleaseEvent,
  relativeRestEvent,
  collisionEvent,
  launchEvent,
]) {
  registerEventModel(event);
}

function isEventModel(
  value: ModelEventDef | ModelEventModel,
): value is ModelEventModel {
  return typeof (value as ModelEventModel).guard === "function";
}

function resolveEventModel(
  def: ModelEventDef,
  lookup: ReadonlyMap<string, ModelEventModel>,
): ModelEventModel | undefined {
  const base = lookup.get(def.id);
  if (!base) return undefined;
  return {
    ...base,
    priority: def.priority ?? base.priority,
    fromStages: def.fromStages ?? base.fromStages,
  };
}

/** 构造场景级事件注册表；extraModels 可显式注入扩展事件。 */
export function createEventRegistry(
  source: ModelEventDef[] | ModelEventModel[] = MODEL_EVENTS,
  extraModels: readonly ModelEventModel[] = [],
): ModelEventRegistry {
  const lookup = new Map<string, ModelEventModel>([
    ...MODEL_EVENT_BY_ID,
    ...extraModels.map((model) => [model.id, model] as const),
  ]);
  const events = source
    .map((item) => (isEventModel(item) ? item : resolveEventModel(item, lookup)))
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
