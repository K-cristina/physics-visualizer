import type {
  ModelBody,
  ModelConstraintDef,
  ModelContext,
  ModelVec2,
} from "./types.js";

export function unitAxis(vector: ModelVec2 | undefined): ModelVec2 {
  const axis = vector ?? { x: 1, y: 0 };
  const length = Math.hypot(axis.x, axis.y);
  return length > 0 ? { x: axis.x / length, y: axis.y / length } : { x: 1, y: 0 };
}

function dot(a: ModelVec2, b: ModelVec2): number {
  return a.x * b.x + a.y * b.y;
}

function scale(v: ModelVec2, factor: number): ModelVec2 {
  return { x: v.x * factor, y: v.y * factor };
}

function appliedAlong(
  ctx: ModelContext,
  body: ModelBody,
  axis: ModelVec2,
): number {
  return ctx.scene.forces
    .filter(
      (def) =>
        def.kind === "applied" &&
        (def.bodyId === undefined || def.bodyId === body.id),
    )
    .reduce((sum, def) => {
      const mode = def.directionMode ?? (def.direction ? "global" : "tangent");
      if (mode !== "global") return sum;
      return sum + dot(unitAxis(def.direction), axis) * (def.magnitude ?? 0);
    }, 0);
}

export function contactBodyIds(
  ctx: ModelContext,
  def: ModelConstraintDef,
): { bodyId: string; otherBodyId: string } {
  const bodyId = def.bodyId ?? ctx.scene.bodies[0]?.id ?? ctx.state.body.id;
  const otherBodyId = def.otherBodyId ?? ctx.scene.bodies[1]?.id;
  if (!otherBodyId || otherBodyId === bodyId) {
    throw new Error("接触约束需要两个不同的物体 bodyId / otherBodyId");
  }
  return { bodyId, otherBodyId };
}

export interface ContactAcceleration {
  aA: number;
  aB: number;
  frictionA: number;
  frictionB: number;
  staticOk: boolean;
  requiredFriction: number;
  maxFriction: number;
  commonAcceleration: number;
}

/** 沿配置轴向分解两物体受力：动摩擦反抗相对运动，静摩擦在极限内保持共同加速度。 */
export function contactAccelerations(
  ctx: ModelContext,
  bodyA: ModelBody,
  bodyB: ModelBody,
  axis: ModelVec2 = { x: 1, y: 0 },
): ContactAcceleration {
  const gravity = -ctx.scene.environment.gravity * axis.y;
  const appliedA = appliedAlong(ctx, bodyA, axis) + gravity;
  const appliedB = appliedAlong(ctx, bodyB, axis) + gravity;
  const relativeVelocity = dot(bodyA.velocity, axis) - dot(bodyB.velocity, axis);
  const commonAcceleration =
    (appliedA + appliedB) / (bodyA.mass + bodyB.mass);
  const frictionDef = ctx.scene.forces.find(
    (force) =>
      force.kind === "friction" &&
      (force.bodyId === undefined ||
        force.bodyId === bodyA.id ||
        force.bodyId === bodyB.id ||
        force.pairBodyId === bodyA.id ||
        force.pairBodyId === bodyB.id),
  );

  if (!frictionDef) {
    return {
      aA: appliedA / bodyA.mass,
      aB: appliedB / bodyB.mass,
      frictionA: 0,
      frictionB: 0,
      staticOk: true,
      requiredFriction: 0,
      maxFriction: 0,
      commonAcceleration,
    };
  }

  const ownerId = frictionDef.bodyId ?? bodyA.id;
  const ownerIsA = ownerId === bodyA.id;
  const owner = ownerIsA ? bodyA : bodyB;
  const normal = frictionDef.normalForce ?? owner.mass * ctx.scene.environment.gravity;
  const coefficient = frictionDef.coefficient ?? 0;
  const maxFriction = coefficient * normal;
  const appliedOwner = ownerIsA ? appliedA : appliedB;
  const needed = owner.mass * commonAcceleration - appliedOwner;
  const requiredFriction = Math.abs(needed);

  if (
    frictionDef.frictionMode === "static" &&
    relativeVelocity === 0 &&
    requiredFriction <= maxFriction + 1e-12
  ) {
    const frictionOwner = needed;
    const frictionA = ownerIsA ? frictionOwner : -frictionOwner;
    return {
      aA: (appliedA + frictionA) / bodyA.mass,
      aB: (appliedB - frictionA) / bodyB.mass,
      frictionA,
      frictionB: -frictionA,
      staticOk: true,
      requiredFriction,
      maxFriction,
      commonAcceleration,
    };
  }

  const slip =
    relativeVelocity > 1e-9
      ? 1
      : relativeVelocity < -1e-9
        ? -1
        : Math.sign(needed) || 1;
  const frictionOwner = -slip * maxFriction;
  const frictionA = ownerIsA ? frictionOwner : -frictionOwner;
  return {
    aA: (appliedA + frictionA) / bodyA.mass,
    aB: (appliedB - frictionA) / bodyB.mass,
    frictionA,
    frictionB: -frictionA,
    staticOk: false,
    requiredFriction,
    maxFriction,
    commonAcceleration,
  };
}

export function contactConstraintModel(
  id: string,
  def: ModelConstraintDef,
): {
  residual(ctx: ModelContext): number;
  reaction(ctx: ModelContext): ModelVec2;
} {
  const axis = unitAxis(def.direction);
  return {
    residual(ctx: ModelContext): number {
      const { bodyId, otherBodyId } = contactBodyIds(ctx, def);
      const a = ctx.state.bodies?.[bodyId]?.position ?? ctx.state.body.position;
      const b =
        ctx.state.bodies?.[otherBodyId]?.position ?? ctx.scene.bodies[1]?.position;
      if (!b) throw new Error("接触约束缺少另一物体");
      const baseA = ctx.scene.bodies.find((item) => item.id === bodyId)?.position ?? a;
      const baseB = ctx.scene.bodies.find((item) => item.id === otherBodyId)?.position ?? b;
      return (
        dot({ x: a.x - b.x, y: a.y - b.y }, axis) -
        dot({ x: baseA.x - baseB.x, y: baseA.y - baseB.y }, axis)
      );
    },
    reaction(ctx: ModelContext): ModelVec2 {
      const { bodyId, otherBodyId } = contactBodyIds(ctx, def);
      const a = ctx.state.bodies?.[bodyId] ?? ctx.scene.bodies.find((item) => item.id === bodyId);
      const b =
        ctx.state.bodies?.[otherBodyId] ?? ctx.scene.bodies.find((item) => item.id === otherBodyId);
      if (!a || !b) throw new Error("接触约束缺少物体状态");
      return scale(axis, contactAccelerations(ctx, a, b, axis).frictionA);
    },
  };
}
