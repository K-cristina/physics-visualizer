import assert from "node:assert/strict";
import test from "node:test";
import { loadBenchmark } from "./benchmarkSupport.js";
import { createForceRegistry } from "../src/model/forces.js";
import {
  bodyInContext,
  createConstraintRegistry,
  ropeEndpoints,
} from "../src/model/constraints.js";
import { createEventRegistry } from "../src/model/events.js";
import { createMotionRegistry } from "../src/model/motions.js";
import { runModelConfigSimulation } from "../src/model/simulator.js";
import { solveTargets } from "../src/problem/solve.js";
import type { ProblemIR } from "../src/problem/types.js";
import type {
  ModelBody,
  ModelConstraintDef,
  ModelContext,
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
  anchorReason: "p1b rope fixture",
  ambiguous: false,
};

function makeBody(
  id: string,
  mass: number,
  position: { x: number; y: number },
): ModelBody {
  return {
    id,
    mass,
    position,
    velocity: { x: 0, y: 0 },
    acceleration: { x: 0, y: 0 },
  };
}

function makeConfig(options: {
  id: string;
  bodies: ModelBody[];
  initialBodyId: string;
  geometry: ModelGeometryDef[];
  forces: ModelForceDef[];
  constraints: ModelConstraintDef[];
  stageGraph: ModelStageDef[];
  events: ModelEventDef[];
}): ModelSceneConfig {
  const initialBody = options.bodies.find((body) => body.id === options.initialBodyId);
  if (!initialBody) throw new Error("fixture 缺少初始物体");
  return {
    id: options.id,
    units: "SI",
    frame,
    environment: { gravity: 10, airResistance: false, groundY: -100 },
    bodies: options.bodies,
    geometry: options.geometry,
    forces: options.forces,
    constraints: options.constraints,
    initial: {
      stageId: "joint_acceleration",
      body: initialBody,
      q: {},
      activeConstraints: ["c.rope"],
    },
    stageGraph: options.stageGraph,
    events: options.events,
  };
}

function ropeConstraint(
  direction: { x: number; y: number },
  otherDirection: { x: number; y: number },
): ModelConstraintDef {
  return {
    id: "c.rope",
    kind: "rope",
    side: "bilateral",
    geometryId: "pulley.1",
    bodyId: "A",
    otherBodyId: "B",
    direction,
    otherDirection,
  };
}

function ropeStages(): ModelStageDef[] {
  return [
    {
      id: "joint_acceleration",
      motionId: "motion.rope_link",
      forceIds: [],
      constraintIds: ["c.rope"],
      eventIds: ["event.ropeRelease", "event.reachSurface"],
      geometryId: "pulley.1",
    },
    {
      id: "landed",
      motionId: "motion.none",
      forceIds: [],
      constraintIds: [],
      eventIds: [],
      terminal: true,
    },
  ];
}

function ropeEvents(groundId: string): ModelEventDef[] {
  return [
    {
      id: "event.ropeRelease",
      type: "RELEASE",
      priority: 5,
      fromStages: ["joint_acceleration"],
    },
    {
      id: "event.reachSurface",
      type: "REACH_SURFACE",
      priority: 25,
      fromStages: ["joint_acceleration"],
      geometryId: groundId,
      nextStageId: "landed",
    },
  ];
}

function contextFor(config: ModelSceneConfig, state: ModelPhysicsState): ModelContext {
  return {
    time: state.time,
    state,
    scene: config,
    q: state.q,
    geometry: Object.fromEntries(
      config.geometry.map((item) => [item.id, item]),
    ) as Record<string, ModelGeometryDef>,
  };
}

test("P1b-7 CON-01 水平桌面+悬挂：a=10/3、T=20/3", () => {
  const bodyA = makeBody("A", 2, { x: 0, y: 0 });
  const bodyB = makeBody("B", 1, { x: 0, y: -1 });
  const stopY = -1 - 5 / 3;
  const config = makeConfig({
    id: "CON-01-direct",
    bodies: [bodyA, bodyB],
    initialBodyId: "B",
    geometry: [
      { kind: "pulley", id: "pulley.1", center: { x: 2, y: 0 }, radius: 0.1, axle: "fixed" },
      { kind: "ground", id: "ground.B", y: stopY },
    ],
    forces: [
      { id: "force.gravity.B", kind: "gravity", dependsOn: [], bodyId: "B" },
      {
        id: "force.tension.B",
        kind: "tension",
        dependsOn: [],
        bodyId: "B",
        direction: { x: 0, y: 1 },
      },
    ],
    constraints: [ropeConstraint({ x: 1, y: 0 }, { x: 0, y: -1 })],
    stageGraph: ropeStages(),
    events: ropeEvents("ground.B"),
  });

  const result = runModelConfigSimulation(config, { dt: 0.001, maxDuration: 5 });
  assert.deepEqual(
    result.events.map((event) => event.type),
    ["RELEASE", "REACH_SURFACE"],
  );
  const [release, landing] = result.events;
  assert.ok(Math.abs(release.time) < 1e-12, `release t=${release.time}`);
  assert.ok(Math.abs(release.position.y - -1) < 1e-12, `release y=${release.position.y}`);
  assert.ok(Math.abs(landing.time - 1) < 1e-6, `t=${landing.time}`);
  assert.ok(
    Math.abs(Math.hypot(landing.velocity.x, landing.velocity.y) - 10 / 3) < 1e-6,
    `v=${landing.velocity.y}`,
  );

  const finalState = result.frames[result.frames.length - 1];
  assert.ok(Math.abs(finalState.q.T - 20 / 3) < 1e-6, `T=${finalState.q.T}`);
  const ctx = contextFor(config, finalState);
  const ends = ropeEndpoints(ctx, config.constraints[0]);
  const a = bodyInContext(ctx, ends.bodyId).position;
  const b = bodyInContext(ctx, ends.otherBodyId).position;
  const displacementA = (a.x - ends.basePosition.x) * ends.direction.x;
  const displacementB = (b.y - ends.otherBasePosition.y) * ends.otherDirection.y;
  assert.ok(Math.abs(displacementA - displacementB) < 1e-9, "绳长应保持");

  // 垂直切片：加速度/张力取末帧 scalars，落地速度取事件帧多体状态
  const answers = solveTargets(
    {
      frame: { origin: { x: 0, y: 0 } },
      targets: [
        { id: "acceleration", label: "共同加速度", unit: "m/s^2" },
        { id: "tension", label: "绳张力", unit: "N" },
        { id: "impact_speed", label: "B 落地速度", unit: "m/s" },
      ],
    } as unknown as ProblemIR,
    [
      {
        id: "acceleration",
        label: "共同加速度",
        unit: "m/s^2",
        source: { kind: "scalar", key: "a" },
      },
      {
        id: "tension",
        label: "绳张力",
        unit: "N",
        source: { kind: "state_q", key: "T" },
      },
      {
        id: "impact_speed",
        label: "B 落地速度",
        unit: "m/s",
        source: {
          kind: "body_state",
          bodyId: "B",
          field: "velocity",
          eventType: "REACH_SURFACE",
        },
      },
    ],
    result,
  );
  assert.ok(Math.abs(answers[0].value - 10 / 3) < 1e-6, `a=${answers[0].value}`);
  assert.ok(Math.abs(answers[1].value - 20 / 3) < 1e-6, `T=${answers[1].value}`);
  assert.ok(Math.abs(answers[2].value - 10 / 3) < 1e-6, `vB=${answers[2].value}`);
  console.log(
    `  [CON-01 垂直切片] a=${answers[0].value} T=${answers[1].value} vB=${answers[2].value}`,
  );
});

test("P1b-8 CON-02 斜面+悬挂：a=5、T=10", () => {
  const cos30 = Math.cos(Math.PI / 6);
  const sin30 = Math.sin(Math.PI / 6);
  const bodyA = makeBody("A", 1, { x: 0, y: 0 });
  const bodyB = makeBody("B", 2, { x: 0, y: -1 });
  const stopY = -1 - 2.5;
  const config = makeConfig({
    id: "CON-02-direct",
    bodies: [bodyA, bodyB],
    initialBodyId: "B",
    geometry: [
      { kind: "pulley", id: "pulley.1", center: { x: 3, y: 0 }, radius: 0.1, axle: "fixed" },
      { kind: "ground", id: "ground.B", y: stopY },
    ],
    forces: [
      { id: "force.gravity.A", kind: "gravity", dependsOn: [], bodyId: "A" },
      { id: "force.gravity.B", kind: "gravity", dependsOn: [], bodyId: "B" },
    ],
    constraints: [
      ropeConstraint({ x: cos30, y: sin30 }, { x: 0, y: -1 }),
    ],
    stageGraph: ropeStages(),
    events: ropeEvents("ground.B"),
  });

  const result = runModelConfigSimulation(config, { dt: 0.001, maxDuration: 5 });
  assert.deepEqual(
    result.events.map((event) => event.type),
    ["RELEASE", "REACH_SURFACE"],
  );
  const landing = result.events[1];
  assert.ok(Math.abs(landing.time - 1) < 1e-6, `t=${landing.time}`);
  assert.ok(
    Math.abs(Math.hypot(landing.velocity.x, landing.velocity.y) - 5) < 1e-6,
    `v=${landing.velocity.y}`,
  );
  assert.ok(
    Math.abs(result.frames[result.frames.length - 1].q.T - 10) < 1e-6,
    `T=${result.frames[result.frames.length - 1].q.T}`,
  );
});

test("P1b-9 CON-04 缺悬挂质量：missing_information 与未知量 m_B", () => {
  const item = loadBenchmark().find((entry) => entry.id === "CON-04");
  assert.ok(item);
  assert.equal(item.status, "missing_information");
  assert.equal(item.gold.answers[0].value, null);
  assert.ok(item.gold.unknowns.some((unknown) => unknown.field === "m_B"));
  assert.equal(
    item.gold.scenarioKind,
    "connection.fixed_pulley_horizontal_hanging",
  );
});

test("P1b-10 绳/滑轮注册表可构造，默认事件仍为五个", () => {
  const config = makeConfig({
    id: "rope.registry",
    bodies: [
      makeBody("A", 2, { x: 0, y: 0 }),
      makeBody("B", 1, { x: 0, y: -1 }),
    ],
    initialBodyId: "B",
    geometry: [
      { kind: "pulley", id: "pulley.1", center: { x: 2, y: 0 }, radius: 0.1 },
    ],
    forces: [
      {
        id: "force.tension.B",
        kind: "tension",
        dependsOn: [],
        bodyId: "B",
        direction: { x: 0, y: 1 },
      },
    ],
    constraints: [ropeConstraint({ x: 1, y: 0 }, { x: 0, y: -1 })],
    stageGraph: ropeStages(),
    events: ropeEvents("ground.B"),
  });
  const state: ModelPhysicsState = {
    time: 0,
    body: config.initial.body,
    stageId: "joint_acceleration",
    q: { s: 0, v: 0, T: 7 },
    activeConstraints: ["c.rope"],
    forces: {},
    scalars: {},
    bodies: Object.fromEntries(config.bodies.map((body) => [body.id, { ...body }])),
  };
  const ctx = contextFor(config, state);

  const tension = createForceRegistry(config.forces).get("force.tension.B");
  assert.equal(tension?.kind, "tension");
  assert.ok(Math.abs((tension?.evaluate(ctx).y ?? 0) - 7) < 1e-12);

  const rope = createConstraintRegistry(config.constraints).get("c.rope");
  assert.equal(rope?.kind, "rope");
  assert.ok(Math.abs((rope?.residual(ctx) ?? 1) - 0) < 1e-12);

  const motions = createMotionRegistry(config);
  assert.ok(motions.get("motion.rope_link"));
  const events = createEventRegistry([
    {
      id: "event.ropeRelease",
      type: "RELEASE",
      priority: 5,
      fromStages: ["joint_acceleration"],
    },
  ]);
  assert.deepEqual(events.all().map((event) => event.type), ["RELEASE"]);
  assert.equal(createEventRegistry().all().length, 5);
});
