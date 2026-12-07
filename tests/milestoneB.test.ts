import assert from "node:assert/strict";
import test from "node:test";
import { buildScene, deg2rad } from "../src/scene/sceneConfig.js";
import type { PhysicsScene, Vector2 } from "../src/scene/types.js";
import { add, length, scale } from "../src/physics/integrator.js";
import { initialState, simulate } from "../src/physics/simulator.js";
import {
  legacySceneToModelConfig,
  legacyStateToModelState,
} from "../src/model/adapters.js";
import { circularNormalForce } from "../src/model/forces.js";
import {
  inclineAcceleration,
  inclineMotionModel,
} from "../src/model/motions.js";
import type { ModelContext, ModelPhysicsState } from "../src/model/types.js";
import type {
  EventType,
  PhysicsState,
  SimulationEvent,
  SimulationResult,
} from "../src/physics/types.js";

const scene = buildScene();
const result = simulate(scene, { dt: 0.001 });
const modelConfig = legacySceneToModelConfig(scene);

function modelContext(state: ModelPhysicsState): ModelContext {
  return {
    time: state.time,
    state,
    scene: modelConfig,
    q: state.q,
    geometry: Object.fromEntries(
      modelConfig.geometry.map((item) => [item.id, item]),
    ) as ModelContext["geometry"],
  };
}

const g = 9.8;
const R = 2;
const theta0 = deg2rad(-120);
const alpha = deg2rad(30);
const center = scene.circularTrack.center;
const vEntrySq = 2 * g * scene.incline.length * Math.sin(alpha);
const sinDetach =
  (vEntrySq + 2 * g * R * Math.sin(theta0)) / (3 * g * R);
const thetaDetach = Math.asin(sinDetach);
const pDetach: Vector2 = {
  x: center.x + R * Math.cos(thetaDetach),
  y: center.y + R * Math.sin(thetaDetach),
};
const vDetach = Math.sqrt(g * R * sinDetach);

function close(actual: number, expected: number, tol: number, label: string): void {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${label}: 期望 ${expected}，实际 ${actual}，误差 ${Math.abs(actual - expected)}`,
  );
}

function closePoint(actual: Vector2, expected: Vector2, tol: number, label: string): void {
  close(actual.x, expected.x, tol, `${label}.x`);
  close(actual.y, expected.y, tol, `${label}.y`);
}

function eventOf(type: EventType, sim: SimulationResult = result): SimulationEvent {
  const event = sim.events.find((item) => item.type === type);
  assert.ok(event, `缺少事件 ${type}`);
  return event;
}

function frameAtEvent(
  event: SimulationEvent,
  sim: SimulationResult = result,
): PhysicsState {
  const frame = sim.frames.find(
    (item) => Math.abs(item.time - event.time) < 1e-12,
  );
  assert.ok(frame, `事件 ${event.type} 没有对应帧`);
  return frame;
}

function thetaFromPosition(point: Vector2): number {
  return Math.atan2(point.y - center.y, point.x - center.x);
}

function energy(state: PhysicsState): number {
  return (
    0.5 * scene.object.mass * length(state.velocity) ** 2 +
    scene.object.mass * g * state.position.y
  );
}

test("B1 斜面运动与解析解一致", () => {
  let state = legacyStateToModelState(
    initialState(scene),
    undefined,
    scene.object.id,
    scene.object.mass,
  );
  let q = inclineMotionModel.initialize(state, modelConfig);
  const duration = 0.5;
  const h = 0.001;
  const steps = Math.round(duration / h);
  const a = inclineAcceleration(modelConfig);

  for (let i = 0; i < steps; i += 1) {
    const next = inclineMotionModel.integrate(q, modelContext(state), h);
    state = { ...next.state, time: (i + 1) * h };
    q = next.q;
  }

  const expectedS = 0.5 * a * duration * duration;
  const expectedV = a * duration;
  close(q.s, expectedS, 1e-9, "斜面位移");
  close(q.v, expectedV, 1e-9, "斜面速度");
  closePoint(
    state.body.position,
    add(scene.derived.inclineStart, scale(scene.derived.entryTangent, expectedS)),
    1e-9,
    "斜面位置",
  );
  console.log(
    `  [B1] a = ${a.toFixed(9)} m/s², t = ${duration}s → s = ${q.s.toFixed(9)} m, v = ${q.v.toFixed(9)} m/s`,
  );
});

test("B2 入弧速度 = √(2gL sinα)", () => {
  const event = eventOf("ENTER_CIRCULAR_TRACK");
  const frame = frameAtEvent(event);
  const analytic = Math.sqrt(vEntrySq);
  close(length(frame.velocity), analytic, 1e-5, "入弧速率");
  closePoint(frame.position, scene.derived.inclineEnd, 1e-5, "入弧位置");

  const tangent = scene.derived.entryTangent;
  const speed = length(frame.velocity);
  close(
    frame.velocity.x / speed,
    tangent.x,
    1e-5,
    "入弧速度方向.x",
  );
  close(
    frame.velocity.y / speed,
    tangent.y,
    1e-5,
    "入弧速度方向.y",
  );
  console.log(
    `  [B2] v_entry = ${speed.toFixed(9)} m/s（解析 ${analytic.toFixed(9)}），t = ${event.time.toFixed(6)} s`,
  );
});

test("B3 圆弧帧始终满足几何约束", () => {
  let maxError = 0;
  for (const frame of result.frames) {
    if (frame.stage !== "circular") continue;
    const r = Math.hypot(
      frame.position.x - center.x,
      frame.position.y - center.y,
    );
    maxError = Math.max(maxError, Math.abs(r - R));
  }
  assert.ok(maxError < 1e-6, `圆弧半径最大偏差 ${maxError}`);
  console.log(`  [B3] 圆弧半径最大偏差 = ${maxError.toExponential(3)} m`);
});

test("B4 支持力与径向动力学一致", () => {
  let maxError = 0;
  for (const frame of result.frames) {
    if (frame.stage !== "circular" || !frame.forces.normal) continue;
    const theta = thetaFromPosition(frame.position);
    const expectedN = circularNormalForce(
      modelConfig,
      length(frame.velocity),
      theta,
    );
    const inward = { x: -Math.cos(theta), y: -Math.sin(theta) };
    const expectedVector = scale(inward, expectedN);
    maxError = Math.max(
      maxError,
      Math.hypot(
        frame.forces.normal.x - expectedVector.x,
        frame.forces.normal.y - expectedVector.y,
      ),
    );
  }
  assert.ok(maxError < 1e-9, `支持力最大偏差 ${maxError}`);
  console.log(`  [B4] 支持力与解析式最大偏差 = ${maxError.toExponential(3)} N`);
});

test("B5 脱离点与规格书黄金数据对照", () => {
  const event = eventOf("DETACH_TRACK");
  const frame = frameAtEvent(event);
  const theta = thetaFromPosition(frame.position);
  const thetaDeg = (theta * 180) / Math.PI;

  close(theta, thetaDetach, 1e-4, "脱离角 vs 解析值");
  close(thetaDeg, 5.14, 0.03, "脱离角 vs 规格书 5.14°");
  closePoint(frame.position, pDetach, 1e-4, "脱离位置 vs 解析值");
  closePoint(frame.position, { x: 2.992, y: 1.911 }, 1e-3, "脱离位置 vs 规格书");
  close(length(frame.velocity), vDetach, 1e-4, "脱离速率 vs 解析值");
  close(length(frame.velocity), 1.325, 0.005, "脱离速率 vs 规格书");
  close(
    length(frame.forces.normal ?? { x: NaN, y: NaN }),
    0,
    1e-12,
    "脱离瞬间支持力",
  );
  console.log(
    `  [B5] θ = ${thetaDeg.toFixed(6)}°, P = (${frame.position.x.toFixed(6)}, ${frame.position.y.toFixed(6)}), v = ${length(frame.velocity).toFixed(6)} m/s, N = 0`,
  );
});

test("B6 事件交接位置/速度连续", () => {
  const detach = eventOf("DETACH_TRACK");
  const detachFrame = frameAtEvent(detach);
  const theta = thetaFromPosition(detachFrame.position);

  const tangent = { x: -Math.sin(theta), y: Math.cos(theta) };
  const speed = length(detachFrame.velocity);
  close(
    detachFrame.velocity.x / speed,
    tangent.x,
    1e-9,
    "脱离速度沿切线.x",
  );
  close(
    detachFrame.velocity.y / speed,
    tangent.y,
    1e-9,
    "脱离速度沿切线.y",
  );

  const detachIndex = result.frames.indexOf(detachFrame);
  const nextFrame = result.frames[detachIndex + 1];
  const dt = nextFrame.time - detachFrame.time;
  close(nextFrame.velocity.x, detachFrame.velocity.x, 1e-9, "抛体 vx 连续");
  close(
    nextFrame.velocity.y + g * dt,
    detachFrame.velocity.y,
    1e-9,
    "抛体 vy 连续",
  );
  console.log(
    `  [B6] ${result.events.length} 个事件：${result.events.map((e) => e.type).join(" → ")}；脱离速度切向误差 ${Math.hypot(detachFrame.velocity.x / speed - tangent.x, detachFrame.velocity.y / speed - tangent.y).toExponential(2)}`,
  );
});

test("B7 抛体段与解析解一致", () => {
  const detach = eventOf("DETACH_TRACK");
  const frame = frameAtEvent(detach);
  const vx0 = frame.velocity.x;
  const vy0 = frame.velocity.y;
  let maxError = 0;

  for (const item of result.frames) {
    if (item.stage !== "projectile") continue;
    const t = item.time - detach.time;
    const expectedX = frame.position.x + vx0 * t;
    const expectedY = frame.position.y + vy0 * t - 0.5 * g * t * t;
    maxError = Math.max(
      maxError,
      Math.hypot(item.position.x - expectedX, item.position.y - expectedY),
    );
    close(item.velocity.x, vx0, 1e-9, "抛体 vx");
    close(item.velocity.y, vy0 - g * t, 1e-9, "抛体 vy");
  }
  assert.ok(maxError < 1e-9, `抛体位置最大偏差 ${maxError}`);
  console.log(`  [B7] 抛体位置最大偏差 = ${maxError.toExponential(3)} m`);
});

test("B8 重新接触轨道后沿轨道滑回，不再直接落地", () => {
  const recontact = eventOf("RECONTACT_TRACK");
  const frame = frameAtEvent(recontact);
  const theta = thetaFromPosition(frame.position);
  const tangent = { x: -Math.sin(theta), y: Math.cos(theta) };
  const radial = { x: Math.cos(theta), y: Math.sin(theta) };
  const radialVelocity =
    frame.velocity.x * radial.x + frame.velocity.y * radial.y;
  const tangentialVelocity =
    frame.velocity.x * tangent.x + frame.velocity.y * tangent.y;

  close(radialVelocity, 0, 1e-9, "撞回后法向速度被消除");
  assert.ok(tangentialVelocity < 0, "应沿轨道向下滑回");
  assert.equal(frame.stage, "circular");
  assert.ok(!result.events.some((e) => e.type === "LANDING"));

  const exit = eventOf("EXIT_TRACK_END");
  const last = result.frames[result.frames.length - 1];
  close(last.time, exit.time, 1e-12, "最后一帧时间");
  assert.equal(last.stage, "settled");

  console.log(
    `  [B8] 重新接触 t=${recontact.time.toFixed(6)} s，θ=${((theta * 180) / Math.PI).toFixed(3)}°，P=(${frame.position.x.toFixed(6)}, ${frame.position.y.toFixed(6)})，|v|=${Math.abs(tangentialVelocity).toFixed(6)} m/s；滑回后 EXIT@${exit.time.toFixed(6)} s`,
  );
});

test("B9 分段机械能守恒，碰撞损失集中在重新接触点", () => {
  const recontact = eventOf("RECONTACT_TRACK");
  const recontactFrame = frameAtEvent(recontact);
  const index = result.frames.indexOf(recontactFrame);
  const before = result.frames[index - 1];
  const e0 = energy(result.frames[0]);
  const after = energy(recontactFrame);
  const loss = energy(before) - after;

  assert.ok(loss > 0.4 && loss < 0.5, `碰撞能量损失异常 ${loss}`);

  let maxBefore = 0;
  let maxAfter = 0;
  for (let i = 0; i < result.frames.length; i += 1) {
    const frame = result.frames[i];
    if (i < index) {
      maxBefore = Math.max(maxBefore, Math.abs(energy(frame) - e0));
    } else {
      maxAfter = Math.max(maxAfter, Math.abs(energy(frame) - after));
    }
  }
  assert.ok(maxBefore < 1e-5, `碰撞前机械能偏差 ${maxBefore}`);
  assert.ok(maxAfter < 1e-5, `碰撞后机械能偏差 ${maxAfter}`);

  console.log(
    `  [B9] E0=${e0.toFixed(9)} J，碰撞损失=${loss.toFixed(9)} J，碰撞前偏差=${maxBefore.toExponential(3)} J，碰撞后偏差=${maxAfter.toExponential(3)} J`,
  );
});

test("B10 事件时间与脱离点随 dt 收敛", () => {
  const sceneRef: PhysicsScene = scene;
  const reference = simulate(sceneRef, { dt: 0.00005 });
  const refEvent = eventOf("DETACH_TRACK", reference);
  const refFrame = frameAtEvent(refEvent, reference);
  const refTheta = thetaFromPosition(refFrame.position);
  const refTime = refEvent.time;

  const dtList = [0.01, 0.005, 0.0025, 0.001];
  const errors: { dt: number; theta: number; position: number; time: number }[] = [];

  for (const dt of dtList) {
    const sim = simulate(sceneRef, { dt });
    const event = eventOf("DETACH_TRACK", sim);
    const frame = frameAtEvent(event, sim);
    errors.push({
      dt,
      theta: Math.abs(thetaFromPosition(frame.position) - refTheta),
      position: Math.hypot(
        frame.position.x - refFrame.position.x,
        frame.position.y - refFrame.position.y,
      ),
      time: Math.abs(event.time - refTime),
    });
  }

  const first = errors[0];
  const last = errors[errors.length - 1];
  assert.ok(last.theta < first.theta, "脱离角误差未随 dt 整体收敛");
  assert.ok(last.position < first.position, "脱离位置误差未随 dt 整体收敛");
  assert.ok(last.time < first.time, "事件时间误差未随 dt 整体收敛");
  assert.ok(last.theta < 1e-6);
  assert.ok(last.position < 1e-6);
  assert.ok(last.time < 1e-5);

  for (const item of errors) {
    console.log(
      `  [B10] dt=${item.dt}: Δθ=${item.theta.toExponential(3)} rad, ΔP=${item.position.toExponential(3)} m, Δt=${item.time.toExponential(3)} s`,
    );
  }
});
