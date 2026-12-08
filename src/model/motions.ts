import { appliedForceVector, circleNormalForceFor } from "./forces.js";
import type {
  ModelContext,
  ModelGeometryDef,
  ModelMotionModel,
  ModelPhysicsState,
  ModelSceneConfig,
  ModelVec2,
} from "./types.js";

type LineGeometry = Extract<ModelGeometryDef, { kind: "line" }>;
type CircleGeometry = Extract<ModelGeometryDef, { kind: "circle" }>;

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
    scalars: { ...ctx.state.scalars },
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
      state: modelState(ctx, "incline", { s, v }, position, velocity, acceleration, forcesRecord),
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
      state: modelState(ctx, "circular", nextQ, position, velocity, acceleration, {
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
        "projectile",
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

export function createMotionRegistry(scene: ModelSceneConfig): ModelMotionRegistry {
  const models = new Map<string, ModelMotionModel>([
    [inclineMotionModel.id, inclineMotionModel],
    [linearMotionModel.id, linearMotionModel],
    [circularMotionModel.id, circularMotionModel],
    [projectileMotionModel.id, projectileMotionModel],
    [settledMotionModel.id, settledMotionModel],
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
