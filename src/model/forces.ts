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

function dot(a: ModelVec2, b: ModelVec2): number {
  return a.x * b.x + a.y * b.y;
}

function massOf(ctx: ModelContext): number {
  if (ctx.state.body.mass > 0) return ctx.state.body.mass;
  const body = ctx.scene.bodies[0];
  if (!body) throw new Error("场景中没有可计算受力的物体");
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

function slopeAngleOf(
  line: Extract<ModelGeometryDef, { kind: "line" }>,
): number {
  return line.slopeAngle ?? Math.atan2(-line.tangent.y, line.tangent.x);
}

function sideForGeometry(ctx: ModelContext, geometryId: string): string {
  const constraint = ctx.scene.constraints.find(
    (item) => item.geometryId === geometryId,
  );
  return constraint?.side ?? "unilateral-inner";
}

function thetaFromContext(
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

function circleNormalMagnitude(
  ctx: ModelContext,
  geometryId: string,
  side = sideForGeometry(ctx, geometryId),
): number {
  const circle = circleGeometry(ctx, geometryId);
  const v = ctx.q.v ?? 0;
  const theta = thetaFromContext(ctx, circle);
  const mass = massOf(ctx);
  const gravity = ctx.scene.environment.gravity;
  const inwardMagnitude =
    mass * ((v * v) / circle.radius - gravity * Math.sin(theta));
  return side === "unilateral-outer" ? -inwardMagnitude : inwardMagnitude;
}

function circleNormalVector(
  ctx: ModelContext,
  geometryId: string,
  side = sideForGeometry(ctx, geometryId),
): ModelVec2 {
  const circle = circleGeometry(ctx, geometryId);
  const theta = thetaFromContext(ctx, circle);
  const radial = { x: Math.cos(theta), y: Math.sin(theta) };
  return scale(radial, -circleNormalMagnitude(ctx, geometryId, side));
}

/**
 * 旧签名保留：默认读取 geometry.circularTrack 且按内侧接触计算。
 * 新代码用 createNormalForceModel(def) 从 def.geometryId 取几何。
 */
export function circleNormalForceFor(
  scene: ModelSceneConfig,
  geometryId: string,
  v: number,
  theta: number,
  mass = scene.bodies[0]?.mass ?? 1,
  side = "unilateral-inner",
): number {
  const circle = scene.geometry.find(
    (item): item is Extract<ModelGeometryDef, { kind: "circle" }> =>
      item.id === geometryId && item.kind === "circle",
  );
  if (!circle) throw new Error(`场景缺少圆弧几何 ${geometryId}`);
  const inward =
    mass * ((v * v) / circle.radius - scene.environment.gravity * Math.sin(theta));
  return side === "unilateral-outer" ? -inward : inward;
}

export function circularNormalForce(
  scene: ModelSceneConfig,
  v: number,
  theta: number,
  mass = scene.bodies[0]?.mass ?? 1,
): number {
  return circleNormalForceFor(scene, "geometry.circularTrack", v, theta, mass);
}

export function circularNormalScalar(ctx: ModelContext): number {
  return circleNormalMagnitude(ctx, "geometry.circularTrack");
}

export function circleNormalScalarFor(
  ctx: ModelContext,
  geometryId: string,
  side?: string,
): number {
  return circleNormalMagnitude(ctx, geometryId, side);
}

export const gravityForceModel: ModelForceModel = {
  id: "force.gravity",
  kind: "gravity",
  dependsOn: [],
  evaluate(ctx: ModelContext): ModelVec2 {
    return { x: 0, y: -massOf(ctx) * ctx.scene.environment.gravity };
  },
};

export function createNormalForceModel(def: ModelForceDef): ModelForceModel {
  const geometryId = def.geometryId ?? "geometry.incline";
  return {
    id: def.id,
    kind: "normal",
    dependsOn: def.dependsOn,
    evaluate(ctx: ModelContext): ModelVec2 {
      const geometry = geometryOf(ctx, geometryId);
      if (geometry.kind === "line") {
        const cosSlope = Math.cos(slopeAngleOf(geometry));
        return scale(
          geometry.normal,
          massOf(ctx) * ctx.scene.environment.gravity * cosSlope,
        );
      }
      if (geometry.kind === "circle") {
        return circleNormalVector(ctx, geometryId);
      }
      if (geometry.kind === "ground") {
        return { x: 0, y: massOf(ctx) * ctx.scene.environment.gravity };
      }
      throw new Error(`几何 ${geometryId} 不支持法向力模型`);
    },
  };
}

export const inclineNormalForceModel: ModelForceModel = {
  id: "force.normal.incline",
  kind: "normal",
  dependsOn: ["geometry.incline", "constraint.incline"],
  evaluate: createNormalForceModel({
    id: "force.normal.incline",
    kind: "normal",
    dependsOn: ["geometry.incline", "constraint.incline"],
    geometryId: "geometry.incline",
  }).evaluate,
};

export function createFrictionForceModel(def: ModelForceDef): ModelForceModel {
  const coefficient = def.coefficient ?? 0;
  const geometryId = def.geometryId ?? "geometry.incline";
  return {
    id: def.id,
    kind: "friction",
    dependsOn: def.dependsOn,
    evaluate(ctx: ModelContext): ModelVec2 {
      const geometry = geometryOf(ctx, geometryId);
      const mass = massOf(ctx);
      const gravity = ctx.scene.environment.gravity;
      if (geometry.kind === "line") {
        const direction = (ctx.q.v ?? 0) >= 0 ? 1 : -1;
        const magnitude =
          coefficient * mass * gravity * Math.cos(slopeAngleOf(geometry));
        return scale(geometry.tangent, -magnitude * direction);
      }
      if (geometry.kind === "ground") {
        const direction = (ctx.state.body.velocity.x ?? 0) >= 0 ? 1 : -1;
        return { x: -coefficient * mass * gravity * direction, y: 0 };
      }
      if (geometry.kind === "circle") {
        const theta = thetaFromContext(ctx, geometry);
        const dir = ctx.q.dir === -1 ? -1 : 1;
        const tangent = scale(
          { x: -Math.sin(theta), y: Math.cos(theta) },
          dir,
        );
        const speed = ctx.q.v ?? 0;
        if (speed === 0) return { x: 0, y: 0 };
        const magnitude =
          coefficient * Math.abs(circleNormalMagnitude(ctx, geometryId));
        return scale(tangent, -magnitude * Math.sign(speed));
      }
      throw new Error(`几何 ${geometryId} 不支持摩擦力模型`);
    },
  };
}

export const createInclineFrictionForceModel = createFrictionForceModel;

/** 外加恒力的方向解析：全局向量、沿切线或与切线成固定角。 */
export function appliedForceVector(
  def: ModelForceDef,
  geometry: ModelGeometryDef,
  theta?: number,
  dir: 1 | -1 = 1,
): ModelVec2 {
  const magnitude = def.magnitude ?? 0;
  const mode = def.directionMode ?? (def.direction ? "global" : "tangent");
  let base: ModelVec2;

  if (mode === "global") {
    const direction = def.direction ?? { x: 1, y: 0 };
    const length = Math.hypot(direction.x, direction.y);
    base =
      length > 0
        ? { x: direction.x / length, y: direction.y / length }
        : { x: 1, y: 0 };
  } else {
    let tangent: ModelVec2;
    if (geometry.kind === "line") {
      tangent = geometry.tangent;
    } else if (geometry.kind === "circle" && theta !== undefined) {
      tangent = scale({ x: -Math.sin(theta), y: Math.cos(theta) }, dir);
    } else {
      tangent = { x: 1, y: 0 };
    }
    if (mode === "angle_to_tangent") {
      const angle = def.angle ?? 0;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      base = {
        x: tangent.x * cos - tangent.y * sin,
        y: tangent.x * sin + tangent.y * cos,
      };
    } else if (mode === "anti_tangent") {
      base = scale(tangent, -1);
    } else {
      base = tangent;
    }
  }

  return scale(base, magnitude);
}

export function createAppliedForceModel(def: ModelForceDef): ModelForceModel {
  const geometryId = def.geometryId ?? "geometry.incline";
  return {
    id: def.id,
    kind: "applied",
    dependsOn: def.dependsOn,
    evaluate(ctx: ModelContext): ModelVec2 {
      const geometry = geometryOf(ctx, geometryId);
      const theta =
        geometry.kind === "circle" ? thetaFromContext(ctx, geometry) : undefined;
      return appliedForceVector(
        def,
        geometry,
        theta,
        ctx.q.dir === -1 ? -1 : 1,
      );
    },
  };
}

export type SpringGeometry = Extract<ModelGeometryDef, { kind: "spring" }>;

export function springAxis(geometry: SpringGeometry): ModelVec2 {
  const length = Math.hypot(geometry.axis.x, geometry.axis.y);
  return length > 0
    ? { x: geometry.axis.x / length, y: geometry.axis.y / length }
    : { x: 1, y: 0 };
}

/** 沿弹簧轴向的形变量：正为伸长，负为压缩。 */
export function springDeformation(
  position: ModelVec2,
  geometry: SpringGeometry,
): number {
  const axis = springAxis(geometry);
  return (
    dot(
      { x: position.x - geometry.anchor.x, y: position.y - geometry.anchor.y },
      axis,
    ) - geometry.restLength
  );
}

/**
 * 弹簧是否施力。
 * - bilateral：既拉又推（连接体）
 * - unilateral-outer：仅受压接触（小球落到弹簧上，分离后无力）
 * - unilateral-inner：仅受拉接触
 */
export function springForceActive(
  ctx: ModelContext,
  geometryId: string,
  deformation: number,
): boolean {
  const side = ctx.scene.constraints.find(
    (constraint) => constraint.geometryId === geometryId,
  )?.side;
  if (side === "unilateral-outer") return deformation <= 1e-12;
  if (side === "unilateral-inner") return deformation >= -1e-12;
  return true;
}

export function springForceVector(
  position: ModelVec2,
  geometry: SpringGeometry,
  springConstant: number,
): ModelVec2 {
  return scale(
    springAxis(geometry),
    -springConstant * springDeformation(position, geometry),
  );
}

export function springConstantFor(
  ctx: ModelContext,
  geometryId?: string,
): number {
  const def = ctx.scene.forces.find(
    (force) =>
      force.kind === "spring" &&
      (geometryId === undefined ||
        force.geometryId === undefined ||
        force.geometryId === geometryId),
  );
  return def?.springConstant ?? def?.coefficient ?? 0;
}

export function springAngularFrequency(
  springConstant: number,
  mass: number,
): number {
  if (!(mass > 0) || !(springConstant > 0)) return 0;
  return Math.sqrt(springConstant / mass);
}

export function springPeriod(springConstant: number, mass: number): number {
  const omega = springAngularFrequency(springConstant, mass);
  return omega > 0 ? (2 * Math.PI) / omega : 0;
}

export function createSpringForceModel(def: ModelForceDef): ModelForceModel {
  const geometryId = def.geometryId ?? "geometry.spring";
  return {
    id: def.id,
    kind: "spring",
    dependsOn: def.dependsOn,
    evaluate(ctx: ModelContext): ModelVec2 {
      const geometry = geometryOf(ctx, geometryId);
      if (geometry.kind !== "spring") {
        throw new Error(`几何 ${geometryId} 不是弹簧`);
      }
      const deformation = springDeformation(ctx.state.body.position, geometry);
      if (!springForceActive(ctx, geometryId, deformation)) return { x: 0, y: 0 };
      const springConstant = def.springConstant ?? def.coefficient ?? 0;
      return springForceVector(ctx.state.body.position, geometry, springConstant);
    },
    potentialEnergy(ctx: ModelContext): number {
      const geometry = geometryOf(ctx, geometryId);
      if (geometry.kind !== "spring") return 0;
      const deformation = springDeformation(ctx.state.body.position, geometry);
      if (!springForceActive(ctx, geometryId, deformation)) return 0;
      const springConstant = def.springConstant ?? def.coefficient ?? 0;
      return 0.5 * springConstant * deformation * deformation;
    },
  };
}

/** 绳张力：大小由关联体运动模型写入 q.T，方向由力定义给出。 */
export function createTensionForceModel(def: ModelForceDef): ModelForceModel {
  const direction = def.direction ?? { x: 1, y: 0 };
  const length = Math.hypot(direction.x, direction.y);
  const unit = length > 0
    ? { x: direction.x / length, y: direction.y / length }
    : { x: 1, y: 0 };
  return {
    id: def.id,
    kind: "tension",
    dependsOn: def.dependsOn,
    evaluate(ctx: ModelContext): ModelVec2 {
      return scale(unit, ctx.q.T ?? 0);
    },
  };
}

export const circularNormalForceModel: ModelForceModel = {
  id: "force.normal.circular",
  kind: "normal",
  dependsOn: ["geometry.circularTrack", "constraint.circular"],
  evaluate(ctx: ModelContext): ModelVec2 {
    return circleNormalVector(ctx, "geometry.circularTrack");
  },
};

/** 力模型工厂：按 ModelForceDef.kind 注册，新增力类型不需要改本文件。 */
export type ModelForceFactory = (def: ModelForceDef) => ModelForceModel | undefined;

const FORCE_FACTORIES = new Map<string, ModelForceFactory>();

/** 注册新的力工厂；重复注册同一 kind 会被拒绝，避免覆盖已验证核心。 */
export function registerForceFactory(kind: string, factory: ModelForceFactory): void {
  if (FORCE_FACTORIES.has(kind)) {
    throw new Error(`力工厂 ${kind} 已注册，不能重复注册`);
  }
  FORCE_FACTORIES.set(kind, factory);
}

export function registeredForceKinds(): string[] {
  return [...FORCE_FACTORIES.keys()];
}

registerForceFactory("gravity", () => gravityForceModel);
registerForceFactory("normal", createNormalForceModel);
registerForceFactory("friction", createFrictionForceModel);
registerForceFactory("applied", createAppliedForceModel);
registerForceFactory("spring", createSpringForceModel);
registerForceFactory("tension", createTensionForceModel);

function modelForDef(
  def: ModelForceDef,
  factories: ReadonlyMap<string, ModelForceFactory>,
): ModelForceModel | undefined {
  return factories.get(def.kind)?.(def);
}

export interface ModelForceRegistry {
  get(id: string): ModelForceModel | undefined;
  evaluateAll(ctx: ModelContext, ids: string[]): Record<string, ModelVec2>;
  total(ctx: ModelContext, ids: string[]): ModelVec2;
}

/**
 * 构造场景级力注册表。额外工厂可显式注入（测试/隔离场景），
 * 与全局 registerForceFactory 注册的工厂合并，后者仍是默认来源。
 */
export function createForceRegistry(
  defs: ModelForceDef[],
  extraFactories: Record<string, ModelForceFactory> = {},
): ModelForceRegistry {
  const factories = new Map<string, ModelForceFactory>([
    ...FORCE_FACTORIES,
    ...Object.entries(extraFactories),
  ]);
  const models = new Map<string, ModelForceModel>();

  for (const def of defs) {
    const model = modelForDef(def, factories);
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
