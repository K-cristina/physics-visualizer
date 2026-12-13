import assert from "node:assert/strict";
import test from "node:test";
import { renderMotionVerticalCharts } from "../src/motion-vertical/chartRenderer.js";
import { createMotionVerticalConfig } from "../src/motion-vertical/config.js";
import { generateMotionVerticalResult } from "../src/motion-vertical/frames.js";
import { applyMotionVerticalParameterUpdate } from "../src/motion-vertical/parameterEditor.js";
import { MotionVerticalPlaybackController } from "../src/motion-vertical/playback.js";
import { renderMotionVerticalSolution } from "../src/motion-vertical/solutionRenderer.js";
import { selectMotionVerticalViewModel } from "../src/motion-vertical/teachingViewModel.js";

test("MOT005-INT-01 三图、HUD 同源状态与统一时间游标", () => {
  const result = generateMotionVerticalResult(createMotionVerticalConfig());
  const controller = new MotionVerticalPlaybackController(result);
  controller.seek(2);
  const snapshot = controller.snapshot();
  const vm = selectMotionVerticalViewModel(result, snapshot);
  assert.equal(vm.state.timeS, snapshot.timeS);
  assert.equal(vm.state.heightM, 20);
  assert.equal(vm.state.velocityMS, 0);
  assert.equal(vm.state.accelerationMS2, -10);
  const charts = renderMotionVerticalCharts(result, vm);
  assert.equal((charts.match(/class="chart-panel"/g) ?? []).length, 3);
  assert.match(charts, /data-chart-time="2.00"/);
  assert.match(charts, /最高点/);
  const solution = renderMotionVerticalSolution(vm);
  assert.match(solution, /t≈2\.00 s/);
  assert.match(solution, /最高点/);
});

test("MOT005-INT-02 参数更新后解析结果与重新生成一致", () => {
  const base = createMotionVerticalConfig();
  const update = applyMotionVerticalParameterUpdate(base, "initialVelocityMS", "15");
  assert.equal(update.changed, true);
  const rebuilt = generateMotionVerticalResult(update.config);
  const expected = generateMotionVerticalResult(createMotionVerticalConfig({ initialVelocityMS: 15 }));
  assert.deepEqual(rebuilt.summary, expected.summary);
  assert.deepEqual(
    rebuilt.events.map((event) => [event.type, event.timeS]),
    expected.events.map((event) => [event.type, event.timeS]),
  );
});

test("MOT005-INT-03 最高点当前事件与说明一致", () => {
  const result = generateMotionVerticalResult(createMotionVerticalConfig());
  const top = result.events.find((event) => event.type === "MAX_HEIGHT");
  assert.ok(top);
  const controller = new MotionVerticalPlaybackController(result);
  controller.seekToEvent(top!.id);
  const vm = selectMotionVerticalViewModel(result, controller.snapshot());
  assert.equal(vm.currentEvents.length, 1);
  assert.equal(vm.currentEvents[0].type, "MAX_HEIGHT");
  assert.match(vm.phaseDescription, /瞬时静止/);
  const solution = renderMotionVerticalSolution(vm);
  assert.match(solution, /当前事件：最高点/);
  assert.match(solution, /v=0/);
});

test("MOT005-INT-04 自由落体说明与事件不包含上抛返回语义", () => {
  const config = createMotionVerticalConfig({
    scene: "FREE_FALL",
    initialHeightM: 20,
    groundHeightM: 0,
    gravityMS2: 10,
    initialVelocityMS: 0,
  });
  const result = generateMotionVerticalResult(config);
  const controller = new MotionVerticalPlaybackController(result);
  controller.seek(1);
  const vm = selectMotionVerticalViewModel(result, controller.snapshot());
  const solution = renderMotionVerticalSolution(vm);
  assert.match(solution, /自由落体/);
  assert.match(solution, /下落加速/);
  assert.doesNotMatch(solution, /返回初始高度并到达地面/);
  assert.ok(!result.events.some((event) => event.type === "RETURN_TO_INITIAL_HEIGHT"));
});

test("MOT005-INT-05 极小初速度场景不向展示层泄漏 NaN/Infinity", () => {
  const result = generateMotionVerticalResult(createMotionVerticalConfig({
    scene: "VERTICAL_UPWARD_THROW",
    initialHeightM: 0,
    groundHeightM: 0,
    gravityMS2: 10,
    initialVelocityMS: 1e-4,
  }));
  const vm = selectMotionVerticalViewModel(result, new MotionVerticalPlaybackController(result).snapshot());
  const charts = renderMotionVerticalCharts(result, vm);
  const solution = renderMotionVerticalSolution(vm);
  assert.doesNotMatch(charts, /NaN|Infinity/);
  assert.doesNotMatch(solution, /NaN|Infinity/);
  assert.match(charts, /最高点/);
});

test("MOT005-INT-06 返回与地面同刻时 UI 合并终止节点", () => {
  const result = generateMotionVerticalResult(createMotionVerticalConfig());
  const controller = new MotionVerticalPlaybackController(result);
  controller.seek(result.derived.durationS);
  const vm = selectMotionVerticalViewModel(result, controller.snapshot());
  assert.equal(vm.currentEvents.length, 2);
  const solution = renderMotionVerticalSolution(vm);
  assert.match(solution, /返回初始高度并到达地面/);
  assert.match(solution, /单一终止节点/);
});
