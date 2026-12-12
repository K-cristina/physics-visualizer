import assert from "node:assert/strict";
import test from "node:test";
import { createSliderPlankConfig } from "../src/slider-plank/config.js";
import { generateSliderPlankResult } from "../src/slider-plank/frames.js";
import { EVENT_LABEL_FIRST_COMMON } from "../src/slider-plank/notation.js";
import { SliderPlankPlaybackController } from "../src/slider-plank/playback.js";
import { renderSliderPlankCharts } from "../src/slider-plank/chartRenderer.js";
import {
  createSliderPlankViewFromSize,
  drawSliderPlankScene,
  sliderPlankEventAnnotation,
} from "../src/slider-plank/renderer.js";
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

test("SP-VM-06 场景视觉尺度固定，物体不随初速度变化", () => {
  const viewA = createSliderPlankViewFromSize(960, 560);
  const viewB = createSliderPlankViewFromSize(960, 560);
  assert.equal(viewA.scale, viewB.scale);
  assert.equal(viewA.plankLengthM, viewB.plankLengthM);
  assert.equal(viewA.toScreenX(2.834467), viewB.toScreenX(2.834467));
  assert.ok(viewA.toScreenX(15.2) < 960);
});

test("SP-VM-07 曲线图例使用标准物理量记号且不重叠堆叠", () => {
  const result = generateSliderPlankResult(createSliderPlankConfig(5));
  const controller = new SliderPlankPlaybackController(result);
  const vm = selectSliderPlankViewModel(result, controller.snapshot());
  const charts = renderSliderPlankCharts(result, vm);
  assert.match(charts, /chart-legend__item--block-velocity/);
  assert.match(charts, /v_m/);
  assert.match(charts, /v_M/);
  assert.match(charts, /s_{\\mathrm{rel}}/);
  assert.doesNotMatch(charts, /滑块\s*=/);
  assert.doesNotMatch(charts, /木板\s*=/);
  assert.ok((charts.match(/chart-panel__head/g) ?? []).length >= 3);
});

test("SP-VM-08 事件可见标签全部使用中文，内部事件 ID 保持不变", () => {
  assert.equal(EVENT_LABEL_FIRST_COMMON, "首次共速");
  const annotation = sliderPlankEventAnnotation(1.133786848);
  assert.match(annotation, /首次共速/);
  assert.match(annotation, /t_c≈1\.13 s/);
  assert.doesNotMatch(annotation, /FIRST_COMMON_VELOCITY/);

  const result = generateSliderPlankResult(createSliderPlankConfig(5));
  const frame = result.frames.find((item) => item.isEventBoundary);
  assert.ok(frame, "应存在首次共速事件帧");
  const drawnText: string[] = [];
  const ctx = {
    clearRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    fillRect() {},
    strokeRect() {},
    arc() {},
    closePath() {},
    fill() {},
    fillText(text: string) {
      drawnText.push(text);
    },
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 1,
    font: "",
  } as unknown as CanvasRenderingContext2D;
  const canvas = { width: 960, height: 560 } as HTMLCanvasElement;
  drawSliderPlankScene(
    ctx,
    canvas,
    createSliderPlankViewFromSize(960, 560),
    frame,
    { showFriction: true, showEventMarker: true },
  );
  assert.ok(drawnText.some((text) => text.includes("首次共速")));
  assert.ok(!drawnText.some((text) => text.includes("FIRST_COMMON_VELOCITY")));
});
