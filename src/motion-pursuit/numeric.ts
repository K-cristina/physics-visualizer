/**
 * MOT-003 统一数值容差与根规范化。
 * 所有时间/位置比较必须走这里，避免不同模块散落魔法 epsilon。
 */
export const MOTION_PURSUIT_TIME_EPS = 1e-9;
export const MOTION_PURSUIT_VALUE_EPS = 1e-9;

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function scaledTolerance(value: number, eps = MOTION_PURSUIT_VALUE_EPS): number {
  return eps * Math.max(1, Math.abs(value));
}

export function nearlyZero(value: number, scale = 1): boolean {
  return Math.abs(value) <= scaledTolerance(scale);
}

export function nearlyEqual(a: number, b: number, scale = 1): boolean {
  return nearlyZero(a - b, Math.max(scale, Math.abs(a), Math.abs(b)));
}

export function timeTolerance(initialTimeS: number, finalTimeS: number): number {
  return MOTION_PURSUIT_TIME_EPS * Math.max(1, Math.abs(finalTimeS - initialTimeS), Math.abs(initialTimeS));
}

export function nearlyEqualTime(
  a: number,
  b: number,
  initialTimeS: number,
  finalTimeS: number,
): boolean {
  return Math.abs(a - b) <= timeTolerance(initialTimeS, finalTimeS);
}

export function normalizeRootTime(
  timeS: number,
  initialTimeS: number,
  finalTimeS: number,
): number | null {
  if (!isFiniteNumber(timeS)) return null;
  const tol = timeTolerance(initialTimeS, finalTimeS);
  if (nearlyEqualTime(timeS, initialTimeS, initialTimeS, finalTimeS)) return initialTimeS;
  if (nearlyEqualTime(timeS, finalTimeS, initialTimeS, finalTimeS)) return finalTimeS;
  if (timeS < initialTimeS - tol || timeS > finalTimeS + tol) return null;
  return timeS;
}

export function uniqueSortedTimes(
  times: number[],
  initialTimeS: number,
  finalTimeS: number,
): number[] {
  const result: number[] = [];
  for (const time of [...times].sort((a, b) => a - b)) {
    if (!isFiniteNumber(time)) continue;
    if (result.length === 0 || !nearlyEqualTime(result[result.length - 1], time, initialTimeS, finalTimeS)) {
      result.push(time);
    }
  }
  return result;
}

export function clampTime(timeS: number, initialTimeS: number, finalTimeS: number): number {
  return Math.min(finalTimeS, Math.max(initialTimeS, timeS));
}
