import assert from "node:assert/strict";
import test from "node:test";
import { buildScene, DEFAULT_PARAMETERS, deg2rad } from "../src/scene/sceneConfig.js";
import { buildStaticDrawPlan, buildViewTransform } from "../src/render/staticScene.js";
import type { Vector2 } from "../src/scene/types.js";

const EPS = 1e-9;
const scene = buildScene();
const { derived, circularTrack } = scene;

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

test("A1 圆弧入口 P0 为 (0, 0)", () => {
  closePoint(derived.inclineEnd, { x: 0, y: 0 }, EPS, "P0");
  console.log(
    `  [A1] P0 = (${derived.inclineEnd.x.toFixed(12)}, ${derived.inclineEnd.y.toFixed(12)})`,
  );
});

test("A2 物体初始位置 Pi = (-4cos30°, 4sin30°)", () => {
  const expected = {
    x: -4 * Math.cos(deg2rad(30)),
    y: 4 * Math.sin(deg2rad(30)),
  };
  closePoint(derived.inclineStart, expected, EPS, "Pi");
  console.log(
    `  [A2] Pi = (${derived.inclineStart.x.toFixed(9)}, ${derived.inclineStart.y.toFixed(9)})`,
  );
});

test("A3 连接处切线完全匹配斜面方向", () => {
  const expected = {
    x: Math.cos(scene.incline.angle),
    y: -Math.sin(scene.incline.angle),
  };
  closePoint(derived.entryTangent, expected, EPS, "entryTangent");
  const cross =
    derived.entryTangent.x * expected.y - derived.entryTangent.y * expected.x;
  close(cross, 0, EPS, "切线叉积");
  console.log(
    `  [A3] t0 = (${derived.entryTangent.x.toFixed(9)}, ${derived.entryTangent.y.toFixed(9)}), 叉积 = ${cross.toExponential(2)}`,
  );
});

test("A4 斜面长度与法向正确", () => {
  const length = Math.hypot(
    derived.inclineEnd.x - derived.inclineStart.x,
    derived.inclineEnd.y - derived.inclineStart.y,
  );
  close(length, DEFAULT_PARAMETERS.inclineLength, EPS, "斜面长度");
  const dot =
    derived.entryTangent.x * derived.slopeNormal.x +
    derived.entryTangent.y * derived.slopeNormal.y;
  close(dot, 0, EPS, "切向·法向");
  close(
    Math.hypot(derived.slopeNormal.x, derived.slopeNormal.y),
    1,
    EPS,
    "法向模长",
  );
  console.log(
    `  [A4] L = ${length.toFixed(9)} m, n = (${derived.slopeNormal.x.toFixed(9)}, ${derived.slopeNormal.y.toFixed(9)})`,
  );
});

test("A5 P0 到圆心距离等于半径", () => {
  const radius = Math.hypot(
    derived.inclineEnd.x - circularTrack.center.x,
    derived.inclineEnd.y - circularTrack.center.y,
  );
  close(radius, circularTrack.radius, EPS, "半径");
  console.log(
    `  [A5] C = (${circularTrack.center.x.toFixed(9)}, ${circularTrack.center.y.toFixed(9)}), R = ${radius.toFixed(9)} m`,
  );
});

test("A6 圆心内部使用 √3 而非 1.732", () => {
  close(circularTrack.center.y, Math.sqrt(3), EPS, "center.y");
  assert.ok(
    Math.abs(1.732 - Math.sqrt(3)) > 1e-5,
    "1.732 与 √3 的差异必须可见",
  );
  console.log(
    `  [A6] √3 = ${Math.sqrt(3).toFixed(12)}, 1.732 偏差 = ${(1.732 - Math.sqrt(3)).toExponential(3)}`,
  );
});

test("A7 非法参数被拒绝", () => {
  assert.throws(() => buildScene({ mass: -1 }), /质量/);
  assert.throws(() => buildScene({ inclineAngleDeg: 0 }), /倾角/);
  assert.throws(() => buildScene({ radius: 0 }), /半径/);
  assert.throws(() => buildScene({ friction: -0.1 }), /摩擦/);
  console.log("  [A7] 4 组非法参数均被拒绝");
});

test("A8 静态绘制计划：坐标变换与圆弧角度", () => {
  const canvas = { width: 960, height: 560 };
  const view = buildViewTransform(scene, canvas);
  const plan = buildStaticDrawPlan(scene, canvas);

  closePoint(view.toScreen({ x: 0, y: 0 }), plan.axes.origin, EPS, "原点变换");
  close(plan.arc.radiusPx, circularTrack.radius * view.scale, EPS, "圆弧像素半径");
  close(plan.arc.startCanvasAngle, deg2rad(120), EPS, "画布起始角");
  close(plan.arc.endCanvasAngle, deg2rad(-30), EPS, "画布终止角");
  assert.equal(plan.arc.anticlockwise, true);
  close(plan.groundScreenY, plan.axes.origin.y, EPS, "地面高度与 P0 同高");
  console.log(
    `  [A8] scale = ${view.scale.toFixed(3)} px/m, 画弧 ${(plan.arc.startCanvasAngle * 180) / Math.PI}° → ${(plan.arc.endCanvasAngle * 180) / Math.PI}°, anticlockwise = true`,
  );
});

test("A9 界面初始位置与静态图层数据一致", () => {
  const plan = buildStaticDrawPlan(scene, { width: 960, height: 560 });
  const expected = plan.view.toScreen(derived.inclineStart);
  closePoint(plan.objectStart, expected, EPS, "物体初始像素位置");
  closePoint(plan.incline.from, expected, EPS, "斜面起点像素位置");
  console.log(
    `  [A9] 物体像素起点 = (${plan.objectStart.x.toFixed(2)}, ${plan.objectStart.y.toFixed(2)})`,
  );
});
