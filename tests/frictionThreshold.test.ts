import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_FRICTION_CONFIG,
  validateFrictionConfig,
} from "../src/friction/config.js";
import { locateSlipStart } from "../src/friction/events.js";
import {
  frameAtCase,
  frameIndexAtCase,
  generateFrames,
  generateResult,
} from "../src/friction/frames.js";
import { FrictionPlaybackController } from "../src/friction/playback.js";
import {
  buildFrictionArrows,
  computeFrameForceScale,
  frictionEventAnnotation,
} from "../src/friction/renderer.js";
import { deriveFriction, stateAt } from "../src/friction/solver.js";
import type { FrictionThresholdConfig } from "../src/friction/types.js";

const TOL = 1e-9;
const cfg = DEFAULT_FRICTION_CONFIG;

function near(actual: number, expected: number, tol = TOL): boolean {
  return Math.abs(actual - expected) <= tol;
}

function assertNear(actual: number, expected: number, label: string, tol = TOL): void {
  assert.ok(
    near(actual, expected, tol),
    `${label}: 期望 ${expected}，实际 ${actual}`,
  );
}

// ---------- 物理计算测试（规格 9.1）----------

test("F1-1 派生量：N / 最大静摩擦 / 动摩擦 / tc / 跳变加速度", () => {
  const d = deriveFriction(cfg);
  assertNear(d.normalForce, 9.8, "N");
  assertNear(d.maxStaticFriction, 3.92, "f_s,max");
  assertNear(d.kineticFriction, 2.94, "f_k");
  assertNear(d.criticalTime, 1.96, "tc");
  assertNear(d.criticalPull, 3.92, "F(tc)");
  assertNear(d.accelerationJustAfterCritical, 0.98, "a(tc+)");
});

test("F1-2 静止阶段：t=0/0.5/1.0/1.95 保持静止且 f=F", () => {
  for (const t of [0, 0.5, 1.0, 1.95]) {
    const s = stateAt(cfg, t);
    assert.equal(s.stage, "static", `t=${t} 阶段`);
    assertNear(s.position.x, 0, `t=${t} 位置`);
    assertNear(s.velocity.x, 0, `t=${t} 速度`);
    assertNear(s.acceleration.x, 0, `t=${t} 加速度`);
    assertNear(s.frictionMagnitude, 2 * t, `t=${t} 静摩擦`);
    assert.ok(s.frictionMagnitude <= 3.92 + TOL, `t=${t} 静摩擦不超上限`);
  }
});

test("F1-3 滑动阶段：t=2/3/4/6 与解析式及基准表一致", () => {
  const tc = 1.96;
  const expected: Array<[number, number, number]> = [
    [2, 0.0408, 0.000805],
    [3, 2.1008, 0.904939],
    [4, 6.1608, 4.869072],
    [6, 20.2808, 29.977339],
  ];
  for (const [t, ev, ex] of expected) {
    const s = stateAt(cfg, t);
    assert.equal(s.stage, "sliding", `t=${t} 阶段`);
    assertNear(s.velocity.x, ev, `t=${t} 速度`, 1e-6);
    assertNear(s.position.x, ex, `t=${t} 位置`, 1e-6);
    assertNear(s.frictionMagnitude, 2.94, `t=${t} 动摩擦`);
    assertNear(
      s.acceleration.x,
      (2 * t - 2.94) / 1,
      `t=${t} 加速度`,
    );
    assert.ok(s.velocity.x >= 0, `t=${t} 速度非负`);
    assert.ok(near(tc, 1.96, TOL));
  }
});

// ---------- 事件测试（规格 9.3）----------

test("F2-1 SLIP_START 事件由解析式精确定位，非帧遍历", () => {
  const event = locateSlipStart(cfg);
  assert.equal(event.type, "SLIP_START");
  assertNear(event.time, 1.96, "事件时间");
  assertNear(event.thresholdForce, 3.92, "临界拉力");
  assertNear(event.maxStaticFriction, 3.92, "最大静摩擦");
  assertNear(event.kineticFriction, 2.94, "动摩擦");
});

test("F2-2 临界点三分支：t=tc-ε 静止 / t=tc 事件 / t=tc+ε 滑动", () => {
  const eps = 1e-4;
  const left = frameAtCase(generateResult(cfg), 1.96 - eps);
  const at = frameAtCase(generateResult(cfg), 1.96);
  const right = frameAtCase(generateResult(cfg), 1.96 + eps);

  assert.equal(left.stage, "static");
  assertNear(left.frictionMagnitude, 2 * (1.96 - eps), "左极限摩擦");
  assertNear(left.acceleration.x, 0, "左极限加速度");

  assert.equal(at.stage, "static");
  assert.equal(at.isEventBoundary, true);
  assertNear(at.frictionMagnitude, 3.92, "临界静摩擦");
  assertNear(at.acceleration.x, 0, "临界加速度取静止侧");
  assertNear(at.position.x, 0, "临界位置");
  assertNear(at.velocity.x, 0, "临界速度");
  assert.ok(at.slipRightLimit, "事件帧携带滑动右极限");
  assertNear(at.slipRightLimit.friction.magnitude, 2.94, "右极限摩擦");
  assertNear(at.slipRightLimit.acceleration.x, 0.98, "右极限加速度");

  assert.equal(right.stage, "sliding");
  assertNear(right.frictionMagnitude, 2.94, "右极限后摩擦");
  assertNear(right.acceleration.x, 2 * (1.96 + eps) - 2.94, "右极限后加速度");
});

// ---------- 帧数据与插值边界测试（规格 9.4 / 9.6）----------

test("F3-1 帧生成：361 采样帧 + 1 精确事件帧 = 362", () => {
  const result = generateResult(cfg);
  assert.equal(result.frames.length, 362);
  assert.equal(result.events.length, 1);
  const boundaries = result.frames.filter((f) => f.isEventBoundary);
  assert.equal(boundaries.length, 1);
  assertNear(boundaries[0].time, 1.96, "事件帧时间");
  assert.equal(boundaries[0].stage, "static");
});

test("F3-2 帧时间单调递增，事件帧严格位于采样帧之间", () => {
  const frames = generateFrames(cfg);
  for (let i = 1; i < frames.length; i += 1) {
    assert.ok(frames[i].time > frames[i - 1].time, `帧 ${i} 时间递增`);
  }
  const idx = frames.findIndex((f) => f.isEventBoundary);
  assertNear(frames[idx - 1].time, 1.95, "事件帧前一帧");
  assert.ok(frames[idx + 1].time > 1.96, "事件帧后一帧在 tc 之后");
});

test("F3-3 跨临界点查询不产生摩擦力/加速度平滑过渡", () => {
  const result = generateResult(cfg);
  const tBefore = 1.959;
  const afterTimes = [1.9601, 1.962, 1.97, 2.0];
  const before = frameAtCase(result, tBefore);
  assertNear(before.frictionMagnitude, 2 * tBefore, "临界前摩擦");
  for (const t of afterTimes) {
    const f = frameAtCase(result, t);
    assertNear(f.frictionMagnitude, 2.94, `t=${t} 摩擦为动摩擦`);
    assertNear(f.acceleration.x, 2 * t - 2.94, `t=${t} 加速度解析值`);
  }
  // 绝不允许出现 2.94 与 3.92 之间的中间值
  const boundary = frameAtCase(result, 1.96);
  assert.ok(
    near(boundary.frictionMagnitude, 3.92) || near(boundary.frictionMagnitude, 2.94),
    "临界摩擦只能是两侧值之一，不允许中间过渡值",
  );
});

test("F3-4 位置与速度在临界点连续", () => {
  const result = generateResult(cfg);
  const at = frameAtCase(result, 1.96);
  const after = frameAtCase(result, 1.96 + 1e-7);
  assertNear(after.position.x - at.position.x, 0, "位置连续", 1e-6);
  assertNear(after.velocity.x - at.velocity.x, 0, "速度连续", 1e-6);
});

test("F3-5 双向拖动：前→后、后→前均正确取侧", () => {
  const result = generateResult(cfg);
  const forward = frameAtCase(result, 2.5);
  assert.equal(forward.stage, "sliding");
  assertNear(forward.frictionMagnitude, 2.94, "拖动到后摩擦");
  const backward = frameAtCase(result, 1.5);
  assert.equal(backward.stage, "static");
  assertNear(backward.frictionMagnitude, 3.0, "反向拖动到前摩擦");
});

test("F3-6 精确跳转事件帧的帧索引", () => {
  const result = generateResult(cfg);
  const idx = frameIndexAtCase(result, 1.96);
  assert.ok(result.frames[idx].isEventBoundary, "索引指向事件帧");
  assertNear(result.frames[idx].time, 1.96, "事件帧时间精确");
});

// ---------- 播放控制测试（规格 9.6 / 12.4）----------

test("F4-1 播放控制：play/pause/reset/step/seek/seekToEvent", () => {
  const result = generateResult(cfg);
  const controller = new FrictionPlaybackController(result);
  assertNear(controller.duration, 6, "时长");
  assert.equal(controller.events.length, 1);

  controller.play();
  assert.equal(controller.isPlaying, true);
  controller.tick(0.5);
  assertNear(controller.snapshot().time, 0.5, "tick 时间");
  controller.pause();
  assert.equal(controller.isPlaying, false);

  controller.seekToEvent("SLIP_START");
  assertNear(controller.snapshot().time, 1.96, "事件跳转时间");
  assert.equal(controller.currentFrame().stage, "static", "事件跳转停在静止侧");
  assert.equal(controller.currentFrame().isEventBoundary, true);

  // step() 以当前帧索引为基准：事件帧（精确 tc=1.96）的下一帧是紧随其后的
  // 采样帧 118/60 ≈ 1.96667，只前进一帧，不经过时间网格二次取整。
  controller.step(1);
  assertNear(controller.snapshot().time, 118 / 60, "单步前进一帧", 1e-9);
  assert.equal(controller.currentFrame().stage, "sliding", "步进后进入滑动侧");
  controller.reset();
  assertNear(controller.snapshot().time, 0, "重置时间");
  assert.equal(controller.currentFrame().stage, "static");

  controller.setSpeed(0.5);
  assert.equal(controller.snapshot().speed, 0.5);
  assert.throws(() => controller.setSpeed(3), /播放速度只能是/);
});

test("F4-2 播放到终点自动停止", () => {
  const controller = new FrictionPlaybackController(generateResult(cfg));
  controller.play();
  controller.seek(5.99);
  controller.tick(0.1);
  assert.equal(controller.isPlaying, false);
  assertNear(controller.snapshot().time, 6, "停在终点");
});

// ---------- 异常参数测试（规格 9.5）----------

test("F5-1 非法参数被拒绝", () => {
  const bad: Array<[string, Partial<FrictionThresholdConfig>]> = [
    ["m <= 0", { mass: 0 }],
    ["g <= 0", { gravity: -1 }],
    ["μs < 0", { staticFrictionCoefficient: -0.1 }],
    ["μk < 0", { kineticFrictionCoefficient: -0.1 }],
    ["μk > μs", { kineticFrictionCoefficient: 0.5 }],
    ["μk = μs", { kineticFrictionCoefficient: 0.4 }],
    ["k <= 0", { forceGrowthRate: 0 }],
    ["endTime <= startTime", { endTime: 0 }],
    ["sampleInterval <= 0", { sampleInterval: 0 }],
    ["m = NaN", { mass: Number.NaN }],
    ["k = Infinity", { forceGrowthRate: Number.POSITIVE_INFINITY }],
    ["initialVelocity != 0", { initialVelocity: 1 }],
  ];
  for (const [label, patch] of bad) {
    assert.throws(
      () => validateFrictionConfig({ ...cfg, ...patch }),
      Error,
      label,
    );
  }
});

test("F5-2 合法配置通过校验", () => {
  assert.doesNotThrow(() => validateFrictionConfig(cfg));
});

// ---------- 回归：不触碰 PHYS-001 类型与 golden（规格 9.7 / 12.5）----------

test("F6-1 案例帧结构与旧 StageName/EventType 完全隔离", () => {
  const result = generateResult(cfg);
  const stages = new Set(result.frames.map((f) => f.stage));
  assert.deepEqual([...stages].sort(), ["sliding", "static"]);
  assert.equal(result.events[0].type, "SLIP_START");
  assert.equal(result.caseId, "PHYS-FRICTION-001");
});

// ---------- FIX-001：时间范围固定为 startTime=0 ----------

test("F7-1 FIX-001 时间范围与初始状态固定为 0", () => {
  assert.equal(cfg.startTime, 0);
  assert.equal(cfg.initialPosition, 0);
  assert.equal(cfg.initialVelocity, 0);
  const badRange: Array<[string, Partial<FrictionThresholdConfig>]> = [
    ["startTime != 0", { startTime: 0.5 }],
    ["initialPosition != 0", { initialPosition: 1 }],
    ["initialVelocity != 0", { initialVelocity: -1 }],
    ["sampleInterval > 时长", { sampleInterval: 7 }],
    ["endTime = NaN", { endTime: Number.NaN }],
  ];
  for (const [label, patch] of badRange) {
    assert.throws(
      () => validateFrictionConfig({ ...cfg, ...patch }),
      Error,
      label,
    );
  }
});

// ---------- FIX-002：单步基于帧索引 ----------

test("F7-2 FIX-002 初始状态连续单步前进，每次恰好前进一帧", () => {
  const result = generateResult(cfg);
  const controller = new FrictionPlaybackController(result);
  let index = controller.snapshot().frameIndex;
  assert.equal(index, 0);
  for (let i = 1; i <= 5; i += 1) {
    controller.step(1);
    const next = controller.snapshot().frameIndex;
    assert.equal(next - index, 1, `第 ${i} 次前进帧索引变化`);
    index = next;
  }
  assert.equal(controller.isPlaying, false);
});

test("F7-3 FIX-002 临界点之前单步进入精确事件帧", () => {
  const result = generateResult(cfg);
  const controller = new FrictionPlaybackController(result);
  controller.seek(1.95);
  const before = controller.snapshot().frameIndex;
  controller.step(1);
  const after = controller.snapshot().frameIndex;
  assert.equal(after - before, 1, "临界前一帧只前进一帧");
  assert.equal(result.frames[after].isEventBoundary, true, "到达事件帧");
  assertNear(controller.snapshot().time, 1.96, "事件帧时间");
});

test("F7-4 FIX-002 跳转临界事件后单步只前进一帧", () => {
  const result = generateResult(cfg);
  const controller = new FrictionPlaybackController(result);
  controller.seekToEvent("SLIP_START");
  const at = controller.snapshot().frameIndex;
  assert.equal(result.frames[at].isEventBoundary, true);
  controller.step(1);
  const after = controller.snapshot().frameIndex;
  assert.equal(after - at, 1, "事件帧后只前进一帧，不跳帧");
  assertNear(controller.snapshot().time, 118 / 60, "目标为紧随事件后的采样帧", 1e-9);
  assert.equal(controller.currentFrame().stage, "sliding");
});

test("F7-5 FIX-002 临界点之后单步与反向单步均为一帧", () => {
  const result = generateResult(cfg);
  const controller = new FrictionPlaybackController(result);
  controller.seek(2.0);
  const base = controller.snapshot().frameIndex;
  controller.step(1);
  assert.equal(controller.snapshot().frameIndex - base, 1, "临界后前进一帧");
  controller.step(-1);
  assert.equal(controller.snapshot().frameIndex, base, "反向回到原帧");
  controller.step(-1);
  assert.equal(controller.snapshot().frameIndex, base - 1, "反向再退一帧");
});

test("F7-6 FIX-002 终点单步被钳制，起点反向被钳制", () => {
  const result = generateResult(cfg);
  const controller = new FrictionPlaybackController(result);
  controller.seek(result.meta.duration);
  const last = controller.snapshot().frameIndex;
  controller.step(1);
  assert.equal(controller.snapshot().frameIndex, last, "终点前进不越界");
  assertNear(controller.snapshot().time, 6, "终点时间");
  controller.step(-1);
  assert.equal(controller.snapshot().frameIndex, last - 1, "终点可后退一帧");
  controller.seek(0);
  controller.step(-1);
  assert.equal(controller.snapshot().frameIndex, 0, "起点后退不越界");
});

// ---------- FIX-003：力箭头统一比例尺 ----------

test("F7-7 FIX-003 同一帧所有力共用比例系数，大小关系不被截断破坏", () => {
  const result = generateResult(cfg);
  const view = {
    scale: 1,
    originPx: { x: 0, y: 0 },
    groundY: 0,
    toScreen: (p: { x: number; y: number }) => ({ x: p.x, y: p.y }),
  };
  const late = frameAtCase(result, 6); // 拉力 12N，重力 9.8N，动摩擦 2.94N
  const scale = computeFrameForceScale(late);
  const arrows = buildFrictionArrows(view, late);
  const len = (label: string): number => {
    const a = arrows.find((item) => item.label === label);
    assert.ok(a, `存在 ${label} 箭头`);
    return Math.hypot(a!.to.x - a!.from.x, a!.to.y - a!.from.y);
  };
  const ratio = (label: string): number => len(label) / (arrows.find((a) => a.label === label)!.magnitude);
  for (const a of arrows) {
    assertNear(
      Math.hypot(a.to.x - a.from.x, a.to.y - a.from.y) / a.magnitude,
      scale,
      `${a.label} 使用统一比例`,
      1e-9,
    );
  }
  assert.ok(len("F") > len("mg"), "12N 拉力箭头长于 9.8N 重力箭头");
  assert.ok(len("mg") > len("fk"), "9.8N 重力箭头长于 2.94N 动摩擦箭头");
  assertNear(ratio("F"), ratio("mg"), "拉力与重力比例系数一致");
});

test("F7-8 FIX-003 临界前后摩擦力箭头长度反映 3.92N→2.94N 跳变", () => {
  const result = generateResult(cfg);
  const view = {
    scale: 1,
    originPx: { x: 0, y: 0 },
    groundY: 0,
    toScreen: (p: { x: number; y: number }) => ({ x: p.x, y: p.y }),
  };
  const at = frameAtCase(result, 1.96);
  const lenOf = (frame: typeof at, label: string): number => {
    const a = buildFrictionArrows(view, frame).find((item) => item.label === label);
    assert.ok(a);
    return Math.hypot(a!.to.x - a!.from.x, a!.to.y - a!.from.y);
  };
  assert.equal(at.frictionForce.type, "static");
  assertNear(at.frictionMagnitude, 3.92, "临界静摩擦");
  const staticLen = lenOf(at, "fs");
  const right = at.slipRightLimit!;
  const rightFrame = { ...at, frictionForce: right.friction, frictionMagnitude: right.friction.magnitude };
  assertNear(right.friction.magnitude, 2.94, "右极限动摩擦");
  const kineticLen = lenOf(rightFrame, "fk");
  assert.ok(staticLen > kineticLen, "静摩擦 3.92N 箭头长于动摩擦 2.94N 箭头");
});

// ---------- FIX-004：事件视觉语义 ----------

test("F7-9 FIX-004 事件注记声明时间刻度语义，不暗示空间障碍", () => {
  const event = locateSlipStart(cfg);
  const note = frictionEventAnnotation(event);
  assert.match(note.primary, /时间轴事件/);
  assert.match(note.primary, /1\.960 s/);
  assert.match(note.secondary, /不是空间障碍/);
  assert.match(note.secondary, /物体位置/);
});

// ---------- FIX-005：边界帧生成 ----------

test("F7-10 FIX-005 临界时间恰好落在采样网格时不产生重复事件帧", () => {
  const onGrid: FrictionThresholdConfig = { ...cfg, forceGrowthRate: 1.96 }; // tc = 3.92 / 1.96 = 2.0 = 120/60
  const result = generateResult(onGrid);
  assertNear(result.derived.criticalTime, 2.0, "tc 落在网格");
  const boundaries = result.frames.filter((f) => f.isEventBoundary);
  assert.equal(boundaries.length, 1, "只有一个事件帧");
  assertNear(boundaries[0].time, 2.0, "事件帧位于 tc");
  const times = result.frames.map((f) => f.time);
  assert.equal(new Set(times.map((t) => t.toFixed(9))).size, times.length, "帧时间无重复");
  assert.equal(result.frames.length, 361, "命中采样帧时替换而非追加");
});

test("F7-11 FIX-005 临界时间等于模拟结束时间时事件帧为末帧", () => {
  const tc = deriveFriction(cfg).criticalTime;
  const atEnd: FrictionThresholdConfig = { ...cfg, endTime: tc };
  const result = generateResult(atEnd);
  assertNear(result.events[0].time, result.config.endTime, "tc 等于 endTime");
  const last = result.frames[result.frames.length - 1];
  assert.equal(last.isEventBoundary, true, "末帧为事件帧");
  assertNear(last.time, tc, "末帧时间等于 tc");
  assert.equal(result.frames.filter((f) => f.isEventBoundary).length, 1, "事件帧不重复");
  const controller = new FrictionPlaybackController(result);
  controller.seekToEvent("SLIP_START");
  assertNear(controller.snapshot().time, tc, "可跳转到末帧事件");
  controller.step(1);
  assertNear(controller.snapshot().time, tc, "末帧前进被钳制");
});
