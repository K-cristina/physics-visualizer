import {
  appliedForceVector,
  circleNormalForceFor,
  springAxis,
  springConstantFor,
  springDeformation,
  springForceActive,
  type SpringGeometry,
} from "./forces.js";
import {
  contactAccelerations,
  contactBodyIds,
  unitAxis,
} from "./contact.js";
import { bodyInContext, ropeEndpoints, type RopeEndpoints } from "./constraints.js";
import type {
  ModelBody,
  ModelConstraintDef,
  ModelContext,
  ModelGeometryDef,
  ModelMotionModel,
  ModelPhysicsState,
  ModelSceneConfig,
  ModelVec2,
} from "./types.js";

type LineGeometry = Extract<ModelGeometryDef, { kind: "line" }>;
type CircleGeometry = Extract<ModelGeometryDef, { kind: "circle" }>;
type SpringGeometryDef = SpringGeometry;

function dot(a: ModelVec2, b: ModelVec2): number {
  return a.x * b.x + a.y * b.y;
}

function add(a: ModelVec2, b: ModelVec2): ModelVec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

function scale(v: ModelVec2, factor: number): ModelVec2 {
  return { x: v.x * factor, y: v.y * factor };
}

function vec(x: number, y: number): ModelVec2 {
  return { x, y };
}

function rk4Step(
  y: [number, number],
  h: number,
  derivative: (value: [number, number]) => [number, number],
): [number, number] {
  const k1 = derivative(y);
  const k2 = derivative([y[0] + (h / 2) * k1[0], y[1] + (h / 2) * k1[1]]);
  const k3 = derivative([y[0] + (h / 2) * k2[0], y[1] + (h / 2) * k2[1]]);
  const k4 = derivative([y[0] + h * k3[0], y[1] + h * k3[1]]);

  return [
    y[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
    y[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
  ];
}

function geometryIdForStage(
  scene: ModelSceneConfig,
  stageId: string,
  fallback: string,
): string {
  return scene.stageGraph.find((stage) => stage.id === stageId)?.geometryId ?? fallback;
}

function lineGeometry(scene: ModelSceneConfig, stageId = "incline"): LineGeometry {
  const geometryId = geometryIdForStage(scene, stageId, "geometry.incline");
  const geometry = scene.geometry.find(
    (item): item is LineGeometry =>
      item.id === geometryId && item.kind === "line",
  );
  if (!geometry) throw new Error(`场景缺少直线几何 ${geometryId}`);
  return geometry;
}

function circleGeometry(scene: ModelSceneConfig, stageId = "circular"): CircleGeometry {
  const geometryId = geometryIdForStage(scene, stageId, "geometry.circularTrack");
  const geometry = scene.geometry.find(
    (item): item is CircleGeometry =>
      item.id === geometryId && item.kind === "circle",
  );
  if (!geometry) throw new Error(`场景缺少圆弧几何 ${geometryId}`);
  return geometry;
}

function circleGeometryId(scene: ModelSceneConfig, stageId = "circular"): string {
  return geometryIdForStage(scene, stageId, "geometry.circularTrack");
}

function springGeometry(
  scene: ModelSceneConfig,
  stageId = "spring",
): SpringGeometryDef {
  const geometryId = geometryIdForStage(scene, stageId, "geometry.spring");
  const geometry = scene.geometry.find(
    (item): item is SpringGeometryDef =>
      item.id === geometryId && item.kind === "spring",
  );
  if (!geometry) throw new Error(`场景缺少弹簧几何 ${geometryId}`);
  return geometry;
}

function sideForGeometry(
  scene: ModelSceneConfig,
  geometryId: string,
  fallback = "unilateral-inner",
): string {
  return (
    scene.constraints.find((constraint) => constraint.geometryId === geometryId)
      ?.side ?? fallback
  );
}

function slopeAngleOf(line: LineGeometry): number {
  return line.slopeAngle ?? Math.atan2(-line.tangent.y, line.tangent.x);
}

function massOf(ctx: ModelContext): number {
  if (ctx.state.body.mass > 0) return ctx.state.body.mass;
  const body = ctx.scene.bodies[0];
  if (!body) throw new Error("场景中没有可积分的物体");
  return body.mass;
}

function frictionCoefficient(
  scene: ModelSceneConfig,
  stageId = "incline",
): number {
  const geometryId = geometryIdForStage(scene, stageId, "geometry.incline");
  const def = scene.forces.find(
    (item) =>
      item.kind === "friction" &&
      (item.geometryId === undefined || item.geometryId === geometryId),
  );
  return def?.coefficient ?? 0;
}

function appliedTangentialAcceleration(
  scene: ModelSceneConfig,
  stageId = "incline",
): number {
  const geometryId = geometryIdForStage(scene, stageId, "geometry.incline");
  const geometry = scene.geometry.find((item) => item.id === geometryId);
  if (!geometry) return 0;
  const mass = scene.bodies[0]?.mass ?? 1;
  return scene.forces
    .filter(
      (def) =>
        def.kind === "applied" &&
        (def.geometryId === undefined || def.geometryId === geometryId),
    )
    .reduce((sum, def) => {
      const force = appliedForceVector(def, geometry);
      const tangent = geometry.kind === "line" ? geometry.tangent : { x: 1, y: 0 };
      return sum + dot(force, tangent) / mass;
    }, 0);
}

export function inclineAcceleration(
  scene: ModelSceneConfig,
  direction = 1,
  stageId = "incline",
): number {
  const line = lineGeometry(scene, stageId);
  const angle = slopeAngleOf(line);
  const friction = frictionCoefficient(scene, stageId);
  return (
    scene.environment.gravity *
      (Math.sin(angle) - friction * Math.cos(angle) * direction) +
    appliedTangentialAcceleration(scene, stageId)
  );
}

function modelState(
  ctx: ModelContext,
  stageId: string,
  q: Record<string, number>,
  position: ModelVec2,
  velocity: ModelVec2,
  acceleration: ModelVec2,
  forces: ModelPhysicsState["forces"],
  scalars?: ModelPhysicsState["scalars"],
  bodies?: ModelPhysicsState["bodies"],
): ModelPhysicsState {
  return {
    time: ctx.state.time,
    body: {
      ...ctx.state.body,
      position,
      velocity,
      acceleration,
    },
    stageId,
    q,
    activeConstraints: [...ctx.state.activeConstraints],
    forces,
    scalars: scalars ? { ...scalars } : { ...ctx.state.scalars },
    ...(bodies ? { bodies } : {}),
  };
}

export const inclineMotionModel: ModelMotionModel = {
  id: "motion.incline",
  coords: ["s", "v"],
  initialize(state: ModelPhysicsState, scene: ModelSceneConfig): Record<string, number> {
    const line = lineGeometry(scene);
    return {
      s: 0,
      v: dot(state.body.velocity, line.tangent),
    };
  },
  derivative(q: Record<string, number>, ctx: ModelContext): Record<string, number> {
    const direction = (q.v ?? 0) >= 0 ? 1 : -1;
    return {
      s: q.v ?? 0,
      v: inclineAcceleration(ctx.scene, direction, ctx.state.stageId),
    };
  },
  integrate(q: Record<string, number>, ctx: ModelContext, h: number) {
    const line = lineGeometry(ctx.scene, ctx.state.stageId);
    const mass = massOf(ctx);
    const gravity = ctx.scene.environment.gravity;
    const friction = frictionCoefficient(ctx.scene, ctx.state.stageId);
    const direction = (q.v ?? 0) >= 0 ? 1 : -1;
    const a = inclineAcceleration(ctx.scene, direction, ctx.state.stageId);
    const [s, v] = rk4Step([q.s ?? 0, q.v ?? 0], h, (value) => [value[1], a]);

    const position = add(line.from, scale(line.tangent, s));
    const velocity = scale(line.tangent, v);
    const acceleration = scale(line.tangent, a);
    const cosSlope = Math.cos(slopeAngleOf(line));
    const normal = scale(line.normal, mass * gravity * cosSlope);
    const frictionForce =
      friction > 0
        ? scale(line.tangent, -friction * mass * gravity * cosSlope * direction)
        : vec(0, 0);
    const appliedForce = ctx.scene.forces
      .filter(
        (def) =>
          def.kind === "applied" &&
          (def.geometryId === undefined || def.geometryId === line.id),
      )
      .reduce((sum, def) => add(sum, appliedForceVector(def, line)), vec(0, 0));
    const forcesRecord: Record<string, ModelVec2> = {
      gravity: vec(0, -mass * gravity),
      normal,
      friction: frictionForce,
    };
    if (ctx.scene.forces.some((def) => def.kind === "applied")) {
      forcesRecord.applied = appliedForce;
    }

    return {
      q: { s, v },
      state: modelState(
        ctx,
        ctx.state.stageId,
        { s, v },
        position,
        velocity,
        acceleration,
        forcesRecord,
      ),
    };
  },
  toWorld(q: Record<string, number>, ctx: ModelContext): ModelPhysicsState {
    return this.integrate(q, ctx, 0).state;
  },
};

export const circularMotionModel: ModelMotionModel = {
  id: "motion.circular",
  coords: ["theta", "v", "dir", "N"],
  initialize(state: ModelPhysicsState, scene: ModelSceneConfig): Record<string, number> {
    const geometryId = circleGeometryId(scene, state.stageId);
    const circle = circleGeometry(scene, state.stageId);
    const theta = Math.atan2(
      state.body.position.y - circle.center.y,
      state.body.position.x - circle.center.x,
    );
    const baseTangent = vec(-Math.sin(theta), Math.cos(theta));
    const projected = dot(state.body.velocity, baseTangent);
    const dir: 1 | -1 = projected >= 0 ? 1 : -1;
    const v = Math.abs(projected);
    return {
      theta,
      v,
      dir,
      N: circleNormalForceFor(
        scene,
        geometryId,
        v,
        theta,
        state.body.mass > 0 ? state.body.mass : (scene.bodies[0]?.mass ?? 1),
        sideForGeometry(scene, geometryId),
      ),
    };
  },
  derivative(q: Record<string, number>, ctx: ModelContext): Record<string, number> {
    const circle = circleGeometry(ctx.scene, ctx.state.stageId);
    const dir = q.dir === -1 ? -1 : 1;
    return {
      theta: (dir * (q.v ?? 0)) / circle.radius,
      v: -dir * ctx.scene.environment.gravity * Math.cos(q.theta ?? 0),
    };
  },
  integrate(q: Record<string, number>, ctx: ModelContext, h: number) {
    const geometryId = circleGeometryId(ctx.scene, ctx.state.stageId);
    const side = sideForGeometry(ctx.scene, geometryId);
    const circle = circleGeometry(ctx.scene, ctx.state.stageId);
    const mass = massOf(ctx);
    const gravity = ctx.scene.environment.gravity;
    const dir = q.dir === -1 ? -1 : 1;
    const radius = circle.radius;
    const [theta, v] = rk4Step(
      [q.theta ?? 0, q.v ?? 0],
      h,
      (value) => [
        (dir * value[1]) / radius,
        dir * (-gravity * Math.cos(value[0])),
      ],
    );

    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const position = add(
      circle.center,
      vec(radius * cos, radius * sin),
    );
    const tangent = scale(vec(-sin, cos), dir);
    const inward = vec(-cos, -sin);
    const outward = vec(cos, sin);
    const normalDirection = side === "unilateral-outer" ? outward : inward;
    const velocity = scale(tangent, v);
    const tangentialAcceleration = dir * (-gravity * cos);
    const acceleration = add(
      scale(tangent, tangentialAcceleration),
      scale(inward, (v * v) / radius),
    );
    const N = circleNormalForceFor(ctx.scene, geometryId, v, theta, mass, side);
    const nextQ = { theta, v, dir, N };

    return {
      q: nextQ,
      state: modelState(ctx, ctx.state.stageId, nextQ, position, velocity, acceleration, {
        gravity: vec(0, -mass * gravity),
        normal: scale(normalDirection, N),
      }),
    };
  },
  toWorld(q: Record<string, number>, ctx: ModelContext): ModelPhysicsState {
    return this.integrate(q, ctx, 0).state;
  },
};

export const projectileMotionModel: ModelMotionModel = {
  id: "motion.projectile",
  coords: ["t", "x0", "y0", "vx0", "vy0"],
  initialize(state: ModelPhysicsState): Record<string, number> {
    return {
      t: 0,
      x0: state.body.position.x,
      y0: state.body.position.y,
      vx0: state.body.velocity.x,
      vy0: state.body.velocity.y,
    };
  },
  derivative(q: Record<string, number>, ctx: ModelContext): Record<string, number> {
    return {
      t: 1,
      x0: 0,
      y0: 0,
      vx0: 0,
      vy0: -ctx.scene.environment.gravity,
    };
  },
  integrate(q: Record<string, number>, ctx: ModelContext, h: number) {
    const t = (q.t ?? 0) + h;
    const gravity = ctx.scene.environment.gravity;
    const mass = massOf(ctx);
    const vx0 = q.vx0 ?? 0;
    const vy0 = q.vy0 ?? 0;
    const x = (q.x0 ?? 0) + vx0 * t;
    const y = (q.y0 ?? 0) + vy0 * t - 0.5 * gravity * t * t;
    const nextQ = { ...q, t };

    return {
      q: nextQ,
      state: modelState(
        ctx,
        ctx.state.stageId,
        nextQ,
        vec(x, y),
        vec(vx0, vy0 - gravity * t),
        vec(0, -gravity),
        { gravity: vec(0, -mass * gravity) },
      ),
    };
  },
  toWorld(q: Record<string, number>, ctx: ModelContext): ModelPhysicsState {
    return this.integrate(q, ctx, 0).state;
  },
};

function springGravityAcceleration(
  ctx: ModelContext,
  geometry: SpringGeometryDef,
): number {
  return -ctx.scene.environment.gravity * springAxis(geometry).y;
}

function springAppliedAcceleration(
  ctx: ModelContext,
  geometry: SpringGeometryDef,
): number {
  const mass = massOf(ctx);
  const axis = springAxis(geometry);
  return ctx.scene.forces
    .filter(
      (def) =>
        def.kind === "applied" &&
        (def.geometryId === undefined || def.geometryId === geometry.id),
    )
    .reduce(
      (sum, def) => sum + dot(appliedForceVector(def, geometry), axis) / mass,
      0,
    );
}

function springAcceleration(
  ctx: ModelContext,
  geometry: SpringGeometryDef,
  deformation: number,
): number {
  const springForce = springForceActive(ctx, geometry.id, deformation)
    ? -(springConstantFor(ctx, geometry.id) / massOf(ctx)) * deformation
    : 0;
  return (
    springGravityAcceleration(ctx, geometry) +
    springAppliedAcceleration(ctx, geometry) +
    springForce
  );
}

/** 弹簧合力为零处的形变；展示层与平衡事件共用。 */
export function springEquilibriumDeformation(
  ctx: ModelContext,
  geometryId: string,
): number {
  const geometry = ctx.geometry[geometryId];
  if (!geometry || geometry.kind !== "spring") {
    throw new Error(`几何 ${geometryId} 不是弹簧`);
  }
  const springConstant = springConstantFor(ctx, geometryId);
  if (!(springConstant > 0)) return 0;
  return (
    (massOf(ctx) *
      (springGravityAcceleration(ctx, geometry) +
        springAppliedAcceleration(ctx, geometry))) /
    springConstant
  );
}

/** 一维弹簧运动：q.x 为轴向形变，q.v 为沿轴向速度。 */
export const springLinearMotionModel: ModelMotionModel = {
  id: "motion.spring",
  coords: ["x", "v"],
  initialize(state: ModelPhysicsState, scene: ModelSceneConfig): Record<string, number> {
    const geometry = springGeometry(scene, state.stageId);
    return {
      x: springDeformation(state.body.position, geometry),
      v: dot(state.body.velocity, springAxis(geometry)),
    };
  },
  derivative(q: Record<string, number>, ctx: ModelContext): Record<string, number> {
    const geometry = springGeometry(ctx.scene, ctx.state.stageId);
    return {
      x: q.v ?? 0,
      v: springAcceleration(ctx, geometry, q.x ?? 0),
    };
  },
  integrate(q: Record<string, number>, ctx: ModelContext, h: number) {
    const geometry = springGeometry(ctx.scene, ctx.state.stageId);
    const axis = springAxis(geometry);
    const [x, v] = rk4Step(
      [q.x ?? 0, q.v ?? 0],
      h,
      (value) => [value[1], springAcceleration(ctx, geometry, value[0])],
    );
    const accelerationValue = springAcceleration(ctx, geometry, x);
    const mass = massOf(ctx);
    const gravity = ctx.scene.environment.gravity;
    const springConstant = springConstantFor(ctx, geometry.id);
    const active = springForceActive(ctx, geometry.id, x);
    const forcesRecord: Record<string, ModelVec2> = {
      gravity: vec(0, -mass * gravity),
      spring: active ? scale(axis, -springConstant * x) : vec(0, 0),
    };
    const appliedAcceleration = springAppliedAcceleration(ctx, geometry);
    if (
      ctx.scene.forces.some(
        (def) =>
          def.kind === "applied" &&
          (def.geometryId === undefined || def.geometryId === geometry.id),
      )
    ) {
      forcesRecord.applied = scale(axis, appliedAcceleration * mass);
    }
    const nextQ = { x, v };
    const scalars = {
      ...ctx.state.scalars,
      springEnergy: active ? 0.5 * springConstant * x * x : 0,
    };

    return {
      q: nextQ,
      state: modelState(
        ctx,
        ctx.state.stageId,
        nextQ,
        add(geometry.anchor, scale(axis, geometry.restLength + x)),
        scale(axis, v),
        scale(axis, accelerationValue),
        forcesRecord,
        scalars,
      ),
    };
  },
  toWorld(q: Record<string, number>, ctx: ModelContext): ModelPhysicsState {
    return this.integrate(q, ctx, 0).state;
  },
};

function axisFrame(
  scene: ModelSceneConfig,
  stageId: string,
): { origin: ModelVec2; axis: ModelVec2 } {
  const geometryId = geometryIdForStage(scene, stageId, "geometry.spring");
  const geometry = scene.geometry.find((item) => item.id === geometryId);
  if (!geometry) throw new Error(`场景缺少轴向几何 ${geometryId}`);
  if (geometry.kind === "spring") {
    const axis = springAxis(geometry);
    return {
      origin: add(geometry.anchor, scale(axis, geometry.restLength)),
      axis,
    };
  }
  if (geometry.kind === "line") {
    return { origin: geometry.from, axis: geometry.tangent };
  }
  throw new Error(`几何 ${geometryId} 不支持轴向自由运动`);
}

/** 脱离弹簧后的自由运动（水平面为匀速，竖直方向保留重力分量）。 */
export const freeAxisMotionModel: ModelMotionModel = {
  id: "motion.free_axis",
  coords: ["s", "v"],
  initialize(state: ModelPhysicsState, scene: ModelSceneConfig): Record<string, number> {
    const { origin, axis } = axisFrame(scene, state.stageId);
    return {
      s: dot(
        {
          x: state.body.position.x - origin.x,
          y: state.body.position.y - origin.y,
        },
        axis,
      ),
      v: dot(state.body.velocity, axis),
    };
  },
  derivative(q: Record<string, number>, ctx: ModelContext): Record<string, number> {
    const { axis } = axisFrame(ctx.scene, ctx.state.stageId);
    return {
      s: q.v ?? 0,
      v: -ctx.scene.environment.gravity * axis.y,
    };
  },
  integrate(q: Record<string, number>, ctx: ModelContext, h: number) {
    const { origin, axis } = axisFrame(ctx.scene, ctx.state.stageId);
    const accelerationValue = -ctx.scene.environment.gravity * axis.y;
    const [s, v] = rk4Step(
      [q.s ?? 0, q.v ?? 0],
      h,
      (value) => [value[1], accelerationValue],
    );
    const mass = massOf(ctx);
    const gravity = vec(0, -mass * ctx.scene.environment.gravity);
    const along = scale(axis, dot(gravity, axis));
    const perpendicular = { x: gravity.x - along.x, y: gravity.y - along.y };
    const nextQ = { s, v };

    return {
      q: nextQ,
      state: modelState(
        ctx,
        ctx.state.stageId,
        nextQ,
        add(origin, scale(axis, s)),
        scale(axis, v),
        scale(axis, accelerationValue),
        { gravity, normal: scale(perpendicular, -1) },
      ),
    };
  },
  toWorld(q: Record<string, number>, ctx: ModelContext): ModelPhysicsState {
    return this.integrate(q, ctx, 0).state;
  },
};

function ropeConstraintDef(scene: ModelSceneConfig): ModelConstraintDef {
  const def = scene.constraints.find((constraint) => constraint.kind === "rope");
  if (!def) throw new Error("场景缺少 rope 约束");
  return def;
}

function ropeContext(state: ModelPhysicsState, scene: ModelSceneConfig): ModelContext {
  return {
    time: state.time,
    state,
    scene,
    q: state.q,
    geometry: {},
  };
}

/** 除张力外，沿该物体绳向的驱动力（重力分量 + 外加力分量）。 */
function driveAlong(ctx: ModelContext, body: ModelBody, direction: ModelVec2): number {
  const gravity = -body.mass * ctx.scene.environment.gravity * direction.y;
  const proxy: LineGeometry = {
    kind: "line",
    id: `proxy.${body.id}`,
    from: { x: 0, y: 0 },
    to: { ...direction },
    tangent: { ...direction },
    normal: { x: -direction.y, y: direction.x },
  };
  const applied = ctx.scene.forces
    .filter(
      (def) =>
        def.kind === "applied" &&
        (def.bodyId === undefined || def.bodyId === body.id),
    )
    .reduce(
      (sum, def) => sum + dot(appliedForceVector(def, proxy), direction),
      0,
    );
  return gravity + applied;
}

function ropeDynamics(ctx: ModelContext, ends: RopeEndpoints) {
  const bodyA = bodyInContext(ctx, ends.bodyId);
  const bodyB = bodyInContext(ctx, ends.otherBodyId);
  const massA = bodyA.mass > 0 ? bodyA.mass : (ctx.scene.bodies[0]?.mass ?? 1);
  const massB = bodyB.mass > 0 ? bodyB.mass : (ctx.scene.bodies[1]?.mass ?? 1);
  const driveA = driveAlong(ctx, { ...bodyA, mass: massA }, ends.direction);
  const driveB = driveAlong(ctx, { ...bodyB, mass: massB }, ends.otherDirection);
  const acceleration = (driveA + driveB) / (massA + massB);
  const tension = (massA * driveB - massB * driveA) / (massA + massB);
  return { acceleration, tension, massA, massB, bodyA, bodyB };
}

/** 定滑轮连接体：q.s 为绳位移，两端位移等大，q.T 为绳张力。 */
export const ropeMotionModel: ModelMotionModel = {
  id: "motion.rope_link",
  coords: ["s", "v", "T"],
  initialize(state: ModelPhysicsState, scene: ModelSceneConfig): Record<string, number> {
    const ends = ropeEndpoints(
      ropeContext(state, scene),
      ropeConstraintDef(scene),
    );
    const { tension } = ropeDynamics(ropeContext(state, scene), ends);
    const velocity = bodyInContext(ropeContext(state, scene), ends.bodyId).velocity;
    return {
      s: 0,
      v: dot(velocity, ends.direction),
      T: tension,
    };
  },
  derivative(q: Record<string, number>, ctx: ModelContext): Record<string, number> {
    const ends = ropeEndpoints(ctx, ropeConstraintDef(ctx.scene));
    const { acceleration, tension } = ropeDynamics(ctx, ends);
    return {
      s: q.v ?? 0,
      v: acceleration,
      T: tension,
    };
  },
  integrate(q: Record<string, number>, ctx: ModelContext, h: number) {
    const ends = ropeEndpoints(ctx, ropeConstraintDef(ctx.scene));
    const dynamics = ropeDynamics(ctx, ends);
    const { acceleration, tension, massA, massB } = dynamics;
    const [s, v] = rk4Step(
      [q.s ?? 0, q.v ?? 0],
      h,
      (value) => [value[1], acceleration],
    );
    const positionA = add(ends.basePosition, scale(ends.direction, s));
    const positionB = add(ends.otherBasePosition, scale(ends.otherDirection, s));
    const velocityA = scale(ends.direction, v);
    const velocityB = scale(ends.otherDirection, v);
    const accelerationA = scale(ends.direction, acceleration);
    const accelerationB = scale(ends.otherDirection, acceleration);
    const bodies: Record<string, ModelBody> = {
      [ends.bodyId]: {
        ...dynamics.bodyA,
        mass: massA,
        position: positionA,
        velocity: velocityA,
        acceleration: accelerationA,
      },
      [ends.otherBodyId]: {
        ...dynamics.bodyB,
        mass: massB,
        position: positionB,
        velocity: velocityB,
        acceleration: accelerationB,
      },
    };
    const primaryId = ctx.scene.initial.body.id;
    const primaryIsA = primaryId === ends.bodyId;
    const primary = primaryIsA ? bodies[ends.bodyId] : bodies[ends.otherBodyId];
    const tensionDirection = primaryIsA
      ? ends.direction
      : scale(ends.otherDirection, -1);
    const nextQ = { ...q, s, v, T: tension };
    const scalars = { ...ctx.state.scalars, T: tension, a: acceleration };

    return {
      q: nextQ,
      state: modelState(
        ctx,
        ctx.state.stageId,
        nextQ,
        primary.position,
        primary.velocity,
        primary.acceleration,
        {
          gravity: { x: 0, y: -primary.mass * ctx.scene.environment.gravity },
          tension: scale(tensionDirection, tension),
        },
        scalars,
        bodies,
      ),
    };
  },
  toWorld(q: Record<string, number>, ctx: ModelContext): ModelPhysicsState {
    return this.integrate(q, ctx, 0).state;
  },
};

function contactConstraintDef(scene: ModelSceneConfig): ModelConstraintDef {
  const def = scene.constraints.find((constraint) => constraint.kind === "contact");
  if (!def) throw new Error("场景缺少 contact 约束");
  return def;
}

/** 双体接触运动：沿配置轴向记录相对位移 q.s 与相对速度 q.v。 */
export const contactPairMotionModel: ModelMotionModel = {
  id: "motion.contact_pair",
  coords: ["s", "v"],
  initialize(state: ModelPhysicsState, scene: ModelSceneConfig): Record<string, number> {
    const ctx = ropeContext(state, scene);
    const def = contactConstraintDef(scene);
    const { bodyId, otherBodyId } = contactBodyIds(ctx, def);
    const axis = unitAxis(def.direction);
    const a = bodyInContext(ctx, bodyId);
    const b = bodyInContext(ctx, otherBodyId);
    return { s: 0, v: dot(a.velocity, axis) - dot(b.velocity, axis) };
  },
  derivative(q: Record<string, number>, ctx: ModelContext): Record<string, number> {
    const def = contactConstraintDef(ctx.scene);
    const ids = contactBodyIds(ctx, def);
    const axis = unitAxis(def.direction);
    const dynamics = contactAccelerations(
      ctx,
      bodyInContext(ctx, ids.bodyId),
      bodyInContext(ctx, ids.otherBodyId),
      axis,
    );
    return { s: q.v ?? 0, v: dynamics.aA - dynamics.aB };
  },
  integrate(q: Record<string, number>, ctx: ModelContext, h: number) {
    const def = contactConstraintDef(ctx.scene);
    const ids = contactBodyIds(ctx, def);
    const axis = unitAxis(def.direction);
    const baseA = ctx.scene.bodies.find((body) => body.id === ids.bodyId)?.position ?? ctx.state.body.position;
    const baseB =
      ctx.scene.bodies.find((body) => body.id === ids.otherBodyId)?.position ?? baseA;
    const bodyA = bodyInContext(ctx, ids.bodyId);
    const bodyB = bodyInContext(ctx, ids.otherBodyId);
    const dynamics = contactAccelerations(ctx, bodyA, bodyB, axis);
    const scalarA = (body: ModelBody, base: ModelVec2) => ({
      u: dot({ x: body.position.x - base.x, y: body.position.y - base.y }, axis),
      v: dot(body.velocity, axis),
    });
    const startA = scalarA(bodyA, baseA);
    const startB = scalarA(bodyB, baseB);
    const [uA, vA] = rk4Step(
      [startA.u, startA.v],
      h,
      (value) => [value[1], dynamics.aA],
    );
    const [uB, vB] = rk4Step(
      [startB.u, startB.v],
      h,
      (value) => [value[1], dynamics.aB],
    );
    const alongVelocity = (body: ModelBody, value: number): ModelVec2 => {
      const normal = {
        x: body.velocity.x - axis.x * dot(body.velocity, axis),
        y: body.velocity.y - axis.y * dot(body.velocity, axis),
      };
      return add(scale(axis, value), normal);
    };
    const nextQ = { ...q, s: uA - uB, v: vA - vB };
    const bodies: Record<string, ModelBody> = {
      [ids.bodyId]: {
        ...bodyA,
        position: add(baseA, scale(axis, uA)),
        velocity: alongVelocity(bodyA, vA),
        acceleration: scale(axis, dynamics.aA),
      },
      [ids.otherBodyId]: {
        ...bodyB,
        position: add(baseB, scale(axis, uB)),
        velocity: alongVelocity(bodyB, vB),
        acceleration: scale(axis, dynamics.aB),
      },
    };
    const primaryId = ctx.scene.initial.body.id;
    const primary = bodies[primaryId] ?? bodies[ids.bodyId];
    const scalars = {
      ...ctx.state.scalars,
      staticOk: dynamics.staticOk ? 1 : 0,
      requiredFriction: dynamics.requiredFriction,
      maxFriction: dynamics.maxFriction,
      commonAcceleration: dynamics.commonAcceleration,
      aA: dynamics.aA,
      aB: dynamics.aB,
    };

    return {
      q: nextQ,
      state: modelState(
        ctx,
        ctx.state.stageId,
        nextQ,
        primary.position,
        primary.velocity,
        primary.acceleration,
        {
          gravity: { x: 0, y: -primary.mass * ctx.scene.environment.gravity },
          friction: scale(axis, dynamics.frictionA),
        },
        scalars,
        bodies,
      ),
    };
  },
  toWorld(q: Record<string, number>, ctx: ModelContext): ModelPhysicsState {
    return this.integrate(q, ctx, 0).state;
  },
};

type WedgeGeometry = Extract<ModelGeometryDef, { kind: "wedge" }>;

function wedgeGeometry(scene: ModelSceneConfig, stageId = "relative_slide"): WedgeGeometry {
  const geometryId = geometryIdForStage(scene, stageId, "geometry.wedge");
  const geometry = scene.geometry.find(
    (item): item is WedgeGeometry => item.id === geometryId && item.kind === "wedge",
  );
  if (!geometry) throw new Error(`场景缺少劈几何 ${geometryId}`);
  return geometry;
}

/** 光滑斜面上自由活动劈：滑块相对劈的加速度与劈的水平加速度。 */
export function wedgeAccelerations(
  mass: number,
  wedgeMass: number,
  angle: number,
  gravity: number,
): { relative: number; wedge: number } {
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const denominator = wedgeMass + mass * sin * sin;
  return {
    relative: (gravity * sin * (wedgeMass + mass)) / denominator,
    wedge: -(mass * gravity * sin * cos) / denominator,
  };
}

/** 活动劈上的滑块：q.s 为相对斜面位移，q.X 为劈的水平位移。 */
export const wedgeMotionModel: ModelMotionModel = {
  id: "motion.wedge_pair",
  coords: ["s", "v", "X", "V"],
  initialize(state: ModelPhysicsState, scene: ModelSceneConfig): Record<string, number> {
    const geometry = wedgeGeometry(scene, state.stageId);
    const wedge = scene.bodies.find((body) => body.id === geometry.bodyId);
    if (!wedge) throw new Error("劈几何引用了不存在的物体");
    const relativeVelocity = dot(
      {
        x: state.body.velocity.x - wedge.velocity.x,
        y: state.body.velocity.y - wedge.velocity.y,
      },
      geometry.tangent,
    );
    return { s: 0, v: relativeVelocity, X: 0, V: wedge.velocity.x };
  },
  derivative(q: Record<string, number>, ctx: ModelContext): Record<string, number> {
    const geometry = wedgeGeometry(ctx.scene, ctx.state.stageId);
    const wedge = ctx.scene.bodies.find((body) => body.id === geometry.bodyId);
    const mass = ctx.state.body.mass;
    const wedgeMass = wedge?.mass ?? 1;
    const accelerations = wedgeAccelerations(
      mass,
      wedgeMass,
      geometry.angle,
      ctx.scene.environment.gravity,
    );
    return {
      s: q.v ?? 0,
      v: accelerations.relative,
      X: q.V ?? 0,
      V: accelerations.wedge,
    };
  },
  integrate(q: Record<string, number>, ctx: ModelContext, h: number) {
    const geometry = wedgeGeometry(ctx.scene, ctx.state.stageId);
    const wedgeInitial = ctx.scene.bodies.find((body) => body.id === geometry.bodyId);
    if (!wedgeInitial) throw new Error("劈几何引用了不存在的物体");
    const blockInitial = ctx.scene.bodies.find((body) => body.id === ctx.scene.initial.body.id);
    if (!blockInitial) throw new Error("场景缺少滑块物体");
    const accelerations = wedgeAccelerations(
      blockInitial.mass,
      wedgeInitial.mass,
      geometry.angle,
      ctx.scene.environment.gravity,
    );
    const [s, v] = rk4Step(
      [q.s ?? 0, q.v ?? 0],
      h,
      (value) => [value[1], accelerations.relative],
    );
    const [X, V] = rk4Step(
      [q.X ?? 0, q.V ?? 0],
      h,
      (value) => [value[1], accelerations.wedge],
    );
    const wedgePosition = { x: wedgeInitial.position.x + X, y: wedgeInitial.position.y };
    const blockPosition = {
      x: geometry.origin.x + X + geometry.tangent.x * s,
      y: geometry.origin.y + geometry.tangent.y * s,
    };
    const bodies: Record<string, ModelBody> = {
      [geometry.bodyId]: {
        ...wedgeInitial,
        position: wedgePosition,
        velocity: { x: V, y: 0 },
        acceleration: { x: accelerations.wedge, y: 0 },
      },
      [blockInitial.id]: {
        ...blockInitial,
        position: blockPosition,
        velocity: {
          x: V + geometry.tangent.x * v,
          y: geometry.tangent.y * v,
        },
        acceleration: {
          x: accelerations.wedge + geometry.tangent.x * accelerations.relative,
          y: geometry.tangent.y * accelerations.relative,
        },
      },
    };
    const primary = bodies[ctx.scene.initial.body.id] ?? bodies[blockInitial.id];
    const nextQ = { ...q, s, v, X, V };
    const scalars = {
      ...ctx.state.scalars,
      relativeAcceleration: accelerations.relative,
      wedgeAcceleration: accelerations.wedge,
    };

    return {
      q: nextQ,
      state: modelState(
        ctx,
        ctx.state.stageId,
        nextQ,
        primary.position,
        primary.velocity,
        primary.acceleration,
        { gravity: { x: 0, y: -primary.mass * ctx.scene.environment.gravity } },
        scalars,
        bodies,
      ),
    };
  },
  toWorld(q: Record<string, number>, ctx: ModelContext): ModelPhysicsState {
    return this.integrate(q, ctx, 0).state;
  },
};

export const settledMotionModel: ModelMotionModel = {
  id: "motion.none",
  coords: [],
  initialize(): Record<string, number> {
    return {};
  },
  derivative(): Record<string, number> {
    return {};
  },
  integrate(_q: Record<string, number>, ctx: ModelContext) {
    return { q: {}, state: ctx.state };
  },
  toWorld(_q: Record<string, number>, ctx: ModelContext): ModelPhysicsState {
    return ctx.state;
  },
};

/** 通用一维直线运动别名：行为与斜面运动一致，几何由 stageGraph.geometryId 指定。 */
export const linearMotionModel: ModelMotionModel = {
  ...inclineMotionModel,
  id: "motion.linear",
};

export interface ModelMotionRegistry {
  get(id: string): ModelMotionModel | undefined;
  forStage(stageId: string): ModelMotionModel;
}

const MOTION_MODELS = new Map<string, ModelMotionModel>();

/** 注册新的运动模型；新增原语只需独立文件 + 启动处 import 本调用。 */
export function registerMotionModel(model: ModelMotionModel): void {
  if (MOTION_MODELS.has(model.id)) {
    throw new Error(`运动模型 ${model.id} 已注册，不能重复注册`);
  }
  MOTION_MODELS.set(model.id, model);
}

export function registeredMotionIds(): string[] {
  return [...MOTION_MODELS.keys()];
}

for (const model of [
  inclineMotionModel,
  linearMotionModel,
  springLinearMotionModel,
  freeAxisMotionModel,
  ropeMotionModel,
  contactPairMotionModel,
  wedgeMotionModel,
  circularMotionModel,
  projectileMotionModel,
  settledMotionModel,
]) {
  registerMotionModel(model);
}

/** 构造场景级运动注册表；extraModels 可显式注入扩展或测试替身。 */
export function createMotionRegistry(
  scene: ModelSceneConfig,
  extraModels: readonly ModelMotionModel[] = [],
): ModelMotionRegistry {
  const models = new Map<string, ModelMotionModel>([
    ...MOTION_MODELS,
    ...extraModels.map((model) => [model.id, model] as const),
  ]);

  return {
    get(id: string): ModelMotionModel | undefined {
      return models.get(id);
    },
    forStage(stageId: string): ModelMotionModel {
      const stage = scene.stageGraph.find((item) => item.id === stageId);
      if (!stage) throw new Error(`阶段 ${stageId} 不在 stageGraph 中`);
      const model = models.get(stage.motionId);
      if (!model) throw new Error(`运动模型 ${stage.motionId} 未注册`);
      return model;
    },
  };
}
