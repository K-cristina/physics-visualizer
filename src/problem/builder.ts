/**
 * ProblemIR → ModelSceneConfig
 *
 * 首期只实现 projectile.horizontal_launch：
 *   桌面边缘抛出点取原点，x 沿初速度，y 向上，地面 y = -h。
 * 输出配置必须能被 `runModelConfigSimulation` 直接执行，
 * 物理参数全部来自 IR，Builder 不补默认值。
 */
import type {
  ModelConstraintDef,
  ModelEventDef,
  ModelForceDef,
  ModelFrame,
  ModelGeometryDef,
  ModelOutputDef,
  ModelSceneConfig,
  ModelStageDef,
} from "../model/types.js";
import type { ProblemIR, SIUnit } from "./types.js";

export class ProblemBuildError extends Error {
  constructor(
    message: string,
    public readonly reason:
      | "unsupported_scenario"
      | "missing_parameter"
      | "invalid_geometry",
  ) {
    super(message);
    this.name = "ProblemBuildError";
  }
}

const DEFAULT_BALL_ID = "ball_001";
const ORIGIN = { x: 0, y: 0 };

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
  const body = ir.bodies.find((item) => item.id === DEFAULT_BALL_ID) ?? ir.bodies[0];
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
  horizontal_range: { kind: "event_position", eventType: "LANDING", component: "horizontal_from_origin" },
  impact_speed: { kind: "event_speed", eventType: "LANDING" },
};

function buildOutputs(ir: ProblemIR): ModelOutputDef[] {
  return ir.targets.flatMap((target) => {
    const source = OUTPUT_SOURCES[target.id];
    return source ? [{ id: target.id, label: target.label, unit: target.unit, source }] : [];
  });
}

/**
 * 把已解析、已补齐参数的 ProblemIR 转成可执行场景配置。
 * 不做参数兜底：缺 h/v0/g 直接抛 ProblemBuildError，由调用方先走补参流程。
 */
export function buildSceneConfig(ir: ProblemIR): ModelSceneConfig {
  if (ir.scenario.kind !== "projectile.horizontal_launch") {
    throw new ProblemBuildError(
      `当前 Builder 仅支持 projectile.horizontal_launch，收到 ${ir.scenario.kind}`,
      "unsupported_scenario",
    );
  }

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
    id: DEFAULT_BALL_ID,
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
