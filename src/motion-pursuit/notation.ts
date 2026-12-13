import { renderFormula } from "../friction/mathRenderer.js";
import type { MathFormula } from "../friction/types.js";
import type { MotionPursuitEventType } from "./types.js";

/** 高考式读数排版：物理符号、SI 单位、三位有效数字，公式统一走白名单入口。 */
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
  value: number,
  readableSymbol: string,
  readableUnit: string,
  relation: "=" | "\\approx" = "=",
  formulaUnit: string = "",
): string {
  const text = sig(value);
  const relationText = relation === "\\approx" ? "≈" : "=";
  return mathHtml(
    math(
      id,
      `${symbol} ${relation} ${text}${formulaUnit ? `\\,${formulaUnit}` : ""}`,
      `${readableSymbol} ${relationText} ${text} ${readableUnit}`.trim(),
    ),
  );
}

export const SYMBOLS = {
  time: "t",
  initialTime: "t_0",
  finalTime: "t_1",
  positionA: "x_A",
  positionB: "x_B",
  velocityA: "v_A",
  velocityB: "v_B",
  accelerationA: "a_A",
  accelerationB: "a_B",
  relativePosition: "r",
  relativeVelocity: "v_r",
  relativeAcceleration: "a_r",
  distance: "d",
} as const;

export const READABLE_SYMBOLS = {
  time: "t",
  initialTime: "t₀",
  finalTime: "t₁",
  positionA: "x_A",
  positionB: "x_B",
  velocityA: "v_A",
  velocityB: "v_B",
  accelerationA: "a_A",
  accelerationB: "a_B",
  relativePosition: "r",
  relativeVelocity: "v_r",
  relativeAcceleration: "a_r",
  distance: "d",
} as const;

export const UNITS = {
  second: "\\mathrm{s}",
  meter: "\\mathrm{m}",
  meterPerSecond: "\\mathrm{m/s}",
  meterPerSecondSquared: "\\mathrm{m/s^2}",
} as const;

export const EVENT_LABELS: Record<MotionPursuitEventType, string> = {
  MEETING: "相遇",
  RELATIVE_VELOCITY_ZERO: "相对速度为零",
  DISTANCE_MINIMUM: "距离极小",
  DISTANCE_MAXIMUM: "距离极大",
};

export const CONTINUOUS_STATE_LABELS = {
  CONTINUOUS_COINCIDENCE: "持续重合",
  CONSTANT_SEPARATION: "恒定间距",
} as const;

export function eventLabel(type: MotionPursuitEventType): string {
  return EVENT_LABELS[type];
}

export function signed(value: number, digits = 3): string {
  const text = sig(value, digits);
  return text.startsWith("-") || text === "0" ? text : `+${text}`;
}
