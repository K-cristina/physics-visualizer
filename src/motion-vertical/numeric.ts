/**
 * MOT-005 尺度感知容差。
 *
 * 所有时间/数值比较都按当前时间尺度或物理量尺度取容差，不把单一固定 epsilon
 * 用于所有场景；极小初速度场景（V06）因此不会被误删事件。
 */
const RELATIVE_TOLERANCE = 1e-10;
const MIN_TIME_SCALE = 1e-6;
const MIN_VALUE_SCALE = 1e-9;

function scaleFrom(values: readonly number[], floor: number): number {
  let scale = floor;
  for (const value of values) {
    if (!Number.isFinite(value)) continue;
    scale = Math.max(scale, Math.abs(value));
  }
  return scale;
}

export function timeTolerance(...values: number[]): number {
  return RELATIVE_TOLERANCE * scaleFrom(values, MIN_TIME_SCALE);
}

export function sameTime(left: number, right: number, ...scaleValues: number[]): boolean {
  if (!Number.isFinite(left) || !Number.isFinite(right)) return false;
  return Math.abs(left - right) <= timeTolerance(left, right, ...scaleValues);
}

export function valueTolerance(...values: number[]): number {
  return RELATIVE_TOLERANCE * scaleFrom(values, MIN_VALUE_SCALE);
}

export function nearlyEqual(left: number, right: number, ...scaleValues: number[]): boolean {
  if (!Number.isFinite(left) || !Number.isFinite(right)) return false;
  return Math.abs(left - right) <= valueTolerance(left, right, ...scaleValues);
}

export function clampToRange(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}
