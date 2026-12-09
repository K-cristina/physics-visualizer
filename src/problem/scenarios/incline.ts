/**
 * 斜面族场景 recipe（批次 A）：INC-01 光滑下滑 / INC-02 粗糙上滑返回 / INC-03 受外力上滑。
 *
 * 三条都复用内核 motion.incline + 扩展事件 LINE_END（见 inclineEvents.ts），
 * 不修改任何内核文件。物理由 inclineAcceleration 从 geometry/friction/applied 计算。
 */
import { ProblemBuildError } from "../buildError.js";
import { defineCapability } from "../capability.js";
import {
  toModelGeometryKind,
  toModelId,
} from "../bridge.js";
import type {
  ModelEventDef,
  ModelGeometryDef,
  ModelOutputDef,
  ModelSceneConfig,
  ModelStageDef,
} from "../../model/types.js";
import type { QuantityHint, TargetSpec } from "../capability.js";
import type { ProblemIR, SIUnit } from "../types.js";
import type {
  ScenarioAssemblyInput,
  ScenarioRecipe,
  ScenarioSkeleton,
} from "./registry.js";
import {
  inclineGeometry,
  LINE_END_EVENT_ID,
  LINE_END_TYPE,
  TURN_AT_REST_EVENT_ID,
  TURN_AT_REST_TYPE,
} from "./inclineEvents.js";

const ID_SMOOTH = "incline.block_slide";
const ID_FRICTION = "incline.block_slide_with_friction_reversal";
const ID_APPLIED = "incline.block_slide_with_applied_force";

const DEG = Math.PI / 180;

// benchmark 用 degree/dimensionless/boolean 单位：属 capability.extensions.units，
// TS 核心联合不含这些值，这里显式断言（运行时 validate 由扩展词表放行）。
const DEGREE_UNIT = "degree" as SIUnit;
const DIMENSIONLESS_UNIT = "dimensionless" as SIUnit;
const BOOLEAN_UNIT = "boolean" as SIUnit;

const THETA: QuantityHint = {
  id: "theta",
  label: "斜面倾角",
  pattern: /倾角\s*(-?\d+(?:\.\d+)?)\s*(°|度)/,
  fallbackUnit: DEGREE_UNIT,
};
const G: QuantityHint = {
  id: "g",
  label: "重力加速度",
  pattern: /(?:g|重力加速度)\s*(?:取|=|为)?\s*(-?\d+(?:\.\d+)?)/,
  fallbackUnit: "m/s^2",
};

const TARGETS_SMOOTH: TargetSpec[] = [
  { id: "acceleration", label: "加速度", unit: "m/s^2", pattern: /加速度/ },
  { id: "slide_time", label: "滑到底端的时间", unit: "s", pattern: /时间/ },
  { id: "bottom_speed", label: "到达底端的速度", unit: "m/s", pattern: /速度/ },
];
const TARGETS_FRICTION: TargetSpec[] = [
  { id: "max_distance", label: "最大上滑距离", unit: "m", pattern: /最大.{0,4}距离/ },
  { id: "returns", label: "是否返回", unit: BOOLEAN_UNIT, pattern: /返回/ },
  { id: "bottom_speed", label: "滑回底端的速度", unit: "m/s", pattern: /速度/ },
];
const TARGETS_APPLIED: TargetSpec[] = [
  { id: "acceleration", label: "加速度", unit: "m/s^2", pattern: /加速度/ },
];

function valueOf(givens: ProblemIR["givens"], id: string): number | undefined {
  return givens.find((given) => given.id === id)?.value;
}

function unitOf(ir: ProblemIR, id: string): SIUnit | undefined {
  return ir.givens.find((given) => given.id === id)?.unit;
}

function givenValue(ir: ProblemIR, id: string): number {
  const given = ir.givens.find((item) => item.id === id);
  if (!given || !Number.isFinite(given.value)) {
    throw new ProblemBuildError(`缺少参数 ${id}`, "missing_parameter");
  }
  return given.value;
}

function requireUnit(ir: ProblemIR, id: string, unit: SIUnit): void {
  if (unitOf(ir, id) !== unit) {
    throw new ProblemBuildError(`${id} 必须使用 SI 单位 ${unit}`, "missing_parameter");
  }
}

function slopeRadians(ir: ProblemIR): number {
  const theta = givenValue(ir, "theta");
  requireUnit(ir, "theta", DEGREE_UNIT);
  if (!(theta > 0 && theta < 90)) {
    throw new ProblemBuildError(`倾角 ${theta}° 超出 (0,90)`, "invalid_geometry");
  }
  return theta * DEG;
}

/** 三道题共用的 IR 骨架：一个物块 + 一条斜面几何 + 重力（粗糙题再加摩擦）。 */
function makeSkeleton(
  id: string,
  givens: ProblemIR["givens"],
  targets: ProblemIR["targets"],
  withLength: boolean,
  withFriction: boolean,
): ScenarioSkeleton {
  const theta = valueOf(givens, "theta");
  const length = valueOf(givens, "L");
  const known = theta !== undefined && (!withFriction || valueOf(givens, "mu") !== undefined);
  return {
    frame: {
      units: "SI",
      originAnchor: "incline_top",
      origin: { x: 0, y: 0 },
      xAxis: "horizontal_right",
      yAxis: "up",
      gravityDirection: { x: 0, y: -1 },
      groundYExpr: "-inf",
    },
    bodies: [
      {
        id: "block",
        type: "block",
        mass: null,
        initial: { position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 } },
        sourceType: "inferred",
        confidence: 0.9,
      },
    ],
    geometry: [
      {
        id: "incline",
        kind: "incline",
        params: {
          angle: theta ?? 0,
          angleUnit: "degree",
          ...(withLength && length !== undefined ? { length } : {}),
        },
        sourceType: "explicit",
      },
    ],
    relations: [
      { id: "rel_block_incline", type: "lies_on", sourceId: "block", targetId: "incline", sourceType: "inferred" },
    ],
    constraints: [
      {
        id: "constraint.incline",
        type: "surface_constraint",
        objectId: "block",
        geometryId: "incline",
        contactSide: "unilateral-outer",
        sourceType: "physical_model",
      },
    ],
    forces: [
      { id: "force.gravity", type: "gravity", targetObject: "block", sourceType: "physical_model" },
      ...(withFriction
        ? [{ id: "force.friction", type: "friction" as const, targetObject: "block", sourceType: "physical_model" as const }]
        : []),
    ],
    initialConditions: [
      { objectId: "block", position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, sourceType: "explicit" },
    ],
    motionStages: [
      { id: "slide_down", objectId: "block", motionType: "uniform_acceleration", sourceType: "inferred" },
    ],
    candidateEvents: [
      { id: "event.release", type: "release", objectId: "block", sourceType: "inferred", verification: "pending_physics" },
      ...(withLength
        ? [{ id: "event.reachBottom", type: "reach_position" as const, objectId: "block", sourceType: "inferred" as const, verification: "pending_physics" as const }]
        : []),
    ],
    geometryValid: known && (!withLength || length !== undefined),
  };
}

function frameOf(ir: ProblemIR) {
  return {
    id: "world-xy-y-up" as const,
    origin: ir.frame.origin ?? { x: 0, y: 0 },
    basis: { x: { x: 1, y: 0 }, y: { x: 0, y: 1 } },
    gravityDirection: ir.frame.gravityDirection,
    plane: "vertical" as const,
    gravityInPlane: true,
    units: { length: "m" as const, mass: "kg" as const, time: "s" as const, angle: "rad" as const, force: "N" as const, energy: "J" as const },
    anchorReason: "以斜面顶端为原点，x 水平向右，y 向上",
    ambiguous: false,
  };
}

function outputsFor(
  ir: ProblemIR,
  sources: Record<string, ModelOutputDef["source"]>,
): ModelOutputDef[] {
  return ir.targets.flatMap((target) => {
    const source = sources[target.id];
    return source ? [{ id: target.id, label: target.label, unit: target.unit, source }] : [];
  });
}

// ---------- INC-01 光滑下滑 ----------

function assembleSmooth(input: ScenarioAssemblyInput): ScenarioSkeleton {
  const { givens } = input.extraction;
  return makeSkeleton(ID_SMOOTH, givens, input.extraction.targets, true, false);
}

function buildSmooth(ir: ProblemIR): ModelSceneConfig {
  const angle = slopeRadians(ir);
  const length = givenValue(ir, "L");
  requireUnit(ir, "L", "m");
  if (!(length > 0)) throw new ProblemBuildError(`斜面长 ${length} 必须为正`, "invalid_geometry");
  const g = givenValue(ir, "g");
  requireUnit(ir, "g", "m/s^2");
  if (!(g > 0)) throw new ProblemBuildError(`g=${g} 必须为正`, "invalid_geometry");

  const geomId = toModelId("geometry", ir.geometry.find((item) => item.kind === "incline")?.id ?? "incline");
  const geometry: ModelGeometryDef = {
    kind: "line" as const,
    id: geomId,
    ...inclineGeometry(geomId, angle, length),
  } as ModelGeometryDef;
  const body = { id: "block", mass: 1, position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, acceleration: { x: 0, y: 0 } };
  const lineEnd: ModelEventDef = {
    id: LINE_END_EVENT_ID,
    type: LINE_END_TYPE,
    priority: 25,
    fromStages: ["slide_down"],
    geometryId: geomId,
    nextStageId: "bottom",
  };
  const stageGraph: ModelStageDef[] = [
    { id: "slide_down", motionId: "motion.incline", forceIds: ["force.gravity"], constraintIds: [], eventIds: [lineEnd.id], geometryId: geomId },
    { id: "bottom", motionId: "motion.none", forceIds: [], constraintIds: [], eventIds: [], terminal: true },
  ];
  return {
    id: ir.sceneId,
    units: "SI",
    frame: frameOf(ir),
    environment: { gravity: g, airResistance: false, groundY: -1e6 },
    bodies: [body],
    geometry: [geometry],
    forces: [{ id: "force.gravity", kind: "gravity", dependsOn: [] }],
    constraints: [],
    initial: { stageId: "slide_down", body: { ...body }, q: { s: 0, v: 0 }, activeConstraints: [] },
    stageGraph,
    events: [lineEnd],
    outputs: outputsFor(ir, {
      acceleration: { kind: "event_acceleration_magnitude", eventType: LINE_END_TYPE },
      slide_time: { kind: "event_time", eventType: LINE_END_TYPE },
      bottom_speed: { kind: "event_speed", eventType: LINE_END_TYPE },
    }),
  };
}

// ---------- INC-02 粗糙上滑返回 ----------

function assembleFriction(input: ScenarioAssemblyInput): ScenarioSkeleton {
  const { givens } = input.extraction;
  return makeSkeleton(ID_FRICTION, givens, input.extraction.targets, false, true);
}

function buildFriction(ir: ProblemIR): ModelSceneConfig {
  // 题面显式给出 sinθ/cosθ 时，用 asin(sinθ) 作为内核斜率角，
  // 使内核 Math.sin/Math.cos 取到题面精确值（而非 sin37°≈0.6018 的近似）。
  const sinTheta = valueOf(ir.givens, "sin_theta");
  const angle = sinTheta !== undefined && sinTheta > 0 && sinTheta < 1
    ? Math.asin(sinTheta)
    : slopeRadians(ir);
  const mu = givenValue(ir, "mu");
  requireUnit(ir, "mu", DIMENSIONLESS_UNIT);
  if (!(mu >= 0)) throw new ProblemBuildError(`μ=${mu} 不能为负`, "invalid_geometry");
  const v0 = givenValue(ir, "v0");
  requireUnit(ir, "v0", "m/s");
  const g = givenValue(ir, "g");
  requireUnit(ir, "g", "m/s^2");
  if (!(g > 0)) throw new ProblemBuildError(`g=${g} 必须为正`, "invalid_geometry");
  if (!(v0 > 0)) throw new ProblemBuildError(`初速 ${v0} 必须为正`, "invalid_geometry");
  if (Math.sin(angle) <= mu * Math.cos(angle)) {
    throw new ProblemBuildError("sinθ≤μcosθ，物块不会返回", "invalid_geometry");
  }

  // 内核 inclineAcceleration 约定 tangent 指向下坡、slopeAngle=θ。
  // 上滑时 q.v 为负（沿 tangent 反向），减速度 a_up = g(sinθ + μcosθ)。
  const incline = inclineGeometry("geometry.incline", angle, 1e6);
  const upGeometry: ModelGeometryDef = { kind: "line", id: "geometry.incline", ...incline };
  const maxDistance = (v0 * v0) / (2 * g * (Math.sin(angle) + mu * Math.cos(angle)));
  // 返回阶段：from 设在顶点，tangent 指向下坡，s=0 对应顶点，滑行 maxDistance 到底端。
  const returnGeometry: ModelGeometryDef = {
    kind: "line",
    id: "geometry.incline_return",
    from: { x: 0, y: 0 },
    to: { x: maxDistance * incline.tangent.x, y: maxDistance * incline.tangent.y },
    tangent: incline.tangent,
    normal: incline.normal,
    slopeAngle: angle,
  };

  // 上滑初速指向上坡 = -tangent（沿斜面向上），故 q.v=-v0。
  const bodyUp = {
    id: "block",
    mass: 1,
    position: { x: 0, y: 0 },
    velocity: { x: -v0 * incline.tangent.x, y: -v0 * incline.tangent.y },
    acceleration: { x: 0, y: 0 },
  };
  const turn: ModelEventDef = {
    id: TURN_AT_REST_EVENT_ID,
    type: TURN_AT_REST_TYPE,
    priority: 35,
    fromStages: ["incline"],
    nextStageId: "slide_down_return",
  };
  const lineEnd: ModelEventDef = {
    id: LINE_END_EVENT_ID,
    type: LINE_END_TYPE,
    priority: 25,
    fromStages: ["slide_down_return"],
    geometryId: "geometry.incline_return",
    nextStageId: "bottom",
    mark: "returns",
  } as ModelEventDef;

  const stageGraph: ModelStageDef[] = [
    { id: "incline", motionId: "motion.incline", forceIds: ["force.gravity", "force.friction"], constraintIds: [], eventIds: [turn.id], geometryId: upGeometry.id },
    { id: "slide_down_return", motionId: "motion.incline", forceIds: ["force.gravity", "force.friction.return"], constraintIds: [], eventIds: [lineEnd.id], geometryId: returnGeometry.id },
    { id: "bottom", motionId: "motion.none", forceIds: [], constraintIds: [], eventIds: [], terminal: true },
  ];

  return {
    id: ir.sceneId,
    units: "SI",
    frame: frameOf(ir),
    environment: { gravity: g, airResistance: false, groundY: -1e6 },
    bodies: [bodyUp],
    geometry: [upGeometry, returnGeometry],
    forces: [
      { id: "force.gravity", kind: "gravity", dependsOn: [] },
      { id: "force.friction", kind: "friction", dependsOn: [], geometryId: "geometry.incline", coefficient: mu },
      { id: "force.friction.return", kind: "friction", dependsOn: [], geometryId: "geometry.incline_return", coefficient: mu },
    ],
    constraints: [],
    initial: { stageId: "incline", body: { ...bodyUp }, q: { s: 0, v: -v0 }, activeConstraints: [] },
    stageGraph,
    events: [turn, lineEnd],
    outputs: outputsFor(ir, {
      max_distance: { kind: "scalar", key: "max_distance", eventType: TURN_AT_REST_TYPE },
      returns: { kind: "scalar", key: "returns", eventType: LINE_END_TYPE, cast: "boolean" },
      bottom_speed: { kind: "event_speed", eventType: LINE_END_TYPE },
    }),
  };
}

// ---------- INC-03 受外力上滑 ----------

function assembleApplied(input: ScenarioAssemblyInput): ScenarioSkeleton {
  const { givens } = input.extraction;
  return makeSkeleton(ID_APPLIED, givens, input.extraction.targets, false, false);
}

function buildApplied(ir: ProblemIR): ModelSceneConfig {
  const angle = slopeRadians(ir);
  const F = givenValue(ir, "F");
  requireUnit(ir, "F", "N");
  const m = givenValue(ir, "m");
  requireUnit(ir, "m", "kg");
  if (!(m > 0)) throw new ProblemBuildError(`质量 ${m} 必须为正`, "invalid_geometry");
  const g = givenValue(ir, "g");
  requireUnit(ir, "g", "m/s^2");
  if (!(g > 0)) throw new ProblemBuildError(`g=${g} 必须为正`, "invalid_geometry");

  // tangent 指向上坡（运动方向），slopeAngle 取负使重力沿 tangent 减速；
  // applied 沿 tangent（向上），合力 a = F/m − g·sinθ = 10 − 5 = 5 m/s² 向上。
  const geomId = "geometry.incline";
  const up = inclineGeometry(geomId, Math.PI - angle, 1);
  const geometry: ModelGeometryDef = {
    kind: "line",
    id: geomId,
    ...up,
    slopeAngle: angle - Math.PI,
  } as ModelGeometryDef;
  const body = { id: "block", mass: m, position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, acceleration: { x: 0, y: 0 } };
  const lineEnd: ModelEventDef = {
    id: LINE_END_EVENT_ID,
    type: LINE_END_TYPE,
    priority: 25,
    fromStages: ["slide_up"],
    geometryId: geomId,
    nextStageId: "top",
  };
  const stageGraph: ModelStageDef[] = [
    { id: "slide_up", motionId: "motion.incline", forceIds: ["force.gravity", "force.applied"], constraintIds: [], eventIds: [lineEnd.id], geometryId: geomId },
    { id: "top", motionId: "motion.none", forceIds: [], constraintIds: [], eventIds: [], terminal: true },
  ];
  return {
    id: ir.sceneId,
    units: "SI",
    frame: frameOf(ir),
    environment: { gravity: g, airResistance: false, groundY: -1e6 },
    bodies: [body],
    geometry: [geometry],
    forces: [
      { id: "force.gravity", kind: "gravity", dependsOn: [] },
      { id: "force.applied", kind: "applied", dependsOn: [], geometryId: geomId, directionMode: "tangent", magnitude: F },
    ],
    constraints: [],
    initial: { stageId: "slide_up", body: { ...body }, q: { s: 0, v: 0 }, activeConstraints: [] },
    stageGraph,
    events: [lineEnd],
    outputs: outputsFor(ir, {
      acceleration: { kind: "event_acceleration_magnitude", eventType: LINE_END_TYPE },
    }),
  };
}

export const smoothInclineRecipe: ScenarioRecipe = {
  id: ID_SMOOTH,
  capability: defineCapability({
    id: ID_SMOOTH,
    description: "光滑斜面下滑",
    requiredGivens: ["theta", "L", "g"],
    requiredTargets: TARGETS_SMOOTH.map((target) => target.id),
    requiredAssumptions: [],
    ruleHints: {
      scenario: /光滑斜面.{0,30}(静止释放|由静止|从静止)/,
      quantities: [THETA, { id: "L", label: "斜面长度", pattern: /斜面长\s*(-?\d+(?:\.\d+)?)\s*m/, fallbackUnit: "m" }, G],
    },
    targetSpecs: TARGETS_SMOOTH,
    primitives: {
      geometries: ["line"],
      constraints: [],
      forces: ["gravity"],
      motions: ["motion.incline", "motion.none"],
      events: [LINE_END_TYPE],
    },
    outputSources: ["event_acceleration_magnitude", "event_time", "event_speed"],
    rendererKinds: ["line"],
    extensions: { eventTypes: [LINE_END_TYPE], units: ["degree"] },
    sampleText: "一物块从倾角30°的光滑斜面顶端由静止释放，斜面长2 m，重力加速度g取10 m/s²。求物块的加速度、滑到底端的时间和到达底端时的速度大小。",
  }),
  assemble: assembleSmooth,
  build: buildSmooth,
  outputs: (ir) => outputsFor(ir, {
    acceleration: { kind: "event_acceleration_magnitude", eventType: LINE_END_TYPE },
    slide_time: { kind: "event_time", eventType: LINE_END_TYPE },
    bottom_speed: { kind: "event_speed", eventType: LINE_END_TYPE },
  }),
};

export const frictionInclineRecipe: ScenarioRecipe = {
  id: ID_FRICTION,
  capability: defineCapability({
    id: ID_FRICTION,
    description: "粗糙斜面摩擦换向与返回",
    requiredGivens: ["theta", "sin_theta", "cos_theta", "mu", "v0", "g"],
    requiredTargets: TARGETS_FRICTION.map((target) => target.id),
    requiredAssumptions: [],
    ruleHints: {
      scenario: /粗糙斜面.{0,20}向上滑动/,
      quantities: [
        THETA,
        { id: "sin_theta", label: "sinθ", pattern: /sin\s*\d+°?\s*=\s*(-?\d+(?:\.\d+)?)/, fallbackUnit: DIMENSIONLESS_UNIT },
        { id: "cos_theta", label: "cosθ", pattern: /cos\s*\d+°?\s*=\s*(-?\d+(?:\.\d+)?)/, fallbackUnit: DIMENSIONLESS_UNIT },
        { id: "mu", label: "动摩擦因数", pattern: /μ\s*=\s*(-?\d+(?:\.\d+)?)/, fallbackUnit: DIMENSIONLESS_UNIT },
        { id: "v0", label: "初速度", pattern: /(-?\d+(?:\.\d+)?)\s*m\/s\s*的?初速度/, fallbackUnit: "m/s" },
        G,
      ],
    },
    targetSpecs: TARGETS_FRICTION,
    primitives: {
      geometries: ["line", "line"],
      constraints: [],
      forces: ["gravity", "friction", "friction"],
      motions: ["motion.incline", "motion.incline", "motion.none"],
      events: [TURN_AT_REST_TYPE, LINE_END_TYPE],
    },
    outputSources: ["scalar", "scalar", "event_speed"],
    rendererKinds: ["line", "line"],
    extensions: { eventTypes: [LINE_END_TYPE, TURN_AT_REST_TYPE], units: ["degree", "dimensionless", "boolean"] },
    sampleText: "物块以10 m/s的初速度沿倾角37°的粗糙斜面向上滑动，已知sin37°=0.6、cos37°=0.8，动摩擦因数μ=0.5，g取10 m/s²。求最大上滑距离并判断物块是否返回，若返回求滑回底端时的速度。",
  }),
  assemble: assembleFriction,
  build: buildFriction,
  outputs: (ir) => outputsFor(ir, {
    max_distance: { kind: "scalar", key: "max_distance", eventType: TURN_AT_REST_TYPE },
    returns: { kind: "scalar", key: "returns", eventType: LINE_END_TYPE, cast: "boolean" },
    bottom_speed: { kind: "event_speed", eventType: LINE_END_TYPE },
  }),
};

export const appliedInclineRecipe: ScenarioRecipe = {
  id: ID_APPLIED,
  capability: defineCapability({
    id: ID_APPLIED,
    description: "光滑斜面受沿面向上的恒力",
    requiredGivens: ["m", "theta", "F", "g"],
    requiredTargets: TARGETS_APPLIED.map((target) => target.id),
    requiredAssumptions: [],
    ruleHints: {
      scenario: /光滑斜面.{0,20}恒力|沿斜面向上的恒力/,
      quantities: [
        { id: "m", label: "质量", pattern: /质量\s*(-?\d+(?:\.\d+)?)\s*(kg|千克)/, fallbackUnit: "kg" },
        THETA,
        { id: "F", label: "恒力", pattern: /F\s*=\s*(-?\d+(?:\.\d+)?)\s*N/, fallbackUnit: "N" },
        G,
      ],
    },
    targetSpecs: TARGETS_APPLIED,
    primitives: {
      geometries: ["line"],
      constraints: [],
      forces: ["gravity", "applied"],
      motions: ["motion.incline", "motion.none"],
      events: [LINE_END_TYPE],
    },
    outputSources: ["event_acceleration_magnitude"],
    rendererKinds: ["line"],
    extensions: { eventTypes: [LINE_END_TYPE], units: ["degree"] },
    sampleText: "质量2 kg的物块放在倾角30°的光滑斜面上，受到沿斜面向上的恒力F=20 N，g取10 m/s²。求物块沿斜面的加速度大小与方向。",
  }),
  assemble: assembleApplied,
  build: buildApplied,
  outputs: (ir) => outputsFor(ir, {
    acceleration: { kind: "event_acceleration_magnitude", eventType: LINE_END_TYPE },
  }),
};
