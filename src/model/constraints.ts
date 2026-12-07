import type {
  ModelContext,
  ModelConstraintDef,
  ModelConstraintModel,
  ModelGeometryDef,
  ModelVec2,
} from "./types.js";

const DOMAIN_EPS = 1e-9;

function add(a: ModelVec2, b: ModelVec2): ModelVec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

function scale(v: ModelVec2, factor: number): ModelVec2 {
  return { x: v.x * factor, y: v.y * factor };
}

function dot(a: ModelVec2, b: ModelVec2): number {
  return a.x * b.x + a.y * b.y;
}

function massOf(ctx: ModelContext): number {
  if (ctx.state.body.mass > 0) return ctx.state.body.mass;
  const body = ctx.scene.bodies[0];
  if (!body) throw new Error("场景中没有可计算约束力的物体");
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

function groundGeometry(ctx: ModelContext, id: string) {
  const geometry = ctx.geometry[id];
  if (!geometry || geometry.kind !== "ground") {
    throw new Error(`几何 ${id} 不是地面`);
  }
  return geometry;
}

export function circleResidual(
  point: ModelVec2,
  center: ModelVec2,
  radius: number,
): number {
  return Math.hypot(point.x - center.x, point.y - center.y) - radius;
}

export function lineResidual(
  point: ModelVec2,
  from: ModelVec2,
  normal: ModelVec2,
): number {
  return dot({ x: point.x - from.x, y: point.y - from.y }, normal);
}

export const lineConstraintModel: ModelConstraintModel = {
  id: "constraint.incline",
  kind: "line",
  side: "unilateral-outer",
  toWorld(q: Record<string, number>, ctx: ModelContext): ModelVec2 {
    const line = lineGeometry(ctx, "geometry.incline");
    return add(line.from, scale(line.tangent, q.s ?? 0));
  },
  tangentAt(_q: Record<string, number>, ctx: ModelContext): ModelVec2 {
    return lineGeometry(ctx, "geometry.incline").tangent;
  },
  normalAt(_q: Record<string, number>, ctx: ModelContext): ModelVec2 {
    return lineGeometry(ctx, "geometry.incline").normal;
  },
  reaction(ctx: ModelContext): ModelVec2 {
    const line = lineGeometry(ctx, "geometry.incline");
    const magnitude =
      massOf(ctx) * ctx.scene.environment.gravity * line.tangent.x;
    return scale(line.normal, magnitude);
  },
  residual(ctx: ModelContext): number {
    const line = lineGeometry(ctx, "geometry.incline");
    return lineResidual(ctx.state.body.position, line.from, line.normal);
  },
  isWithinDomain(point: ModelVec2, ctx: ModelContext): boolean {
    const line = lineGeometry(ctx, "geometry.incline");
    const length = Math.hypot(line.to.x - line.from.x, line.to.y - line.from.y);
    const s = dot(
      { x: point.x - line.from.x, y: point.y - line.from.y },
      line.tangent,
    );
    return s >= -DOMAIN_EPS && s <= length + DOMAIN_EPS;
  },
};

function circleTheta(ctx: ModelContext, circle: Extract<ModelGeometryDef, { kind: "circle" }>): number {
  const stored = ctx.q.theta;
  if (stored !== undefined) return stored;
  return Math.atan2(
    ctx.state.body.position.y - circle.center.y,
    ctx.state.body.position.x - circle.center.x,
  );
}

function circleNormalScalar(ctx: ModelContext): number {
  const circle = circleGeometry(ctx, "geometry.circularTrack");
  const v = ctx.q.v ?? 0;
  const theta = circleTheta(ctx, circle);
  return (
    massOf(ctx) *
    ((v * v) / circle.radius - ctx.scene.environment.gravity * Math.sin(theta))
  );
}

export const circleConstraintModel: ModelConstraintModel = {
  id: "constraint.circular",
  kind: "circle",
  side: "unilateral-inner",
  toWorld(q: Record<string, number>, ctx: ModelContext): ModelVec2 {
    const circle = circleGeometry(ctx, "geometry.circularTrack");
    const theta = q.theta ?? 0;
    return {
      x: circle.center.x + circle.radius * Math.cos(theta),
      y: circle.center.y + circle.radius * Math.sin(theta),
    };
  },
  tangentAt(q: Record<string, number>, ctx: ModelContext): ModelVec2 {
    const circle = circleGeometry(ctx, "geometry.circularTrack");
    const theta = q.theta ?? circleTheta(ctx, circle);
    return { x: -Math.sin(theta), y: Math.cos(theta) };
  },
  normalAt(q: Record<string, number>, ctx: ModelContext): ModelVec2 {
    const circle = circleGeometry(ctx, "geometry.circularTrack");
    const theta = q.theta ?? circleTheta(ctx, circle);
    return { x: -Math.cos(theta), y: -Math.sin(theta) };
  },
  reaction(ctx: ModelContext): ModelVec2 {
    const circle = circleGeometry(ctx, "geometry.circularTrack");
    const theta = circleTheta(ctx, circle);
    const inward = { x: -Math.cos(theta), y: -Math.sin(theta) };
    return scale(inward, circleNormalScalar(ctx));
  },
  residual(ctx: ModelContext): number {
    const circle = circleGeometry(ctx, "geometry.circularTrack");
    return circleResidual(ctx.state.body.position, circle.center, circle.radius);
  },
  isWithinDomain(point: ModelVec2, ctx: ModelContext): boolean {
    const circle = circleGeometry(ctx, "geometry.circularTrack");
    const theta = Math.atan2(
      point.y - circle.center.y,
      point.x - circle.center.x,
    );
    return (
      theta >= circle.startAngle - DOMAIN_EPS &&
      (circle.endAngle === undefined || theta <= circle.endAngle + DOMAIN_EPS)
    );
  },
};

export const groundConstraintModel: ModelConstraintModel = {
  id: "constraint.ground",
  kind: "ground",
  side: "unilateral-outer",
  toWorld(q: Record<string, number>, ctx: ModelContext): ModelVec2 {
    return { x: q.x ?? 0, y: groundGeometry(ctx, "geometry.ground").y };
  },
  tangentAt(): ModelVec2 {
    return { x: 1, y: 0 };
  },
  normalAt(): ModelVec2 {
    return { x: 0, y: 1 };
  },
  reaction(): ModelVec2 {
    return { x: 0, y: 0 };
  },
  residual(ctx: ModelContext): number {
    return ctx.state.body.position.y - groundGeometry(ctx, "geometry.ground").y;
  },
  isWithinDomain(): boolean {
    return true;
  },
};

export interface ModelConstraintRegistry {
  get(id: string): ModelConstraintModel | undefined;
  residual(id: string, ctx: ModelContext): number;
  isWithinDomain(id: string, point: ModelVec2, ctx: ModelContext): boolean;
  toWorld(id: string, q: Record<string, number>, ctx: ModelContext): ModelVec2;
}

export function createConstraintRegistry(
  defs: ModelConstraintDef[],
): ModelConstraintRegistry {
  const models = new Map<string, ModelConstraintModel>();

  for (const def of defs) {
    const model =
      def.id === "constraint.incline"
        ? lineConstraintModel
        : def.id === "constraint.circular"
          ? circleConstraintModel
          : def.id === "constraint.ground"
            ? groundConstraintModel
            : undefined;
    if (model) models.set(def.id, model);
  }

  function requireModel(id: string): ModelConstraintModel {
    const model = models.get(id);
    if (!model) throw new Error(`没有注册约束模型 ${id}`);
    return model;
  }

  return {
    get(id: string): ModelConstraintModel | undefined {
      return models.get(id);
    },
    residual(id: string, ctx: ModelContext): number {
      return requireModel(id).residual(ctx);
    },
    isWithinDomain(id: string, point: ModelVec2, ctx: ModelContext): boolean {
      return requireModel(id).isWithinDomain(point, ctx);
    },
    toWorld(id: string, q: Record<string, number>, ctx: ModelContext): ModelVec2 {
      return requireModel(id).toWorld(q, ctx);
    },
  };
}
