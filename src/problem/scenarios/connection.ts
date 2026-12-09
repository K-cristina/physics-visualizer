/**
 * CON-01 水平桌面 + 定滑轮悬挂连接体场景 recipe
 *
 * 两物体沿绳等位移，模型层 motion.rope_link 直接给出
 * a = m_B·g/(m_A+m_B)，T = m_A·a；答案层分别取 scalars.a 与 q.T。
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
  ModelEventDef,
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

const SCENARIO_ID = "connection.fixed_pulley_horizontal_hanging";

const QUANTITIES: QuantityHint[] = [
  {
    id: "m_A",
    label: "物块 A 质量",
    pattern: /质量\s*(-?\d+(?:\.\d+)?)\s*(kg|千克)\s*的?\s*物块A/,
    fallbackUnit: "kg",
  },
  {
    id: "m_B",
    label: "物块 B 质量",
    pattern: /质量\s*(-?\d+(?:\.\d+)?)\s*(kg|千克)\s*的?\s*(?:悬挂)?物块B/,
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
    id: "acceleration",
    label: "系统加速度",
    unit: "m/s^2",
    pattern: /加速度/,
  },
  {
    id: "tension",
    label: "绳中张力",
    unit: "N",
    pattern: /张力|绳中张力/,
  },
];

function valueOf(givens: ProblemIR["givens"], id: string): number | undefined {
  return givens.find((given) => given.id === id)?.value;
}

function assemble(input: ScenarioAssemblyInput): ScenarioSkeleton {
  const { givens } = input.extraction;
  const mA = valueOf(givens, "m_A");
  const mB = valueOf(givens, "m_B");
  const known = mA !== undefined && mB !== undefined;
  const massQuantity = (value: number | undefined, id: string, label: string) =>
    value === undefined
      ? null
      : { id, label, value, unit: "kg" as const, sourceType: "explicit" as const, confidence: 1 };

  return {
    frame: {
      units: "SI",
      originAnchor: "table_edge",
      origin: { x: 0, y: 0 },
      xAxis: "along_table_toward_pulley",
      yAxis: "up",
      gravityDirection: { x: 0, y: -1 },
      groundYExpr: "0",
    },
    bodies: [
      {
        id: "A",
        type: "block",
        mass: massQuantity(mA, "m_A", "物块 A 质量"),
        initial: { position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 } },
        sourceType: "inferred",
        confidence: 0.95,
      },
      {
        id: "B",
        type: "block",
        mass: massQuantity(mB, "m_B", "物块 B 质量"),
        initial: { position: { x: 0, y: -1 }, velocity: { x: 0, y: 0 } },
        sourceType: "inferred",
        confidence: 0.95,
      },
    ],
    geometry: [
      {
        id: "table",
        kind: "ground",
        params: { orientation: "horizontal", y: 0 },
        sourceType: "inferred",
      },
      {
        id: "pulley",
        kind: "pulley",
        params: { fixed: "true", center: { x: 1, y: 0 }, radius: 0.1 },
        sourceType: "inferred",
      },
    ],
    relations: [
      { id: "rel_A_rope", type: "connected_by_rope", sourceId: "A", targetId: "pulley", sourceType: "inferred" },
      { id: "rel_B_rope", type: "connected_by_rope", sourceId: "B", targetId: "pulley", sourceType: "inferred" },
      { id: "rel_A_table", type: "lies_on", sourceId: "A", targetId: "table", contactSide: "unilateral-outer", sourceType: "inferred" },
    ],
    constraints: [
      {
        id: "constraint.rope",
        type: "rope_constraint",
        objectId: "A",
        geometryId: "pulley",
        sourceType: "physical_model",
      },
      {
        id: "constraint.table",
        type: "surface_constraint",
        objectId: "A",
        geometryId: "table",
        contactSide: "unilateral-outer",
        sourceType: "physical_model",
      },
    ],
    forces: [
      { id: "force.gravity.B", type: "gravity", targetObject: "B", sourceType: "physical_model" },
      { id: "force.tension.B", type: "tension", targetObject: "B", sourceType: "physical_model" },
    ],
    initialConditions: [
      { objectId: "A", position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, sourceType: "inferred" },
      { objectId: "B", position: { x: 0, y: -1 }, velocity: { x: 0, y: 0 }, sourceType: "inferred" },
    ],
    motionStages: [
      {
        id: "joint_acceleration",
        objectId: "B",
        motionType: "uniform_acceleration",
        sourceType: "inferred",
      },
    ],
    candidateEvents: [
      { id: "event.release", type: "release", objectId: "A", sourceType: "inferred", verification: "pending_physics" },
    ],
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
  const mA = givenValue(ir, "m_A");
  const mB = givenValue(ir, "m_B");
  const g = givenValue(ir, "g");
  if (!(mA > 0)) throw new ProblemBuildError(`m_A=${mA} 必须大于 0`, "invalid_geometry");
  if (!(mB > 0)) throw new ProblemBuildError(`m_B=${mB} 必须大于 0`, "invalid_geometry");
  if (!(g > 0)) throw new ProblemBuildError(`g=${g} 必须大于 0`, "invalid_geometry");
  for (const id of ["m_A", "m_B"]) {
    if (unitOf(ir, id) !== "kg") {
      throw new ProblemBuildError(`${id} 必须使用 SI 单位 kg`, "missing_parameter");
    }
  }
  if (unitOf(ir, "g") !== "m/s^2") {
    throw new ProblemBuildError("g 必须使用 SI 单位 m/s^2", "missing_parameter");
  }

  const pulleyIr = ir.geometry.find((item) => item.kind === "pulley");
  const tableIr = ir.geometry.find((item) => item.kind === "ground");
  const ropeIr = ir.constraints.find((item) => item.type === "rope_constraint");
  const gravityIr = ir.forces.find((item) => item.type === "gravity");
  const tensionIr = ir.forces.find((item) => item.type === "tension");
  const releaseIr = ir.candidateEvents.find((item) => item.type === "release");
  const pulleyKind = pulleyIr && toModelGeometryKind(pulleyIr.kind);
  const tableKind = tableIr && toModelGeometryKind(tableIr.kind);
  const ropeKind = ropeIr && toModelConstraintKind(ropeIr.type);
  const gravityKind = gravityIr && toModelForceKind(gravityIr.type);
  const tensionKind = tensionIr && toModelForceKind(tensionIr.type);
  if (
    !pulleyIr || !tableIr || !ropeIr || !gravityIr || !tensionIr ||
    !pulleyKind || !tableKind || !ropeKind || !gravityKind || !tensionKind
  ) {
    throw new ProblemBuildError(
      "IR 声明不足以构建连接体场景：需要 pulley/ground 几何、rope_constraint 与 gravity/tension",
      "invalid_geometry",
    );
  }

  const pulleyId = toModelId("geometry", pulleyIr.id);
  const tableId = toModelId("geometry", tableIr.id);
  const ropeId = toModelId("constraint", ropeIr.id);
  const gravityId = toModelId("force", gravityIr.id);
  const tensionId = toModelId("force", tensionIr.id);
  const releaseId = toModelId("event", releaseIr?.id ?? "release");

  const geometry: ModelGeometryDef[] = [
    {
      kind: pulleyKind,
      id: pulleyId,
      center: { x: 1, y: 0 },
      radius: 0.1,
      axle: "fixed",
    } as ModelGeometryDef,
    { kind: tableKind, id: tableId, y: 0 } as ModelGeometryDef,
  ];
  const forces: ModelForceDef[] = [
    { id: gravityId, kind: gravityKind, dependsOn: [], bodyId: "B" } as ModelForceDef,
    {
      id: tensionId,
      kind: tensionKind,
      dependsOn: [],
      bodyId: "B",
      direction: { x: 0, y: 1 },
    } as ModelForceDef,
  ];
  const constraints: ModelConstraintDef[] = [
    {
      id: ropeId,
      kind: ropeKind,
      side: toModelSide(ropeIr.contactSide ?? "bilateral"),
      geometryId: pulleyId,
      bodyId: "A",
      otherBodyId: "B",
      direction: { x: 1, y: 0 },
      otherDirection: { x: 0, y: -1 },
    } as ModelConstraintDef,
  ];
  const events: ModelEventDef[] = [
    {
      id: releaseId,
      type: "RELEASE",
      priority: 5,
      fromStages: ["joint_acceleration"],
    },
  ];
  const stageGraph: ModelStageDef[] = [
    {
      id: "joint_acceleration",
      motionId: "motion.rope_link",
      forceIds: [gravityId, tensionId],
      constraintIds: [ropeId],
      eventIds: [releaseId],
      geometryId: pulleyId,
      terminal: true,
    },
  ];
  const bodyA = { id: "A", mass: mA, position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, acceleration: { x: 0, y: 0 } };
  const bodyB = { id: "B", mass: mB, position: { x: 0, y: -1 }, velocity: { x: 0, y: 0 }, acceleration: { x: 0, y: 0 } };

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
      anchorReason: "以桌面边缘为原点，x 沿绳指向滑轮，y 向上",
      ambiguous: false,
    },
    environment: { gravity: g, airResistance: false, groundY: 0 },
    bodies: [bodyA, bodyB],
    geometry,
    forces,
    constraints,
    initial: {
      stageId: "joint_acceleration",
      body: { ...bodyB, position: { ...bodyB.position }, velocity: { ...bodyB.velocity } },
      q: {},
      activeConstraints: [ropeId],
    },
    stageGraph,
    events,
    outputs: outputsOf(ir),
  };
}

function outputsOf(ir: ProblemIR): ModelOutputDef[] {
  const sources: Record<string, ModelOutputDef["source"]> = {
    acceleration: { kind: "scalar", key: "a" },
    tension: { kind: "state_q", key: "T" },
  };
  return ir.targets.flatMap((target) => {
    const source = sources[target.id];
    return source ? [{ id: target.id, label: target.label, unit: target.unit, source }] : [];
  });
}

export const connectionRecipe: ScenarioRecipe = {
  id: SCENARIO_ID,
  capability: defineCapability({
    id: SCENARIO_ID,
    description: "水平桌面与定滑轮连接体",
    requiredGivens: ["m_A", "m_B", "g"],
    requiredTargets: TARGETS.map((target) => target.id),
    requiredAssumptions: [],
    ruleHints: {
      scenario: /定滑轮|轻绳跨过|悬挂物块B/,
      quantities: QUANTITIES,
    },
    targetSpecs: TARGETS,
    primitives: {
      geometries: ["pulley", "ground"],
      constraints: ["rope"],
      forces: ["gravity", "tension"],
      motions: ["motion.rope_link"],
      events: ["RELEASE"],
    },
    outputSources: ["scalar", "state_q"],
    rendererKinds: ["pulley", "ground"],
    sampleText:
      "质量2 kg的物块A放在光滑水平桌面上，通过轻绳跨过定滑轮与质量1 kg的悬挂物块B相连，g取10 m/s²。求系统加速度和绳中张力。",
  }),
  assemble,
  build: buildConfig,
  outputs: outputsOf,
};
