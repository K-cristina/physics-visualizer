import assert from "node:assert/strict";
import test from "node:test";
import { createEventRegistry } from "../src/model/events.js";
import {
  linearMotionModel,
  circularMotionModel,
} from "../src/model/motions.js";
import { runModelConfigSimulation } from "../src/model/simulator.js";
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
} from "../src/model/types.js";

const frame: ModelFrame = {
  id: "world-xy-y-up",
  origin: { x: 0, y: 0 },
  basis: { x: { x: 1, y: 0 }, y: { x: 0, y: 1 } },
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
  anchorReason: "p1a fixture",
  ambiguous: false,
};

function makeBody(
  mass: number,
  position: { x: number; y: number },
  velocity: { x: number; y: number },
): ModelBody {
  return {
    id: "body_001",
    mass,
    position,
    velocity,
    acceleration: { x: 0, y: 0 },
  };
}

function makeConfig(options: {
  id: string;
  geometry: ModelGeometryDef[];
  forces: ModelForceDef[];
  constraints: ModelConstraintDef[];
  initialStage: string;
  body: ModelBody;
  activeConstraints?: string[];
  stageGraph: ModelStageDef[];
  events: ModelEventDef[];
  groundY?: number;
}): ModelSceneConfig {
  return {
    id: options.id,
    units: "SI",
    frame,
    environment: {
      gravity: 10,
      airResistance: false,
      groundY: options.groundY ?? -100,
    },
    bodies: [options.body],
    geometry: options.geometry,
    forces: options.forces,
    constraints: options.constraints,
    initial: {
      stageId: options.initialStage,
      body: options.body,
      q: {},
      activeConstraints: options.activeConstraints ?? [],
    },
    stageGraph: options.stageGraph,
    events: options.events,
  };
}

function contextFor(config: ModelSceneConfig, state: ModelPhysicsState) {
  return {
    time: 0,
    state,
    scene: config,
    q: state.q,
    geometry: Object.fromEntries(
      config.geometry.map((item) => [item.id, item]),
    ) as Record<string, ModelGeometryDef>,
  };
}

test("P1a-1 外力沿斜面向上时合成加速度为 5 m/s²", () => {
  const tangent = { x: Math.cos(Math.PI / 6), y: -Math.sin(Math.PI / 6) };
  const line: ModelGeometryDef = {
    kind: "line",
    id: "line.inc",
    from: { x: 0, y: 0 },
    to: { x: 10 * tangent.x, y: 10 * tangent.y },
    tangent,
    normal: { x: Math.sin(Math.PI / 6), y: Math.cos(Math.PI / 6) },
    slopeAngle: Math.PI / 6,
  };
  const config = makeConfig({
    id: "INC-03-direct",
    geometry: [line],
    forces: [
      { id: "force.gravity", kind: "gravity", dependsOn: [] },
      {
        id: "force.normal.incline",
        kind: "normal",
        dependsOn: [],
        geometryId: "line.inc",
      },
      {
        id: "force.applied",
        kind: "applied",
        dependsOn: [],
        geometryId: "line.inc",
        directionMode: "anti_tangent",
        magnitude: 20,
      },
    ],
    constraints: [
      {
        id: "c.line",
        kind: "line",
        side: "unilateral-outer",
        geometryId: "line.inc",
      },
    ],
    initialStage: "linear",
    body: makeBody(2, { x: 0, y: 0 }, { x: 0, y: 0 }),
    activeConstraints: ["c.line"],
    stageGraph: [
      {
        id: "linear",
        motionId: "motion.linear",
        forceIds: [],
        constraintIds: ["c.line"],
        eventIds: [],
        geometryId: "line.inc",
      },
    ],
    events: [],
  });

  const state: ModelPhysicsState = {
    time: 0,
    body: config.initial.body,
    stageId: "linear",
    q: { s: 0, v: 0 },
    activeConstraints: ["c.line"],
    forces: {},
    scalars: {},
  };
  const stepped = linearMotionModel.integrate(
    { s: 0, v: 0 },
    contextFor(config, state),
    1e-3,
  );
  assert.ok(Math.abs(stepped.q.v + 5e-3) < 1e-9, `v=${stepped.q.v}`);
  assert.ok(stepped.state.forces.applied, "外力应进入受力记录");
});

test("P1a-2 圆弧上升在 v=0 处反向，不误判脱离", () => {
  const speed = Math.sqrt(10);
  const circle: ModelGeometryDef = {
    kind: "circle",
    id: "arc.return",
    center: { x: 0, y: 0 },
    radius: 1,
    startAngle: -Math.PI / 2,
    endAngle: Math.PI / 2,
    direction: 1,
  };
  const config = makeConfig({
    id: "MUL-04-direct",
    geometry: [circle],
    forces: [
      { id: "force.gravity", kind: "gravity", dependsOn: [] },
      {
        id: "force.normal.circular",
        kind: "normal",
        dependsOn: [],
        geometryId: "arc.return",
      },
    ],
    constraints: [
      {
        id: "c.arc",
        kind: "circle",
        side: "unilateral-inner",
        geometryId: "arc.return",
      },
    ],
    initialStage: "circular",
    body: makeBody(1, { x: 0, y: -1 }, { x: speed, y: 0 }),
    activeConstraints: ["c.arc"],
    stageGraph: [
      {
        id: "circular",
        motionId: "motion.circular",
        forceIds: [],
        constraintIds: ["c.arc"],
        eventIds: ["event.turningPoint"],
        geometryId: "arc.return",
      },
      {
        id: "reversed",
        motionId: "motion.none",
        forceIds: [],
        constraintIds: [],
        eventIds: [],
        terminal: true,
      },
    ],
    events: [
      {
        id: "event.turningPoint",
        type: "TURNING_POINT",
        priority: 35,
        fromStages: ["circular"],
        nextStageId: "reversed",
      },
    ],
  });

  const result = runModelConfigSimulation(config, { dt: 0.001, maxDuration: 5 });
  assert.equal(result.events.length, 1);
  assert.equal(result.events[0].type, "TURNING_POINT");
  const y = result.events[0].position.y;
  assert.ok(Math.abs(y + 0.5) < 1e-3, `turn y=${y}`);
  assert.equal(result.events[0].nextStage, "reversed");
});

test("P1a-3 外侧圆弧在 N=0 处脱离", () => {
  const circle: ModelGeometryDef = {
    kind: "circle",
    id: "arc.outer",
    center: { x: 0, y: 0 },
    radius: 1,
    startAngle: 0,
    endAngle: Math.PI,
    direction: -1,
  };
  const config = makeConfig({
    id: "CIR-04-direct",
    geometry: [circle],
    forces: [{ id: "force.gravity", kind: "gravity", dependsOn: [] }],
    constraints: [
      {
        id: "c.arc.outer",
        kind: "circle",
        side: "unilateral-outer",
        geometryId: "arc.outer",
      },
    ],
    initialStage: "circular",
    body: makeBody(1, { x: 0, y: 1 }, { x: 0.001, y: 0 }),
    activeConstraints: ["c.arc.outer"],
    stageGraph: [
      {
        id: "circular",
        motionId: "motion.circular",
        forceIds: [],
        constraintIds: ["c.arc.outer"],
        eventIds: ["event.detach"],
        geometryId: "arc.outer",
      },
      {
        id: "detached",
        motionId: "motion.none",
        forceIds: [],
        constraintIds: [],
        eventIds: [],
        terminal: true,
      },
    ],
    events: [
      {
        id: "event.detach",
        type: "DETACH_TRACK",
        priority: 30,
        fromStages: ["circular"],
        geometryId: "arc.outer",
        nextStageId: "detached",
      },
    ],
  });

  const result = runModelConfigSimulation(config, { dt: 0.001, maxDuration: 5 });
  assert.equal(result.events.length, 1);
  assert.equal(result.events[0].type, "DETACH_TRACK");
  assert.ok(
    Math.abs(result.events[0].position.y - 2 / 3) < 1e-3,
    `detach y=${result.events[0].position.y}`,
  );
});

test("P1a-4 抛体落到斜面：到达面事件给出 t=2s、x=20m", () => {
  const slope = Math.PI / 4;
  const tangent = { x: Math.cos(slope), y: -Math.sin(slope) };
  const line: ModelGeometryDef = {
    kind: "line",
    id: "line.slope",
    from: { x: 0, y: 0 },
    to: { x: 100 * tangent.x, y: 100 * tangent.y },
    tangent,
    normal: { x: Math.sin(slope), y: Math.cos(slope) },
    slopeAngle: slope,
  };
  const config = makeConfig({
    id: "PRO-03-direct",
    geometry: [line],
    forces: [{ id: "force.gravity", kind: "gravity", dependsOn: [] }],
    constraints: [],
    initialStage: "projectile",
    body: makeBody(1, { x: 0, y: 0 }, { x: 10, y: 0 }),
    stageGraph: [
      {
        id: "projectile",
        motionId: "motion.projectile",
        forceIds: [],
        constraintIds: [],
        eventIds: ["event.reachSurface"],
      },
      {
        id: "landed",
        motionId: "motion.none",
        forceIds: [],
        constraintIds: [],
        eventIds: [],
        terminal: true,
      },
    ],
    events: [
      {
        id: "event.reachSurface",
        type: "REACH_SURFACE",
        priority: 25,
        fromStages: ["projectile"],
        geometryId: "line.slope",
        nextStageId: "landed",
      },
    ],
  });

  const result = runModelConfigSimulation(config, { dt: 0.001, maxDuration: 5 });
  assert.equal(result.events.length, 1);
  assert.equal(result.events[0].type, "REACH_SURFACE");
  assert.ok(Math.abs(result.events[0].time - 2) < 1e-6);
  assert.ok(Math.abs(result.events[0].position.x - 20) < 1e-6);
  const speed = Math.hypot(
    result.events[0].velocity.x,
    result.events[0].velocity.y,
  );
  assert.ok(Math.abs(speed - 10 * Math.sqrt(5)) < 1e-6, `speed=${speed}`);
});

test("P1a-5 抛体命中竖直平面：到达面事件给出 t=1s、x=10m", () => {
  const wall: ModelGeometryDef = {
    kind: "vertical_plane",
    id: "wall",
    x: 10,
    normal: { x: 1, y: 0 },
  };
  const config = makeConfig({
    id: "PRO-05-direct",
    geometry: [wall],
    forces: [{ id: "force.gravity", kind: "gravity", dependsOn: [] }],
    constraints: [],
    initialStage: "projectile",
    body: makeBody(1, { x: 0, y: 0 }, { x: 10, y: 0 }),
    stageGraph: [
      {
        id: "projectile",
        motionId: "motion.projectile",
        forceIds: [],
        constraintIds: [],
        eventIds: ["event.reachSurface"],
      },
      {
        id: "landed",
        motionId: "motion.none",
        forceIds: [],
        constraintIds: [],
        eventIds: [],
        terminal: true,
      },
    ],
    events: [
      {
        id: "event.reachSurface",
        type: "REACH_SURFACE",
        priority: 25,
        fromStages: ["projectile"],
        geometryId: "wall",
        nextStageId: "landed",
      },
    ],
  });

  const result = runModelConfigSimulation(config, { dt: 0.001, maxDuration: 5 });
  assert.equal(result.events.length, 1);
  assert.equal(result.events[0].type, "REACH_SURFACE");
  assert.ok(Math.abs(result.events[0].time - 1) < 1e-6);
  assert.ok(Math.abs(result.events[0].position.x - 10) < 1e-6);
});

test("P1a-6 新事件可由配置 id 解析，且默认注册表仍为五个旧事件", () => {
  const registry = createEventRegistry([
    {
      id: "event.turningPoint",
      type: "TURNING_POINT",
      priority: 35,
      fromStages: ["circular"],
    },
    {
      id: "event.reachSurface",
      type: "REACH_SURFACE",
      priority: 25,
      fromStages: ["projectile"],
      geometryId: "wall",
    },
  ]);
  assert.deepEqual(
    registry.all().map((event) => event.type),
    ["TURNING_POINT", "REACH_SURFACE"],
  );
  assert.equal(createEventRegistry().all().length, 5);
});
