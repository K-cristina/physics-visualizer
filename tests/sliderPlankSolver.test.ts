import assert from "node:assert/strict";
import test from "node:test";
import { createSliderPlankConfig, validateSliderPlankConfig } from "../src/slider-plank/config.js";
import { locateFirstCommonVelocity } from "../src/slider-plank/events.js";
import { generateSliderPlankResult } from "../src/slider-plank/frames.js";
import { checkConservation, deriveSliderPlank, stateAt } from "../src/slider-plank/solver.js";

const near = (actual: number, expected: number, tolerance = 1e-8): void => {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${actual} ≈ ${expected} (±${tolerance})`,
  );
};

test("SP-SOLVER-01 标准案例 v0=5 与相对运动解析式一致", () => {
  const config = createSliderPlankConfig(5);
  const d = deriveSliderPlank(config);
  near(d.frictionForceN, 2.94);
  near(d.blockAccelerationMS2, -2.94);
  near(d.plankAccelerationMS2, 1.47);
  near(d.relativeAccelerationMS2, -4.41);
  near(d.commonTimeS, 1.1337868480725624);
  near(d.commonVelocityMS, 1.6666666666666667);
  near(d.relativeDisplacementM, 2.8344671201814057);
});

test("SP-SOLVER-02 v0=0 初始已共速，不生成虚假事件", () => {
  const config = createSliderPlankConfig(0);
  const d = deriveSliderPlank(config);
  const state = stateAt(config, 0);
  const result = generateSliderPlankResult(config);
  assert.equal(d.commonTimeS, 0);
  assert.equal(d.commonVelocityMS, 0);
  assert.equal(d.relativeDisplacementM, 0);
  assert.equal(state.stage, "initial-common");
  assert.equal(state.blockVelocityMS, 0);
  assert.equal(state.plankVelocityMS, 0);
  assert.equal(state.frictionMagnitudeN, 0);
  assert.equal(result.events.length, 0);
  assert.equal(result.frames.length, 1);
});

test("SP-SOLVER-03 事件时间等于解析 tc，首次共速后不推进", () => {
  for (const v0 of [0.1, 3.7, 5, 10]) {
    const config = createSliderPlankConfig(v0);
    const event = locateFirstCommonVelocity(config)!;
    const d = deriveSliderPlank(config);
    near(event.timeS, d.commonTimeS);
    near(event.velocityMS, d.commonVelocityMS);
    const at = stateAt(config, event.timeS);
    assert.equal(at.stage, "common");
    near(at.blockVelocityMS, at.plankVelocityMS);
    const beyond = stateAt(config, d.durationS + 10);
    near(beyond.timeS, d.durationS);
    near(beyond.blockPositionM, d.blockDisplacementM);
    near(beyond.plankPositionM, d.plankDisplacementM);
  }
});

test("SP-SOLVER-04 v0=10 时间轴覆盖 0–tc 而非固定 0–4 s", () => {
  const result = generateSliderPlankResult(createSliderPlankConfig(10));
  near(result.derived.commonTimeS, 2.2675736961451248);
  near(result.meta.durationS, result.derived.commonTimeS);
  assert.equal(result.frames[0].timeS, 0);
  near(result.frames[result.frames.length - 1].timeS, result.derived.commonTimeS);
  assert.ok(result.frames.every((frame) => frame.timeS <= result.derived.commonTimeS + 1e-9));
});

test("SP-SOLVER-05 动量守恒且摩擦耗散功等于机械能损失", () => {
  for (const v0 of [0, 0.1, 3.7, 5, 10]) {
    const config = createSliderPlankConfig(v0);
    const d = deriveSliderPlank(config);
    const check = checkConservation(config);
    assert.equal(check.passed, true);
    near(d.initialMomentumKgMS, d.finalMomentumKgMS);
    near(d.energyDissipatedJ, d.frictionWorkJ);
  }
});

test("SP-SOLVER-06 参数校验拒绝范围外与非 0.1 步长初速度", () => {
  assert.doesNotThrow(() => validateSliderPlankConfig(createSliderPlankConfig(10)));
  assert.throws(() => validateSliderPlankConfig(createSliderPlankConfig(10.1)));
  assert.throws(() => validateSliderPlankConfig(createSliderPlankConfig(-0.1)));
  assert.throws(() => validateSliderPlankConfig(createSliderPlankConfig(5.05)));
});

test("SP-SOLVER-07 相对位移不等于滑块对地位移", () => {
  const config = createSliderPlankConfig(5);
  const d = deriveSliderPlank(config);
  near(d.blockDisplacementM - d.plankDisplacementM, d.relativeDisplacementM);
  assert.ok(Math.abs(d.blockDisplacementM - d.relativeDisplacementM) > 0.5);
});
