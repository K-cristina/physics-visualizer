import type { PhysicsScene, Vector2 } from "./types.js";

const EPS = 1e-9;

function isFiniteNumber(value: number): boolean {
  return Number.isFinite(value);
}

function assertFinite(point: Vector2, label: string): void {
  if (!isFiniteNumber(point.x) || !isFiniteNumber(point.y)) {
    throw new Error(`${label} 含非有限坐标`);
  }
}

function distance(a: Vector2, b: Vector2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function cross(a: Vector2, b: Vector2): number {
  return a.x * b.y - a.y * b.x;
}

function dot(a: Vector2, b: Vector2): number {
  return a.x * b.x + a.y * b.y;
}

export function validateScene(scene: PhysicsScene): void {
  const { incline, circularTrack, derived, object } = scene;

  if (!isFiniteNumber(scene.gravity) || scene.gravity <= 0) {
    throw new Error("重力加速度必须为正的有限数");
  }
  if (!isFiniteNumber(object.mass) || object.mass <= 0) {
    throw new Error("质量必须为正的有限数");
  }
  if (!isFiniteNumber(incline.length) || incline.length <= 0) {
    throw new Error("斜面长度必须为正的有限数");
  }
  if (
    !isFiniteNumber(incline.angle) ||
    incline.angle <= 0 ||
    incline.angle >= Math.PI / 2
  ) {
    throw new Error("斜面倾角必须在 (0, 90°) 内");
  }
  if (!isFiniteNumber(incline.friction) || incline.friction < 0) {
    throw new Error("摩擦系数不能为负");
  }
  if (!isFiniteNumber(circularTrack.radius) || circularTrack.radius <= 0) {
    throw new Error("圆弧半径必须为正的有限数");
  }
  if (circularTrack.direction !== 1 && circularTrack.direction !== -1) {
    throw new Error("运动方向只能是 1 或 -1");
  }
  if (!isFiniteNumber(scene.environment.groundY)) {
    throw new Error("地面高度必须是有限数");
  }
  if (!isFiniteNumber(scene.initial.speed) || scene.initial.speed < 0) {
    throw new Error("初速率不能为负");
  }

  assertFinite(circularTrack.center, "圆心");
  assertFinite(derived.inclineStart, "斜面起点");
  assertFinite(derived.inclineEnd, "斜面末端");
  assertFinite(derived.entryTangent, "入口切向");
  assertFinite(derived.slopeNormal, "斜面法向");

  const expectedTangent = {
    x: Math.cos(incline.angle),
    y: -Math.sin(incline.angle),
  };
  const tangent = derived.entryTangent;
  if (
    Math.abs(cross(tangent, expectedTangent)) > EPS ||
    Math.abs(dot(tangent, expectedTangent) - 1) > EPS
  ) {
    throw new Error("圆弧入口切线与斜面方向不一致");
  }

  if (
    Math.abs(dot(tangent, derived.slopeNormal)) > EPS ||
    Math.abs(Math.hypot(derived.slopeNormal.x, derived.slopeNormal.y) - 1) > EPS
  ) {
    throw new Error("斜面法向与切向不垂直或不是单位向量");
  }

  if (
    Math.abs(
      distance(derived.inclineEnd, circularTrack.center) -
        circularTrack.radius,
    ) > EPS
  ) {
    throw new Error("斜面末端不在圆弧上");
  }

  if (
    Math.abs(distance(derived.inclineStart, derived.inclineEnd) - incline.length) >
    EPS
  ) {
    throw new Error("斜面起点与长度不一致");
  }
}
