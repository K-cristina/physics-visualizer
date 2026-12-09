import type { Vector2 } from "../scene/types.js";

export type Pair = [number, number];

export function rk4Step(
  y: Pair,
  h: number,
  derivative: (value: Pair) => Pair,
): Pair {
  const k1 = derivative(y);
  const k2 = derivative([y[0] + (h / 2) * k1[0], y[1] + (h / 2) * k1[1]]);
  const k3 = derivative([y[0] + (h / 2) * k2[0], y[1] + (h / 2) * k2[1]]);
  const k4 = derivative([y[0] + h * k3[0], y[1] + h * k3[1]]);

  return [
    y[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
    y[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
  ];
}

export function vec(x: number, y: number): Vector2 {
  return { x, y };
}

export function add(a: Vector2, b: Vector2): Vector2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function scale(a: Vector2, factor: number): Vector2 {
  return { x: a.x * factor, y: a.y * factor };
}

export function length(a: Vector2): number {
  return Math.hypot(a.x, a.y);
}

export function distance(a: Vector2, b: Vector2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
