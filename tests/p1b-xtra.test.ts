import assert from "node:assert/strict";
import test from "node:test";
import { evaluateExact, loadBenchmark } from "./benchmarkSupport.js";
import { createEventRegistry } from "../src/model/events.js";
import { createMotionRegistry, wedgeAccelerations } from "../src/model/motions.js";
import { runModelConfigSimulation } from "../src/model/simulator.js";
import type {
  ModelBody,
  ModelConstraintDef,
  ModelEventDef,
  ModelFrame,
  ModelGeometryDef,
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
  anchorReason: "p1b xtra fixture",
  ambiguous: false,
};

function body(
  id: string,
  mass: number,
  position: { x: number; y: number },
  velocity: { x: number; y: number } = { x: 0, y: 0 },
): ModelBody {
  return { id, mass, position, velocity, acceleration: { x: 0, y: 0 } };
}

function terminalStage(): ModelStageDef {
  return {
    id: "settled",
    motionId: "motion.none",
    forceIds: [],
    constraintIds: [],
    eventIds: [],
    terminal: true,
  };
}

function scene(options: {
  id: string;
  bodies: ModelBody[];
  initialBodyId: string;
  initialStage: string;
  geometry: ModelGeometryDef[];
  constraints: ModelConstraintDef[];
  stageGraph: ModelStageDef[];
  events: ModelEventDef[];
}): ModelSceneConfig {
  const initial = options.bodies.find((item) => item.id === options.initialBodyId);
  if (!initial) throw new Error("fixture 缺少初始物体");
  return {
    id: options.id,
    units: "SI",
    frame,
    environment: { gravity: 10, airResistance: false, groundY: -100 },
    bodies: options.bodies,
    geometry: options.geometry,
    forces: [],
    constraints: options.constraints,
    initial: {
      stageId: options.initialStage,
      body: initial,
      q: {},
      activeConstraints: [],
    },
    stageGraph: options.stageGraph,
    events: options.events,
  };
}

const launchEvent: ModelEventDef = {
  id: "event.launch",
  type: "RELEASE",
  priority: 5,
  fromStages: ["relative_slide", "approach"],
};

const reachGroundEvent: ModelEventDef = {
  id: "event.reachSurface",
  type: "REACH_SURFACE",
  priority: 25,
  fromStages: ["relative_slide"],
  geometryId: "ground.stop",
  nextStageId: "settled",
};

test("P1b-15 XTRA-01 活动劈：a_rel=80/13，劈向左加速", () => {
  const slope = Math.PI / 6;
  const config = scene({
    id: "XTRA-01-direct",
    bodies: [body("wedge", 3, { x: 0, y: 0 }), body("block", 1, { x: 0, y: 0 })],
    initialBodyId: "block",
    initialStage: "relative_slide",
    geometry: [
      {
        kind: "wedge",
        id: "geometry.wedge",
        bodyId: "wedge",
        angle: slope,
        origin: { x: 0, y: 0 },
        tangent: { x: Math.cos(slope), y: -Math.sin(slope) },
      },
      { kind: "ground", id: "ground.stop", y: -2 },
    ],
    constraints: [],
    stageGraph: [
      {
        id: "relative_slide",
        motionId: "motion.wedge_pair",
        forceIds: [],
        constraintIds: [],
        eventIds: ["event.launch", "event.reachSurface"],
        geometryId: "geometry.wedge",
      },
      terminalStage(),
    ],
    events: [launchEvent, reachGroundEvent],
  });

  const result = runModelConfigSimulation(config, { dt: 0.001, maxDuration: 5 });
  assert.deepEqual(
    result.events.map((event) => event.type),
    ["RELEASE", "REACH_SURFACE"],
  );
  const finalState = result.frames[result.frames.length - 1];
  const expectedRelative = 80 / 13;
  const expectedWedge = (-10 * Math.sqrt(3)) / 13;
  assert.ok(
    Math.abs((finalState.scalars.relativeAcceleration ?? 0) - expectedRelative) <
      1e-9,
    `a_rel=${finalState.scalars.relativeAcceleration}`,
  );
  assert.ok(
    Math.abs((finalState.scalars.wedgeAcceleration ?? 0) - expectedWedge) < 1e-9,
    `a_w=${finalState.scalars.wedgeAcceleration}`,
  );
  assert.ok(
    Math.abs(finalState.q.s - 4) < 1e-3,
    `s=${finalState.q.s}`,
  );
  assert.ok(finalState.q.X < 0, `wedge X=${finalState.q.X}`);
  const item = loadBenchmark().find((entry) => entry.id === "XTRA-01");
  assert.ok(item);
  assert.ok(
    Math.abs((evaluateExact(item.gold.answers[0].exact) ?? 0) - expectedRelative) <
      1e-6,
  );
});

test("P1b-16 XTRA-02 两球竖直相遇：t=1s、h=15m", () => {
  const config = scene({
    id: "XTRA-02-direct",
    bodies: [
      body("A", 1, { x: 0, y: 20 }),
      body("B", 1, { x: 0, y: 0 }, { x: 0, y: 20 }),
    ],
    initialBodyId: "A",
    initialStage: "approach",
    geometry: [{ kind: "ground", id: "ground.stop", y: 0 }],
    constraints: [
      {
        id: "c.contact",
        kind: "contact",
        side: "bilateral",
        geometryId: "ground.stop",
        bodyId: "A",
        otherBodyId: "B",
        direction: { x: 0, y: -1 },
      },
    ],
    stageGraph: [
      {
        id: "approach",
        motionId: "motion.contact_pair",
        forceIds: [],
        constraintIds: ["c.contact"],
        eventIds: ["event.launch", "event.collision"],
      },
      terminalStage(),
    ],
    events: [
      launchEvent,
      {
        id: "event.collision",
        type: "COLLISION",
        priority: 45,
        fromStages: ["approach"],
        geometryId: "ground.stop",
        restitution: 0,
        nextStageId: "settled",
      },
    ],
  });

  const result = runModelConfigSimulation(config, { dt: 0.001, maxDuration: 5 });
  assert.deepEqual(
    result.events.map((event) => event.type),
    ["RELEASE", "COLLISION"],
  );
  const intercept = result.events[1];
  assert.ok(Math.abs(intercept.time - 1) < 1e-3, `t=${intercept.time}`);
  assert.ok(Math.abs(intercept.position.y - 15) < 1e-3, `y=${intercept.position.y}`);
  const finalState = result.frames[result.frames.length - 1];
  assert.ok(
    Math.abs((finalState.scalars.vABefore ?? 0) - -10) < 1e-3,
    `vA_before=${finalState.scalars.vABefore}`,
  );
  assert.ok(
    Math.abs((finalState.scalars.vBBefore ?? 0) - 10) < 1e-3,
    `vB_before=${finalState.scalars.vBBefore}`,
  );
  const bodies = finalState.bodies;
  assert.ok(bodies);
  assert.ok(Math.abs(bodies.A.position.y - 15) < 1e-3);
  assert.ok(Math.abs(bodies.B.position.y - 15) < 1e-3);
  const item = loadBenchmark().find((entry) => entry.id === "XTRA-02");
  assert.ok(item);
  assert.equal(item.gold.answers[0].value, 1);
  assert.equal(item.gold.answers[1].value, 15);
});

test("P1b-17 XTRA 注册表与闭式解", () => {
  const accelerations = wedgeAccelerations(1, 3, Math.PI / 6, 10);
  assert.ok(Math.abs(accelerations.relative - 80 / 13) < 1e-12);
  assert.ok(Math.abs(accelerations.wedge + (10 * Math.sqrt(3)) / 13) < 1e-12);

  const config = scene({
    id: "xtra.registry",
    bodies: [body("wedge", 3, { x: 0, y: 0 }), body("block", 1, { x: 0, y: 0 })],
    initialBodyId: "block",
    initialStage: "relative_slide",
    geometry: [
      {
        kind: "wedge",
        id: "geometry.wedge",
        bodyId: "wedge",
        angle: Math.PI / 6,
        origin: { x: 0, y: 0 },
        tangent: { x: Math.cos(Math.PI / 6), y: -Math.sin(Math.PI / 6) },
      },
    ],
    constraints: [],
    stageGraph: [
      {
        id: "relative_slide",
        motionId: "motion.wedge_pair",
        forceIds: [],
        constraintIds: [],
        eventIds: [],
        geometryId: "geometry.wedge",
      },
    ],
    events: [],
  });
  assert.ok(createMotionRegistry(config).get("motion.wedge_pair"));
  assert.deepEqual(
    createEventRegistry([
      launchEvent,
      {
        id: "event.collision",
        type: "COLLISION",
        priority: 45,
        fromStages: ["approach"],
      },
    ])
      .all()
      .map((event) => event.type),
    ["RELEASE", "COLLISION"],
  );
  assert.equal(createEventRegistry().all().length, 5);
});
