import {
  approximate,
  exactToNumber,
  rationalToDecimal,
  trimTrailingZeros,
  type ExactValue,
  type Rational,
} from "./exactValue.js";
import type { MathFillValue } from "./types.js";

/** 规范单位 LaTeX；只使用 P2-004-002 renderer 白名单内的命令。 */
const UNIT_LATEX: Readonly<Record<string, string>> = {
  "": "",
  m: "\\mathrm{m}",
  s: "\\mathrm{s}",
  kg: "\\mathrm{kg}",
  N: "\\mathrm{N}",
  "N/s": "\\mathrm{N/s}",
  "m/s": "\\mathrm{m/s}",
  "m/s²": "\\mathrm{m/s^2}",
  "m/s^2": "\\mathrm{m/s^2}",
};

function rationalText(value: Rational): string {
  if (value.denominator === 1n) return value.numerator.toString();
  return `${value.numerator.toString()}/${value.denominator.toString()}`;
}

function rationalLatex(value: Rational): string {
  if (value.denominator === 1n) return value.numerator.toString();
  return `\\frac{${value.numerator.toString()}}{${value.denominator.toString()}}`;
}

/** 纯数值文本，不带单位；近似值带明确近似标记。 */
export function formatExactNumber(value: ExactValue): string {
  switch (value.kind) {
    case "integer":
      return value.value.toString();
    case "decimal":
      return trimTrailingZeros(rationalToDecimal(value.rational, value.decimalPlaces));
    case "rational":
      return rationalText(value.rational);
    case "radical": {
      const coefficient = rationalText(value.coefficient);
      const root = `√${value.radicand.toString()}`;
      if (coefficient === "1") return root;
      if (coefficient === "-1") return `-${root}`;
      return `${coefficient}${root}`;
    }
    case "approximate":
      return `≈ ${trimTrailingZeros(value.value.toFixed(value.decimalPlaces))}`;
  }
}

/** 普通文本数值与单位；单位保持 UI 原有排版，LaTeX 由 formatExactLatex 负责。 */
export function formatExactText(value: ExactValue, unit = ""): string {
  const number = formatExactNumber(value);
  return unit ? `${number} ${unit}` : number;
}

/** 可信 LaTeX 片段，交给 P2-004-002 的统一 renderer 校验并排版。 */
export function formatExactLatex(value: ExactValue, unit = ""): string {
  let number: string;
  switch (value.kind) {
    case "integer":
      number = value.value.toString();
      break;
    case "decimal":
      number = trimTrailingZeros(rationalToDecimal(value.rational, value.decimalPlaces));
      break;
    case "rational":
      number = rationalLatex(value.rational);
      break;
    case "radical": {
      const root = `\\sqrt{${value.radicand.toString()}}`;
      const coefficient = rationalLatex(value.coefficient);
      if (coefficient === "1") number = root;
      else if (coefficient === "-1") number = `-${root}`;
      else number = `${coefficient}${root}`;
      break;
    }
    case "approximate":
      number = `\\approx ${trimTrailingZeros(value.value.toFixed(value.decimalPlaces))}`;
      break;
  }
  const unitLatex = UNIT_LATEX[unit] ?? "";
  return unitLatex ? `${number} ${unitLatex}` : number;
}

/** 生成只由 formatter 产出的公式插值对象，避免任意字符串拼入 LaTeX 源。 */
export function toMathFill(value: ExactValue, unit = ""): MathFillValue {
  return {
    latex: formatExactLatex(value, unit),
    text: formatExactText(value, unit),
  };
}

/** 近似值归一化：用于显示层把 solver 浮点读数转为受控近似表达。 */
export function asApproximate(
  value: number,
  decimalPlaces = 3,
): ExactValue {
  return approximate(value, decimalPlaces, "solver-approximate");
}

/** solver 一致性验证：容差只用于验证，不用于生成精确形式。 */
export function exactMatchesSolver(
  value: ExactValue,
  solverValue: number,
  tolerance = 1e-6,
): boolean {
  return Math.abs(exactToNumber(value) - solverValue) <= tolerance;
}
