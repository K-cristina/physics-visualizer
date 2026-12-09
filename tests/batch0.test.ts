import assert from "node:assert/strict";
import test from "node:test";
import { buildScene } from "../src/scene/sceneConfig.js";
import {
  legacySceneToModelConfig,
} from "../src/legacy/adapters.js";
import {
  createConstraintRegistry,
} from "../src/model/constraints.js";
import { analyzeEnergy } from "../src/model/energy.js";
import { createEventRegistry } from "../src/model/events.js";
import {
  createForceRegistry,
} from "../src/model/forces.js";
import {
  inclineMotionModel,
} from "../src/model/motions.js";
import {
  applyModelPatch,
  runModelConfigSimulation,
} from "../src/model/simulator.js";
import type {
  ModelContext,
  ModelGeometryDef,
  ModelPhysicsState,
  ModelSceneConfig,
} from "../src/model/types.js";

function contextFrom(
  config: ModelSceneConfig,
  state: ModelPhysicsState,
): ModelContext {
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

function renamedConfig(): ModelSceneConfig {
  const source = legacySceneToModelConfig(buildScene());
  const config = JSON.parse(JSON.stringify(source)) as ModelSceneConfig;
  const rename: Record<string, string> = {
    "geometry.incline": "line.A",
    "geometry.circularTrack": "arc.B",
    "geometry.ground": "ground.C",
    "constraint.incline": "c.line",
    "constraint.circular": "c.arc",
    "constraint.ground": "c.ground",
  };
  const mapId = (id: string): string => rename[id] ?? id;

  config.geometry = config.geometry.map((item) => ({
    ...item,
    id: mapId(item.id),
  }));
  config.forces = config.forces.map((force) => ({
    ...force,
    geometryId: force.geometryId ? mapId(force.geometryId) : undefined,
    dependsOn: force.dependsOn.map(mapId),
  }));
  config.constraints = config.constraints.map((constraint) => ({
    ...constraint,
    id: mapId(constraint.id),
    geometryId: mapId(constraint.geometryId),
  }));
  config.initial.activeConstraints = config.initial.activeConstraints.map(mapId);
  config.stageGraph = config.stageGraph.map((stage) => ({
    ...stage,
    geometryId: stage.geometryId ? mapId(stage.geometryId) : undefined,
    constraintIds: stage.constraintIds.map(mapId),
  }));
  config.events = config.events.map((event) => ({
    ...event,
    geometryId: event.geometryId ? mapId(event.geometryId) : undefined,
  }));
  return config;
}

test("B0-01 几何 id 改名后力、约束、运动模型仍按配置工作", () => {
  const config = renamedConfig();
  const body = config.initial.body;
  const state: ModelPhysicsState = {
    time: 0,
    body: {
      ...body,
      position: { ...body.position },
      velocity: { ...body.velocity },
      acceleration: { ...body.acceleration },
    },
    stageId: "incline",
    q: { s: 0, v: 2 },
    activeConstraints: ["c.line"],
    forces: {},
    scalars: {},
  };
  const ctx = contextFrom(config, state);

  const forces = createForceRegistry(config.forces);
  const normal = forces.get("force.normal.incline")!.evaluate(ctx);
  assert.ok(Number.isFinite(normal.x) && Number.isFinite(normal.y));

  const constraints = createConstraintRegistry(config.constraints);
  assert.ok(Number.isFinite(constraints.residual("c.line", ctx)));

  const outer = createConstraintRegistry([
    {
      id: "c.arc.outer",
      kind: "circle",
      side: "unilateral-outer",
      geometryId: "arc.B",
    },
  ]).get("c.arc.outer")!;
  const inner = constraints.get("c.arc")!;
  const atTop = { theta: Math.PI / 2 };
  const outerNormal = outer.normalAt(atTop, ctx);
  const innerNormal = inner.normalAt(atTop, ctx);
  assert.ok(outerNormal.y > 0.99);
  assert.ok(innerNormal.y < -0.99);

  const stepped = inclineMotionModel.integrate({ s: 0, v: 2 }, ctx, 1e-3);
  assert.ok(Number.isFinite(stepped.state.body.position.x));
  assert.ok(Number.isFinite(stepped.state.body.velocity.y));
});

test("B0-02 事件注册表由场景 events 配置驱动", () => {
  const config = renamedConfig();
  const registry = createEventRegistry(config.events);
  assert.deepEqual(
    registry.all().map((event) => event.id),
    config.events.map((event) => event.id),
  );

  const minimal = createEventRegistry([
    {
      id: "event.landing",
      type: "LANDING",
      priority: 20,
      fromStages: ["projectile"],
      geometryId: "ground.C",
    },
  ]);
  assert.deepEqual(minimal.all().map((event) => event.id), ["event.landing"]);
});

test("B0-03 终止阶段由 stageGraph 声明，帧数据与坐标框架显式化", () => {
  const config = legacySceneToModelConfig(buildScene());
  assert.equal(config.frame.plane, "vertical");
  assert.equal(config.frame.gravityInPlane, true);
  assert.equal(
    config.stageGraph.find((stage) => stage.id === "settled")?.terminal,
    true,
  );
  assert.equal(
    config.stageGraph.find((stage) => stage.id === "landed")?.terminal,
    true,
  );
});

test("B0-04 状态补丁可按 bodyId 更新多物体扩展位", () => {
  const config = renamedConfig();
  const body = config.initial.body;
  const state: ModelPhysicsState = {
    time: 0,
    body: {
      ...body,
      position: { ...body.position },
      velocity: { ...body.velocity },
      acceleration: { ...body.acceleration },
    },
    stageId: "incline",
    q: { s: 0, v: 2 },
    activeConstraints: ["c.line"],
    forces: {},
    scalars: {},
    bodies: {
      [body.id]: {
        ...body,
        position: { ...body.position },
        velocity: { ...body.velocity },
        acceleration: { ...body.acceleration },
      },
    },
  };

  const patched = applyModelPatch(state, {
    bodyId: body.id,
    velocity: { x: 1, y: 2 },
  });
  assert.deepEqual(patched.bodies?.[body.id].velocity, { x: 1, y: 2 });
  assert.deepEqual(patched.body.velocity, { x: 1, y: 2 });
  assert.deepEqual(state.body.velocity, body.velocity);
});

test("B0-05 能量校验器只读结果且守恒场景漂移为零", () => {
  const body = {
    id: "ball_001",
    mass: 1,
    position: { x: 0, y: 0 },
    velocity: { x: 2, y: 0 },
    acceleration: { x: 0, y: -10 },
  };
  const config: ModelSceneConfig = {
    id: "energy.projectile",
    units: "SI",
    frame: {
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
      anchorReason: "test",
      ambiguous: false,
    },
    environment: { gravity: 10, airResistance: false, groundY: -0.8 },
    bodies: [body],
    geometry: [{ kind: "ground", id: "geometry.ground", y: -0.8 }],
    forces: [{ id: "force.gravity", kind: "gravity", dependsOn: [] }],
    constraints: [
      {
        id: "constraint.ground",
        kind: "ground",
        side: "unilateral-outer",
        geometryId: "geometry.ground",
      },
    ],
    initial: {
      stageId: "projectile",
      body,
      q: { t: 0 },
      activeConstraints: [],
    },
    stageGraph: [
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
        terminal: true,
      },
    ],
    events: [
      {
        id: "event.landing",
        type: "LANDING",
        priority: 20,
        fromStages: ["projectile"],
        geometryId: "geometry.ground",
      },
    ],
  };

  const result = runModelConfigSimulation(config, { dt: 0.001 });
  const report = analyzeEnergy(result, config);
  assert.ok(report.samples.length > 100);
  assert.ok(report.maxDrift <= 1e-5, `energy drift=${report.maxDrift}`);
  assert.equal(report.conserved, true);
});
