import assert from "node:assert/strict";
import test from "node:test";
import { buildScene } from "../src/scene/sceneConfig.js";
import { simulate } from "../src/physics/simulator.js";
import {
  legacySceneToModelConfig,
  legacyStateToModelState,
} from "../src/model/adapters.js";
import {
  exitTrackEndEvent,
  createEventRegistry,
  detachTrackEvent,
  enterCircularEvent,
  landingEvent,
  recontactTrackEvent,
} from "../src/model/events.js";
import { eventShouldTrigger } from "../src/model/eventSystem.js";
import { circleResidual } from "../src/model/constraints.js";
import type { SimulationFrame } from "../src/physics/types.js";
import type { ModelContext, ModelVec2 } from "../src/model/types.js";

function dot(a: ModelVec2, b: ModelVec2): number {
  return a.x * b.x + a.y * b.y;
}

function sub(a: ModelVec2, b: ModelVec2): ModelVec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

function scale(v: ModelVec2, factor: number): ModelVec2 {
  return { x: v.x * factor, y: v.y * factor };
}

const scene = buildScene();
const result = simulate(scene, { dt: 0.001 });
const config = legacySceneToModelConfig(scene);
const geometry = Object.fromEntries(config.geometry.map((g) => [g.id, g]));

function deriveQ(index: number): Record<string, number> {
  const frame = result.frames[index];
  if (frame.stage === "incline") {
    return {
      s: dot(
        sub(frame.position, scene.derived.inclineStart),
        scene.derived.entryTangent,
      ),
      v: dot(frame.velocity, scene.derived.entryTangent),
    };
  }
  if (frame.stage === "circular") {
    const { center, radius } = scene.circularTrack;
    const theta = Math.atan2(
      frame.position.y - center.y,
      frame.position.x - center.x,
    );
    const baseTangent = { x: -Math.sin(theta), y: Math.cos(theta) };
    const projection = dot(frame.velocity, baseTangent);
    const v = Math.abs(projection);
    return {
      theta,
      v,
      dir: projection >= 0 ? 1 : -1,
      N: scene.object.mass * ((v * v) / radius - scene.gravity * Math.sin(theta)),
    };
  }
  if (frame.stage === "projectile") {
    const detach = result.events.find((e) => e.type === "DETACH_TRACK");
    if (!detach) throw new Error("基线中没有脱离事件");
    const detachFrame = result.frames.find(
      (f) => Math.abs(f.time - detach.time) <= 1e-12,
    ) as SimulationFrame;
    return {
      t: frame.time - detach.time,
      x0: detachFrame.position.x,
      y0: detachFrame.position.y,
      vx0: detachFrame.velocity.x,
      vy0: detachFrame.velocity.y,
    };
  }
  return {};
}

function contextAt(index: number): ModelContext {
  const frame = result.frames[index];
  const state = legacyStateToModelState(
    frame,
    undefined,
    scene.object.id,
    scene.object.mass,
  );
  state.q = deriveQ(index);
  const ctx: ModelContext = {
    time: frame.time,
    state,
    scene: config,
    q: state.q,
    geometry,
  };
  if (index > 0) {
    const previousState = legacyStateToModelState(
      result.frames[index - 1],
      undefined,
      scene.object.id,
      scene.object.mass,
    );
    previousState.q = deriveQ(index - 1);
    ctx.previous = { state: previousState, q: previousState.q };
  }
  return ctx;
}

function eventIndex(type: string): number {
  const event = result.events.find((e) => e.type === type);
  if (!event) throw new Error(`找不到事件 ${type}`);
  const index = result.frames.findIndex(
    (frame) => Math.abs(frame.time - event.time) <= 1e-12,
  );
  if (index < 0) throw new Error(`事件 ${type} 没有对应帧`);
  return index;
}

function close(actual: number, expected: number, epsilon: number, label: string): void {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${label} 偏差 ${Math.abs(actual - expected)}`,
  );
}

test("E6-1 入弧事件判定与约束切换", () => {
  const line = config.geometry.find((g) => g.kind === "line");
  if (!line || line.kind !== "line") throw new Error("缺少直线几何");
  const length = Math.hypot(line.to.x - line.from.x, line.to.y - line.from.y);

  const before = contextAt(eventIndex("ENTER_CIRCULAR_TRACK") - 1);
  assert.equal(eventShouldTrigger(enterCircularEvent, before), false);

  const at = contextAt(eventIndex("ENTER_CIRCULAR_TRACK") - 1);
  at.q.s = length;
  assert.equal(eventShouldTrigger(enterCircularEvent, at), true);

  const patch = enterCircularEvent.action(at);
  assert.equal(patch.stageId, "circular");
  assert.deepEqual(patch.activeConstraints?.deactivate, ["constraint.incline"]);
  assert.deepEqual(patch.activeConstraints?.activate, ["constraint.circular"]);

  console.log(`  [E6-1] s≥${length.toFixed(6)} 触发，切换到 circular`);
});

test("E6-2 脱离事件判定与约束解除", () => {
  const at = contextAt(eventIndex("DETACH_TRACK") - 1);
  at.q.theta = 0.2;
  assert.equal(eventShouldTrigger(detachTrackEvent, at), true);

  const notDetach = contextAt(eventIndex("DETACH_TRACK") - 1);
  assert.equal(eventShouldTrigger(detachTrackEvent, notDetach), false);

  const patch = detachTrackEvent.action(at);
  assert.equal(patch.stageId, "projectile");
  assert.equal(patch.scalars?.N, 0);
  assert.deepEqual(patch.activeConstraints?.deactivate, ["constraint.circular"]);

  console.log(`  [E6-2] θ=${at.q.theta.toFixed(6)} rad，N=0 触发脱离`);
});

test("E6-3 撞回事件判定与冲量动作", () => {
  const circle = scene.circularTrack;
  const at = contextAt(eventIndex("RECONTACT_TRACK"));
  at.state.stageId = "projectile";
  const previous = contextAt(eventIndex("RECONTACT_TRACK") - 1);
  at.previous = previous;

  assert.equal(eventShouldTrigger(recontactTrackEvent, at), true);

  const theta = Math.atan2(
    at.state.body.position.y - circle.center.y,
    at.state.body.position.x - circle.center.x,
  );
  const tangent = { x: -Math.sin(theta), y: Math.cos(theta) };
  const normal = { x: -Math.cos(theta), y: -Math.sin(theta) };
  const tangential = dot(at.state.body.velocity, tangent);

  const patch = recontactTrackEvent.action(at);
  if (!patch.velocity) throw new Error("撞回动作缺少速度补丁");
  close(dot(patch.velocity, normal), 0, 1e-12, "法向速度");
  close(Math.hypot(patch.velocity.x, patch.velocity.y), Math.abs(tangential), 1e-12, "切向速率");
  assert.equal(patch.stageId, "circular");
  assert.equal(patch.scalars?.dir, tangential >= 0 ? 1 : -1);
  assert.deepEqual(patch.activeConstraints?.activate, ["constraint.circular"]);

  const noRecontact = contextAt(eventIndex("RECONTACT_TRACK") - 1);
  assert.equal(eventShouldTrigger(recontactTrackEvent, noRecontact), false);

  console.log(
    `  [E6-3] θ=${theta.toFixed(6)} rad，撞回前切向速率=${Math.abs(tangential).toFixed(6)} m/s，法向分量归零`,
  );
});

test("E6-4 轨道末端与落地事件", () => {
  const exitFrame = result.frames[result.frames.length - 1];
  const exitCtx = contextAt(result.frames.length - 1);
  exitCtx.state.stageId = "circular";
  exitCtx.q = {
    theta: Math.atan2(
      exitFrame.position.y - scene.circularTrack.center.y,
      exitFrame.position.x - scene.circularTrack.center.x,
    ),
    dir: -1,
    v: Math.hypot(exitFrame.velocity.x, exitFrame.velocity.y),
  };
  assert.equal(eventShouldTrigger(exitTrackEndEvent, exitCtx), true);
  const exitPatch = exitTrackEndEvent.action(exitCtx);
  assert.equal(exitPatch.stageId, "settled");
  assert.equal(exitPatch.terminate, true);

  const tLand = Math.sqrt((2 * 2) / scene.gravity);
  const landingCtx: ModelContext = {
    time: tLand,
    state: {
      ...contextAt(0).state,
      stageId: "projectile",
      body: {
        ...contextAt(0).state.body,
        position: { x: 1, y: 0 },
        velocity: { x: 2, y: -scene.gravity * tLand },
      },
    },
    scene: config,
    q: { t: tLand, x0: 0, y0: 2, vx0: 2, vy0: 0 },
    geometry,
  };
  assert.equal(eventShouldTrigger(landingEvent, landingCtx), true);
  const landingPatch = landingEvent.action(landingCtx);
  assert.equal(landingPatch.stageId, "landed");
  assert.equal(landingPatch.position?.y, scene.environment.groundY);
  assert.equal(landingPatch.terminate, true);

  console.log(`  [E6-4] EXIT→settled；LANDING t=${tLand.toFixed(6)} s，y=groundY`);
});

test("E6-5 事件注册表按阶段提供定义", () => {
  const registry = createEventRegistry();
  assert.deepEqual(
    registry.all().map((e) => e.type),
    [
      "ENTER_CIRCULAR_TRACK",
      "DETACH_TRACK",
      "RECONTACT_TRACK",
      "EXIT_TRACK_END",
      "LANDING",
    ],
  );
  assert.deepEqual(
    registry.forStage("circular").map((e) => e.type),
    ["DETACH_TRACK", "EXIT_TRACK_END"],
  );
  assert.deepEqual(
    registry.forStage("projectile").map((e) => e.type),
    ["RECONTACT_TRACK", "LANDING"],
  );

  const residualAtRecontact = circleResidual(
    result.frames[eventIndex("RECONTACT_TRACK")].position,
    scene.circularTrack.center,
    scene.circularTrack.radius,
  );
  close(residualAtRecontact, 0, 1e-9, "撞回点圆残差");

  console.log("  [E6-5] 5 个事件已声明，阶段路由正确");
});
