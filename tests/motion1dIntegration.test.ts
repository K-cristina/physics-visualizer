import assert from "node:assert/strict";
import test from "node:test";
import { renderMotion1DCharts } from "../src/motion-1d/chartRenderer.js";
import { createMotion1DConfig } from "../src/motion-1d/config.js";
import { generateMotion1DResult } from "../src/motion-1d/frames.js";
import { applyMotion1DParameterUpdate } from "../src/motion-1d/parameterEditor.js";
import { Motion1DPlaybackController } from "../src/motion-1d/playback.js";
import { renderMotion1DSolution } from "../src/motion-1d/solutionRenderer.js";
import { selectMotion1DViewModel } from "../src/motion-1d/teachingViewModel.js";

test("MOT-INT-01 所有展示通道共享同一 snapshot 与解析状态", () => {
  const result = generateMotion1DResult(createMotion1DConfig());
  const controller = new Motion1DPlaybackController(result);
  controller.seek(2.5);
  const snapshot = controller.snapshot();
  const vm = selectMotion1DViewModel(result, snapshot);
  assert.equal(vm.state.timeS, snapshot.timeS);
  assert.equal(vm.state.positionM, result.frames.find((frame) => Math.abs(frame.timeS - 2.5) < 1e-9)?.positionM ?? Number.NaN);
  const charts = renderMotion1DCharts(result, vm);
  assert.equal((charts.match(/class="chart-panel"/g) ?? []).length, 3);
  assert.match(charts, /data-chart-time="2.50"/);
  const solution = renderMotion1DSolution(vm);
  assert.match(solution, /位移/);
  assert.match(solution, /路程/);
  assert.match(solution, /方向/);
});

test("MOT-INT-02 参数更新后解析结果与重新生成结果一致", () => {
  const base = createMotion1DConfig();
  const update = applyMotion1DParameterUpdate(base, "initialVelocityMS", "8");
  assert.equal(update.changed, true);
  const rebuilt = generateMotion1DResult(update.config);
  const expected = generateMotion1DResult(createMotion1DConfig({ initialVelocityMS: 8 }));
  assert.deepEqual(rebuilt.summary, expected.summary);
  assert.deepEqual(
    rebuilt.events.map((event) => [event.timeS, event.positionM]),
    expected.events.map((event) => [event.timeS, event.positionM]),
  );
});

test("MOT-INT-03 事件时刻的 VM 当前事件与说明一致", () => {
  const result = generateMotion1DResult(createMotion1DConfig());
  const event = result.events[0];
  const controller = new Motion1DPlaybackController(result);
  controller.seekToEvent(event.id);
  const vm = selectMotion1DViewModel(result, controller.snapshot());
  assert.ok(vm.currentEvent);
  assert.equal(vm.currentEvent.type, "DIRECTION_REVERSAL");
  const solution = renderMotion1DSolution(vm);
  assert.match(solution, /当前事件：方向反转/);
  assert.match(solution, /t=3\.00 s/);
});

test("MOT-INT-04 运动过程说明由解析区间生成且区分位移路程", () => {
  const result = generateMotion1DResult(createMotion1DConfig({
    initialPositionM: 0, initialVelocityMS: 6, accelerationMS2: -2, finalTimeS: 5,
  }));
  const vm = selectMotion1DViewModel(result, new Motion1DPlaybackController(result).snapshot());
  assert.match(vm.intervalDescription, /正向运动，速率减小/);
  assert.match(vm.intervalDescription, /方向反转/);
  assert.match(vm.intervalDescription, /负向运动，速率增大/);
  assert.equal(result.summary.displacementM, 5);
  assert.equal(result.summary.distanceM, 13);
});
