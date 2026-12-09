import type {
  ModelContext,
  ModelConstraintDef,
  ModelConstraintModel,
  ModelGeometryDef,
  ModelVec2,
} from "./types.js";
import {
  contactBodyIds,
  contactConstraintModel,
  unitAxis,
} from "./contact.js";
import {
  circleNormalScalarFor,
  springAxis,
  springConstantFor,
  springDeformation,
  springForceActive,
  type SpringGeometry,
} from "./forces.js";

const DOMAIN_EPS = 1e-9;

function add(a: ModelVec2, b: ModelVec2): ModelVec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

function scale(v: ModelVec2, factor: number): ModelVec2 {
  return { x: v.x * factor, y: v.y * factor };
}

function vec(x: number, y: number): ModelVec2 {
  return { x, y };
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

function geometryOf(ctx: ModelContext, id: string): ModelGeometryDef {
  const geometry = ctx.geometry[id];
  if (!geometry) throw new Error(`场景缺少几何 ${id}`);
  return geometry;
}

function lineGeometry(ctx: ModelContext, id: string) {
  const geometry = geometryOf(ctx, id);
  if (geometry.kind !== "line") throw new Error(`几何 ${id} 不是直线`);
  return geometry;
}

function circleGeometry(ctx: ModelContext, id: string) {
  const geometry = geometryOf(ctx, id);
  if (geometry.kind !== "circle") throw new Error(`几何 ${id} 不是圆弧`);
  return geometry;
}

function groundGeometry(ctx: ModelContext, id: string) {
  const geometry = geometryOf(ctx, id);
  if (geometry.kind !== "ground") throw new Error(`几何 ${id} 不是地面`);
  return geometry;
}

function springGeometry(ctx: ModelContext, id: string): SpringGeometry {
  const geometry = geometryOf(ctx, id);
  if (geometry.kind !== "spring") throw new Error(`几何 ${id} 不是弹簧`);
  return geometry;
}

function pulleyGeometry(
  ctx: ModelContext,
  id: string,
): Extract<ModelGeometryDef, { kind: "pulley" }> {
  const geometry = geometryOf(ctx, id);
  if (geometry.kind !== "pulley") throw new Error(`几何 ${id} 不是滑轮`);
  return geometry;
}

function unit(v: ModelVec2): ModelVec2 {
  const length = Math.hypot(v.x, v.y);
  return length > 0 ? { x: v.x / length, y: v.y / length } : { x: 1, y: 0 };
}

export interface RopeEndpoints {
  bodyId: string;
  otherBodyId: string;
  direction: ModelVec2;
  otherDirection: ModelVec2;
  basePosition: ModelVec2;
  otherBasePosition: ModelVec2;
}

/** 从绳约束声明解析两端物体、运动方向与初始位置。 */
export function ropeEndpoints(
  ctx: ModelContext,
  def: ModelConstraintDef,
): RopeEndpoints {
  const bodyId = def.bodyId ?? ctx.scene.bodies[0]?.id ?? ctx.state.body.id;
  const otherBodyId = def.otherBodyId ?? ctx.scene.bodies[1]?.id;
  if (!otherBodyId || otherBodyId === bodyId) {
    throw new Error("绳约束需要两个不同的物体 bodyId / otherBodyId");
  }
  const body = ctx.scene.bodies.find((item) => item.id === bodyId);
  const other = ctx.scene.bodies.find((item) => item.id === otherBodyId);
  if (!body || !other) throw new Error("绳约束引用了场景中不存在的物体");
  return {
    bodyId,
    otherBodyId,
    direction: unit(def.direction ?? { x: 1, y: 0 }),
    otherDirection: unit(def.otherDirection ?? { x: 0, y: -1 }),
    basePosition: { ...body.position },
    otherBasePosition: { ...other.position },
  };
}

export function bodyInContext(ctx: ModelContext, id: string) {
  return ctx.state.bodies?.[id] ?? ctx.scene.bodies.find((body) => body.id === id) ?? ctx.state.body;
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

export function createLineConstraintModel(
  def: ModelConstraintDef,
): ModelConstraintModel {
  const geometryId = def.geometryId ?? "geometry.incline";
  return {
    id: def.id,
    kind: "line",
    side: def.side,
    toWorld(q: Record<string, number>, ctx: ModelContext): ModelVec2 {
      const line = lineGeometry(ctx, geometryId);
      return add(line.from, scale(line.tangent, q.s ?? 0));
    },
    tangentAt(_q: Record<string, number>, ctx: ModelContext): ModelVec2 {
      return lineGeometry(ctx, geometryId).tangent;
    },
    normalAt(_q: Record<string, number>, ctx: ModelContext): ModelVec2 {
      return lineGeometry(ctx, geometryId).normal;
    },
    reaction(ctx: ModelContext): ModelVec2 {
      const line = lineGeometry(ctx, geometryId);
      const magnitude =
        massOf(ctx) * ctx.scene.environment.gravity * line.tangent.x;
      return scale(line.normal, magnitude);
    },
    residual(ctx: ModelContext): number {
      const line = lineGeometry(ctx, geometryId);
      return lineResidual(ctx.state.body.position, line.from, line.normal);
    },
    isWithinDomain(point: ModelVec2, ctx: ModelContext): boolean {
      const line = lineGeometry(ctx, geometryId);
      const length = Math.hypot(line.to.x - line.from.x, line.to.y - line.from.y);
      const s = dot(
        { x: point.x - line.from.x, y: point.y - line.from.y },
        line.tangent,
      );
      return s >= -DOMAIN_EPS && s <= length + DOMAIN_EPS;
    },
  };
}

export const lineConstraintModel = createLineConstraintModel({
  id: "constraint.incline",
  kind: "line",
  side: "unilateral-outer",
  geometryId: "geometry.incline",
});

function circleTheta(
  ctx: ModelContext,
  geometry: Extract<ModelGeometryDef, { kind: "circle" }>,
): number {
  const stored = ctx.q.theta;
  if (stored !== undefined) return stored;
  return Math.atan2(
    ctx.state.body.position.y - geometry.center.y,
    ctx.state.body.position.x - geometry.center.x,
  );
}

export function createCircleConstraintModel(
  def: ModelConstraintDef,
): ModelConstraintModel {
  const geometryId = def.geometryId ?? "geometry.circularTrack";
  const side = def.side ?? "unilateral-inner";
  const outward = side === "unilateral-outer";

  return {
    id: def.id,
    kind: "circle",
    side,
    toWorld(q: Record<string, number>, ctx: ModelContext): ModelVec2 {
      const circle = circleGeometry(ctx, geometryId);
      const theta = q.theta ?? 0;
      return {
        x: circle.center.x + circle.radius * Math.cos(theta),
        y: circle.center.y + circle.radius * Math.sin(theta),
      };
    },
    tangentAt(q: Record<string, number>, ctx: ModelContext): ModelVec2 {
      const circle = circleGeometry(ctx, geometryId);
      const theta = q.theta ?? circleTheta(ctx, circle);
      return { x: -Math.sin(theta), y: Math.cos(theta) };
    },
    normalAt(q: Record<string, number>, ctx: ModelContext): ModelVec2 {
      const circle = circleGeometry(ctx, geometryId);
      const theta = q.theta ?? circleTheta(ctx, circle);
      const radial = { x: Math.cos(theta), y: Math.sin(theta) };
      return scale(radial, outward ? 1 : -1);
    },
    reaction(ctx: ModelContext): ModelVec2 {
      const circle = circleGeometry(ctx, geometryId);
      const theta = circleTheta(ctx, circle);
      const radial = { x: Math.cos(theta), y: Math.sin(theta) };
      const magnitude = circleNormalScalarFor(ctx, geometryId, side);
      return scale(radial, -magnitude);
    },
    residual(ctx: ModelContext): number {
      const circle = circleGeometry(ctx, geometryId);
      const residual = circleResidual(
        ctx.state.body.position,
        circle.center,
        circle.radius,
      );
      return outward ? -residual : residual;
    },
    isWithinDomain(point: ModelVec2, ctx: ModelContext): boolean {
      const circle = circleGeometry(ctx, geometryId);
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
}

export const circleConstraintModel = createCircleConstraintModel({
  id: "constraint.circular",
  kind: "circle",
  side: "unilateral-inner",
  geometryId: "geometry.circularTrack",
});

export function createGroundConstraintModel(
  def: ModelConstraintDef,
): ModelConstraintModel {
  const geometryId = def.geometryId ?? "geometry.ground";
  return {
    id: def.id,
    kind: "ground",
    side: def.side,
    toWorld(q: Record<string, number>, ctx: ModelContext): ModelVec2 {
      return { x: q.x ?? 0, y: groundGeometry(ctx, geometryId).y };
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
      return ctx.state.body.position.y - groundGeometry(ctx, geometryId).y;
    },
    isWithinDomain(): boolean {
      return true;
    },
  };
}

export const groundConstraintModel = createGroundConstraintModel({
  id: "constraint.ground",
  kind: "ground",
  side: "unilateral-outer",
  geometryId: "geometry.ground",
});

/** 弹簧约束：广义坐标 x 为轴向形变，可双向连接或仅受压接触。 */
export function createSpringConstraintModel(
  def: ModelConstraintDef,
): ModelConstraintModel {
  const geometryId = def.geometryId ?? "geometry.spring";
  const side = def.side ?? "bilateral";
  return {
    id: def.id,
    kind: "spring",
    side,
    toWorld(q: Record<string, number>, ctx: ModelContext): ModelVec2 {
      const spring = springGeometry(ctx, geometryId);
      const axis = springAxis(spring);
      return add(
        spring.anchor,
        scale(axis, spring.restLength + (q.x ?? 0)),
      );
    },
    tangentAt(_q: Record<string, number>, ctx: ModelContext): ModelVec2 {
      return springAxis(springGeometry(ctx, geometryId));
    },
    normalAt(_q: Record<string, number>, ctx: ModelContext): ModelVec2 {
      const axis = springAxis(springGeometry(ctx, geometryId));
      return vec(-axis.y, axis.x);
    },
    reaction(ctx: ModelContext): ModelVec2 {
      const spring = springGeometry(ctx, geometryId);
      const deformation = springDeformation(ctx.state.body.position, spring);
      if (!springForceActive(ctx, geometryId, deformation)) return vec(0, 0);
      return scale(springAxis(spring), -springConstantFor(ctx, geometryId) * deformation);
    },
    residual(ctx: ModelContext): number {
      return springDeformation(
        ctx.state.body.position,
        springGeometry(ctx, geometryId),
      );
    },
    isWithinDomain(): boolean {
      return true;
    },
  };
}

/** 定滑轮轻绳约束：两端沿各自绳向的位移相等。 */
export function createRopeConstraintModel(
  def: ModelConstraintDef,
): ModelConstraintModel {
  return {
    id: def.id,
    kind: "rope",
    side: def.side,
    toWorld(q: Record<string, number>, ctx: ModelContext): ModelVec2 {
      pulleyGeometry(ctx, def.geometryId);
      const ends = ropeEndpoints(ctx, def);
      return add(ends.basePosition, scale(ends.direction, q.s ?? 0));
    },
    tangentAt(_q: Record<string, number>, ctx: ModelContext): ModelVec2 {
      pulleyGeometry(ctx, def.geometryId);
      return ropeEndpoints(ctx, def).direction;
    },
    normalAt(_q: Record<string, number>, ctx: ModelContext): ModelVec2 {
      const direction = ropeEndpoints(ctx, def).direction;
      return vec(-direction.y, direction.x);
    },
    reaction(ctx: ModelContext): ModelVec2 {
      const direction = ropeEndpoints(ctx, def).direction;
      return scale(direction, ctx.q.T ?? 0);
    },
    residual(ctx: ModelContext): number {
      const ends = ropeEndpoints(ctx, def);
      const a = bodyInContext(ctx, ends.bodyId).position;
      const b = bodyInContext(ctx, ends.otherBodyId).position;
      return (
        dot({ x: a.x - ends.basePosition.x, y: a.y - ends.basePosition.y }, ends.direction) -
        dot({ x: b.x - ends.otherBasePosition.x, y: b.y - ends.otherBasePosition.y }, ends.otherDirection)
      );
    },
    isWithinDomain(): boolean {
      return true;
    },
  };
}

/** 双体水平接触约束：相对位移与摩擦力。 */
export function createContactConstraintModel(
  def: ModelConstraintDef,
): ModelConstraintModel {
  const helper = contactConstraintModel(def.id, def);
  return {
    id: def.id,
    kind: "contact",
    side: def.side,
    toWorld(q: Record<string, number>, ctx: ModelContext): ModelVec2 {
      const { bodyId } = contactBodyIds(ctx, def);
      const base =
        ctx.scene.bodies.find((item) => item.id === bodyId)?.position ??
        ctx.state.body.position;
      return add(base, scale(unitAxis(def.direction), q.s ?? 0));
    },
    tangentAt(): ModelVec2 {
      return unitAxis(def.direction);
    },
    normalAt(): ModelVec2 {
      const axis = unitAxis(def.direction);
      return { x: -axis.y, y: axis.x };
    },
    reaction(ctx: ModelContext): ModelVec2 {
      return helper.reaction(ctx);
    },
    residual(ctx: ModelContext): number {
      return helper.residual(ctx);
    },
    isWithinDomain(): boolean {
      return true;
    },
  };
}

/** 约束模型工厂：按 ModelConstraintDef.kind 注册，新增约束类型不需要改本文件。 */
export type ModelConstraintFactory = (
  def: ModelConstraintDef,
) => ModelConstraintModel | undefined;

const CONSTRAINT_FACTORIES = new Map<string, ModelConstraintFactory>();

export function registerConstraintFactory(
  kind: string,
  factory: ModelConstraintFactory,
): void {
  if (CONSTRAINT_FACTORIES.has(kind)) {
    throw new Error(`约束工厂 ${kind} 已注册，不能重复注册`);
  }
  CONSTRAINT_FACTORIES.set(kind, factory);
}

export function registeredConstraintKinds(): string[] {
  return [...CONSTRAINT_FACTORIES.keys()];
}

registerConstraintFactory("line", createLineConstraintModel);
registerConstraintFactory("circle", createCircleConstraintModel);
registerConstraintFactory("ground", createGroundConstraintModel);
registerConstraintFactory("spring", createSpringConstraintModel);
registerConstraintFactory("rope", createRopeConstraintModel);
registerConstraintFactory("contact", createContactConstraintModel);

export interface ModelConstraintRegistry {
  get(id: string): ModelConstraintModel | undefined;
  residual(id: string, ctx: ModelContext): number;
  isWithinDomain(id: string, point: ModelVec2, ctx: ModelContext): boolean;
  toWorld(id: string, q: Record<string, number>, ctx: ModelContext): ModelVec2;
}

export function createConstraintRegistry(
  defs: ModelConstraintDef[],
  extraFactories: Record<string, ModelConstraintFactory> = {},
): ModelConstraintRegistry {
  const factories = new Map<string, ModelConstraintFactory>([
    ...CONSTRAINT_FACTORIES,
    ...Object.entries(extraFactories),
  ]);
  const models = new Map<string, ModelConstraintModel>();

  for (const def of defs) {
    const model = factories.get(def.kind)?.(def);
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
