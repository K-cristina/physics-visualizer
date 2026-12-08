import assert from "node:assert/strict";
import test from "node:test";
import { createConstraintRegistry } from "../src/model/constraints.js";
import { contactAccelerations } from "../src/model/contact.js";
import { createEventRegistry } from "../src/model/events.js";
import { createMotionRegistry } from "../src/model/motions.js";
import { runModelConfigSimulation } from "../src/model/simulator.js";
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
  anchorReason: "p1b contact fixture",
  ambiguous: false,
};

function makeBody(id: string, mass: number, x: number, vx = 0): ModelBody {
  return {
    id,
    mass,
    position: { x, y: 0 },
    velocity: { x: vx, y: 0 },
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
  initialStage?: string;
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
      stageId: options.initialStage ?? "relative_slip",
      body: initialBody,
      q: {},
      activeConstraints: ["c.contact"],
    },
    stageGraph: options.stageGraph,
    events: options.events,
  };
}

function contactConstraint(): ModelConstraintDef {
  return {
    id: "c.contact",
    kind: "contact",
    side: "bilateral",
    geometryId: "ground.contact",
    bodyId: "A",
    otherBodyId: "B",
  };
}

function ground(): ModelGeometryDef {
  return { kind: "ground", id: "ground.contact", y: 0 };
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

test("P1b-11 CON-03 板块相对滑动：共同速度 1、相对位移 5", () => {
  const config = makeConfig({
    id: "CON-03-direct",
    bodies: [makeBody("A", 1, 0, 5), makeBody("B", 4, 0)],
    initialBodyId: "A",
    geometry: [ground()],
    forces: [
      {
        id: "force.friction",
        kind: "friction",
        dependsOn: [],
        bodyId: "A",
        pairBodyId: "B",
        coefficient: 0.2,
        frictionMode: "kinetic",
      },
    ],
    constraints: [contactConstraint()],
    stageGraph: [
      {
        id: "relative_slip",
        motionId: "motion.contact_pair",
        forceIds: [],
        constraintIds: ["c.contact"],
        eventIds: ["event.relativeRest"],
      },
      terminalStage(),
    ],
    events: [
      {
        id: "event.relativeRest",
        type: "RELATIVE_REST",
        priority: 38,
        fromStages: ["relative_slip"],
        nextStageId: "settled",
      },
    ],
  });

  const result = runModelConfigSimulation(config, { dt: 0.001, maxDuration: 5 });
  assert.equal(result.events.length, 1);
  const event = result.events[0];
  assert.equal(event.type, "RELATIVE_REST");
  assert.ok(Math.abs(event.time - 2) < 1e-6, `t=${event.time}`);
  assert.ok(
    Math.abs(Math.hypot(event.velocity.x, event.velocity.y) - 1) < 1e-6,
    `v=${event.velocity.x}`,
  );
  const finalState = result.frames[result.frames.length - 1];
  assert.ok(Math.abs(finalState.q.s - 5) < 1e-3, `s=${finalState.q.s}`);
  assert.ok(
    Math.abs((finalState.scalars.commonSpeed ?? 0) - 1) < 1e-6,
    `commonSpeed=${finalState.scalars.commonSpeed}`,
  );
  const bodies = finalState.bodies;
  assert.ok(bodies);
  assert.ok(Math.abs(bodies.A.position.x - bodies.B.position.x - 5) < 1e-3);
  assert.ok(Math.abs(bodies.A.velocity.x - 1) < 1e-6);
  assert.ok(Math.abs(bodies.B.velocity.x - 1) < 1e-6);
});

test("P1b-12 CON-05 静摩擦临界：不滑动，共同加速度 4", () => {
  const config = makeConfig({
    id: "CON-05-direct",
    bodies: [makeBody("A", 1, 0), makeBody("B", 2, 0)],
    initialBodyId: "A",
    geometry: [
      ground(),
      {
        kind: "vertical_plane",
        id: "wall.stop",
        x: 2,
        normal: { x: 1, y: 0 },
      },
    ],
    forces: [
      {
        id: "force.applied",
        kind: "applied",
        dependsOn: [],
        bodyId: "B",
        directionMode: "global",
        direction: { x: 1, y: 0 },
        magnitude: 12,
      },
      {
        id: "force.staticFriction",
        kind: "friction",
        dependsOn: [],
        bodyId: "A",
        pairBodyId: "B",
        coefficient: 0.5,
        frictionMode: "static",
      },
    ],
    constraints: [contactConstraint()],
    stageGraph: [
      {
        id: "relative_slip",
        motionId: "motion.contact_pair",
        forceIds: [],
        constraintIds: ["c.contact"],
        eventIds: ["event.reachSurface"],
      },
      terminalStage(),
    ],
    events: [
      {
        id: "event.reachSurface",
        type: "REACH_SURFACE",
        priority: 25,
        fromStages: ["relative_slip"],
        geometryId: "wall.stop",
        nextStageId: "settled",
      },
    ],
  });

  const state: ModelPhysicsState = {
    time: 0,
    body: config.initial.body,
    stageId: "relative_slip",
    q: {},
    activeConstraints: ["c.contact"],
    forces: {},
    scalars: {},
    bodies: Object.fromEntries(config.bodies.map((body) => [body.id, { ...body }])),
  };
  const ctx = contextFor(config, state);
  const accelerations = contactAccelerations(ctx, config.bodies[0], config.bodies[1]);
  assert.equal(accelerations.staticOk, true);
  assert.ok(Math.abs(accelerations.commonAcceleration - 4) < 1e-12);
  assert.ok(Math.abs(accelerations.requiredFriction - 4) < 1e-12);
  assert.ok(Math.abs(accelerations.maxFriction - 5) < 1e-12);

  const result = runModelConfigSimulation(config, { dt: 0.001, maxDuration: 5 });
  assert.equal(result.events.length, 1);
  assert.equal(result.events[0].type, "REACH_SURFACE");
  assert.ok(Math.abs(result.events[0].time - 1) < 1e-6, `t=${result.events[0].time}`);
  assert.ok(
    Math.abs(Math.hypot(result.events[0].velocity.x, result.events[0].velocity.y) - 4) <
      1e-6,
    `v=${result.events[0].velocity.x}`,
  );
  const finalState = result.frames[result.frames.length - 1];
  assert.equal(finalState.scalars.staticOk, 1);
});

test("P1b-13 弹性碰撞：等质量速度交换，恢复系数 e=1", () => {
  const config = makeConfig({
    id: "collision.elastic",
    bodies: [makeBody("A", 1, 0, 2), makeBody("B", 1, 1, 0)],
    initialBodyId: "A",
    geometry: [ground()],
    forces: [],
    constraints: [contactConstraint()],
    stageGraph: [
      {
        id: "approach",
        motionId: "motion.contact_pair",
        forceIds: [],
        constraintIds: ["c.contact"],
        eventIds: ["event.collision"],
      },
      terminalStage(),
    ],
    events: [
      {
        id: "event.collision",
        type: "COLLISION",
        priority: 45,
        fromStages: ["approach"],
        geometryId: "ground.contact",
        restitution: 1,
        nextStageId: "settled",
      },
    ],
    initialStage: "approach",
  });

  const result = runModelConfigSimulation(config, { dt: 0.001, maxDuration: 5 });
  assert.equal(result.events.length, 1);
  const event = result.events[0];
  assert.equal(event.type, "COLLISION");
  assert.ok(Math.abs(event.time - 0.5) < 1e-3, `t=${event.time}`);
  const finalState = result.frames[result.frames.length - 1];
  const bodies = finalState.bodies;
  assert.ok(bodies);
  assert.ok(Math.abs(bodies.A.velocity.x) < 1e-9, `vA=${bodies.A.velocity.x}`);
  assert.ok(Math.abs(bodies.B.velocity.x - 2) < 1e-9, `vB=${bodies.B.velocity.x}`);
});

test("P1b-14 接触模型注册表与事件解析", () => {
  const config = makeConfig({
    id: "contact.registry",
    bodies: [makeBody("A", 1, 0, 5), makeBody("B", 4, 0)],
    initialBodyId: "A",
    geometry: [ground()],
    forces: [
      {
        id: "force.friction",
        kind: "friction",
        dependsOn: [],
        bodyId: "A",
        pairBodyId: "B",
        coefficient: 0.2,
        frictionMode: "kinetic",
      },
    ],
    constraints: [contactConstraint()],
    stageGraph: [
      {
        id: "relative_slip",
        motionId: "motion.contact_pair",
        forceIds: [],
        constraintIds: ["c.contact"],
        eventIds: [],
      },
    ],
    events: [],
  });
  assert.equal(
    createConstraintRegistry(config.constraints).get("c.contact")?.kind,
    "contact",
  );
  assert.ok(createMotionRegistry(config).get("motion.contact_pair"));
  const events = createEventRegistry([
    {
      id: "event.relativeRest",
      type: "RELATIVE_REST",
      priority: 38,
      fromStages: ["relative_slip"],
    },
    {
      id: "event.collision",
      type: "COLLISION",
      priority: 45,
      fromStages: ["relative_slip"],
      restitution: 0.5,
    },
  ]);
  assert.deepEqual(
    events.all().map((event) => event.type),
    ["RELATIVE_REST", "COLLISION"],
  );
  assert.equal(createEventRegistry().all().length, 5);
});
