import assert from "node:assert/strict";
import test from "node:test";
import { createMotionVerticalConfig, validateMotionVerticalConfig } from "../src/motion-vertical/config.js";
import { detectMotionVerticalEvents } from "../src/motion-vertical/events.js";
import { frameAt, generateMotionVerticalResult } from "../src/motion-vertical/frames.js";
import { eventSummaryText } from "../src/motion-vertical/notation.js";
import { applyMotionVerticalParameterUpdate } from "../src/motion-vertical/parameterEditor.js";
import { MotionVerticalPlaybackController } from "../src/motion-vertical/playback.js";
import { renderMotionVerticalSolution } from "../src/motion-vertical/solutionRenderer.js";
import { selectMotionVerticalViewModel } from "../src/motion-vertical/teachingViewModel.js";

test("MOT005-V07 自由落体初始高度等于地面时拒绝", () => {
  assert.throws(
    () => validateMotionVerticalConfig(createMotionVerticalConfig({
      scene: "FREE_FALL",
      initialHeightM: 0,
      groundHeightM: 0,
      gravityMS2: 10,
      initialVelocityMS: 0,
    })),
    /严格高于地面/,
  );
});

test("MOT005-V08 竖直上抛初速度为零时拒绝", () => {
  assert.throws(
    () => validateMotionVerticalConfig(createMotionVerticalConfig({
      scene: "VERTICAL_UPWARD_THROW",
      initialHeightM: 0,
      groundHeightM: 0,
      gravityMS2: 10,
      initialVelocityMS: 0,
    })),
    /初速度严格大于 0/,
  );
});

test("MOT005-V09 g 非正或非有限时拒绝", () => {
  for (const gravityMS2 of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(
      () => validateMotionVerticalConfig(createMotionVerticalConfig({ gravityMS2 })),
      /g 必须严格大于 0|有限数值/,
    );
  }
});

test("MOT005-V10 初始高度低于地面时拒绝", () => {
  assert.throws(
    () => validateMotionVerticalConfig(createMotionVerticalConfig({
      initialHeightM: -1,
      groundHeightM: 0,
    })),
    /不能低于地面/,
  );
});

test("MOT005-V11 自由落体不允许非零初速度", () => {
  assert.throws(
    () => validateMotionVerticalConfig(createMotionVerticalConfig({
      scene: "FREE_FALL",
      initialHeightM: 20,
      groundHeightM: 0,
      initialVelocityMS: 2,
    })),
    /初速度固定为 0/,
  );
});

test("MOT005-V12 竖直上抛负初速度拒绝，不解释为竖直下抛", () => {
  assert.throws(
    () => validateMotionVerticalConfig(createMotionVerticalConfig({
      scene: "VERTICAL_UPWARD_THROW",
      initialVelocityMS: -1,
    })),
    /初速度严格大于 0/,
  );
});

test("MOT005-V06 极小初速度的真实最高点与地面事件不被固定 epsilon 删除", () => {
  const config = createMotionVerticalConfig({
    scene: "VERTICAL_UPWARD_THROW",
    initialHeightM: 0,
    groundHeightM: 0,
    gravityMS2: 10,
    initialVelocityMS: 1e-4,
  });
  const result = generateMotionVerticalResult(config);
  const types = result.events.map((event) => event.type);
  assert.ok(types.includes("MAX_HEIGHT"));
  assert.ok(types.includes("GROUND_IMPACT"));
  assert.ok(Math.abs(result.derived.durationS - 2e-5) < 1e-12);
  assert.ok(Math.abs((result.derived.topTimeS ?? 0) - 1e-5) < 1e-12);
  assert.ok(result.frames.some((frame) => frame.eventIds.length > 0));
  assert.ok(Number.isFinite(result.summary.finalHeightM));
});

test("MOT005-V14 播放到 T 精确停止且不产生反弹帧", () => {
  const config = createMotionVerticalConfig();
  const result = generateMotionVerticalResult(config);
  const controller = new MotionVerticalPlaybackController(result);
  controller.toggle();
  controller.tick(1000);
  const snapshot = controller.snapshot();
  assert.equal(snapshot.timeS, result.derived.durationS);
  assert.equal(snapshot.playing, false);
  const frame = frameAt(result, snapshot.timeS);
  assert.equal(frame.heightM, config.groundHeightM);
  assert.ok(result.frames.every((item) => item.heightM >= config.groundHeightM - 1e-9));
  assert.equal(result.events.filter((event) => event.type === "GROUND_IMPACT").length, 1);
});

test("MOT005-V15 非法参数更新保留当前有效配置", () => {
  const base = createMotionVerticalConfig();
  const invalidGravity = applyMotionVerticalParameterUpdate(base, "gravityMS2", "0");
  assert.equal(invalidGravity.changed, false);
  assert.match(invalidGravity.error ?? "", /g 必须严格大于 0/);
  assert.deepEqual(invalidGravity.config, base);

  const invalidHeight = applyMotionVerticalParameterUpdate(base, "initialHeightM", "-1");
  assert.equal(invalidHeight.changed, false);
  assert.match(invalidHeight.error ?? "", /不能低于地面/);
  assert.deepEqual(invalidHeight.config, base);
});

test("MOT005-V16 有效参数更新重新计算 T，并可从 t=0 暂停状态重建", () => {
  const base = createMotionVerticalConfig();
  const update = applyMotionVerticalParameterUpdate(base, "initialVelocityMS", "15");
  assert.equal(update.changed, true);
  assert.equal(update.config.initialVelocityMS, 15);
  const result = generateMotionVerticalResult(update.config);
  assert.equal(result.derived.durationS, 3);
  const controller = new MotionVerticalPlaybackController(result);
  const snapshot = controller.snapshot();
  assert.equal(snapshot.timeS, 0);
  assert.equal(snapshot.playing, false);
});

test("MOT005 场景切换为自由落体时固定 v0=0 并保证正时长", () => {
  const update = applyMotionVerticalParameterUpdate(
    createMotionVerticalConfig({ initialHeightM: 0, groundHeightM: 0 }),
    "scene",
    "FREE_FALL",
  );
  assert.equal(update.changed, true);
  assert.equal(update.config.scene, "FREE_FALL");
  assert.equal(update.config.initialVelocityMS, 0);
  assert.ok(update.config.initialHeightM > update.config.groundHeightM);
  assert.ok((update.note ?? "").includes("初速度固定为 0"));
});

test("MOT005 frameAt 钳制时间并保留事件关联", () => {
  const result = generateMotionVerticalResult(createMotionVerticalConfig());
  assert.equal(frameAt(result, -5).timeS, 0);
  assert.equal(frameAt(result, 99).timeS, result.derived.durationS);
  const top = result.events.find((event) => event.type === "MAX_HEIGHT");
  assert.ok(top);
  const frame = frameAt(result, top!.timeS);
  assert.ok(frame.eventIds.includes(top!.id));
});

test("MOT005 重合终止事件在 UI 合并为一个节点", () => {
  const result = generateMotionVerticalResult(createMotionVerticalConfig());
  const summary = eventSummaryText(result.events);
  assert.match(summary, /返回初始高度并到达地面/);
  assert.match(summary, /同一终止节点/);
  const vm = selectMotionVerticalViewModel(result, {
    timeS: result.derived.durationS,
    playing: false,
    speed: 1,
    frameIndex: result.frames.length - 1,
  });
  const solution = renderMotionVerticalSolution(vm);
  assert.match(solution, /单一终止节点/);
  assert.match(solution, /最高点/);
  assert.match(solution, /v=0/);
  assert.match(solution, /加速度/);
  assert.doesNotMatch(solution, /FREE_FALL|VERTICAL_UPWARD_THROW|MAX_HEIGHT|GROUND_IMPACT/);
});

test("MOT005 事件检测不把 t=0 初始位置误报为返回事件", () => {
  const events = detectMotionVerticalEvents(createMotionVerticalConfig({
    scene: "VERTICAL_UPWARD_THROW",
    initialHeightM: 0,
    groundHeightM: 0,
    gravityMS2: 10,
    initialVelocityMS: 20,
  }));
  const returned = events.find((event) => event.type === "RETURN_TO_INITIAL_HEIGHT");
  assert.ok(returned);
  assert.ok(returned!.timeS > 0);
  assert.equal(returned!.timeS, 4);
});

test("MOT005 自由落体位置单调下降且速度始终非正", () => {
  const config = createMotionVerticalConfig({
    scene: "FREE_FALL",
    initialHeightM: 20,
    groundHeightM: 0,
    gravityMS2: 10,
    initialVelocityMS: 0,
  });
  const result = generateMotionVerticalResult(config);
  assert.equal(result.frames[0].velocityMS, 0);
  for (let index = 1; index < result.frames.length; index += 1) {
    assert.ok(result.frames[index].heightM <= result.frames[index - 1].heightM + 1e-9);
    assert.ok(result.frames[index].velocityMS < 0);
  }
});

test("MOT005 上抛最高点前位置单调增加、最高点后单调减少", () => {
  const config = createMotionVerticalConfig();
  const result = generateMotionVerticalResult(config);
  const topTime = result.derived.topTimeS ?? 0;
  const before = result.frames.filter((frame) => frame.timeS < topTime - 1e-9);
  const after = result.frames.filter((frame) => frame.timeS > topTime + 1e-9);
  for (let index = 1; index < before.length; index += 1) {
    assert.ok(before[index].heightM >= before[index - 1].heightM - 1e-9);
  }
  for (let index = 1; index < after.length; index += 1) {
    assert.ok(after[index].heightM <= after[index - 1].heightM + 1e-9);
  }
});

test("MOT005 高度差与重力尺度极端时结果保持有限", () => {
  const cases = [
    createMotionVerticalConfig({ scene: "FREE_FALL", initialHeightM: 1, groundHeightM: 0, gravityMS2: 1e-6, initialVelocityMS: 0 }),
    createMotionVerticalConfig({ scene: "FREE_FALL", initialHeightM: 1, groundHeightM: 0, gravityMS2: 1e9, initialVelocityMS: 0 }),
    createMotionVerticalConfig({ scene: "VERTICAL_UPWARD_THROW", initialHeightM: 1, groundHeightM: 1 - 1e-9, gravityMS2: 10, initialVelocityMS: 1e-4 }),
  ];
  for (const config of cases) {
    const result = generateMotionVerticalResult(config);
    assert.ok(Number.isFinite(result.derived.durationS));
    assert.ok(result.derived.durationS > 0);
    assert.ok(result.frames.every((frame) => Number.isFinite(frame.heightM) && Number.isFinite(frame.velocityMS)));
    assert.ok(result.events.every((event) => Number.isFinite(event.timeS) && event.timeS >= 0 && event.timeS <= result.derived.durationS + 1e-9));
  }
});
