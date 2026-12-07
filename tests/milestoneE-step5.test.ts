import assert from "node:assert/strict";
import test from "node:test";
import { buildScene } from "../src/scene/sceneConfig.js";
import { initialState } from "../src/physics/simulator.js";
import {
  initializeProjectile,
  projectilePosition,
  radialDelta,
} from "../src/physics/stages/projectile.js";
import type { PhysicsState } from "../src/physics/types.js";
import {
  legacySceneToModelConfig,
  legacyStateToModelState,
} from "../src/model/adapters.js";
import {
  circleConstraintModel,
  circleResidual,
  createConstraintRegistry,
  lineConstraintModel,
} from "../src/model/constraints.js";
import type { ModelContext, ModelVec2 } from "../src/model/types.js";

function contextFrom(
  scene: ReturnType<typeof buildScene>,
  legacyState: PhysicsState,
  vars: never,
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

function close(actual: number, expected: number, epsilon: number, label: string): void {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${label} 偏差 ${Math.abs(actual - expected)}`);
}

test("E5-1 直线约束与旧几何派生一致", () => {
  const scene = buildScene();
  const vars = { s: 1, v: 0 } as never;
  const ctx = contextFrom(scene, initialState(scene), vars);
  const registry = createConstraintRegistry(legacySceneToModelConfig(scene).constraints);

  const world = registry.toWorld("constraint.incline", { s: 1 }, ctx);
  const expected = {
    x: scene.derived.inclineStart.x + scene.derived.entryTangent.x,
    y: scene.derived.inclineStart.y + scene.derived.entryTangent.y,
  };
  closeVec(world, expected, 1e-12, "直线约束 toWorld");
  closeVec(lineConstraintModel.tangentAt({}, ctx), scene.derived.entryTangent, 1e-12, "切向");
  closeVec(lineConstraintModel.normalAt({}, ctx), scene.derived.slopeNormal, 1e-12, "法向");
  close(lineConstraintModel.residual({ ...ctx, state: { ...ctx.state, body: { ...ctx.state.body, position: world } } }), 0, 1e-12, "残差");
  assert.equal(lineConstraintModel.isWithinDomain(world, ctx), true);
  assert.equal(
    lineConstraintModel.isWithinDomain({ x: world.x + 10, y: world.y + 10 }, ctx),
    false,
  );

  console.log(`  [E5-1] P(s=1)=(${world.x.toFixed(6)}, ${world.y.toFixed(6)})`);
});

test("E5-2 圆弧约束与圆方程一致", () => {
  const scene = buildScene();
  const theta = -Math.PI / 4;
  const vars = { theta, v: 2, dir: 1, N: 10 } as never;
  const ctx = contextFrom(scene, initialState(scene), vars);
  const registry = createConstraintRegistry(legacySceneToModelConfig(scene).constraints);

  const world = registry.toWorld("constraint.circular", { theta }, ctx);
  const { center, radius } = scene.circularTrack;
  closeVec(
    world,
    { x: center.x + radius * Math.cos(theta), y: center.y + radius * Math.sin(theta) },
    1e-12,
    "圆弧约束 toWorld",
  );
  closeVec(
    circleConstraintModel.tangentAt({ theta }, ctx),
    { x: -Math.sin(theta), y: Math.cos(theta) },
    1e-12,
    "圆弧切向",
  );
  closeVec(
    circleConstraintModel.normalAt({ theta }, ctx),
    { x: -Math.cos(theta), y: -Math.sin(theta) },
    1e-12,
    "圆弧法向",
  );
  close(circleResidual(world, center, radius), 0, 1e-12, "圆残差");
  assert.equal(circleConstraintModel.isWithinDomain(world, ctx), true);

  console.log(`  [E5-2] θ=${theta.toFixed(6)} rad, P=(${world.x.toFixed(6)}, ${world.y.toFixed(6)})`);
});

test("E5-3 radialDelta 公式已由模型层提供", () => {
  const scene = buildScene();
  const legacyState: PhysicsState = {
    time: 0,
    position: { x: 2.9, y: 1.2 },
    velocity: { x: 0.8, y: 0.4 },
    acceleration: { x: 0, y: -scene.gravity },
    stage: "projectile",
    forces: { gravity: { x: 0, y: -scene.object.mass * scene.gravity } },
  };
  const vars = initializeProjectile(legacyState);

  for (const t of [0, 0.1, 0.5]) {
    const legacy = radialDelta(scene, vars, t);
    const point = projectilePosition(scene, vars, t);
    const direct = circleResidual(
      point,
      scene.circularTrack.center,
      scene.circularTrack.radius,
    );
    close(legacy, direct, 1e-15, `radialDelta t=${t}`);
  }

  const point = projectilePosition(scene, vars, 0.5);
  const ctx = contextFrom(scene, legacyState, vars as never);
  ctx.state.body.position = point;
  close(
    circleConstraintModel.residual(ctx),
    radialDelta(scene, vars, 0.5),
    1e-15,
    "约束模型残差",
  );

  console.log("  [E5-3] projectile.ts 的 radialDelta 与模型层圆残差完全一致");
});
