export const MOTION_1D_TIME_EPS = 1e-9;
export const MOTION_1D_VALUE_EPS = 1e-9;

export function nearlyZero(value: number, scale = 1): boolean {
  return Math.abs(value) <= MOTION_1D_VALUE_EPS * Math.max(1, Math.abs(scale));
}

export function clampToRange(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function isInsideClosedInterval(value: number, min: number, max: number): boolean {
  return value >= min - MOTION_1D_TIME_EPS && value <= max + MOTION_1D_TIME_EPS;
}

export function isInsideOpenInterval(value: number, min: number, max: number): boolean {
  return value > min + MOTION_1D_TIME_EPS && value < max - MOTION_1D_TIME_EPS;
}

export function sameDirection(left: number, right: number): boolean {
  if (nearlyZero(left) || nearlyZero(right)) return false;
  return Math.sign(left) === Math.sign(right);
}
