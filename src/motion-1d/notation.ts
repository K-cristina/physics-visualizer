import { renderFormula } from "../friction/mathRenderer.js";
import type { MathFormula } from "../friction/types.js";
import type { Motion1DEventType, Motion1DMotionState } from "./types.js";

export function sig(value: number, digits = 3): string {
  if (!Number.isFinite(value)) return "?";
  if (Object.is(value, -0) || value === 0) return "0";
  const text = value.toPrecision(digits);
  return /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(text) ? text : "?";
}

export function math(
  id: string,
  source: string,
  accessibleText: string,
  mode: "inline" | "display" = "inline",
): MathFormula {
  return { id, source, mode, accessibleText };
}

export function mathHtml(formula: MathFormula): string {
  return renderFormula(formula).html;
}

export function quantity(
  id: string,
  symbol: string,
  readableSymbol: string,
  value: number,
  unit: string,
  readableUnit: string,
  relation: "=" | "\\approx" = "\\approx",
): string {
  const text = sig(value);
  const relationText = relation === "\\approx" ? "≈" : "=";
  return mathHtml(
    math(
      id,
      `${symbol} ${relation} ${text}${unit ? `\\,${unit}` : ""}`,
      `${readableSymbol} ${relationText} ${text} ${readableUnit}`.trim(),
    ),
  );
}

export const SYMBOLS = {
  time: "t",
  position: "x",
  velocity: "v",
  acceleration: "a",
  speed: "|v|",
  displacement: "\\Delta x",
  distance: "s",
  initialPosition: "x_0",
  initialVelocity: "v_0",
  stopTime: "t_{stop}",
} as const;

export const READABLE_SYMBOLS = {
  time: "t",
  position: "x",
  velocity: "v",
  acceleration: "a",
  speed: "速率",
  displacement: "Δx",
  distance: "路程 s",
  initialPosition: "x₀",
  initialVelocity: "v₀",
  stopTime: "速度过零时刻",
} as const;

export const UNITS = {
  second: "\\mathrm{s}",
  meter: "\\mathrm{m}",
  meterPerSecond: "\\mathrm{m/s}",
  meterPerSecondSquared: "\\mathrm{m/s^2}",
} as const;

export const MOTION_STATE_LABELS: Record<Motion1DMotionState, string> = {
  STATIONARY: "静止",
  FORWARD_UNIFORM: "沿正方向匀速",
  BACKWARD_UNIFORM: "沿负方向匀速",
  FORWARD_SPEED_UP: "正向运动，速率增大",
  FORWARD_SPEED_DOWN: "正向运动，速率减小",
  BACKWARD_SPEED_UP: "负向运动，速率增大",
  BACKWARD_SPEED_DOWN: "负向运动，速率减小",
  INSTANTANEOUS_REST: "瞬时静止",
};

export const EVENT_LABELS: Record<Motion1DEventType, string> = {
  DIRECTION_REVERSAL: "方向反转",
};

export function directionLabel(direction: -1 | 0 | 1): string {
  if (direction > 0) return "正方向";
  if (direction < 0) return "负方向";
  return "无运动方向";
}
