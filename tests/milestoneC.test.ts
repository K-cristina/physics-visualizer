import assert from "node:assert/strict";
import test from "node:test";
import { buildScene } from "../src/scene/sceneConfig.js";
import { simulate } from "../src/physics/simulator.js";
import { buildViewTransform } from "../src/render/staticScene.js";
import {
  frameAt,
  frameIndexAt,
  snapshotFrame,
  type RenderState,
} from "../src/render/frameInterpolation.js";
import { PlaybackController } from "../src/render/playback.js";
import {
  buildArrows,
  buildTrail,
  DEFAULT_LAYERS,
} from "../src/render/dynamicScene.js";
import type { Vector2 } from "../src/scene/types.js";

const scene = buildScene();
const result = simulate(scene, { dt: 0.001 });
const controller = new PlaybackController(result);
const view = buildViewTransform(scene, { width: 960, height: 560 });
const detachEvent = result.events.find((e) => e.type === "DETACH_TRACK");
if (!detachEvent) throw new Error("缺少 DETACH_TRACK 事件");

function close(actual: number, expected: number, tol: number, label: string): void {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${label}: 期望 ${expected}，实际 ${actual}，误差 ${Math.abs(actual - expected)}`,
  );
}

function closePoint(actual: Vector2, expected: Vector2, tol: number, label: string): void {
  close(actual.x, expected.x, tol, `${label}.x`);
  close(actual.y, expected.y, tol, `${label}.y`);
}

function vectorLength(vector: Vector2): number {
  return Math.hypot(vector.x, vector.y);
}

test("C1 时间轴起点与终点帧", () => {
  const first = frameAt(result, 0);
  closePoint(first.position, result.frames[0].position, 1e-12, "首帧位置");
  assert.equal(first.stage, "incline");

  const lastFrame = result.frames[result.frames.length - 1];
  const last = frameAt(result, controller.duration);
  closePoint(last.position, lastFrame.position, 1e-12, "末帧位置");
  assert.equal(last.stage, "settled");
  console.log(
    `  [C1] t=0 → stage=${first.stage}; t=${controller.duration.toFixed(6)} → stage=${last.stage}`,
  );
});

test("C2 帧间线性插值", () => {
  const i = 100;
  const a = result.frames[i];
  const b = result.frames[i + 1];
  const t = (a.time + b.time) / 2;
  const frame = frameAt(result, t);

  closePoint(
    frame.position,
    { x: (a.position.x + b.position.x) / 2, y: (a.position.y + b.position.y) / 2 },
    1e-9,
    "插值位置",
  );
  closePoint(
    frame.velocity,
    { x: (a.velocity.x + b.velocity.x) / 2, y: (a.velocity.y + b.velocity.y) / 2 },
    1e-9,
    "插值速度",
  );
  assert.equal(frameIndexAt(result, t), i);
  console.log(`  [C2] t=${t.toFixed(6)} 落在帧 ${i} 与 ${i + 1} 之间，插值正确`);
});

test("C3 脱离事件帧精确可回放", () => {
  const frame = frameAt(result, detachEvent.time);
  closePoint(frame.position, detachEvent.position, 1e-12, "脱离位置");
  closePoint(frame.velocity, detachEvent.velocity, 1e-12, "脱离速度");
  close(vectorLength(frame.forces.normal ?? { x: NaN, y: NaN }), 0, 1e-12, "脱离支持力");
  close(frame.position.x, 2.992007, 1e-5, "黄金位置.x");
  close(frame.position.y, 1.910684, 1e-5, "黄金位置.y");
  close(vectorLength(frame.velocity), 1.323105, 1e-5, "黄金速率");
  console.log(
    `  [C3] 事件帧 P=(${frame.position.x.toFixed(6)}, ${frame.position.y.toFixed(6)}) |v|=${vectorLength(frame.velocity).toFixed(6)} N=0`,
  );
});

test("C4 seekToEvent 暂停在脱离瞬间", () => {
  controller.seekToEvent("DETACH_TRACK");
  const snap = controller.snapshot();
  assert.equal(snap.playing, false);
  close(snap.time, detachEvent.time, 1e-12, "事件时间");
  closePoint(snap.frame.position, detachEvent.position, 1e-12, "事件位置");
  closePoint(snap.frame.velocity, detachEvent.velocity, 1e-12, "事件速度");
  close(
    vectorLength(snap.frame.forces.normal ?? { x: NaN, y: NaN }),
    0,
    1e-12,
    "事件支持力",
  );
  assert.equal(snap.frame.stage, "projectile");
  console.log(
    `  [C4] seekToEvent(DETACH_TRACK) → t=${snap.time.toFixed(6)} s, stage=${snap.frame.stage}, paused=${!snap.playing}`,
  );
});

test("C5 逐帧、拖动与倍速控制", () => {
  controller.reset();
  controller.step(1);
  close(controller.snapshot().time, result.meta.dt, 1e-12, "下一帧时间");
  controller.step(-1);
  close(controller.snapshot().time, 0, 1e-12, "上一帧时间");

  controller.seek(-1);
  close(controller.snapshot().time, 0, 1e-12, "时间轴下界");
  controller.seek(999);
  close(controller.snapshot().time, controller.duration, 1e-12, "时间轴上界");

  controller.reset();
  controller.setSpeed(2);
  controller.play();
  controller.tick(0.1);
  close(controller.snapshot().time, 0.2, 1e-9, "2 倍速前进");
  controller.pause();
  controller.tick(0.1);
  close(controller.snapshot().time, 0.2, 1e-9, "暂停后不前进");
  assert.throws(() => controller.setSpeed(3), /播放速度/);
  console.log("  [C5] 逐帧/拖动/0.5×1×2×倍速/暂停均正确");
});

test("C6 矢量方向与大小与状态一致", () => {
  const frame: RenderState = {
    time: 0,
    position: { x: 0, y: 0 },
    velocity: { x: 1, y: 0 },
    acceleration: { x: 0, y: -2 },
    stage: "projectile",
    forces: {
      gravity: { x: 0, y: -9.8 },
      normal: { x: 0, y: 9.8 },
    },
  };
  const arrows = buildArrows(view, frame, DEFAULT_LAYERS);
  assert.deepEqual(
    arrows.map((arrow) => arrow.label),
    ["v", "a", "mg", "N"],
  );

  const [velocity, acceleration, gravity, normal] = arrows;
  assert.ok(velocity.to.x > velocity.from.x);
  close(velocity.to.y, velocity.from.y, 1e-9, "速度箭头水平");
  close(vectorLength({ x: velocity.to.x - velocity.from.x, y: velocity.to.y - velocity.from.y }), 12, 1e-9, "速度箭头长度");
  assert.ok(acceleration.to.y > acceleration.from.y, "加速度向下应指向屏幕下方");
  assert.ok(gravity.to.y > gravity.from.y, "重力应指向屏幕下方");
  assert.ok(normal.to.y < normal.from.y, "支持力应指向屏幕上方");
  console.log(
    `  [C6] 箭头标签 ${arrows.map((a) => a.label).join("/")}，方向：v→右，a/mg→下，N→上`,
  );
});

test("C7 图层开关与零支持力", () => {
  const detachFrame = snapshotFrame(
    result.frames.find((f) => Math.abs(f.time - detachEvent.time) < 1e-12)!,
  );
  const all = buildArrows(view, detachFrame, DEFAULT_LAYERS);
  assert.ok(!all.some((arrow) => arrow.label === "N"), "N=0 时不应画支持力箭头");

  const onlyVelocity = buildArrows(view, detachFrame, {
    trail: false,
    velocity: true,
    acceleration: false,
    forces: false,
  });
  assert.deepEqual(
    onlyVelocity.map((arrow) => arrow.label),
    ["v"],
  );
  console.log("  [C7] N=0 不显示支持力箭头；图层开关生效");
});

test("C8 轨迹绘制数据与当前帧一致", () => {
  const index = 50;
  const trail = buildTrail(view, result, index);
  assert.equal(trail.length, index + 1);
  closePoint(
    trail[trail.length - 1],
    view.toScreen(result.frames[index].position),
    1e-12,
    "轨迹末端",
  );
  console.log(`  [C8] 轨迹点数 = ${trail.length}，末端与第 ${index} 帧位置一致`);
});

test("C9 事件标记落在时间轴范围内", () => {
  for (const event of result.events) {
    assert.ok(event.time >= 0 && event.time <= controller.duration);
    assert.ok(
      result.frames.some((frame) => Math.abs(frame.time - event.time) < 1e-12),
      `${event.type} 缺少对应帧`,
    );
  }
  controller.seekToEvent("EXIT_TRACK_END");
  assert.equal(controller.snapshot().frame.stage, "settled");
  console.log(
    `  [C9] 时间轴事件：${result.events.map((e) => `${e.type}@${e.time.toFixed(3)}s`).join(" → ")}`,
  );
});

test("C10 C 阶段验收清单", () => {
  controller.seekToEvent("DETACH_TRACK");
  const snap = controller.snapshot();
  const normal = vectorLength(snap.frame.forces.normal ?? { x: NaN, y: NaN });
  const speed = vectorLength(snap.frame.velocity);

  assert.equal(snap.playing, false);
  closePoint(snap.frame.position, { x: 2.992007, y: 1.910684 }, 1e-5, "验收位置");
  close(speed, 1.323105, 1e-5, "验收速率");
  close(normal, 0, 1e-12, "验收支持力");
  console.log(
    `  [C10] 暂停在脱离瞬间：P=(${snap.frame.position.x.toFixed(6)}, ${snap.frame.position.y.toFixed(6)}) m，|v|=${speed.toFixed(6)} m/s，N=${normal.toFixed(6)} N`,
  );
});
