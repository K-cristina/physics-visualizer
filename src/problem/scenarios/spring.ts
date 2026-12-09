/**
 * SPR-01 竖直弹簧静平衡场景 recipe
 *
 * 题面给出 k / m / g，静态平衡伸长量 x = mg/k。
 * 模型层用 motion.spring 表达，答案层从末帧 q.x 取值。
 */
import { ProblemBuildError } from "../buildError.js";
import { defineCapability } from "../capability.js";
import {
  toModelConstraintKind,
  toModelForceKind,
  toModelGeometryKind,
  toModelId,
  toModelSide,
} from "../bridge.js";
import type {
  ModelConstraintDef,
  ModelForceDef,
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

const SCENARIO_ID = "spring.vertical_static_equilibrium";
const BODY_ID = "mass";

const QUANTITIES: QuantityHint[] = [
  {
    id: "k",
    label: "弹簧劲度系数",
    pattern: /(?:劲度系数|k)\s*(?:为|=|取)?\s*(-?\d+(?:\.\d+)?)\s*(N\/m|N·m⁻¹)?/,
    fallbackUnit: "N/m",
  },
  {
    id: "m",
    label: "物体质量",
    pattern: /(?:物体质量|质量)\s*(?:为|=|取)?\s*(-?\d+(?:\.\d+)?)\s*(kg|千克)/,
    fallbackUnit: "kg",
  },
  {
    id: "g",
    label: "重力加速度",
    pattern: /(?:重力加速度|g)\s*(?:取|=|为)?\s*(-?\d+(?:\.\d+)?)\s*(m\/s²|m\/s\^2|m\/s2)?/,
    fallbackUnit: "m/s^2",
  },
];

const TARGETS: TargetSpec[] = [
  {
    id: "extension",
    label: "弹簧伸长量",
    unit: "m",
    pattern: /伸长量|伸长/,
  },
];

function valueOf(givens: ProblemIR["givens"], id: string): number | undefined {
  return givens.find((given) => given.id === id)?.value;
}

function assemble(input: ScenarioAssemblyInput): ScenarioSkeleton {
  const { givens } = input.extraction;
  const k = valueOf(givens, "k");
  const m = valueOf(givens, "m");
  const g = valueOf(givens, "g");
  const extension = k && m && g && k > 0 ? (m * g) / k : undefined;
  const known = extension !== undefined;

  return {
    frame: {
      units: "SI",
      originAnchor: "spring_anchor",
      origin: { x: 0, y: 0 },
      xAxis: "right",
      yAxis: "up",
      gravityDirection: { x: 0, y: -1 },
    },
    bodies: [
      {
        id: BODY_ID,
        type: "block",
        mass: m !== undefined ? { id: "mass", label: "物体质量", value: m, unit: "kg", sourceType: "explicit", confidence: 1 } : null,
        initial: {
          position: known ? { x: 0, y: -extension } : null,
          velocity: { x: 0, y: 0 },
          motionState: "static_equilibrium",
        },
        sourceType: "inferred",
        confidence: 0.95,
      },
    ],
    geometry: [
      {
        id: "spring",
        kind: "spring",
        params: {
          anchor: { x: 0, y: 0 },
          axis: { x: 0, y: -1 },
          restLength: 0,
          orientation: "vertical",
        },
        sourceType: "inferred",
      },
    ],
    relations: [
      {
        id: "rel_mass_spring",
        type: "connected_by_spring",
        sourceId: BODY_ID,
        targetId: "spring",
        sourceType: "inferred",
      },
    ],
    constraints: [
      {
        id: "constraint.spring",
        type: "spring_constraint",
        objectId: BODY_ID,
        geometryId: "spring",
        contactSide: "bilateral",
        sourceType: "physical_model",
      },
    ],
    forces: [
      { id: "force.gravity", type: "gravity", targetObject: BODY_ID, sourceType: "physical_model" },
      { id: "force.spring", type: "spring_force", targetObject: BODY_ID, sourceType: "physical_model" },
    ],
    initialConditions: [
      {
        objectId: BODY_ID,
        position: known ? { x: 0, y: -extension } : null,
        velocity: { x: 0, y: 0 },
        sourceType: "inferred",
      },
    ],
    motionStages: [
      {
        id: "equilibrium",
        objectId: BODY_ID,
        motionType: "spring_static",
        sourceType: "inferred",
      },
    ],
    candidateEvents: [],
    geometryValid: known,
  };
}

function givenValue(ir: ProblemIR, id: string): number {
  const given = ir.givens.find((item) => item.id === id);
  if (!given) throw new ProblemBuildError(`缺少参数 ${id}`, "missing_parameter");
  if (!Number.isFinite(given.value)) {
    throw new ProblemBuildError(`参数 ${id} 不是有限数字`, "missing_parameter");
  }
  return given.value;
}

function unitOf(ir: ProblemIR, id: string): SIUnit | undefined {
  return ir.givens.find((item) => item.id === id)?.unit;
}

function buildConfig(ir: ProblemIR): ModelSceneConfig {
  const k = givenValue(ir, "k");
  const m = givenValue(ir, "m");
  const g = givenValue(ir, "g");
  if (!(k > 0)) throw new ProblemBuildError(`k=${k} 必须大于 0`, "invalid_geometry");
  if (!(m > 0)) throw new ProblemBuildError(`m=${m} 必须大于 0`, "invalid_geometry");
  if (!(g > 0)) throw new ProblemBuildError(`g=${g} 必须大于 0`, "invalid_geometry");
  if (
    unitOf(ir, "k") !== "N/m" ||
    unitOf(ir, "m") !== "kg" ||
    unitOf(ir, "g") !== "m/s^2"
  ) {
    throw new ProblemBuildError("k/m/g 必须使用 SI 单位 N/m、kg、m/s^2", "missing_parameter");
  }

  const geometryIr = ir.geometry.find((item) => item.kind === "spring");
  const constraintIr = ir.constraints.find((item) => item.type === "spring_constraint");
  const gravityIr = ir.forces.find((item) => item.type === "gravity");
  const springIr = ir.forces.find((item) => item.type === "spring_force");
  const geometryKind = geometryIr && toModelGeometryKind(geometryIr.kind);
  const constraintKind = constraintIr && toModelConstraintKind(constraintIr.type);
  const gravityKind = gravityIr && toModelForceKind(gravityIr.type);
  const springKind = springIr && toModelForceKind(springIr.type);
  if (
    !geometryIr || !constraintIr || !gravityIr || !springIr ||
    !geometryKind || !constraintKind || !gravityKind || !springKind
  ) {
    throw new ProblemBuildError(
      "IR 声明不足以构建竖直弹簧场景：需要 spring 几何、spring_constraint 与 gravity/spring_force",
      "invalid_geometry",
    );
  }

  const extension = (m * g) / k;
  const geometryId = toModelId("geometry", geometryIr.id);
  const constraintId = toModelId("constraint", constraintIr.id);
  const gravityId = toModelId("force", gravityIr.id);
  const springForceId = toModelId("force", springIr.id);
  const body = {
    id: BODY_ID,
    mass: m,
    position: { x: 0, y: -extension },
    velocity: { x: 0, y: 0 },
    acceleration: { x: 0, y: 0 },
  };

  const geometry: ModelGeometryDef = {
    kind: geometryKind,
    id: geometryId,
    anchor: { x: 0, y: 0 },
    axis: { x: 0, y: -1 },
    restLength: 0,
  } as ModelGeometryDef;
  const forces: ModelForceDef[] = [
    { id: gravityId, kind: gravityKind, dependsOn: [], bodyId: BODY_ID } as ModelForceDef,
    {
      id: springForceId,
      kind: springKind,
      dependsOn: [],
      geometryId,
      springConstant: k,
    } as ModelForceDef,
  ];
  const constraints: ModelConstraintDef[] = [
    {
      id: constraintId,
      kind: constraintKind,
      side: toModelSide(constraintIr.contactSide),
      geometryId,
      bodyId: BODY_ID,
    } as ModelConstraintDef,
  ];
  const stageGraph: ModelStageDef[] = [
    {
      id: "equilibrium",
      motionId: "motion.spring",
      forceIds: [gravityId, springForceId],
      constraintIds: [constraintId],
      eventIds: [],
      geometryId,
      terminal: true,
    },
  ];

  return {
    id: ir.sceneId,
    units: "SI",
    frame: {
      id: "world-xy-y-up",
      origin: ir.frame.origin ?? { x: 0, y: 0 },
      basis: { x: { x: 1, y: 0 }, y: { x: 0, y: 1 } },
      gravityDirection: ir.frame.gravityDirection,
      plane: "vertical",
      gravityInPlane: true,
      units: { length: "m", mass: "kg", time: "s", angle: "rad", force: "N", energy: "J" },
      anchorReason: "以弹簧上端固定点为原点，x 向右，y 向上，弹簧沿 -y 方向",
      ambiguous: false,
    },
    environment: { gravity: g, airResistance: false, groundY: -100 },
    bodies: [body],
    geometry: [geometry],
    forces,
    constraints,
    initial: {
      stageId: "equilibrium",
      body: { ...body, position: { ...body.position }, velocity: { ...body.velocity } },
      q: { x: extension, v: 0 },
      activeConstraints: [constraintId],
    },
    stageGraph,
    events: [],
    outputs: outputsOf(ir),
  };
}

function outputsOf(ir: ProblemIR): ModelOutputDef[] {
  return ir.targets
    .filter((target) => target.id === "extension")
    .map((target) => ({
      id: target.id,
      label: target.label,
      unit: target.unit,
      source: { kind: "state_q", key: "x" },
    }));
}

export const springRecipe: ScenarioRecipe = {
  id: SCENARIO_ID,
  capability: defineCapability({
    id: SCENARIO_ID,
    description: "竖直弹簧静平衡",
    requiredGivens: ["k", "m", "g"],
    requiredTargets: TARGETS.map((target) => target.id),
    requiredAssumptions: [],
    ruleHints: {
      scenario: /竖直轻弹簧|竖直弹簧|劲度系数/,
      quantities: QUANTITIES,
    },
    targetSpecs: TARGETS,
    primitives: {
      geometries: ["spring"],
      constraints: ["spring"],
      forces: ["gravity", "spring"],
      motions: ["motion.spring"],
      events: [],
    },
    outputSources: ["state_q"],
    rendererKinds: ["spring"],
    sampleText:
      "劲度系数200 N/m的竖直轻弹簧下端挂质量2 kg的物体，物体静止时g取10 m/s²。求弹簧伸长量。",
  }),
  assemble,
  build: buildConfig,
  outputs: outputsOf,
};
