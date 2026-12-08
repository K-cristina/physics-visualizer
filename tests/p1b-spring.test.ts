import assert from "node:assert/strict";
import test from "node:test";
import { evaluateExact, loadBenchmark } from "./benchmarkSupport.js";
import { analyzeEnergy } from "../src/model/energy.js";
import { createEventRegistry } from "../src/model/events.js";
import {
  createForceRegistry,
  springAngularFrequency,
  springDeformation,
  springPeriod,
} from "../src/model/forces.js";
import { createConstraintRegistry } from "../src/model/constraints.js";
import {
  createMotionRegistry,
  springEquilibriumDeformation,
} from "../src/model/motions.js";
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
  anchorReason: "p1b spring fixture",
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
      activeConstraints: [],
    },
    stageGraph: options.stageGraph,
    events: options.events,
  };
}

function contextFor(config: ModelSceneConfig, state: ModelPhysicsState): ModelContext {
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

function springForce(k: number, geometryId: string): ModelForceDef {
  return {
    id: "force.spring",
    kind: "spring",
    dependsOn: [],
    geometryId,
    springConstant: k,
  };
}

function gravityForce(): ModelForceDef {
  return { id: "force.gravity", kind: "gravity", dependsOn: [] };
}

function springConstraint(
  geometryId: string,
  side: ModelConstraintDef["side"] = "bilateral",
): ModelConstraintDef {
  return { id: "c.spring", kind: "spring", side, geometryId };
}

function terminalStage(): ModelStageDef {
  return {
    id: "stopped",
    motionId: "motion.none",
    forceIds: [],
    constraintIds: [],
    eventIds: [],
    terminal: true,
  };
}

test("P1b-1 SPR-01 竖直弹簧静平衡：弹力与重力抵消，伸长 0.1m", () => {
  const spring: ModelGeometryDef = {
    kind: "spring",
    id: "spring.vertical",
    anchor: { x: 0, y: 1 },
    axis: { x: 0, y: -1 },
    restLength: 1,
  };
  const body = makeBody(2, { x: 0, y: -0.1 }, { x: 0, y: 0 });
  const config = makeConfig({
    id: "SPR-01-direct",
    geometry: [spring],
    forces: [gravityForce(), springForce(200, "spring.vertical")],
    constraints: [springConstraint("spring.vertical")],
    initialStage: "equilibrium",
    body,
    stageGraph: [
      {
        id: "equilibrium",
        motionId: "motion.spring",
        forceIds: [],
        constraintIds: ["c.spring"],
        eventIds: [],
        geometryId: "spring.vertical",
      },
      terminalStage(),
    ],
    events: [],
  });
  const state: ModelPhysicsState = {
    time: 0,
    body,
    stageId: "equilibrium",
    q: { x: 0.1, v: 0 },
    activeConstraints: ["c.spring"],
    forces: {},
    scalars: {},
  };
  const ctx = contextFor(config, state);

  assert.ok(
    Math.abs(springDeformation(body.position, spring) - 0.1) < 1e-12,
    "伸长量应为 0.1m",
  );
  const registry = createForceRegistry(config.forces);
  const forces = registry.evaluateAll(
    ctx,
    config.forces.map((force) => force.id),
  );
  assert.ok(Math.abs(forces["force.spring"].y - 20) < 1e-12, `F=kx=${forces["force.spring"].y}`);
  assert.ok(Math.abs(forces["force.gravity"].y + 20) < 1e-12);
  const total = registry.total(ctx, config.forces.map((force) => force.id));
  assert.ok(Math.hypot(total.x, total.y) < 1e-12, "静平衡合力应为零");
});

test("P1b-2 SPR-02 水平弹簧振子：ω=10、T=0.2π、vmax=1", () => {
  const spring: ModelGeometryDef = {
    kind: "spring",
    id: "spring.horizontal",
    anchor: { x: 0, y: 0 },
    axis: { x: 1, y: 0 },
    restLength: 1,
  };
  const config = makeConfig({
    id: "SPR-02-direct",
    geometry: [spring],
    forces: [springForce(100, "spring.horizontal")],
    constraints: [springConstraint("spring.horizontal")],
    initialStage: "oscillation",
    body: makeBody(1, { x: 1.1, y: 0 }, { x: 0, y: 0 }),
    stageGraph: [
      {
        id: "oscillation",
        motionId: "motion.spring",
        forceIds: [],
        constraintIds: ["c.spring"],
        eventIds: ["event.springEquilibrium", "event.springTurningPoint"],
        geometryId: "spring.horizontal",
      },
      terminalStage(),
    ],
    events: [
      {
        id: "event.springEquilibrium",
        type: "SPRING_EQUILIBRIUM",
        priority: 28,
        fromStages: ["oscillation"],
        geometryId: "spring.horizontal",
      },
      {
        id: "event.springTurningPoint",
        type: "TURNING_POINT",
        priority: 36,
        fromStages: ["oscillation"],
        geometryId: "spring.horizontal",
        nextStageId: "stopped",
      },
    ],
  });

  const result = runModelConfigSimulation(config, { dt: 0.001, maxDuration: 5 });
  assert.deepEqual(
    result.events.map((event) => event.type),
    ["SPRING_EQUILIBRIUM", "TURNING_POINT"],
  );
  const [equilibrium, turning] = result.events;
  assert.ok(Math.abs(equilibrium.time - Math.PI / 20) < 1e-3, `t=${equilibrium.time}`);
  assert.ok(
    Math.abs(Math.hypot(equilibrium.velocity.x, equilibrium.velocity.y) - 1) < 1e-3,
    "vmax 应为 1m/s",
  );
  assert.ok(Math.abs(turning.time - Math.PI / 10) < 1e-3, `t=${turning.time}`);
  assert.ok(Math.abs(turning.position.x - 0.9) < 1e-3, `x=${turning.position.x}`);
  assert.ok(Math.abs(springAngularFrequency(100, 1) - 10) < 1e-12);
  assert.ok(Math.abs(springPeriod(100, 1) - 0.2 * Math.PI) < 1e-12);
});

test("P1b-3 SPR-03 压缩 0.2m 释放：原长处脱离，vmax=√2", () => {
  const spring: ModelGeometryDef = {
    kind: "spring",
    id: "spring.horizontal",
    anchor: { x: 0, y: 0 },
    axis: { x: 1, y: 0 },
    restLength: 1,
  };
  const config = makeConfig({
    id: "SPR-03-direct",
    geometry: [spring],
    forces: [springForce(50, "spring.horizontal")],
    constraints: [springConstraint("spring.horizontal", "unilateral-outer")],
    initialStage: "accelerated_by_spring",
    body: makeBody(1, { x: 0.8, y: 0 }, { x: 0, y: 0 }),
    stageGraph: [
      {
        id: "accelerated_by_spring",
        motionId: "motion.spring",
        forceIds: [],
        constraintIds: ["c.spring"],
        eventIds: ["event.springSeparation"],
        geometryId: "spring.horizontal",
      },
      {
        id: "free_motion",
        motionId: "motion.free_axis",
        forceIds: [],
        constraintIds: [],
        eventIds: [],
        geometryId: "spring.horizontal",
        terminal: true,
      },
    ],
    events: [
      {
        id: "event.springSeparation",
        type: "SPRING_SEPARATION",
        priority: 27,
        fromStages: ["accelerated_by_spring"],
        geometryId: "spring.horizontal",
        nextStageId: "free_motion",
      },
    ],
  });

  const result = runModelConfigSimulation(config, { dt: 0.001, maxDuration: 5 });
  assert.equal(result.events.length, 1);
  const separation = result.events[0];
  assert.equal(separation.type, "SPRING_SEPARATION");
  assert.ok(
    Math.abs(separation.time - Math.PI / (2 * Math.sqrt(50))) < 1e-3,
    `t=${separation.time}`,
  );
  assert.ok(Math.abs(separation.position.x - 1) < 1e-3, `x=${separation.position.x}`);
  assert.ok(
    Math.abs(Math.hypot(separation.velocity.x, separation.velocity.y) - Math.sqrt(2)) <
      1e-3,
    "脱离速度应为 √2",
  );
});

test("P1b-4 SPR-04 竖直下落：平衡位置 x=0.1、最低点 x=0.2", () => {
  const spring: ModelGeometryDef = {
    kind: "spring",
    id: "spring.vertical",
    anchor: { x: 0, y: 1 },
    axis: { x: 0, y: -1 },
    restLength: 1,
  };
  const config = makeConfig({
    id: "SPR-04-direct",
    geometry: [spring],
    forces: [gravityForce(), springForce(100, "spring.vertical")],
    constraints: [springConstraint("spring.vertical")],
    initialStage: "fall_and_compress",
    body: makeBody(1, { x: 0, y: 0 }, { x: 0, y: 0 }),
    stageGraph: [
      {
        id: "fall_and_compress",
        motionId: "motion.spring",
        forceIds: [],
        constraintIds: ["c.spring"],
        eventIds: ["event.springEquilibrium", "event.springTurningPoint"],
        geometryId: "spring.vertical",
      },
      terminalStage(),
    ],
    events: [
      {
        id: "event.springEquilibrium",
        type: "SPRING_EQUILIBRIUM",
        priority: 28,
        fromStages: ["fall_and_compress"],
        geometryId: "spring.vertical",
      },
      {
        id: "event.springTurningPoint",
        type: "TURNING_POINT",
        priority: 36,
        fromStages: ["fall_and_compress"],
        geometryId: "spring.vertical",
        nextStageId: "stopped",
      },
    ],
  });

  const result = runModelConfigSimulation(config, { dt: 0.0005, maxDuration: 5 });
  assert.deepEqual(
    result.events.map((event) => event.type),
    ["SPRING_EQUILIBRIUM", "TURNING_POINT"],
  );
  const [equilibrium, maximum] = result.events;
  assert.ok(Math.abs(equilibrium.position.y - -0.1) < 1e-3, `y=${equilibrium.position.y}`);
  assert.ok(
    Math.abs(Math.hypot(equilibrium.velocity.x, equilibrium.velocity.y) - 1) < 1e-3,
    "最大速度应为 1m/s",
  );
  assert.ok(Math.abs(maximum.position.y - -0.2) < 1e-3, `y=${maximum.position.y}`);
  assert.ok(
    Math.hypot(maximum.velocity.x, maximum.velocity.y) < 1e-3,
    "最低点速度应为零",
  );

  const ctx = contextFor(config, result.frames[0]);
  assert.ok(
    Math.abs(springEquilibriumDeformation(ctx, "spring.vertical") - 0.1) < 1e-12,
    "平衡形变应为 mg/k=0.1",
  );
  const energy = analyzeEnergy(result, config, 1e-3);
  assert.ok(energy.conserved, `能量漂移 ${energy.maxDrift}`);

  // 垂直切片：最大伸长量直接从转折点的 q.x 取值，无需为问项改内核
  const answers = solveTargets(
    {
      frame: { origin: { x: 0, y: 0 } },
      targets: [{ id: "max_extension", label: "最大伸长量", unit: "m" }],
    } as unknown as ProblemIR,
    [
      {
        id: "max_extension",
        label: "最大伸长量",
        unit: "m",
        source: { kind: "state_q", key: "x", eventType: "TURNING_POINT" },
      },
    ],
    result,
  );
  assert.ok(
    Math.abs(answers[0].value - 0.2) < 1e-3,
    `答案层取到的最大伸长量 ${answers[0].value}`,
  );
  assert.match(answers[0].basis, /TURNING_POINT@t=.*q\.x/);
  console.log(`  [SPR-01/04 垂直切片] 最大伸长量 = ${answers[0].value}`);
});

test("P1b-5 MUL-01 自由落体 0.8m 接弹簧：最大压缩 (1+√17)/10", () => {
  const spring: ModelGeometryDef = {
    kind: "spring",
    id: "spring.vertical",
    anchor: { x: 0, y: 0 },
    axis: { x: 0, y: 1 },
    restLength: 1,
  };
  const config = makeConfig({
    id: "MUL-01-direct",
    geometry: [spring],
    forces: [gravityForce(), springForce(100, "spring.vertical")],
    constraints: [springConstraint("spring.vertical", "unilateral-outer")],
    initialStage: "free_fall",
    body: makeBody(1, { x: 0, y: 1.8 }, { x: 0, y: 0 }),
    stageGraph: [
      {
        id: "free_fall",
        motionId: "motion.projectile",
        forceIds: [],
        constraintIds: [],
        eventIds: ["event.springContact"],
      },
      {
        id: "spring_compression",
        motionId: "motion.spring",
        forceIds: [],
        constraintIds: ["c.spring"],
        eventIds: ["event.springTurningPoint"],
        geometryId: "spring.vertical",
      },
      terminalStage(),
    ],
    events: [
      {
        id: "event.springContact",
        type: "SPRING_CONTACT",
        priority: 26,
        fromStages: ["free_fall"],
        geometryId: "spring.vertical",
        nextStageId: "spring_compression",
      },
      {
        id: "event.springTurningPoint",
        type: "TURNING_POINT",
        priority: 36,
        fromStages: ["spring_compression"],
        geometryId: "spring.vertical",
        nextStageId: "stopped",
      },
    ],
  });

  const result = runModelConfigSimulation(config, { dt: 0.001, maxDuration: 5 });
  assert.deepEqual(
    result.events.map((event) => event.type),
    ["SPRING_CONTACT", "TURNING_POINT"],
  );
  const [contact, maximum] = result.events;
  assert.ok(Math.abs(contact.time - 0.4) < 1e-6, `t=${contact.time}`);
  assert.ok(Math.abs(contact.position.y - 1) < 1e-6, `y=${contact.position.y}`);
  assert.ok(
    Math.abs(Math.hypot(contact.velocity.x, contact.velocity.y) - 4) < 1e-6,
    "接触速度应为 4m/s",
  );

  const expected = (1 + Math.sqrt(17)) / 10;
  assert.ok(
    Math.abs(maximum.position.y - (1 - expected)) < 1e-3,
    `ymin=${maximum.position.y}, expected=${1 - expected}`,
  );
  const benchmark = loadBenchmark().find((item) => item.id === "MUL-01");
  assert.ok(benchmark);
  assert.ok(
    Math.abs((evaluateExact(benchmark.gold.answers[0].exact) ?? 0) - expected) <
      1e-6,
  );
});

test("P1b-6 注册表覆盖弹簧模型；SPR-05 缺质量召回仍由 benchmark 守护", () => {
  const spring: ModelGeometryDef = {
    kind: "spring",
    id: "spring.horizontal",
    anchor: { x: 0, y: 0 },
    axis: { x: 1, y: 0 },
    restLength: 1,
  };
  const config = makeConfig({
    id: "spring.registry",
    geometry: [spring],
    forces: [springForce(100, "spring.horizontal")],
    constraints: [springConstraint("spring.horizontal")],
    initialStage: "oscillation",
    body: makeBody(1, { x: 1.1, y: 0 }, { x: 0, y: 0 }),
    stageGraph: [
      {
        id: "oscillation",
        motionId: "motion.spring",
        forceIds: [],
        constraintIds: [],
        eventIds: [],
        geometryId: "spring.horizontal",
      },
      {
        id: "free_motion",
        motionId: "motion.free_axis",
        forceIds: [],
        constraintIds: [],
        eventIds: [],
        geometryId: "spring.horizontal",
      },
    ],
    events: [],
  });

  assert.equal(
    createForceRegistry(config.forces).get("force.spring")?.kind,
    "spring",
  );
  assert.equal(
    createConstraintRegistry(config.constraints).get("c.spring")?.kind,
    "spring",
  );
  const motions = createMotionRegistry(config);
  assert.ok(motions.get("motion.spring"));
  assert.ok(motions.get("motion.free_axis"));

  const events = createEventRegistry([
    {
      id: "event.springContact",
      type: "SPRING_CONTACT",
      priority: 26,
      fromStages: ["free_fall"],
      geometryId: "spring.horizontal",
    },
    {
      id: "event.springSeparation",
      type: "SPRING_SEPARATION",
      priority: 27,
      fromStages: ["oscillation"],
      geometryId: "spring.horizontal",
    },
    {
      id: "event.springEquilibrium",
      type: "SPRING_EQUILIBRIUM",
      priority: 28,
      fromStages: ["oscillation"],
      geometryId: "spring.horizontal",
    },
    {
      id: "event.springTurningPoint",
      type: "TURNING_POINT",
      priority: 36,
      fromStages: ["oscillation"],
      geometryId: "spring.horizontal",
    },
  ]);
  assert.deepEqual(
    events.all().map((event) => event.type),
    [
      "SPRING_CONTACT",
      "SPRING_SEPARATION",
      "SPRING_EQUILIBRIUM",
      "TURNING_POINT",
    ],
  );
  assert.equal(createEventRegistry().all().length, 5, "默认事件注册表不应被污染");

  const spr05 = loadBenchmark().find((item) => item.id === "SPR-05");
  assert.ok(spr05);
  assert.equal(spr05.status, "missing_information");
  assert.equal(spr05.gold.answers[0].value, null);
  assert.ok(spr05.gold.unknowns.some((unknown) => unknown.field === "m"));
  assert.ok(
    Math.abs((evaluateExact("0.2π") ?? 0) - 0.2 * Math.PI) < 1e-9,
  );
});
