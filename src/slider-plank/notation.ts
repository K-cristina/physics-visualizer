import { renderFormula } from "../friction/mathRenderer.js";
import type { MathFormula } from "../friction/types.js";

/**
 * 高考式读数排版：统一使用物理符号、SI 单位与三位有效数字。
 * 只生成案例模块内部可信公式，最终仍经过 friction/mathRenderer 白名单校验。
 */

/** 用户可见事件名称统一使用中文；内部事件 ID 保持 FIRST_COMMON_VELOCITY 不变。 */
export const EVENT_LABEL_FIRST_COMMON = "首次共速";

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

export const UNITS = {
  second: "\\mathrm{s}",
  meter: "\\mathrm{m}",
  meterPerSecond: "\\mathrm{m/s}",
  meterPerSecondSquared: "\\mathrm{m/s^2}",
  newton: "\\mathrm{N}",
  kilogram: "\\mathrm{kg}",
} as const;

export const SYMBOLS = {
  time: "t",
  commonTime: "t_c",
  initialVelocity: "v_0",
  commonVelocity: "v_c",
  blockVelocity: "v_m",
  plankVelocity: "v_M",
  blockAcceleration: "a_m",
  plankAcceleration: "a_M",
  blockPosition: "x_m",
  plankPosition: "x_M",
  relativePosition: "s_{\\mathrm{rel}}",
  friction: "f_k",
  blockMass: "m",
  plankMass: "M",
  mu: "\\mu_k",
  gravity: "g",
} as const;

export const READABLE_SYMBOLS = {
  time: "t",
  commonTime: "t_c",
  initialVelocity: "v₀",
  commonVelocity: "v_c",
  blockVelocity: "v_m",
  plankVelocity: "v_M",
  blockAcceleration: "a_m",
  plankAcceleration: "a_M",
  blockPosition: "x_m",
  plankPosition: "x_M",
  relativePosition: "s_rel",
  friction: "f_k",
  blockMass: "m",
  plankMass: "M",
  mu: "μ_k",
  gravity: "g",
} as const;
