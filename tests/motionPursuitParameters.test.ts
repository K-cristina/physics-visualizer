import assert from "node:assert/strict";
import test from "node:test";
import { createMotionPursuitConfig } from "../src/motion-pursuit/config.js";
import { stateAt } from "../src/motion-pursuit/solver.js";
import {
  applyParameterUpdate,
  createParameterEditorState,
  parameterKeyOrder,
  recomputeFromEditorState,
  setEditorMode,
} from "../src/motion-pursuit/parameterEditor.js";
import { buildParameterDescriptors } from "../src/motion-pursuit/parameterControls.js";

test("MOT-PARAM-01 精确输入与滑块模式共享配置键与范围元数据", () => {
  const config = createMotionPursuitConfig();
  const state = createParameterEditorState(config, "exact");
  const keys = parameterKeyOrder();
  assert.deepEqual([...keys], ["xA0", "vA0", "aA", "xB0", "vB0", "aB", "t0", "t1"]);
  const descriptors = buildParameterDescriptors(state);
  assert.equal(descriptors.length, 8);
  assert.ok(descriptors.every((descriptor) => descriptor.step > 0 && descriptor.min < descriptor.max));
  assert.equal(descriptors.find((descriptor) => descriptor.key === "xB0")?.unit, "m");
});

test("MOT-PARAM-02 两种模式修改同一参数产生相同 config 与 solver 结果", () => {
  const config = createMotionPursuitConfig();
  const exact = applyParameterUpdate(createParameterEditorState(config, "exact"), "xB0", "8");
  const slider = applyParameterUpdate(createParameterEditorState(config, "slider"), "xB0", "8");
  assert.equal(exact.changed, true);
  assert.equal(slider.changed, true);
  assert.deepEqual(exact.state.config, slider.state.config);
  assert.deepEqual(
    recomputeFromEditorState(exact.state),
    recomputeFromEditorState(slider.state),
  );
});

test("MOT-PARAM-03 切换模式不改变配置，只改变输入控件形态", () => {
  const config = createMotionPursuitConfig();
  const exact = createParameterEditorState(config, "exact");
  const slider = setEditorMode(exact, "slider");
  assert.deepEqual(slider.config, exact.config);
  assert.equal(slider.mode, "slider");
  assert.notEqual(buildParameterDescriptors(exact)[0].value, undefined);
});

test("MOT-PARAM-04 派生量不可通过编辑器写入", () => {
  const state = createParameterEditorState(createMotionPursuitConfig());
  const update = applyParameterUpdate(state, "r" as never, "0");
  assert.equal(update.changed, false);
  assert.match(update.error ?? "", /只读派生结果/);
  assert.deepEqual(update.state.config, state.config);
});

test("MOT-PARAM-05 参数更新后解析状态按新配置计算", () => {
  const base = createMotionPursuitConfig();
  const update = applyParameterUpdate(createParameterEditorState(base), "vA0", "1");
  assert.equal(update.error, null);
  const result = recomputeFromEditorState(update.state);
  const state = stateAt(update.state.config, 1);
  assert.equal(result.config.bodies.A.velocityMS, 1);
  assert.equal(state.bodyA.positionM, 1);
  assert.equal(state.bodyA.velocityMS, 1);
});
