import type { PhysicsScene, Vector2 } from "../scene/types.js";
import type {
  CircularVars,
  InclineVars,
  PhysicsState,
  ProjectileVars,
  StageVars,
} from "../physics/types.js";
import type {
  ModelBody,
  ModelConstraintDef,
  ModelEventDef,
  ModelForceDef,
  ModelFrame,
  ModelGeometryDef,
  ModelPhysicsState,
  ModelSceneConfig,
  ModelStageDef,
  ModelVec2,
} from "./types.js";

const DEFAULT_BODY_ID = "block_001";

function toModelVec(v: Vector2): ModelVec2 {
  return { x: v.x, y: v.y };
}

function fromModelVec(v: ModelVec2): Vector2 {
  return { x: v.x, y: v.y };
}

function bodyFromScene(scene: PhysicsScene): ModelBody {
  return {
    id: scene.object.id,
    mass: scene.object.mass,
    position: toModelVec(scene.derived.inclineStart),
    velocity: {
      x: scene.derived.entryTangent.x * scene.initial.speed,
      y: scene.derived.entryTangent.y * scene.initial.speed,
    },
    acceleration: { x: 0, y: 0 },
  };
}

function buildFrame(scene: PhysicsScene): ModelFrame {
  return {
    id: "world-xy-y-up",
    origin: toModelVec(scene.derived.inclineEnd),
    basis: {
      x: { x: 1, y: 0 },
      y: { x: 0, y: 1 },
    },
    gravityDirection: { x: 0, y: -1 },
    plane: "vertical",
    gravityInPlane: true,
    units: {
      length: "m",
      mass: "kg",
      time: "s",
      angle: "rad",
      force: "N",
      energy: "J",
    },
    anchorReason: "规格书给定 P0 为原点；由斜面末端与圆弧入口派生",
    ambiguous: false,
  };
}

function buildGeometry(scene: PhysicsScene): ModelGeometryDef[] {
  return [
    {
      kind: "line",
      id: "geometry.incline",
      from: toModelVec(scene.derived.inclineStart),
      to: toModelVec(scene.derived.inclineEnd),
      tangent: toModelVec(scene.derived.entryTangent),
      normal: toModelVec(scene.derived.slopeNormal),
      slopeAngle: scene.incline.angle,
    },
    {
      kind: "circle",
      id: "geometry.circularTrack",
      center: toModelVec(scene.circularTrack.center),
      radius: scene.circularTrack.radius,
      startAngle: scene.circularTrack.startAngle,
      ...(scene.circularTrack.endAngle === undefined
        ? {}
        : { endAngle: scene.circularTrack.endAngle }),
      direction: scene.circularTrack.direction,
    },
    {
      kind: "ground",
      id: "geometry.ground",
      y: scene.environment.groundY,
    },
  ];
}

function buildForces(scene: PhysicsScene): ModelForceDef[] {
  return [
    {
      id: "force.gravity",
      kind: "gravity",
      dependsOn: [],
      description: "重力，始终为 (0, -mg)",
    },
    {
      id: "force.normal.incline",
      kind: "normal",
      dependsOn: ["geometry.incline", "constraint.incline"],
      geometryId: "geometry.incline",
      bodyId: scene.object.id,
      description: "斜面支持力，沿用当前 mg·cosθ·n̂ 符号约定",
    },
    {
      id: "force.friction.incline",
      kind: "friction",
      dependsOn: ["geometry.incline", "constraint.incline", "force.normal.incline"],
      geometryId: "geometry.incline",
      bodyId: scene.object.id,
      coefficient: scene.incline.friction,
      description: "斜面动摩擦力，方向与运动方向相反",
    },
    {
      id: "force.normal.circular",
      kind: "normal",
      dependsOn: ["geometry.circularTrack", "constraint.circular"],
      geometryId: "geometry.circularTrack",
      bodyId: scene.object.id,
      description: "圆弧支持力，由 constraint.circular.side 决定方向",
    },
  ];
}

function buildConstraints(): ModelConstraintDef[] {
  return [
    {
      id: "constraint.incline",
      kind: "line",
      side: "unilateral-outer",
      geometryId: "geometry.incline",
      description: "斜面单侧接触，法向沿用当前 slopeNormal",
    },
    {
      id: "constraint.circular",
      kind: "circle",
      side: "unilateral-inner",
      geometryId: "geometry.circularTrack",
      description: "圆弧单侧内接触，法向指向圆心",
    },
    {
      id: "constraint.ground",
      kind: "ground",
      side: "unilateral-outer",
      geometryId: "geometry.ground",
      description: "地面高度约束，当前仅用于落地事件",
    },
  ];
}

function buildStageGraph(): ModelStageDef[] {
  return [
    {
      id: "incline",
      motionId: "motion.incline",
      forceIds: ["force.gravity", "force.normal.incline", "force.friction.incline"],
      constraintIds: ["constraint.incline"],
      eventIds: ["event.enterCircular"],
      geometryId: "geometry.incline",
    },
    {
      id: "circular",
      motionId: "motion.circular",
      forceIds: ["force.gravity", "force.normal.circular"],
      constraintIds: ["constraint.circular"],
      eventIds: ["event.detach", "event.exitTrackEnd"],
      geometryId: "geometry.circularTrack",
    },
    {
      id: "projectile",
      motionId: "motion.projectile",
      forceIds: ["force.gravity"],
      constraintIds: [],
      eventIds: ["event.recontact", "event.landing"],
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
    {
      id: "settled",
      motionId: "motion.none",
      forceIds: [],
      constraintIds: ["constraint.circular"],
      eventIds: [],
      geometryId: "geometry.circularTrack",
      terminal: true,
    },
  ];
}

function buildEvents(): ModelEventDef[] {
  return [
    {
      id: "event.enterCircular",
      type: "ENTER_CIRCULAR_TRACK",
      priority: 10,
      fromStages: ["incline"],
      geometryId: "geometry.circularTrack",
      description: "到达斜面末端，建立圆弧约束",
    },
    {
      id: "event.detach",
      type: "DETACH_TRACK",
      priority: 30,
      fromStages: ["circular"],
      geometryId: "geometry.circularTrack",
      description: "单侧接触支持力降为零，解除圆弧约束",
    },
    {
      id: "event.recontact",
      type: "RECONTACT_TRACK",
      priority: 40,
      fromStages: ["projectile"],
      geometryId: "geometry.circularTrack",
      description: "抛体再次接触圆弧，法向速度按完全非弹性消除",
    },
    {
      id: "event.exitTrackEnd",
      type: "EXIT_TRACK_END",
      priority: 20,
      fromStages: ["circular"],
      geometryId: "geometry.circularTrack",
      description: "滑回轨道合法端点，运动结束",
    },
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

export function legacySceneToModelConfig(scene: PhysicsScene): ModelSceneConfig {
  const body = bodyFromScene(scene);
  return {
    id: scene.id,
    units: "SI",
    frame: buildFrame(scene),
    environment: {
      gravity: scene.gravity,
      airResistance: scene.environment.airResistance,
      groundY: scene.environment.groundY,
    },
    bodies: [body],
    geometry: buildGeometry(scene),
    forces: buildForces(scene),
    constraints: buildConstraints(),
    initial: {
      stageId: "incline",
      body,
      q: { s: 0 },
      activeConstraints: ["constraint.incline"],
    },
    stageGraph: buildStageGraph(),
    events: buildEvents(),
  };
}

function qFromVars(stage: string, vars?: StageVars): Record<string, number> {
  if (!vars) return {};

  switch (stage) {
    case "incline": {
      const v = vars as InclineVars;
      return { s: v.s, v: v.v };
    }
    case "circular": {
      const v = vars as CircularVars;
      return { theta: v.theta, v: v.v, dir: v.dir, N: v.N };
    }
    case "projectile": {
      const v = vars as ProjectileVars;
      return {
        t: v.t,
        x0: v.x0,
        y0: v.y0,
        vx0: v.vx0,
        vy0: v.vy0,
      };
    }
    default:
      return {};
  }
}

function activeConstraintsFor(stage: string): string[] {
  if (stage === "incline") return ["constraint.incline"];
  if (stage === "circular") return ["constraint.circular"];
  if (stage === "settled") return ["constraint.circular"];
  if (stage === "landed") return ["constraint.ground"];
  return [];
}

export function legacyStateToModelState(
  state: PhysicsState,
  vars?: StageVars,
  bodyId: string = DEFAULT_BODY_ID,
  mass = 0,
): ModelPhysicsState {
  return {
    time: state.time,
    body: {
      id: bodyId,
      mass,
      position: toModelVec(state.position),
      velocity: toModelVec(state.velocity),
      acceleration: toModelVec(state.acceleration),
    },
    stageId: state.stage,
    q: qFromVars(state.stage, vars),
    activeConstraints: activeConstraintsFor(state.stage),
    forces: {
      gravity: toModelVec(state.forces.gravity),
      ...(state.forces.normal ? { normal: toModelVec(state.forces.normal) } : {}),
      ...(state.forces.friction ? { friction: toModelVec(state.forces.friction) } : {}),
    },
    scalars: {},
  };
}

export function modelStateToLegacyState(state: ModelPhysicsState): PhysicsState {
  const gravity = state.forces.gravity;
  if (!gravity) throw new Error("模型状态缺少重力，无法还原为旧状态");

  return {
    time: state.time,
    position: fromModelVec(state.body.position),
    velocity: fromModelVec(state.body.velocity),
    acceleration: fromModelVec(state.body.acceleration),
    stage: state.stageId as PhysicsState["stage"],
    forces: {
      gravity: fromModelVec(gravity),
      ...(state.forces.normal
        ? { normal: fromModelVec(state.forces.normal) }
        : {}),
      ...(state.forces.friction
        ? { friction: fromModelVec(state.forces.friction) }
        : {}),
    },
  };
}
