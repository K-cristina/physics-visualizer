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

/* ---------- P3-11 起：新渲染管线对 PHYS-001 的回归比对 ---------- */

import { buildScene } from "../src/scene/sceneConfig.js";
import { simulate } from "../src/physics/simulator.js";
import { legacySceneToModelConfig } from "../src/model/adapters.js";

const phys001Scene = buildScene();
const phys001Legacy = simulate(phys001Scene, { dt: 0.001 });
const phys001Config = legacySceneToModelConfig(phys001Scene);
const phys001Modern = runModelConfigSimulation(phys001Config, { dt: 0.001 });

test("P3-11 新管线重跑 PHYS-001：帧数与事件数与 legacy 完全一致", () => {
  assert.equal(phys001Modern.frames.length, phys001Legacy.frames.length);
  assert.equal(phys001Modern.events.length, phys001Legacy.events.length);
  assert.equal(phys001Modern.frames.length, 3336);
  assert.equal(phys001Modern.events.length, 4);
  console.log(
    `  [P3-11] frames=${phys001Modern.frames.length} events=${phys001Modern.events.length}，与 legacy 一致`,
  );
});

test("P3-12 新管线重跑 PHYS-001：时间/位置/速度逐帧偏差为 0", () => {
  let maxTime = 0;
  let maxPos = 0;
  let maxVel = 0;

  for (let i = 0; i < phys001Legacy.frames.length; i += 1) {
    const a = phys001Legacy.frames[i];
    const b = phys001Modern.frames[i];
    maxTime = Math.max(maxTime, Math.abs(a.time - b.time));
    maxPos = Math.max(
      maxPos,
      Math.abs(a.position.x - b.body.position.x),
      Math.abs(a.position.y - b.body.position.y),
    );
    maxVel = Math.max(
      maxVel,
      Math.abs(a.velocity.x - b.body.velocity.x),
      Math.abs(a.velocity.y - b.body.velocity.y),
    );
  }

  assert.equal(maxTime, 0, `时间偏差 ${maxTime}`);
  assert.equal(maxPos, 0, `位置偏差 ${maxPos}`);
  assert.equal(maxVel, 0, `速度偏差 ${maxVel}`);
  console.log(
    `  [P3-12] 逐帧最大偏差：t=${maxTime} pos=${maxPos} vel=${maxVel}`,
  );
});

test("P3-12b 加速度仅在初始帧不同：legacy 为 0，新管线给出真实值", () => {
  // legacy initialModelState 把初始加速度硬置为 (0,0)，这是已知瑕疵；
  // 新管线用运动模型以 h=0 走一步，初始帧就带正确加速度。
  let maxAccFromSecond = 0;
  for (let i = 1; i < phys001Legacy.frames.length; i += 1) {
    const a = phys001Legacy.frames[i];
    const b = phys001Modern.frames[i];
    maxAccFromSecond = Math.max(
      maxAccFromSecond,
      Math.abs(a.acceleration.x - b.body.acceleration.x),
      Math.abs(a.acceleration.y - b.body.acceleration.y),
    );
  }
  assert.equal(maxAccFromSecond, 0, `第 1 帧起加速度偏差 ${maxAccFromSecond}`);

  const legacy0 = phys001Legacy.frames[0].acceleration;
  assert.deepEqual(legacy0, { x: 0, y: 0 }, "legacy 初始加速度应为 0");

  const modern0 = phys001Modern.frames[0].body.acceleration;
  const magnitude = Math.hypot(modern0.x, modern0.y);
  // 斜面 30°、无摩擦：|a| = g·sinθ = 9.8 × 0.5
  close(magnitude, 4.9, 1e-9, "新管线初始 |a| = g·sin30°");
  console.log(
    `  [P3-12b] 初始帧 legacy |a|=0，新管线 |a|=${magnitude.toFixed(6)}（g·sin30°），第 1 帧起完全一致`,
  );
});

test("P3-13 新管线重跑 PHYS-001：初始帧受力记录完整（含 N 与 f）", () => {
  const modern0 = phys001Modern.frames[0];
  const legacy0 = phys001Legacy.frames[0];

  assert.deepEqual(modern0.forces, legacy0.forces);
  assert.ok(modern0.forces.normal, "初始帧必须有支持力，否则 t=0 不显示 N 箭头");
  assert.ok(modern0.forces.friction, "初始帧必须有摩擦力记录");
  console.log(
    `  [P3-13] 初始帧受力键：${Object.keys(modern0.forces).join("/")}`,
  );
});

test("P3-14 新管线重跑 PHYS-001：四个事件时刻与阶段序列一致", () => {
  const legacyEvents = phys001Legacy.events.map((e) => [e.type, e.time]);
  const modernEvents = phys001Modern.events.map((e) => [e.type, e.time]);
  assert.deepEqual(modernEvents, legacyEvents);

  assert.deepEqual(
    phys001Modern.events.map((e) => e.type),
    ["ENTER_CIRCULAR_TRACK", "DETACH_TRACK", "RECONTACT_TRACK", "EXIT_TRACK_END"],
  );

  const stages = phys001Modern.frames
    .map((f) => f.stageId)
    .filter((value, index, array) => array.indexOf(value) === index);
  assert.deepEqual(stages, ["incline", "circular", "projectile", "settled"]);
  console.log(
    `  [P3-14] ${modernEvents.map(([t, time]) => `${t}@${(time as number).toFixed(6)}`).join(" → ")}`,
  );
});

test("P3-15 新管线重跑 PHYS-001：视图覆盖斜面、圆弧与全部事件", () => {
  const physView = buildModelViewTransform(phys001Config, phys001Modern, CANVAS);
  assert.ok(physView.scale > 0);

  for (const frame of phys001Modern.frames) {
    const p = physView.toScreen(frame.body.position);
    assert.ok(p.x >= -1 && p.x <= CANVAS.width + 1, `帧 x 越界 ${p.x}`);
    assert.ok(p.y >= -1 && p.y <= CANVAS.height + 1, `帧 y 越界 ${p.y}`);
  }

  const line = phys001Config.geometry.find((g) => g.kind === "line");
  assert.ok(line && line.kind === "line", "PHYS-001 必须有斜面几何");
  const circle = phys001Config.geometry.find((g) => g.kind === "circle");
  assert.ok(circle && circle.kind === "circle", "PHYS-001 必须有圆弧几何");

  const center = physView.toScreen(circle.center);
  assert.ok(center.x >= 0 && center.x <= CANVAS.width, `圆心 x 越界 ${center.x}`);
  assert.ok(center.y >= 0 && center.y <= CANVAS.height, `圆心 y 越界 ${center.y}`);
  console.log(
    `  [P3-15] scale=${physView.scale.toFixed(2)} px/m，斜面+圆弧+${phys001Modern.events.length} 事件均在画布内`,
  );
});

test("P3-16 新管线重跑 PHYS-001：播放控制可定位四个事件", () => {
  const physController = new ModelPlaybackController(phys001Modern);
  assert.ok(Math.abs(physController.duration - 3.332974) < 1e-5);

  for (const event of phys001Modern.events) {
    physController.seekToEvent(event.type);
    const snap = physController.snapshot();
    assert.equal(snap.playing, false);
    close(snap.time, event.time, 1e-12, `${event.type} 时刻`);
    close(snap.frame.position.x, event.position.x, 1e-12, `${event.type} 位置.x`);
    close(snap.frame.position.y, event.position.y, 1e-12, `${event.type} 位置.y`);
  }
  console.log(`  [P3-16] duration=${physController.duration.toFixed(6)}s，四事件均可精确跳转`);
});

test("P3-17 新管线重跑 PHYS-001：脱离瞬间支持力为零、撞回后法向速度归零", () => {
  const detach = phys001Modern.events.find((e) => e.type === "DETACH_TRACK");
  assert.ok(detach, "缺少 DETACH_TRACK");

  const detachFrame = modelFrameAt(phys001Modern, detach!.time);
  const normal = detachFrame.forces.normal
    ? Math.hypot(detachFrame.forces.normal.x, detachFrame.forces.normal.y)
    : 0;
  close(normal, 0, 1e-9, "脱离瞬间 N");
  close(detachFrame.position.x, 2.992007, 1e-5, "脱离位置.x");
  close(detachFrame.position.y, 1.910684, 1e-5, "脱离位置.y");
  close(
    Math.hypot(detachFrame.velocity.x, detachFrame.velocity.y),
    1.323105,
    1e-5,
    "脱离速率",
  );

  const recontact = phys001Modern.events.find((e) => e.type === "RECONTACT_TRACK");
  assert.ok(recontact, "缺少 RECONTACT_TRACK");
  const recontactFrame = modelFrameAt(phys001Modern, recontact!.time);
  assert.ok(recontactFrame.stageId === "circular", "撞回后应回到圆弧阶段");
  console.log(
    `  [P3-17] 脱离 P=(${detachFrame.position.x.toFixed(6)}, ${detachFrame.position.y.toFixed(6)}) N=${normal.toFixed(9)}；撞回后 stage=${recontactFrame.stageId}`,
  );
});

test("P3-18 新管线视图为等距映射：几何不变形、方向不翻转", () => {
  const physView = buildModelViewTransform(phys001Config, phys001Modern, CANVAS);
  const scale = physView.scale;

  const pi = phys001Scene.derived.inclineStart;
  const p0 = phys001Scene.derived.inclineEnd;
  const center = phys001Scene.circularTrack.center;

  // 世界距离 × scale 应等于屏幕距离（等距，圆弧不会被压成椭圆）
  const worldGap = Math.hypot(p0.x - pi.x, p0.y - pi.y);
  const a = physView.toScreen(pi);
  const b = physView.toScreen(p0);
  const screenGap = Math.hypot(b.x - a.x, b.y - a.y);
  close(screenGap, worldGap * scale, 1e-9, "斜面屏幕长度");

  const radiusGap = Math.hypot(center.x - p0.x, center.y - p0.y);
  const c = physView.toScreen(center);
  const screenRadius = Math.hypot(c.x - b.x, c.y - b.y);
  close(screenRadius, radiusGap * scale, 1e-9, "半径屏幕长度");

  // y 轴不翻转：世界 y 更大的点，屏幕 y 更小
  assert.ok(a.y < b.y, `Pi(y=${pi.y}) 应比 P0(y=${p0.y}) 更靠上，实际 screen ${a.y} vs ${b.y}`);
  // x 轴不镜像：世界 x 更大的点，屏幕 x 更大
  assert.ok(c.x > a.x, "圆心在斜面起点右侧");

  console.log(
    `  [P3-18] 等距验证通过：scale=${scale.toFixed(2)} px/m，斜面 ${worldGap.toFixed(4)}m→${screenGap.toFixed(2)}px`,
  );
});

/* ---------- P3-19 起：答案格式（高考阅卷规范）与事件按钮 ---------- */

import {
  countSignificantDigits,
  formatAnswers,
  formatExactAnswer,
  formatValue,
  resolveAnswerFormat,
  type AnswerFormat,
} from "../src/problem/answerFormat.js";
import {
  EVENT_LABELS,
  eventLabel,
  stageLabel,
  uniqueEventTypes,
} from "../src/render/labels.js";

const SIG2: AnswerFormat = { significantDigits: 2, source: "inferred", note: "" };
const SIG3: AnswerFormat = { significantDigits: 3, source: "inferred", note: "" };

test("P3-19 有效数字计数符合规则：整数末尾 0 不计，小数部分全计", () => {
  assert.equal(countSignificantDigits(0.8), 1);
  assert.equal(countSignificantDigits(2), 1);
  assert.equal(countSignificantDigits(10), 1);
  assert.equal(countSignificantDigits(1.22), 3);
  assert.equal(countSignificantDigits(1234), 4);
  assert.equal(countSignificantDigits(0.05), 1);
  assert.equal(countSignificantDigits(0), 1);
  console.log("  [P3-19] 有效数字计数正确（0.8→1, 1.22→3, 1234→4, 0.05→1）");
});

test("P3-20 答案格式由已知量推断：最少 1 位 → 按高考习惯取 2 位", () => {
  const format = resolveAnswerFormat(ir);
  assert.equal(format.source, "inferred");
  assert.equal(format.significantDigits, 2);
  assert.ok(format.note.includes("2 位"));
  console.log(`  [P3-20] ${format.note}`);
});

test("P3-21 标准题答案按规范显示：= 0.4 s / = 0.8 m / = 2√5 m/s", () => {
  const format = resolveAnswerFormat(ir);
  const answersOfScene = solveTargets(ir, config.outputs ?? [], result);
  const formatted = formatAnswers(answersOfScene, format);

  assert.equal(formatted[0].formatted.relation, "=");
  assert.equal(formatted[0].formatted.value, "0.4");
  assert.equal(formatted[0].formatted.text, "= 0.4 s");
  assert.equal(formatted[0].formatted.exactKind, "decimal");

  assert.equal(formatted[1].formatted.relation, "=");
  assert.equal(formatted[1].formatted.value, "0.8");
  assert.equal(formatted[1].formatted.text, "= 0.8 m");
  assert.equal(formatted[1].formatted.exactKind, "decimal");

  // √20 除不尽，必须给最简根式而不是小数
  assert.equal(formatted[2].formatted.relation, "=");
  assert.equal(formatted[2].formatted.value, "2√5");
  assert.equal(formatted[2].formatted.text, "= 2√5 m/s");
  assert.equal(formatted[2].formatted.exactKind, "radical");
  // 参考小数值仍保留，便于核对
  assert.equal(formatted[2].formatted.approximate, "4.5");

  for (const item of formatted) {
    assert.ok(item.formatted.unit.length > 0, "最终答案必须带单位");
  }
  console.log(
    `  [P3-21] ${formatted.map((a) => a.formatted.text).join("　")}`,
  );
});

test("P3-22 题目显式要求被解析并优先采用", async () => {
  const text = GAOKAO_TEXT.replace("求：", "结果保留两位有效数字。求：");
  const withRequirement = await parser.parse({ questionId: "PHYS-REQ", text });

  assert.deepEqual(withRequirement.outputSpec.answerFormat, {
    significantDigits: 2,
    source: "explicit",
  });

  const format = resolveAnswerFormat(withRequirement);
  assert.equal(format.source, "explicit");
  assert.equal(format.significantDigits, 2);
  assert.ok(format.note.includes("题目要求"));

  // 三位有效数字要求
  const text3 = GAOKAO_TEXT.replace("求：", "结果取3位有效数字。求：");
  const three = await parser.parse({ questionId: "PHYS-REQ3", text: text3 });
  assert.equal(three.outputSpec.answerFormat?.significantDigits, 3);
  const format3 = resolveAnswerFormat(three);
  // 显式位数只影响参考小数值，最终答案仍是精确形式
  const speed3 = formatExactAnswer(Math.sqrt(20), format3, "m/s");
  assert.equal(speed3.text, "= 2√5 m/s");
  assert.equal(speed3.approximate, "4.47");
  console.log(
    `  [P3-22] 显式要求：2 位 → ${format.note}；3 位 → ${speed3.text}（参考 ${speed3.approximate}）`,
  );
});

test("P3-23 小数位要求优先于有效数字（仅影响参考小数值）", async () => {
  const text = GAOKAO_TEXT.replace("求：", "结果保留两位小数。求：");
  const parsed = await parser.parse({ questionId: "PHYS-DEC", text });
  assert.equal(parsed.outputSpec.answerFormat?.decimalPlaces, 2);

  const format = resolveAnswerFormat(parsed);
  assert.equal(format.decimalPlaces, 2);

  const exact = formatExactAnswer(Math.sqrt(20), format, "m/s");
  assert.equal(exact.text, "= 2√5 m/s");
  assert.equal(exact.approximate, "4.47");

  const intermediate = formatValue(Math.sqrt(20), format, "m/s");
  assert.equal(intermediate.text, "≈ 4.47 m/s");
  console.log(
    `  [P3-23] 保留两位小数：最终答案 ${exact.text}，中间读数 ${intermediate.text}`,
  );
});

test("P3-24 大数按有效数字进位并转科学计数法", () => {
  // 2 位有效数字下 1234 应进位为 1.2×10³，不能原样输出
  assert.equal(formatValue(1234, SIG2).text, "≈ 1.2×10^3");
  assert.equal(formatValue(1234, SIG3).text, "≈ 1.23×10^3");
  assert.equal(formatValue(375000, SIG2).text, "≈ 3.8×10^5");
  // 舍入恰好精确时保留原样，不加 ≈
  assert.equal(formatValue(100, SIG2).text, "= 100");
  console.log("  [P3-24] 1234→1.2×10^3，375000→3.8×10^5，100→= 100");
});

test("P3-25 精度不同只影响参考小数，不改变精确形式与精确值", () => {
  const answersOfScene = solveTargets(ir, config.outputs ?? [], result);
  const exact = answersOfScene[2].value;
  close(exact, Math.sqrt(20), 1e-12, "精确值");

  const refs: string[] = [];
  for (const digits of [2, 3]) {
    const formatted = formatAnswers(answersOfScene, {
      significantDigits: digits,
      source: "inferred",
      note: "",
    });
    close(formatted[2].value, Math.sqrt(20), 1e-12, `${digits} 位时的精确值`);
    assert.equal(formatted[2].formatted.text, "= 2√5 m/s", "精确形式不随位数变化");
    refs.push(formatted[2].formatted.approximate);
  }
  assert.deepEqual(refs, ["4.5", "4.47"]);
  console.log(`  [P3-25] 精确形式恒为 2√5，参考小数随位数变化：${refs.join(" / ")}`);
});

test("P3-26 事件跳转按钮按实际事件生成：抛体 1 个，PHYS-001 4 个", () => {
  const projectileTypes = uniqueEventTypes(result.events);
  assert.deepEqual(projectileTypes, ["LANDING"]);

  const physTypes = uniqueEventTypes(phys001Modern.events);
  assert.deepEqual(physTypes, [
    "ENTER_CIRCULAR_TRACK",
    "DETACH_TRACK",
    "RECONTACT_TRACK",
    "EXIT_TRACK_END",
  ]);

  // 每个实际事件都必须有中文标签，否则页面会出现英文按钮
  for (const type of physTypes) {
    assert.ok(EVENT_LABELS[type], `事件 ${type} 缺少中文标签`);
  }
  assert.equal(eventLabel("ENTER_CIRCULAR_TRACK"), "入弧");
  assert.equal(eventLabel("UNKNOWN_TYPE"), "UNKNOWN_TYPE", "未知事件回退为原类型");

  console.log(
    `  [P3-26] 抛体 ${projectileTypes.length} 个按钮，PHYS-001 ${physTypes.length} 个：${physTypes.map(eventLabel).join("/")}`,
  );
});

test("P3-27 每个事件都能被播放控制器定位（不依赖特定事件存在）", () => {
  for (const type of uniqueEventTypes(phys001Modern.events)) {
    const c = new ModelPlaybackController(phys001Modern);
    c.seekToEvent(type);
    const snap = c.snapshot();
    assert.equal(snap.playing, false);
    const event = phys001Modern.events.find((e) => e.type === type);
    assert.ok(event, `${type} 事件缺失`);
    close(snap.time, event!.time, 1e-12, `${type} 定位时刻`);
  }
  // 不存在的事件必须明确报错，而不是静默停在原地
  const c = new ModelPlaybackController(result);
  assert.throws(() => c.seekToEvent("DETACH_TRACK"), /找不到事件/);
  console.log("  [P3-27] 四事件均可定位；不存在的事件正确抛错");
});

test("P3-28 阶段标签覆盖 PHYS-001 与抛体的全部阶段", () => {
  const stages = new Set([
    ...phys001Modern.frames.map((f) => f.stageId),
    ...result.frames.map((f) => f.stageId),
  ]);
  for (const stage of stages) {
    assert.notEqual(stageLabel(stage), stage, `阶段 ${stage} 缺少中文标签`);
  }
  console.log(`  [P3-28] 阶段标签完整：${[...stages].map(stageLabel).join("/")}`);
});

/* ---------- P3-29 起：除不尽用最简分式 / 最简根式 ---------- */

import { simplifyRadical, toExactForm } from "../src/problem/exactForm.js";

test("P3-29 根号化到最简：√20 → 2√5、√12 → 2√3", () => {
  assert.deepEqual(toExactForm(Math.sqrt(20)), { kind: "radical", text: "2√5" });
  assert.deepEqual(toExactForm(Math.sqrt(12)), { kind: "radical", text: "2√3" });
  assert.deepEqual(toExactForm(Math.sqrt(3)), { kind: "radical", text: "√3" });
  assert.deepEqual(toExactForm(Math.SQRT1_2), { kind: "radical", text: "√2/2" });
  assert.deepEqual(toExactForm(Math.sqrt(4 / 3)), {
    kind: "radical",
    text: "2√3/3",
  });
  console.log("  [P3-29] √20→2√5，√12→2√3，√3→√3，√2/2，√(4/3)→2√3/3");
});

test("P3-30 除不尽的分式保持分式，不化成小数", () => {
  assert.deepEqual(toExactForm(10 / 3), { kind: "fraction", text: "10/3" });
  assert.deepEqual(toExactForm(-10 / 3), { kind: "fraction", text: "-10/3" });
  assert.deepEqual(toExactForm(7 / 6), { kind: "fraction", text: "7/6" });
  // 除得尽的仍用小数
  assert.deepEqual(toExactForm(0.4), { kind: "decimal", text: "0.4" });
  assert.deepEqual(toExactForm(0.125), { kind: "decimal", text: "0.125" });
  console.log("  [P3-30] 10/3→10/3，-10/3→-10/3，0.4→0.4");
});

test("P3-31 负号不丢失", () => {
  assert.deepEqual(toExactForm(-Math.sqrt(20)), {
    kind: "radical",
    text: "-2√5",
  });
  assert.deepEqual(toExactForm(-Math.sqrt(3)), { kind: "radical", text: "-√3" });
  assert.deepEqual(toExactForm(-0.4), { kind: "decimal", text: "-0.4" });
  console.log("  [P3-31] -√20→-2√5，-√3→-√3，-0.4→-0.4");
});

test("P3-32 根号开得尽时降为整数或分式", () => {
  assert.deepEqual(toExactForm(3), { kind: "decimal", text: "3" });
  // √(9/4) = 3/2 = 1.5，是有限小数
  assert.deepEqual(toExactForm(1.5), { kind: "decimal", text: "1.5" });
  assert.deepEqual(simplifyRadical(900), { outside: 30, inside: 1 });
  assert.deepEqual(simplifyRadical(20), { outside: 2, inside: 5 });
  console.log("  [P3-32] √900 → 30（inside=1 降为整数）");
});

/** 把精确形式文本还原成数值，用于验证 round-trip 忠实度 */
function evaluateExact(text: string): number {
  const negative = text.startsWith("-");
  const body = negative ? text.slice(1) : text;

  let value: number;
  const radical = /^(\d*)√(\d+)(?:\/(\d+))?$/.exec(body);
  if (radical) {
    const coeff = radical[1] ? Number(radical[1]) : 1;
    const radicand = Number(radical[2]);
    const den = radical[3] ? Number(radical[3]) : 1;
    value = (coeff * Math.sqrt(radicand)) / den;
  } else if (body.includes("/")) {
    const [p, q] = body.split("/").map(Number);
    value = p / q;
  } else {
    value = Number(body);
  }
  return negative ? -value : value;
}

test("P3-33 精确形式必须数值忠实（还原后与原值一致）", () => {
  const samples = [
    0.4,
    0.8,
    Math.sqrt(20),
    Math.sqrt(3),
    Math.SQRT1_2,
    Math.sqrt(4 / 3),
    10 / 3,
    7 / 6,
    // 弧入口速度，真实值就是 14√5/5
    6.260990336999412,
  ];

  for (const value of samples) {
    const exact = toExactForm(value);
    assert.ok(exact, `${value} 应能识别出精确形式`);
    const restored = evaluateExact(exact!.text);
    assert.ok(
      Math.abs(restored - value) <= 1e-9 * Math.max(1, Math.abs(value)),
      `${value} → "${exact!.text}" 还原后为 ${restored}，不忠实`,
    );
  }

  // 弧入口速度确实是 14√5/5
  assert.deepEqual(toExactForm(6.260990336999412), {
    kind: "radical",
    text: "14√5/5",
  });
  console.log(
    `  [P3-33] ${samples.length} 个样本全部 round-trip 忠实；弧入口速度 = 14√5/5`,
  );
});

test("P3-33b 无理常数不被硬凑成根式", () => {
  // π、e 这类无法写成整齐分式或根式的值必须回退，不能编造
  for (const value of [Math.PI, Math.E, Math.log(2)]) {
    const exact = toExactForm(value);
    assert.equal(exact, null, `${value} 不应被识别为精确形式，实际 ${exact?.text}`);
  }
  console.log("  [P3-33b] π / e / ln2 均正确回退为小数");
});

test("P3-34 最终答案与事件表都用精确形式，仅实时读数用纯小数", () => {
  const format = resolveAnswerFormat(ir);

  const finalSpeed = formatExactAnswer(Math.sqrt(20), format, "m/s");
  assert.equal(finalSpeed.text, "= 2√5 m/s");
  assert.equal(finalSpeed.relation, "=");
  assert.equal(finalSpeed.exactKind, "radical");

  // 事件表与答案表共用 formatExactAnswer，同样给精确形式
  const eventSpeed = formatExactAnswer(Math.sqrt(20), format, "m/s");
  assert.equal(eventSpeed.text, "= 2√5 m/s");

  // 实时读数是连续变化的瞬时值，不是"结果"，保持纯小数
  const liveReadout = formatValue(Math.sqrt(20), format, "m/s");
  assert.equal(liveReadout.text, "≈ 4.5 m/s");
  assert.equal(liveReadout.exactKind, undefined);

  console.log(
    `  [P3-34] 最终答案 ${finalSpeed.text}；事件表 ${eventSpeed.text}；实时读数 ${liveReadout.text}`,
  );
});

test("P3-35 三个问项答案全部为精确形式且带单位", () => {
  const format = resolveAnswerFormat(ir);
  const formatted = formatAnswers(
    solveTargets(ir, config.outputs ?? [], result),
    format,
  );

  assert.deepEqual(
    formatted.map((item) => item.formatted.text),
    ["= 0.4 s", "= 0.8 m", "= 2√5 m/s"],
  );
  assert.deepEqual(
    formatted.map((item) => item.formatted.exactKind),
    ["decimal", "decimal", "radical"],
  );
  for (const item of formatted) {
    assert.equal(item.formatted.relation, "=", "精确形式不应用 ≈");
  }
  console.log(
    `  [P3-35] ${formatted.map((a) => a.formatted.text).join("　")}（均为精确形式）`,
  );
});

/* ---------- P3-36 起：事件表同样遵循精确形式规则 ---------- */

import {
  COORD_ZERO_TOLERANCE,
  SCALAR_ZERO_TOLERANCE,
  eventCellText,
  formatEventRow,
  renderEventTableHtml,
} from "../src/render/eventTable.js";

/** PHYS-001 场景的事件表行（中间过程：3 位有效数字） */
function phys001EventRows() {
  const sceneConfig = legacySceneToModelConfig(buildScene());
  const simulation = runModelConfigSimulation(sceneConfig, { dt: 0.001 });
  const format = {
    significantDigits: 3,
    source: "inferred" as const,
    note: "3 位有效数字",
  };

  return simulation.events.map((event) => {
    const frame = simulation.frames.find((f) => Math.abs(f.time - event.time) < 1e-12);
    const accel = frame
      ? Math.hypot(frame.body.acceleration.x, frame.body.acceleration.y)
      : null;
    return formatEventRow(
      {
        type: event.type,
        label: eventLabel(event.type),
        time: event.time,
        position: event.position,
        speed: Math.hypot(event.velocity.x, event.velocity.y),
        acceleration: accel,
      },
      format,
    );
  });
}

test("P3-36 事件表按精确形式规则显示：能精确表达的给精确形式", () => {
  const rows = phys001EventRows();
  assert.equal(rows.length, 4);

  const byLabel = new Map(rows.map((row) => [row.label, row]));

  // 斜面长 4 m、倾角 30°、g=9.8 → t = √(2L/g sin30°) = √(80/49) = 4√5/7
  const enter = byLabel.get("入弧")!;
  assert.equal(enter.time.relation, "=");
  assert.equal(enter.time.value, "4√5/7");
  assert.equal(enter.time.exactKind, "radical");

  // v² = 2gL sin30° = 39.2 = 196/5 → v = 14√5/5
  assert.equal(enter.speed.relation, "=");
  assert.equal(enter.speed.value, "14√5/5");

  // 脱离圆弧后只受重力，|a| = g = 9.8 是有限小数
  const detach = byLabel.get("脱离");
  assert.ok(detach, "应存在「脱离」事件");
  assert.equal(detach!.acceleration?.relation, "=");
  assert.equal(detach!.acceleration?.value, "9.8");

  // 脱离点坐标 = 1 + (2/3)√(2+4√3)，是嵌套根式，写不成最简根式 → 只能 ≈
  assert.equal(detach!.position.relation, "≈");

  // 确实无法精确表达的量必须老实给 ≈，不能编造分式
  const exit = byLabel.get("滑回终点")!;
  assert.equal(exit.time.relation, "≈");
  assert.equal(exit.speed.relation, "≈");

  console.log(
    `  [P3-36] ${rows
      .map((r) => `${r.label} t${r.time.relation}${r.time.value}/|a|${r.acceleration?.relation}${r.acceleration?.value}`)
      .join("　")}`,
  );
});

test("P3-37 事件坐标的近零残差吸附为 0，不外泄浮点噪声", () => {
  const format = { significantDigits: 3, source: "inferred" as const, note: "" };
  // 弧入口实测 x = 1.204e-6，是二分定位残差，物理上就是原点
  const residual = 1.2041838325371756e-6;

  const snapped = formatExactAnswer(residual, format, "", {
    zeroTolerance: COORD_ZERO_TOLERANCE,
  });
  assert.equal(snapped.value, "0");
  assert.equal(snapped.relation, "=");

  // 不吸附时会退化成科学计数法，正是要避免的显示
  const raw = formatExactAnswer(residual, format);
  assert.notEqual(raw.value, "0");

  const rows = phys001EventRows();
  const enter = rows.find((row) => row.label === "入弧")!;
  const exit = rows.find((row) => row.label === "滑回终点")!;
  assert.equal(enter.position.text, "= (0, 0)");
  assert.equal(exit.position.text, "= (0, 0)");

  console.log("  [P3-37] 入弧/滑回终点坐标吸附为 (0, 0)；未吸附时为科学计数法");
});

test("P3-38 事件表 HTML 不出现非物理残差与长串小数", () => {
  const rows = phys001EventRows();
  const html = renderEventTableHtml(rows, "说明");

  assert.ok(html.includes("= 9.8"), "脱离时刻 |a| 应显示 = 9.8");
  assert.ok(html.includes("= (0, 0)"), "坐标应显示为 = (0, 0)");
  assert.ok(!html.includes("10^-"), "不应出现科学计数法残差");
  // 中间过程 3 位有效数字：不允许出现 4 位以上小数的原始浮点串
  assert.ok(
    !/\d\.\d{4,}/.test(html),
    `事件表不应出现 4 位以上小数：${html.match(/\d\.\d{4,}/g)?.join(",") ?? ""}`,
  );

  console.log("  [P3-38] 事件表 HTML 无科学计数法残差、无 4 位以上小数");
});

test("P3-39 事件表比最终答案多保留一位有效数字", () => {
  const base = { source: "inferred" as const, note: "" };
  // 脱离时刻没有整齐的精确形式，正好用来比较两种口径的小数位数
  const value = 2.1674248525240825;

  const answerStyle = formatEventRow(
    { type: "DETACH", label: "脱离", time: value, position: { x: 0, y: 0 }, speed: 1, acceleration: 1 },
    { ...base, significantDigits: 2 },
  );
  const eventStyle = formatEventRow(
    { type: "DETACH", label: "脱离", time: value, position: { x: 0, y: 0 }, speed: 1, acceleration: 1 },
    { ...base, significantDigits: 3 },
  );

  assert.equal(answerStyle.time.value, "2.2");
  assert.equal(eventStyle.time.value, "2.17");

  console.log(
    `  [P3-39] 答案口径 ${answerStyle.time.text}；事件表口径 ${eventStyle.time.text}`,
  );
});

test("P3-40 精确形式单元格附参考小数，小数单元格不重复", () => {
  const format = { significantDigits: 3, source: "inferred" as const, note: "" };

  const radical = formatExactAnswer(Math.sqrt(20), format, "", {
    zeroTolerance: SCALAR_ZERO_TOLERANCE,
  });
  assert.equal(eventCellText(radical), "= 2√5 <span class=\"muted\">(4.47)</span>");

  const decimal = formatExactAnswer(0.4, format, "");
  assert.equal(eventCellText(decimal), "= 0.4");

  const approximate = formatExactAnswer(Math.PI, format, "");
  assert.equal(eventCellText(approximate), "≈ 3.14");

  console.log("  [P3-40] 2√5 附参考小数 4.47；0.4 不附；π 用 ≈");
});
