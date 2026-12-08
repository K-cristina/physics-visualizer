/**
 * 水平抛体场景 recipe
 *
 * 场景知识集中在这里：规则识别线索、ProblemIR 骨架、Config 构建、答案取值。
 * 行为与此前 catalog/validate/assemble/builder 中的平抛实现保持一致。
 */
import { ProblemBuildError } from "../buildError.js";
import type {
  ModelConstraintDef,
  ModelEventDef,
  ModelForceDef,
  ModelFrame,
  ModelGeometryDef,
  ModelOutputDef,
  ModelSceneConfig,
  ModelStageDef,
} from "../../model/types.js";
import type { ProblemIR, SIUnit } from "../types.js";
import type {
  QuantityHint,
  ScenarioAssemblyInput,
  ScenarioRecipe,
  ScenarioSkeleton,
  TargetSpec,
} from "./registry.js";

const SCENARIO_ID = "projectile.horizontal_launch";
const BALL_ID = "ball_001";
const ORIGIN = { x: 0, y: 0 };

const UNIT_CAPTURE =
  "(\\\\mathrm\\{[^}]+\\}|m\\/s²|m\\/s\\^2|m\\/s2|cm\\/s|m\\/s|[A-Za-z]+)?";

function makePattern(prefix: string, symbol: string): RegExp {
  return new RegExp(`${prefix}\\s*${symbol}\\s*=\\s*(-?\\d+(?:\\.\\d+)?)\\s*${UNIT_CAPTURE}`);
}

const QUANTITIES: QuantityHint[] = [
  {
    id: "h",
    label: "桌面离地高度",
    symbol: "h",
    pattern: makePattern("(?:桌面离地高度|离地高度|高度)?", "h"),
    fallbackUnit: "m",
  },
  {
    id: "v0",
    label: "小球初速度",
    symbol: "v₀",
    pattern: makePattern("(?:小球初速度|初速度|速度)?", "v_?0"),
    fallbackUnit: "m/s",
  },
  {
    id: "g",
    label: "重力加速度",
    symbol: "g",
    pattern: makePattern("(?:重力加速度)?", "g"),
    fallbackUnit: "m/s^2",
  },
];

const TARGETS: TargetSpec[] = [
  {
    id: "flight_time",
    label: "小球在空中运动的时间",
    unit: "s",
    pattern: /在空中(?:运动)?(?:的)?时间|空中运动时间|飞行时间|运动的时间/,
  },
  {
    id: "horizontal_range",
    label: "落地点到抛出点的水平距离",
    unit: "m",
    pattern: /水平距离|落地点到抛出点/,
  },
  {
    id: "impact_speed",
    label: "落地瞬间的速度大小",
    unit: "m/s",
    pattern: /落地(?:瞬间)?(?:的)?速度|落地时(?:的)?速度/,
  },
];

function valueOf(givens: ProblemIR["givens"], id: string): number | undefined {
  return givens.find((given) => given.id === id)?.value;
}

function assemble(input: ScenarioAssemblyInput): ScenarioSkeleton {
  const { givens } = input.extraction;
  const h = valueOf(givens, "h");
  const v0 = valueOf(givens, "v0");

  return {
    frame: {
      units: "SI",
      originAnchor: "launch_point",
      origin: { x: 0, y: 0 },
      xAxis: "initial_velocity",
      yAxis: "up",
      gravityDirection: { x: 0, y: -1 },
      groundYExpr: "-h",
    },
    bodies: [
      {
        id: BALL_ID,
        type: "ball",
        mass: null,
        initial: {
          position: { x: 0, y: 0 },
          velocity: v0 !== undefined ? { x: v0, y: 0 } : null,
          motionState: "launched",
        },
        sourceType: "inferred",
        confidence: 0.95,
      },
    ],
    geometry: [
      {
        id: "table",
        kind: "table_top",
        params: { edgeAt: "origin" },
        sourceType: "inferred",
      },
      {
        id: "ground",
        kind: "ground",
        params: { y: h !== undefined ? -h : null },
        sourceType: h !== undefined ? "explicit" : "inferred",
      },
    ],
    relations: [
      {
        id: "rel_ball_table",
        type: "lies_on",
        sourceId: BALL_ID,
        targetId: "table",
        contactSide: "unilateral-outer",
        sourceType: "inferred",
        verification: "pending_physics",
      },
      {
        id: "rel_table_ground",
        type: "connected_geometry",
        sourceId: "table",
        targetId: "ground",
        sourceType: "inferred",
      },
    ],
    constraints: [
      {
        id: "constraint.ground",
        type: "surface_constraint",
        objectId: BALL_ID,
        geometryId: "ground",
        sourceType: "physical_model",
      },
    ],
    forces: [
      {
        id: "force.gravity",
        type: "gravity",
        targetObject: BALL_ID,
        sourceType: "physical_model",
      },
    ],
    initialConditions: [
      {
        objectId: BALL_ID,
        position: { x: 0, y: 0 },
        velocity: v0 !== undefined ? { x: v0, y: 0 } : null,
        sourceType: "inferred",
      },
    ],
    motionStages: [
      {
        id: "stage.flight",
        objectId: BALL_ID,
        motionType: "projectile_motion",
        regionId: "ground",
        sourceType: "inferred",
      },
    ],
    candidateEvents: [
      {
        id: "event.landing",
        type: "landing",
        objectId: BALL_ID,
        sourceType: "inferred",
        verification: "pending_physics",
      },
    ],
    geometryValid: h !== undefined,
  };
}

function givenValue(ir: ProblemIR, id: string): number {
  const given = ir.givens.find((item) => item.id === id);
  if (!given) {
    throw new ProblemBuildError(`缺少参数 ${id}，无法构建可执行场景`, "missing_parameter");
  }
  if (!Number.isFinite(given.value)) {
    throw new ProblemBuildError(`参数 ${id} 不是有限数字`, "missing_parameter");
  }
  return given.value;
}

function unitOf(ir: ProblemIR, id: string): SIUnit | undefined {
  return ir.givens.find((item) => item.id === id)?.unit;
}

function groundYOf(ir: ProblemIR, h: number): number {
  const ground = ir.geometry.find((item) => item.id === "ground");
  const raw = ground?.params.y;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  return -h;
}

function launchVelocity(ir: ProblemIR, v0: number) {
  const body = ir.bodies.find((item) => item.id === BALL_ID) ?? ir.bodies[0];
  const velocity = body?.initial?.velocity;
  if (velocity) return { x: velocity.x, y: velocity.y };
  return { x: v0, y: 0 };
}

function buildFrame(ir: ProblemIR, groundY: number): ModelFrame {
  return {
    id: "world-xy-y-up",
    origin: ir.frame.origin ?? ORIGIN,
    basis: { x: { x: 1, y: 0 }, y: { x: 0, y: 1 } },
    gravityDirection: ir.frame.gravityDirection,
    plane: "vertical",
    gravityInPlane: true,
    units: { length: "m", mass: "kg", time: "s", angle: "rad", force: "N", energy: "J" },
    anchorReason: `以${ir.frame.originAnchor}为原点，x 轴沿${ir.frame.xAxis}，y 轴沿${ir.frame.yAxis}`,
    ambiguous: false,
  };
}

function buildGeometry(groundY: number): ModelGeometryDef[] {
  return [{ kind: "ground", id: "geometry.ground", y: groundY }];
}

function buildForces(): ModelForceDef[] {
  return [{ id: "force.gravity", kind: "gravity", dependsOn: [], description: "重力 (0, -mg)" }];
}

function buildConstraints(): ModelConstraintDef[] {
  return [
    {
      id: "constraint.ground",
      kind: "ground",
      side: "unilateral-outer",
      geometryId: "geometry.ground",
      description: "地面高度约束，仅用于落地事件判定",
    },
  ];
}

function buildStageGraph(): ModelStageDef[] {
  return [
    {
      id: "projectile",
      motionId: "motion.projectile",
      forceIds: ["force.gravity"],
      constraintIds: [],
      eventIds: ["event.landing"],
    },
    {
      id: "landed",
      motionId: "motion.none",
      forceIds: [],
      constraintIds: ["constraint.ground"],
      eventIds: [],
      geometryId: "geometry.ground",
      terminal: true,
    },
  ];
}

function buildEvents(): ModelEventDef[] {
  return [
    {
      id: "event.landing",
      type: "LANDING",
      priority: 20,
      fromStages: ["projectile"],
      geometryId: "geometry.ground",
      description: "到达地面高度，运动结束",
    },
  ];
}

const OUTPUT_SOURCES: Record<string, ModelOutputDef["source"]> = {
  flight_time: { kind: "event_time", eventType: "LANDING" },
  horizontal_range: {
    kind: "event_position",
    eventType: "LANDING",
    component: "horizontal_from_origin",
  },
  impact_speed: { kind: "event_speed", eventType: "LANDING" },
};

function buildConfig(ir: ProblemIR): ModelSceneConfig {
  const h = givenValue(ir, "h");
  const v0 = givenValue(ir, "v0");
  const g = givenValue(ir, "g");

  if (!(h > 0)) {
    throw new ProblemBuildError(`桌面离地高度 h=${h} 必须大于 0`, "invalid_geometry");
  }
  if (!(g > 0)) {
    throw new ProblemBuildError(`重力加速度 g=${g} 必须大于 0`, "invalid_geometry");
  }
  if (unitOf(ir, "h") !== "m" || unitOf(ir, "g") !== "m/s^2") {
    throw new ProblemBuildError("h 与 g 必须为 SI 单位 m 与 m/s^2", "missing_parameter");
  }

  const groundY = groundYOf(ir, h);
  const velocity = launchVelocity(ir, v0);
  const massGiven = ir.bodies[0]?.mass;
  const mass = massGiven && massGiven.value > 0 ? massGiven.value : 1;

  const body = {
    id: BALL_ID,
    mass,
    position: { ...ORIGIN },
    velocity: { ...velocity },
    acceleration: { x: 0, y: -g },
  };

  return {
    id: ir.sceneId,
    units: "SI",
    frame: buildFrame(ir, groundY),
    environment: { gravity: g, airResistance: false, groundY },
    bodies: [body],
    geometry: buildGeometry(groundY),
    forces: buildForces(),
    constraints: buildConstraints(),
    initial: {
      stageId: "projectile",
      body: { ...body, position: { ...body.position }, velocity: { ...body.velocity } },
      q: { t: 0 },
      activeConstraints: [],
    },
    stageGraph: buildStageGraph(),
    events: buildEvents(),
    outputs: buildOutputs(ir),
  };
}

function buildOutputs(ir: ProblemIR): ModelOutputDef[] {
  return ir.targets.flatMap((target) => {
    const source = OUTPUT_SOURCES[target.id];
    return source ? [{ id: target.id, label: target.label, unit: target.unit, source }] : [];
  });
}

export const projectileRecipe: ScenarioRecipe = {
  id: SCENARIO_ID,
  description: "水平抛体",
  requiredGivens: ["h", "v0", "g"],
  requiredTargets: TARGETS.map((target) => target.id),
  requiredAssumptions: ["no_air_resistance"],
  ruleHints: {
    scenario: /水平抛出|平抛/,
    quantities: QUANTITIES,
  },
  targetSpecs: TARGETS,
  assemble,
  build: buildConfig,
  outputs: buildOutputs,
};
