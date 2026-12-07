import assert from "node:assert/strict";
import test from "node:test";
import { buildScene, deg2rad } from "../src/scene/sceneConfig.js";
import type { PhysicsScene, Vector2 } from "../src/scene/types.js";
import { add, length, scale } from "../src/physics/integrator.js";
import {
  inclineAcceleration,
  initializeIncline,
  integrateIncline,
} from "../src/physics/stages/incline.js";
import { normalForce, thetaFromPsi } from "../src/physics/stages/circular.js";
import { initialState, simulate } from "../src/physics/simulator.js";
import type {
  EventType,
  PhysicsState,
  SimulationEvent,
  SimulationResult,
} from "../src/physics/types.js";

const scene = buildScene();
const result = simulate(scene, { dt: 0.001 });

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
  let state = initialState(scene);
  let vars = initializeIncline(scene, state);
  const duration = 0.5;
  const h = 0.001;
  const steps = Math.round(duration / h);
  const a = inclineAcceleration(scene);

  for (let i = 0; i < steps; i += 1) {
    const next = integrateIncline(scene, vars, state, h);
    state = { ...next.state, time: (i + 1) * h };
    vars = next.vars as typeof vars;
  }

  const expectedS = 0.5 * a * duration * duration;
  const expectedV = a * duration;
  close(vars.s, expectedS, 1e-9, "斜面位移");
  close(vars.v, expectedV, 1e-9, "斜面速度");
  closePoint(
    state.position,
    add(scene.derived.inclineStart, scale(scene.derived.entryTangent, expectedS)),
    1e-9,
    "斜面位置",
  );
  console.log(
    `  [B1] a = ${a.toFixed(9)} m/s², t = ${duration}s → s = ${vars.s.toFixed(9)} m, v = ${vars.v.toFixed(9)} m/s`,
  );
});

test("B2 入弧速度 = √(2gL sinα)", () => {
  const event = eventOf("ENTER_CIRCULAR_TRACK");
  const frame = frameAtEvent(event);
  const analytic = Math.sqrt(vEntrySq);
  close(length(frame.velocity), analytic, 1e-5, "入弧速率");
  closePoint(frame.position, scene.derived.inclineEnd, 1e-9, "入弧位置");

  const tangent = scene.derived.entryTangent;
  const speed = length(frame.velocity);
  close(
    frame.velocity.x / speed,
    tangent.x,
    1e-9,
    "入弧速度方向.x",
  );
  close(
    frame.velocity.y / speed,
    tangent.y,
    1e-9,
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
    const expectedN = normalForce(scene, length(frame.velocity), theta);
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
    `  [B6] 3 个事件：${result.events.map((e) => e.type).join(" → ")}；脱离速度切向误差 ${Math.hypot(detachFrame.velocity.x / speed - tangent.x, detachFrame.velocity.y / speed - tangent.y).toExponential(2)}`,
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

test("B8 落地事件正确结束运动", () => {
  const landing = eventOf("LANDING");
  const frame = frameAtEvent(landing);
  close(frame.position.y, scene.environment.groundY, 1e-12, "落地高度");
  assert.ok(frame.velocity.y < 0, "落地时必须向下运动");
  const last = result.frames[result.frames.length - 1];
  close(last.time, landing.time, 1e-12, "最后一帧时间");
  assert.equal(last.stage, "landed");
  console.log(
    `  [B8] t_land = ${landing.time.toFixed(6)} s, x_land = ${landing.position.x.toFixed(6)} m, vy = ${landing.velocity.y.toFixed(6)} m/s`,
  );
});

test("B9 机械能守恒", () => {
  const e0 = energy(result.frames[0]);
  let maxError = 0;
  for (const frame of result.frames) {
    if (frame.stage === "landed") continue;
    maxError = Math.max(maxError, Math.abs(energy(frame) - e0));
  }
  assert.ok(maxError < 1e-5, `机械能最大偏差 ${maxError}`);
  console.log(
    `  [B9] E0 = ${e0.toFixed(9)} J，全程最大偏差 = ${maxError.toExponential(3)} J`,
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
