import assert from "node:assert/strict";
import test from "node:test";
import { createMotion1DConfig, validateMotion1DConfig } from "../src/motion-1d/config.js";
import { detectMotion1DEvents } from "../src/motion-1d/events.js";
import { frameAt, generateMotion1DResult } from "../src/motion-1d/frames.js";
import { applyMotion1DParameterUpdate } from "../src/motion-1d/parameterEditor.js";
import { Motion1DPlaybackController } from "../src/motion-1d/playback.js";
import { stopTimeInClosedInterval } from "../src/motion-1d/solver.js";

test("MOT-EDGE-01 a=0 不计算速度过零候选", () => {
  const config = createMotion1DConfig({ initialVelocityMS: 0, accelerationMS2: 0, finalTimeS: 4 });
  assert.equal(stopTimeInClosedInterval(config), null);
  assert.deepEqual(detectMotion1DEvents(config), []);
});

test("MOT-EDGE-02 T=0 零时长区间正常且无事件", () => {
  const config = createMotion1DConfig({ initialPositionM: 7, initialVelocityMS: -2, accelerationMS2: 3, finalTimeS: 0 });
  const result = generateMotion1DResult(config);
  assert.equal(result.frames.length >= 1, true);
  assert.equal(result.events.length, 0);
  assert.equal(result.summary.distanceM, 0);
});

test("MOT-EDGE-03 起始与结束边界速度为零均不生成内部反转", () => {
  const start = detectMotion1DEvents(createMotion1DConfig({
    initialPositionM: 0, initialVelocityMS: 0, accelerationMS2: 2, finalTimeS: 3,
  }));
  const end = detectMotion1DEvents(createMotion1DConfig({
    initialPositionM: 1, initialVelocityMS: 2, accelerationMS2: -1, finalTimeS: 2,
  }));
  assert.deepEqual(start, []);
  assert.deepEqual(end, []);
});

test("MOT-EDGE-04 负向初速度在正加速度下反转一次且路程大于位移绝对值", () => {
  const result = generateMotion1DResult(createMotion1DConfig({
    initialPositionM: 4, initialVelocityMS: -4, accelerationMS2: 2, finalTimeS: 4,
  }));
  assert.equal(result.events.length, 1);
  assert.equal(result.events[0].type, "DIRECTION_REVERSAL");
  assert.equal(result.summary.displacementM, 0);
  assert.equal(result.summary.distanceM, 8);
  assert.ok(result.summary.distanceM > Math.abs(result.summary.displacementM));
});

test("MOT-EDGE-05 非有限输入与负时间被明确拒绝", () => {
  assert.throws(() => validateMotion1DConfig(createMotion1DConfig({ initialPositionM: NaN })), /有限数值/);
  assert.throws(() => validateMotion1DConfig(createMotion1DConfig({ initialVelocityMS: Infinity })), /有限数值/);
  assert.throws(() => validateMotion1DConfig(createMotion1DConfig({ accelerationMS2: -Infinity })), /有限数值/);
  assert.throws(() => validateMotion1DConfig(createMotion1DConfig({ finalTimeS: -1 })), /T >= 0/);
});

test("MOT-EDGE-06 参数错误保留最近有效配置", () => {
  const base = createMotion1DConfig();
  const invalid = applyMotion1DParameterUpdate(base, "finalTimeS", "-3");
  assert.equal(invalid.changed, false);
  assert.match(invalid.error ?? "", /T >= 0/);
  assert.deepEqual(invalid.config, base);
  const valid = applyMotion1DParameterUpdate(base, "initialVelocityMS", "8");
  assert.equal(valid.changed, true);
  assert.equal(valid.config.initialVelocityMS, 8);
});

test("MOT-EDGE-07 frameAt 对时间做边界钳制并保留事件关联", () => {
  const result = generateMotion1DResult(createMotion1DConfig());
  assert.equal(frameAt(result, -2).timeS, 0);
  assert.equal(frameAt(result, 99).timeS, result.config.finalTimeS);
  const eventFrame = frameAt(result, result.events[0].timeS);
  assert.ok(eventFrame.eventIds.includes(result.events[0].id));
});

test("MOT-EDGE-08 播放控制钳制在时间区间且可定位事件", () => {
  const result = generateMotion1DResult(createMotion1DConfig());
  const controller = new Motion1DPlaybackController(result);
  controller.seek(99);
  assert.equal(controller.snapshot().timeS, result.config.finalTimeS);
  controller.seek(-1);
  assert.equal(controller.snapshot().timeS, 0);
  controller.seekToEvent(result.events[0].id);
  assert.equal(controller.snapshot().timeS, result.events[0].timeS);
  assert.equal(controller.snapshot().playing, false);
});
