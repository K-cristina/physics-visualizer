import type {
  ModelContext,
  ModelForceDef,
  ModelForceModel,
  ModelGeometryDef,
  ModelSceneConfig,
  ModelVec2,
} from "./types.js";

function scale(v: ModelVec2, factor: number): ModelVec2 {
  return { x: v.x * factor, y: v.y * factor };
}

function add(a: ModelVec2, b: ModelVec2): ModelVec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

function massOf(ctx: ModelContext): number {
  if (ctx.state.body.mass > 0) return ctx.state.body.mass;
  const body = ctx.scene.bodies[0];
  if (!body) throw new Error("场景中没有可计算受力的物体");
  return body.mass;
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

function slopeAngleOf(
  line: Extract<ModelGeometryDef, { kind: "line" }>,
): number {
  return line.slopeAngle ?? Math.atan2(-line.tangent.y, line.tangent.x);
}

export const gravityForceModel: ModelForceModel = {
  id: "force.gravity",
  kind: "gravity",
  dependsOn: [],
  evaluate(ctx: ModelContext): ModelVec2 {
    return { x: 0, y: -massOf(ctx) * ctx.scene.environment.gravity };
  },
};

export const inclineNormalForceModel: ModelForceModel = {
  id: "force.normal.incline",
  kind: "normal",
  dependsOn: ["geometry.incline", "constraint.incline"],
  evaluate(ctx: ModelContext): ModelVec2 {
    const line = lineGeometry(ctx, "geometry.incline");
    const cosSlope = Math.cos(slopeAngleOf(line));
    const magnitude = massOf(ctx) * ctx.scene.environment.gravity * cosSlope;
    return scale(line.normal, magnitude);
  },
};

export function createInclineFrictionForceModel(
  def: ModelForceDef,
): ModelForceModel {
  const coefficient = def.coefficient ?? 0;
  return {
    id: def.id,
    kind: "friction",
    dependsOn: ["geometry.incline", "constraint.incline", "force.normal.incline"],
    evaluate(ctx: ModelContext): ModelVec2 {
      const line = lineGeometry(ctx, "geometry.incline");
      const direction = (ctx.q.v ?? 0) >= 0 ? 1 : -1;
      const magnitude =
        coefficient *
        massOf(ctx) *
        ctx.scene.environment.gravity *
        Math.cos(slopeAngleOf(line));
      return scale(line.tangent, -magnitude * direction);
    },
  };
}

function thetaFromContext(ctx: ModelContext, geometry: Extract<ModelGeometryDef, { kind: "circle" }>): number {
  const stored = ctx.q.theta;
  if (stored !== undefined) return stored;
  return Math.atan2(
    ctx.state.body.position.y - geometry.center.y,
    ctx.state.body.position.x - geometry.center.x,
  );
}

export function circularNormalForce(
  scene: ModelSceneConfig,
  v: number,
  theta: number,
  mass = scene.bodies[0]?.mass ?? 1,
): number {
  const circle = scene.geometry.find(
    (item): item is Extract<ModelGeometryDef, { kind: "circle" }> =>
      item.id === "geometry.circularTrack" && item.kind === "circle",
  );
  if (!circle) throw new Error("场景缺少圆弧几何");
  return (
    mass *
    ((v * v) / circle.radius - scene.environment.gravity * Math.sin(theta))
  );
}

export function circularNormalScalar(ctx: ModelContext): number {
  const circle = circleGeometry(ctx, "geometry.circularTrack");
  const v = ctx.q.v ?? 0;
  const theta = thetaFromContext(ctx, circle);
  return circularNormalForce(ctx.scene, v, theta, massOf(ctx));
}

export const circularNormalForceModel: ModelForceModel = {
  id: "force.normal.circular",
  kind: "normal",
  dependsOn: ["geometry.circularTrack", "constraint.circular"],
  evaluate(ctx: ModelContext): ModelVec2 {
    const circle = circleGeometry(ctx, "geometry.circularTrack");
    const theta = thetaFromContext(ctx, circle);
    const inward = { x: -Math.cos(theta), y: -Math.sin(theta) };
    return scale(inward, circularNormalScalar(ctx));
  },
};

function modelForDef(def: ModelForceDef): ModelForceModel | undefined {
  switch (def.id) {
    case "force.gravity":
      return gravityForceModel;
    case "force.normal.incline":
      return inclineNormalForceModel;
    case "force.friction.incline":
      return createInclineFrictionForceModel(def);
    case "force.normal.circular":
      return circularNormalForceModel;
    default:
      return undefined;
  }
}

export interface ModelForceRegistry {
  get(id: string): ModelForceModel | undefined;
  evaluateAll(ctx: ModelContext, ids: string[]): Record<string, ModelVec2>;
  total(ctx: ModelContext, ids: string[]): ModelVec2;
}

export function createForceRegistry(defs: ModelForceDef[]): ModelForceRegistry {
  const models = new Map<string, ModelForceModel>();

  for (const def of defs) {
    const model = modelForDef(def);
    if (model) models.set(def.id, model);
  }

  return {
    get(id: string): ModelForceModel | undefined {
      return models.get(id);
    },
    evaluateAll(ctx: ModelContext, ids: string[]): Record<string, ModelVec2> {
      const result: Record<string, ModelVec2> = {};
      for (const id of ids) {
        const model = models.get(id);
        if (!model) throw new Error(`没有注册力模型 ${id}`);
        result[id] = model.evaluate(ctx);
      }
      return result;
    },
    total(ctx: ModelContext, ids: string[]): ModelVec2 {
      let sum: ModelVec2 = { x: 0, y: 0 };
      for (const vector of Object.values(this.evaluateAll(ctx, ids))) {
        sum = add(sum, vector);
      }
      return sum;
    },
  };
}
