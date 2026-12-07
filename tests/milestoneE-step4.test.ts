import assert from "node:assert/strict";
import test from "node:test";
import { buildScene } from "../src/scene/sceneConfig.js";
import { initialState } from "../src/physics/simulator.js";
import type { PhysicsState, StageVars } from "../src/physics/types.js";
import {
  legacySceneToModelConfig,
  legacyStateToModelState,
} from "../src/model/adapters.js";
import {
  circularNormalForce,
  circularNormalScalar,
  createForceRegistry,
} from "../src/model/forces.js";
import {
  circularMotionModel,
  inclineMotionModel,
} from "../src/model/motions.js";
import type {
  ModelContext,
  ModelGeometryDef,
  ModelSceneConfig,
  ModelVec2,
} from "../src/model/types.js";

function contextFrom(
  config: ModelSceneConfig,
  state: ReturnType<typeof legacyStateToModelState>,
): ModelContext {
  return {
    time: state.time,
    state,
    scene: config,
    q: state.q,
    geometry: Object.fromEntries(
      config.geometry.map((item) => [item.id, item]),
    ) as ModelContext["geometry"],
  };
}

function closeVec(
  actual: ModelVec2,
  expected: ModelVec2,
  epsilon: number,
  label: string,
): void {
  const error = Math.hypot(actual.x - expected.x, actual.y - expected.y);
  assert.ok(error <= epsilon, `${label} 偏差 ${error}`);
}

function scale(v: ModelVec2, factor: number): ModelVec2 {
  return { x: v.x * factor, y: v.y * factor };
}

test("E4-1 斜面三力与模型解析公式一致", () => {
  const scene = buildScene({ friction: 0.2 });
  const config = legacySceneToModelConfig(scene);
  const initial = legacyStateToModelState(
    initialState(scene),
    undefined,
    scene.object.id,
    scene.object.mass,
  );
  const q = inclineMotionModel.initialize(initial, config);
  const rebuilt = inclineMotionModel.integrate(q, contextFrom(config, initial), 0).state;
  const ctx = contextFrom(config, rebuilt);
  const registry = createForceRegistry(config.forces);

  const line = config.geometry.find(
    (item): item is Extract<ModelGeometryDef, { kind: "line" }> =>
      item.kind === "line",
  );
  assert.ok(line);
  const cosSlope = Math.cos(line.slopeAngle ?? 0);
  const mass = scene.object.mass;
  const expectedGravity = { x: 0, y: -mass * scene.gravity };
  const expectedNormal = scale(
    line.normal,
    mass * scene.gravity * cosSlope,
  );
  const expectedFriction = scale(
    line.tangent,
    -scene.incline.friction * mass * scene.gravity * cosSlope,
  );

  closeVec(
    registry.get("force.gravity")!.evaluate(ctx),
    expectedGravity,
    1e-12,
    "重力",
  );
  closeVec(
    registry.get("force.normal.incline")!.evaluate(ctx),
    expectedNormal,
    1e-12,
    "斜面支持力",
  );
  closeVec(
    registry.get("force.friction.incline")!.evaluate(ctx),
    expectedFriction,
    1e-12,
    "斜面摩擦力",
  );

  const total = registry.total(ctx, [
    "force.gravity",
    "force.normal.incline",
    "force.friction.incline",
  ]);
  closeVec(
    total,
    {
      x: expectedGravity.x + expectedNormal.x + expectedFriction.x,
      y: expectedGravity.y + expectedNormal.y + expectedFriction.y,
    },
    1e-12,
    "斜面合力",
  );

  console.log(
    `  [E4-1] N=(${expectedNormal.x.toFixed(6)}, ${expectedNormal.y.toFixed(6)}) f=(${expectedFriction.x.toFixed(6)}, ${expectedFriction.y.toFixed(6)})`,
  );
});

test("E4-2 圆弧支持力与模型解析公式一致", () => {
  const scene = buildScene();
  const config = legacySceneToModelConfig(scene);
  const { center, radius } = scene.circularTrack;
  const theta = -Math.PI / 3;
  const speed = 3;
  const position = {
    x: center.x + radius * Math.cos(theta),
    y: center.y + radius * Math.sin(theta),
  };
  const tangent = { x: -Math.sin(theta), y: Math.cos(theta) };
  const legacyInitial: PhysicsState = {
    time: 0,
    position,
    velocity: { x: tangent.x * speed, y: tangent.y * speed },
    acceleration: { x: 0, y: 0 },
    stage: "circular",
    forces: {
      gravity: { x: 0, y: -scene.object.mass * scene.gravity },
    },
  };
  const initial = legacyStateToModelState(
    legacyInitial,
    { theta, v: speed, dir: 1, N: 0 } satisfies StageVars,
    scene.object.id,
    scene.object.mass,
  );
  const q = circularMotionModel.initialize(initial, config);
  const rebuilt = circularMotionModel.integrate(q, contextFrom(config, initial), 0).state;
  const ctx = contextFrom(config, rebuilt);
  const registry = createForceRegistry(config.forces);

  const expectedScalar = scene.object.mass *
    ((speed * speed) / radius - scene.gravity * Math.sin(theta));
  const expectedVector = scale(
    { x: -Math.cos(theta), y: -Math.sin(theta) },
    expectedScalar,
  );
  const normal = registry.get("force.normal.circular")!.evaluate(ctx);

  closeVec(normal, expectedVector, 1e-12, "圆弧支持力");
  assert.ok(
    Math.abs(circularNormalScalar(ctx) - q.N) <= 1e-12,
    `支持力标量偏差 ${Math.abs(circularNormalScalar(ctx) - q.N)}`,
  );
  assert.ok(
    Math.abs(
      circularNormalForce(config, speed, theta, scene.object.mass) - expectedScalar,
    ) <= 1e-12,
  );

  console.log(
    `  [E4-2] θ=${theta.toFixed(6)} rad, N=${circularNormalScalar(ctx).toFixed(9)} N`,
  );
});

test("E4-3 注册表按场景力定义构建", () => {
  const config = legacySceneToModelConfig(buildScene());
  const registry = createForceRegistry(config.forces);

  assert.deepEqual(
    config.forces.map((f) => f.id),
    [
      "force.gravity",
      "force.normal.incline",
      "force.friction.incline",
      "force.normal.circular",
    ],
  );
  assert.ok(registry.get("force.gravity"));
  assert.ok(registry.get("force.normal.circular"));
  assert.throws(
    () =>
      registry.evaluateAll(
        contextFrom(
          config,
          legacyStateToModelState(initialState(buildScene())),
        ),
        ["force.unknown"],
      ),
    /没有注册力模型/,
  );

  console.log("  [E4-3] 4 个力模型已注册，未知 id 正确抛错");
});
