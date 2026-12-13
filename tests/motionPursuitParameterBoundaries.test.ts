import assert from "node:assert/strict";
import test from "node:test";
import { validateMotionPursuitConfig } from "../src/motion-pursuit/config.js";
import {
  applyParameterUpdate,
  createParameterEditorState,
  parseParameterValue,
} from "../src/motion-pursuit/parameterEditor.js";
import { createMotionPursuitConfig } from "../src/motion-pursuit/config.js";

test("MOT-BOUND-01 正负与零值均为合法输入", () => {
  const base = createMotionPursuitConfig();
  for (const value of ["-20", "0", "20"]) {
    const update = applyParameterUpdate(createParameterEditorState(base), "xA0", value);
    assert.equal(update.error, null, `位置 ${value} 应合法`);
  }
  for (const value of ["-10", "0", "10"]) {
    const update = applyParameterUpdate(createParameterEditorState(base), "vB0", value);
    assert.equal(update.error, null, `速度 ${value} 应合法`);
  }
  for (const value of ["-5", "0", "5"]) {
    const update = applyParameterUpdate(createParameterEditorState(base), "aB", value);
    assert.equal(update.error, null, `加速度 ${value} 应合法`);
  }
});

test("MOT-BOUND-02 越界与非有限输入被拒绝且不污染最近有效配置", () => {
  const base = createMotionPursuitConfig();
  const state = createParameterEditorState(base);
  for (const raw of ["21", "NaN", "Infinity", "", "abc"]) {
    const update = applyParameterUpdate(state, "xA0", raw);
    assert.equal(update.changed, false, `${raw} 不应生效`);
    assert.ok(update.error, `${raw} 应给出错误`);
    assert.deepEqual(update.state.config, base, `${raw} 不得污染有效配置`);
  }
});

test("MOT-BOUND-03 非法时间区间被拒绝", () => {
  const base = createMotionPursuitConfig();
  const state = createParameterEditorState(base);
  const movedStart = applyParameterUpdate(state, "t0", "2");
  assert.equal(movedStart.changed, true);
  const equal = applyParameterUpdate(movedStart.state, "t1", "2");
  assert.equal(equal.changed, false);
  assert.match(equal.error ?? "", /t1>t0/);
  const reversed = applyParameterUpdate(movedStart.state, "t1", "1");
  assert.equal(reversed.changed, false);
  assert.match(reversed.error ?? "", /t1>t0/);
  assert.deepEqual(reversed.state.config, movedStart.state.config);
});

test("MOT-BOUND-04 滑块范围步长来自配置，边界值可解析", () => {
  const config = createMotionPursuitConfig();
  const position = config.ranges.positionM;
  assert.deepEqual(parseParameterValue("xA0", String(position.min), config), {
    ok: true,
    value: position.min,
  });
  assert.deepEqual(parseParameterValue("xB0", String(position.max), config), {
    ok: true,
    value: position.max,
  });
  assert.equal(parseParameterValue("xA0", String(position.min - position.step), config).ok, false);
  assert.equal(position.step, 0.1);
});

test("MOT-BOUND-05 NaN/Infinity 配置被显式拒绝", () => {
  const base = createMotionPursuitConfig();
  const badVelocity = {
    ...base,
    bodies: { ...base.bodies, A: { ...base.bodies.A, velocityMS: Number.NaN } },
  };
  assert.throws(() => validateMotionPursuitConfig(badVelocity), /有限/);
  const badTime = { ...base, finalTimeS: base.initialTimeS };
  assert.throws(() => validateMotionPursuitConfig(badTime), /t1>t0/);
});
