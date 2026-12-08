import type {
  ModelBody,
  ModelConstraintDef,
  ModelContext,
  ModelVec2,
} from "./types.js";

function appliedAlong(ctx: ModelContext, body: ModelBody): number {
  return ctx.scene.forces
    .filter(
      (def) =>
        def.kind === "applied" &&
        (def.bodyId === undefined || def.bodyId === body.id),
    )
    .reduce((sum, def) => {
      const mode = def.directionMode ?? (def.direction ? "global" : "tangent");
      if (mode !== "global") return sum;
      const direction = def.direction ?? { x: 1, y: 0 };
      const length = Math.hypot(direction.x, direction.y);
      return (
        sum +
        (length > 0 ? direction.x / length : 1) * (def.magnitude ?? 0)
      );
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

/** 水平接触对的受力分解：动摩擦方向反抗相对运动，静摩擦在极限内保持共同加速度。 */
export function contactAccelerations(
  ctx: ModelContext,
  bodyA: ModelBody,
  bodyB: ModelBody,
): ContactAcceleration {
  const appliedA = appliedAlong(ctx, bodyA);
  const appliedB = appliedAlong(ctx, bodyB);
  const relativeVelocity = bodyA.velocity.x - bodyB.velocity.x;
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

  const direction =
    relativeVelocity > 1e-9
      ? 1
      : relativeVelocity < -1e-9
        ? -1
        : Math.sign(needed) || 1;
  const frictionOwner = -direction * maxFriction;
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
  return {
    residual(ctx: ModelContext): number {
      const { bodyId, otherBodyId } = contactBodyIds(ctx, def);
      const a = ctx.state.bodies?.[bodyId]?.position ?? ctx.state.body.position;
      const b =
        ctx.state.bodies?.[otherBodyId]?.position ?? ctx.scene.bodies[1]?.position;
      if (!b) throw new Error("接触约束缺少另一物体");
      const baseA = ctx.scene.bodies.find((item) => item.id === bodyId)?.position ?? a;
      const baseB = ctx.scene.bodies.find((item) => item.id === otherBodyId)?.position ?? b;
      return a.x - b.x - (baseA.x - baseB.x);
    },
    reaction(ctx: ModelContext): ModelVec2 {
      const { bodyId, otherBodyId } = contactBodyIds(ctx, def);
      const a = ctx.state.bodies?.[bodyId] ?? ctx.scene.bodies.find((item) => item.id === bodyId);
      const b =
        ctx.state.bodies?.[otherBodyId] ?? ctx.scene.bodies.find((item) => item.id === otherBodyId);
      if (!a || !b) throw new Error("接触约束缺少物体状态");
      return { x: contactAccelerations(ctx, a, b).frictionA, y: 0 };
    },
  };
}
