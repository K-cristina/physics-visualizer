import assert from "node:assert/strict";
import test from "node:test";
import { createSliderPlankConfig } from "../src/slider-plank/config.js";
import { generateSliderPlankResult } from "../src/slider-plank/frames.js";
import { SliderPlankPlaybackController } from "../src/slider-plank/playback.js";
import { renderSliderPlankCharts } from "../src/slider-plank/chartRenderer.js";
import { renderSliderPlankSolution } from "../src/slider-plank/solutionRenderer.js";
import { selectSliderPlankViewModel } from "../src/slider-plank/teachingViewModel.js";

test("SP-VM-01 snapshot 与 ViewModel 使用同一时间源", () => {
  const result = generateSliderPlankResult(createSliderPlankConfig(5));
  const controller = new SliderPlankPlaybackController(result);
  controller.seek(0.4);
  const snapshot = controller.snapshot();
  const vm = selectSliderPlankViewModel(result, snapshot);
  assert.equal(vm.timeS, snapshot.timeS);
  assert.equal(vm.frame.timeS, snapshot.timeS);
  assert.equal(vm.state.timeS, snapshot.timeS);
  assert.equal(vm.frameIndex, snapshot.frameIndex);
  assert.equal(vm.event?.type, "FIRST_COMMON_VELOCITY");
});

test("SP-VM-02 播放到达共速后停止，不能继续推进", () => {
  const result = generateSliderPlankResult(createSliderPlankConfig(5));
  const controller = new SliderPlankPlaybackController(result);
  controller.seekToEvent("FIRST_COMMON_VELOCITY");
  const before = controller.snapshot();
  controller.tick(10);
  const after = controller.snapshot();
  assert.equal(after.timeS, before.timeS);
  assert.equal(after.playing, false);
  assert.equal(selectSliderPlankViewModel(result, after).isAtFirstCommon, true);
});

test("SP-VM-03 v0=0 页面投影明确初始已共速", () => {
  const result = generateSliderPlankResult(createSliderPlankConfig(0));
  const controller = new SliderPlankPlaybackController(result);
  const vm = selectSliderPlankViewModel(result, controller.snapshot());
  assert.equal(vm.isInitialCommon, true);
  assert.equal(vm.event, null);
  assert.equal(vm.durationS, 0);
  const solution = renderSliderPlankSolution(vm);
  assert.match(solution, /初始已共速/);
  assert.match(solution, /tc=0 s/);
});

test("SP-VM-04 曲线、解题说明与游标读取同一 VM", () => {
  const result = generateSliderPlankResult(createSliderPlankConfig(3.7));
  const controller = new SliderPlankPlaybackController(result);
  controller.seek(0.5);
  const vm = selectSliderPlankViewModel(result, controller.snapshot());
  const charts = renderSliderPlankCharts(result, vm);
  const solution = renderSliderPlankSolution(vm);
  assert.match(charts, /data-series-id="velocity"/);
  assert.match(charts, /data-series-id="relative"/);
  assert.match(charts, /class="event-line"/);
  assert.match(solution, /规范解题过程/);
  assert.match(solution, /滑块相对木板位移/);
});

test("SP-VM-05 时间轴随初速度动态变化", () => {
  const slow = generateSliderPlankResult(createSliderPlankConfig(1));
  const fast = generateSliderPlankResult(createSliderPlankConfig(10));
  assert.ok(fast.derived.durationS > slow.derived.durationS);
  assert.notEqual(fast.frames.length, slow.frames.length);
});
