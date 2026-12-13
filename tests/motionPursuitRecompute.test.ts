import assert from "node:assert/strict";
import test from "node:test";
import { createMotionPursuitConfig } from "../src/motion-pursuit/config.js";
import { generateMotionPursuitResult } from "../src/motion-pursuit/frames.js";
import {
  applyParameterUpdate,
  createParameterEditorState,
  recomputeFromEditorState,
  setEditorMode,
} from "../src/motion-pursuit/parameterEditor.js";
import type { MotionPursuitConfig, MotionPursuitResult } from "../src/motion-pursuit/types.js";

test("MOT-RECOMP-01 两种编辑模式都通过同一 solver 工厂重新计算", () => {
  const config = createMotionPursuitConfig();
  let exactCalls = 0;
  let sliderCalls = 0;
  const exactFactory = (next: MotionPursuitConfig): MotionPursuitResult => {
    exactCalls += 1;
    return generateMotionPursuitResult(next);
  };
  const sliderFactory = (next: MotionPursuitConfig): MotionPursuitResult => {
    sliderCalls += 1;
    return generateMotionPursuitResult(next);
  };

  const exactUpdate = applyParameterUpdate(createParameterEditorState(config, "exact"), "xB0", "8");
  const sliderUpdate = applyParameterUpdate(createParameterEditorState(config, "slider"), "xB0", "8");
  const exactResult = recomputeFromEditorState(exactUpdate.state, exactFactory);
  const sliderResult = recomputeFromEditorState(sliderUpdate.state, sliderFactory);

  assert.equal(exactCalls, 1);
  assert.equal(sliderCalls, 1);
  assert.deepEqual(exactResult, sliderResult);
  assert.equal(exactResult.config.bodies.B.positionM, 8);
});

test("MOT-RECOMP-02 修改时间区间后状态、相对量、距离与事件同步更新", () => {
  const base = createMotionPursuitConfig();
  const before = generateMotionPursuitResult(base);
  const update = applyParameterUpdate(createParameterEditorState(base), "t1", "2");
  assert.equal(update.changed, true);
  const after = recomputeFromEditorState(update.state);
  assert.equal(after.config.finalTimeS, 2);
  assert.notDeepEqual(after.frames, before.frames);
  assert.equal(after.derived.durationS, 2);
  assert.deepEqual(after.summary.meetingTimesS, [2.5].filter((time) => time <= 2));
  assert.equal(after.events.length, 0);
});

test("MOT-RECOMP-03 模式切换后同一参数修改与直接修改结果一致", () => {
  const base = createMotionPursuitConfig();
  const switched = setEditorMode(createParameterEditorState(base), "slider");
  const updateA = applyParameterUpdate(switched, "vB0", "2");
  const updateB = applyParameterUpdate(createParameterEditorState(base, "exact"), "vB0", "2");
  assert.deepEqual(
    recomputeFromEditorState(updateA.state),
    recomputeFromEditorState(updateB.state),
  );
});
