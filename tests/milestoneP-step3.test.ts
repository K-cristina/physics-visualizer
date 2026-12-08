import assert from "node:assert/strict";
import test from "node:test";
import { runModelConfigSimulation } from "../src/model/simulator.js";
import {
  RuleProblemParser,
  buildSceneConfig,
  solveTargets,
} from "../src/problem/index.js";
import {
  modelFrameAt,
  modelFrameIndexAt,
  modelDuration,
  snapshotModelFrame,
} from "../src/render/modelFrame.js";
import { ModelPlaybackController } from "../src/render/modelPlayback.js";
import {
  DEFAULT_MODEL_LAYERS,
  buildModelArrows,
  buildModelTrail,
  buildModelViewTransform,
} from "../src/render/modelScene.js";

const GAOKAO_TEXT =
  "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8\\mathrm{m}，小球初速度 v_0=2\\mathrm{m/s}，不计空气阻力，g=10\\mathrm{m/s^2}。求：（1）小球在空中运动的时间；（2）小球落地点到抛出点的水平距离；（3）小球落地瞬间的速度大小。";

const CANVAS = { width: 960, height: 520 };

const parser = new RuleProblemParser();
const ir = await parser.parse({ questionId: "PHYS-002", text: GAOKAO_TEXT });
const config = buildSceneConfig(ir);
const result = runModelConfigSimulation(config, { dt: 0.001 });
const controller = new ModelPlaybackController(result);
const view = buildModelViewTransform(config, result, CANVAS);

function close(actual: number, expected: number, tol: number, label: string): void {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${label}: 期望 ${expected}，实际 ${actual}，误差 ${Math.abs(actual - expected)}`,
  );
}

test("P3-1 模型帧插值：端点命中、中点线性", () => {
  const first = modelFrameAt(result, 0);
  assert.deepEqual(first.position, result.frames[0].body.position);
  assert.equal(first.stageId, "projectile");

  const lastTime = modelDuration(result);
  const last = modelFrameAt(result, lastTime);
  assert.deepEqual(last.position, result.frames[result.frames.length - 1].body.position);
  assert.equal(last.stageId, "landed");

  const i = 100;
  const a = result.frames[i];
  const b = result.frames[i + 1];
  const mid = (a.time + b.time) / 2;
  const frame = modelFrameAt(result, mid);
  close(
    frame.position.x,
    (a.body.position.x + b.body.position.x) / 2,
    1e-9,
    "插值位置.x",
  );
  close(
    frame.velocity.y,
    (a.body.velocity.y + b.body.velocity.y) / 2,
    1e-9,
    "插值速度.y",
  );
  assert.equal(modelFrameIndexAt(result, mid), i);
  console.log(`  [P3-1] t=${mid.toFixed(6)} 落在帧 ${i}/${i + 1}，插值正确`);
});

test("P3-2 事件时刻可精确回放，位置与速度一致", () => {
  const landing = result.events[0];
  const frame = modelFrameAt(result, landing.time);
  close(frame.position.x, landing.position.x, 1e-12, "事件位置.x");
  close(frame.position.y, landing.position.y, 1e-12, "事件位置.y");
  close(frame.velocity.x, landing.velocity.x, 1e-12, "事件速度.x");
  close(frame.velocity.y, landing.velocity.y, 1e-12, "事件速度.y");
  console.log(
    `  [P3-2] LANDING@${landing.time.toFixed(6)}s P=(${frame.position.x.toFixed(6)}, ${frame.position.y.toFixed(6)})`,
  );
});

test("P3-3 播放控制：逐帧、拖动、倍速、跳到事件", () => {
  controller.reset();
  controller.step(1);
  close(controller.snapshot().time, result.meta.dt, 1e-12, "下一帧");
  controller.step(-1);
  close(controller.snapshot().time, 0, 1e-12, "上一帧");

  controller.seek(-5);
  close(controller.snapshot().time, 0, 1e-12, "下界");
  controller.seek(999);
  close(controller.snapshot().time, controller.duration, 1e-12, "上界");

  controller.reset();
  controller.setSpeed(2);
  controller.play();
  controller.tick(0.1);
  close(controller.snapshot().time, 0.2, 1e-9, "2 倍速");
  controller.pause();
  controller.tick(0.1);
  close(controller.snapshot().time, 0.2, 1e-9, "暂停不前进");
  assert.throws(() => controller.setSpeed(3), /播放速度/);

  controller.seekToEvent("LANDING");
  const snap = controller.snapshot();
  assert.equal(snap.playing, false);
  close(snap.time, result.events[0].time, 1e-12, "事件时刻");
  assert.equal(snap.frame.stageId, "landed");
  console.log(`  [P3-3] seekToEvent(LANDING) → t=${snap.time.toFixed(6)}s stage=${snap.frame.stageId}`);
});

test("P3-4 视图自动适配：全部帧与事件都落在画布内", () => {
  assert.ok(view.scale > 0, "scale 必须为正");

  for (const frame of result.frames) {
    const p = view.toScreen(frame.body.position);
    assert.ok(p.x >= 0 && p.x <= CANVAS.width, `帧 x 越界 ${p.x}`);
    assert.ok(p.y >= 0 && p.y <= CANVAS.height, `帧 y 越界 ${p.y}`);
  }
  for (const event of result.events) {
    const p = view.toScreen(event.position);
    assert.ok(p.x >= 0 && p.x <= CANVAS.width, `事件 x 越界 ${p.x}`);
    assert.ok(p.y >= 0 && p.y <= CANVAS.height, `事件 y 越界 ${p.y}`);
  }

  const ground = view.toScreen({ x: 0, y: config.environment.groundY });
  assert.ok(ground.y >= 0 && ground.y <= CANVAS.height, `地面越界 ${ground.y}`);
  console.log(
    `  [P3-4] scale=${view.scale.toFixed(2)} px/m，帧与事件全部在 ${CANVAS.width}×${CANVAS.height} 内`,
  );
});

test("P3-5 视图坐标方向正确：y 向上、x 向右", () => {
  const origin = view.toScreen({ x: 0, y: 0 });
  const up = view.toScreen({ x: 0, y: 1 });
  const right = view.toScreen({ x: 1, y: 0 });

  assert.ok(up.y < origin.y, "世界 y 增大应使屏幕 y 减小");
  assert.ok(right.x > origin.x, "世界 x 增大应使屏幕 x 增大");
  close(up.x, origin.x, 1e-9, "y 轴竖直");
  close(right.y, origin.y, 1e-9, "x 轴水平");
  console.log("  [P3-5] 世界 y 向上 / x 向右，屏幕映射正确");
});

test("P3-6 矢量箭头：标签、方向与长度", () => {
  const frame = snapshotModelFrame(result.frames[0]);
  const arrows = buildModelArrows(view, frame, DEFAULT_MODEL_LAYERS);
  assert.deepEqual(
    arrows.map((a) => a.label),
    ["v", "a", "mg"],
  );

  const [velocity, acceleration, gravity] = arrows;
  assert.ok(velocity.to.x > velocity.from.x, "初速度应指向右");
  close(velocity.to.y, velocity.from.y, 1e-9, "初速度水平");
  close(
    Math.hypot(velocity.to.x - velocity.from.x, velocity.to.y - velocity.from.y),
    24,
    1e-9,
    "速度箭头长度 = |v0| × 12",
  );
  assert.ok(acceleration.to.y > acceleration.from.y, "加速度应指向屏幕下方");
  assert.ok(gravity.to.y > gravity.from.y, "重力应指向屏幕下方");
  console.log(`  [P3-6] 箭头 ${arrows.map((a) => a.label).join("/")}，v→右，a/mg→下`);
});

test("P3-7 图层开关与零矢量不绘制", () => {
  const frame = snapshotModelFrame(result.frames[0]);
  const onlyVelocity = buildModelArrows(view, frame, {
    trail: false,
    velocity: true,
    acceleration: false,
    forces: false,
  });
  assert.deepEqual(onlyVelocity.map((a) => a.label), ["v"]);

  const none = buildModelArrows(view, frame, {
    trail: false,
    velocity: false,
    acceleration: false,
    forces: false,
  });
  assert.equal(none.length, 0);

  const zero = buildModelArrows(
    view,
    { ...frame, velocity: { x: 0, y: 0 }, acceleration: { x: 0, y: 0 }, forces: {} },
    DEFAULT_MODEL_LAYERS,
  );
  assert.equal(zero.length, 0, "零矢量不应产生箭头");
  console.log("  [P3-7] 图层开关生效，零矢量跳过");
});

test("P3-8 轨迹点数与当前帧一致", () => {
  const index = 120;
  const trail = buildModelTrail(view, result, index);
  assert.equal(trail.length, index + 1);
  assert.deepEqual(trail[trail.length - 1], view.toScreen(result.frames[index].body.position));
  console.log(`  [P3-8] 轨迹点数 = ${trail.length}，末端与第 ${index} 帧一致`);
});

test("P3-9 事件表数据：坐标与 |a| 全部来自引擎", () => {
  const answers = solveTargets(ir, config.outputs ?? [], result);
  assert.equal(answers.length, 3);

  const landing = result.events[0];
  const frame = result.frames.find((f) => Math.abs(f.time - landing.time) < 1e-12);
  assert.ok(frame, "事件必须有同刻帧");

  const accel = Math.hypot(frame!.body.acceleration.x, frame!.body.acceleration.y);
  close(accel, 10, 1e-9, "抛体阶段 |a| = g");

  close(landing.position.y, config.environment.groundY, 1e-9, "落地 y = groundY");
  close(landing.position.x, answers[1].value, 1e-9, "落地 x = 水平距离答案");
  close(landing.time, answers[0].value, 1e-9, "落地 t = 时间答案");
  console.log(
    `  [P3-9] 落地 (${landing.position.x.toFixed(6)}, ${landing.position.y.toFixed(6)})，|a|=${accel.toFixed(6)}`,
  );
});

test("P3-10 空结果场景不抛错（视图最小跨度保护）", () => {
  const singleFrame = {
    frames: [
      {
        time: 0,
        body: {
          id: "ball_001",
          mass: 1,
          position: { x: 0, y: 0 },
          velocity: { x: 0, y: 0 },
          acceleration: { x: 0, y: 0 },
        },
        stageId: "projectile",
        q: {},
        activeConstraints: [],
        forces: {},
        scalars: {},
      },
    ],
    events: [],
    meta: { dt: 0.001, duration: 0, solver: "test", tolerance: {} },
  };

  const degenerate = buildModelViewTransform(config, singleFrame, CANVAS);
  assert.ok(Number.isFinite(degenerate.scale), "scale 必须有限");
  assert.ok(degenerate.scale > 0, "scale 必须为正");
  const p = degenerate.toScreen({ x: 0, y: 0 });
  assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), "屏幕坐标必须有限");
  console.log(`  [P3-10] 退化场景 scale=${degenerate.scale.toFixed(2)}，无 Infinity`);
});
