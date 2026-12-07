import assert from "node:assert/strict";
import test from "node:test";
import { buildScene } from "../src/scene/sceneConfig.js";
import { initialState } from "../src/physics/simulator.js";
import {
  initializeIncline,
  integrateIncline,
} from "../src/physics/stages/incline.js";
import {
  initializeCircular,
  integrateCircular,
} from "../src/physics/stages/circular.js";
import type { PhysicsState, StageVars } from "../src/physics/types.js";
import {
  legacySceneToModelConfig,
  legacyStateToModelState,
} from "../src/model/adapters.js";
import {
  circularNormalScalar,
  createForceRegistry,
} from "../src/model/forces.js";
import type { ModelContext, ModelVec2 } from "../src/model/types.js";

function contextFrom(
  scene: ReturnType<typeof buildScene>,
  legacyState: PhysicsState,
  vars: StageVars,
): ModelContext {
  const config = legacySceneToModelConfig(scene);
  const state = legacyStateToModelState(
    legacyState,
    vars,
    scene.object.id,
    scene.object.mass,
  );
  return {
    time: state.time,
    state,
    scene: config,
    q: state.q,
    geometry: Object.fromEntries(config.geometry.map((g) => [g.id, g])),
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

test("E4-1 斜面三力与旧实现逐向量一致", () => {
  const scene = buildScene({ friction: 0.2 });
  const legacyInitial = initialState(scene);
  const vars = initializeIncline(scene, legacyInitial);
  const legacy = integrateIncline(scene, vars, legacyInitial, 0).state;
  const ctx = contextFrom(scene, legacy, vars);
  const registry = createForceRegistry(legacySceneToModelConfig(scene).forces);

  const gravity = registry.get("force.gravity")!.evaluate(ctx);
  const normal = registry.get("force.normal.incline")!.evaluate(ctx);
  const friction = registry.get("force.friction.incline")!.evaluate(ctx);

  closeVec(gravity, legacy.forces.gravity, 1e-12, "重力");
  closeVec(normal, legacy.forces.normal!, 1e-12, "斜面支持力");
  closeVec(friction, legacy.forces.friction!, 1e-12, "斜面摩擦力");

  const total = registry.total(ctx, [
    "force.gravity",
    "force.normal.incline",
    "force.friction.incline",
  ]);
  const expectedTotal = {
    x: legacy.forces.gravity.x + legacy.forces.normal!.x + legacy.forces.friction!.x,
    y: legacy.forces.gravity.y + legacy.forces.normal!.y + legacy.forces.friction!.y,
  };
  closeVec(total, expectedTotal, 1e-12, "斜面合力");

  console.log(
    `  [E4-1] N=(${normal.x.toFixed(6)}, ${normal.y.toFixed(6)}) f=(${friction.x.toFixed(6)}, ${friction.y.toFixed(6)})`,
  );
});

test("E4-2 圆弧支持力与旧实现一致", () => {
  const scene = buildScene();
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

  const vars = initializeCircular(scene, legacyInitial);
  const legacy = integrateCircular(scene, vars, legacyInitial, 0).state;
  const ctx = contextFrom(scene, legacy, vars);
  const registry = createForceRegistry(legacySceneToModelConfig(scene).forces);

  const normal = registry.get("force.normal.circular")!.evaluate(ctx);
  closeVec(normal, legacy.forces.normal!, 1e-12, "圆弧支持力");
  assert.ok(
    Math.abs(circularNormalScalar(ctx) - vars.N) <= 1e-12,
    `支持力标量偏差 ${Math.abs(circularNormalScalar(ctx) - vars.N)}`,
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
        {
          time: 0,
          state: legacyStateToModelState(initialState(buildScene())),
          scene: config,
          q: {},
          geometry: Object.fromEntries(config.geometry.map((g) => [g.id, g])),
        },
        ["force.unknown"],
      ),
    /没有注册力模型/,
  );

  console.log("  [E4-3] 4 个力模型已注册，未知 id 正确抛错");
});
