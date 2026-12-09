/**
 * 答案呈现格式（按高考物理阅卷要求）
 *
 * 规则来源与依据：
 *  1. 有效数字位数原则上与题目给定数据保持一致，取其中位数最少者；
 *  2. 题目明确要求时按要求执行（如"保留两位有效数字""取3位有效数字""保留两位小数"）；
 *  3. 高考计算题最终结果一般保留 2~3 位有效数字，故推断值夹在 [2, 3]；
 *  4. 除得尽的用小数；**除不尽的用最简分式或最简根式，不算成小数**
 *     （√20 → 2√5，10/3 → 10/3）；
 *  5. 结果必须带单位。
 *
 * 本模块只负责"怎么显示"，不改变 solve 层算出的精确值。
 */
import type { ProblemIR, Quantity } from "./types.js";
import type { TargetAnswer } from "./solve.js";
import { NUMERIC_EXACT_OPTIONS, toExactForm, type ExactKind, type ExactFormOptions } from "./exactForm.js";
import { formatTypedAnswer } from "./answerFormatters.js";

export interface AnswerFormat {
  /** 有效数字位数 */
  significantDigits: number;
  /** 题目指定的小数位数；给定时优先于有效数字 */
  decimalPlaces?: number;
  source: "explicit" | "inferred";
  /** 面向用户的说明，便于页面标注依据 */
  note: string;
}

export interface FormattedValue {
  /** "=" 精确，或 "≈" 有舍入 */
  relation: "=" | "≈";
  /** 数值文本，不含单位 */
  value: string;
  /** 单位 */
  unit: string;
  /** 完整文本，如 "= 2√5 m/s" */
  text: string;
  significantDigits: number;
  /** 精确形式的类别；为 undefined 表示只能给小数近似 */
  exactKind?: ExactKind;
  /** 参考小数值（保留位数后的近似值），便于核对 */
  approximate: string;
}

export interface ExactFormatOptions {
  /**
   * 零值吸附阈值：|value| 小于该值时视为精确的 0。
   * 事件定位用的是二分逼近，残差通常在 1e-6 量级，
   * 若不吸附就会在事件表里冒出 "1.2×10^-6" 这种非物理的坐标。
   */
  zeroTolerance?: number;
  /** 精确形式识别的容差与整齐度；数值积分产物应传 NUMERIC_EXACT_OPTIONS */
  exactForm?: ExactFormOptions;
}

const MIN_DIGITS = 2;
const MAX_DIGITS = 3;

/** 单个数值的有效数字位数：整数末尾的 0 不计，小数部分全部计入 */
export function countSignificantDigits(value: number): number {
  if (!Number.isFinite(value) || value === 0) return 1;
  const text = Math.abs(value).toString();

  if (text.includes("e")) {
    const [mantissa] = text.split("e");
    return countSignificantDigits(Number(mantissa));
  }

  const [intPart, fracPart = ""] = text.split(".");
  if (fracPart.length > 0) {
    const digits = `${intPart}${fracPart}`.replace(/^0+/, "");
    return digits.length || 1;
  }

  const trimmed = intPart.replace(/0+$/, "");
  return trimmed.length || 1;
}

function quantityDigits(quantity: Quantity): number {
  // 优先用原始值与原始单位，避免换算后丢失位数（80cm → 0.8m 会从 2 位变 1 位）
  if (quantity.rawValue !== undefined && Number.isFinite(quantity.rawValue)) {
    return countSignificantDigits(quantity.rawValue);
  }
  return countSignificantDigits(quantity.value);
}

/** 题目显式要求优先，否则由已知量推断并夹在 [2, 3] */
export function resolveAnswerFormat(ir: ProblemIR): AnswerFormat {
  const declared = ir.outputSpec.answerFormat;
  if (declared?.source === "explicit" && declared.significantDigits !== undefined) {
    return {
      significantDigits: declared.significantDigits,
      decimalPlaces: declared.decimalPlaces,
      source: "explicit",
      note: `题目要求保留 ${declared.significantDigits} 位有效数字`,
    };
  }
  if (declared?.source === "explicit" && declared.decimalPlaces !== undefined) {
    return {
      significantDigits: MAX_DIGITS,
      decimalPlaces: declared.decimalPlaces,
      source: "explicit",
      note: `题目要求保留 ${declared.decimalPlaces} 位小数`,
    };
  }

  if (ir.givens.length === 0) {
    return {
      significantDigits: MIN_DIGITS,
      source: "inferred",
      note: `无已知量可参考，默认保留 ${MIN_DIGITS} 位有效数字`,
    };
  }

  const digits = Math.min(...ir.givens.map(quantityDigits));
  const clamped = Math.min(MAX_DIGITS, Math.max(MIN_DIGITS, digits));
  return {
    significantDigits: clamped,
    source: "inferred",
    note: `由已知量推断（最少 ${digits} 位），按高考习惯取 ${clamped} 位有效数字`,
  };
}

interface RoundResult {
  text: string;
  rounded: number;
}

/** 按有效数字位数格式化；末尾无意义的 0 去掉，符合高考书写习惯 */
function roundToSignificantDigits(value: number, digits: number): RoundResult {
  if (!Number.isFinite(value)) return { text: "—", rounded: Number.NaN };
  if (value === 0) return { text: "0", rounded: 0 };

  const abs = Math.abs(value);
  const exponent = Math.floor(Math.log10(abs));
  const decimals = digits - 1 - exponent;

  const scientific = (rounded: number): string => {
    const mantissa = rounded / 10 ** exponent;
    const text = Number(mantissa.toFixed(digits - 1)).toString();
    const sign = exponent >= 0 ? "" : "-";
    return `${text}×10^${sign}${Math.abs(exponent)}`;
  };

  // 有效数字不够覆盖整数位：只能进位到 10 的幂，用科学计数法避免末尾 0 歧义
  if (decimals < 0) {
    const factor = 10 ** -decimals;
    const rounded = Math.round(value / factor) * factor;
    if (rounded === value) return { text: value.toString(), rounded };
    return { text: scientific(rounded), rounded };
  }

  // 极大或极小的量用科学计数法（如 3.8×10^5）
  if (exponent >= 5 || exponent <= -5) {
    const rounded = Number(value.toFixed(Math.max(0, decimals)));
    return { text: scientific(rounded), rounded };
  }

  const rounded = Number(value.toFixed(decimals));
  let text = rounded.toFixed(decimals);
  if (text.includes(".")) text = text.replace(/\.?0+$/, "");
  return { text, rounded };
}

function roundToDecimalPlaces(value: number, decimals: number): RoundResult {
  if (!Number.isFinite(value)) return { text: "—", rounded: Number.NaN };
  const rounded = Number(value.toFixed(decimals));
  let text = rounded.toFixed(decimals);
  if (text.includes(".")) text = text.replace(/\.?0+$/, "");
  return { text, rounded };
}

function isApproximation(rounded: number, exact: number): boolean {
  if (!Number.isFinite(rounded) || !Number.isFinite(exact)) return true;
  const scale = Math.max(1, Math.abs(exact));
  return Math.abs(rounded - exact) > 1e-12 * scale;
}

function roundFor(value: number, format: AnswerFormat): RoundResult {
  return format.decimalPlaces !== undefined
    ? roundToDecimalPlaces(value, format.decimalPlaces)
    : roundToSignificantDigits(value, format.significantDigits);
}

/**
 * 中间过程数值：只用小数 + 有效数字，不做精确形式转换。
 * 用于事件表、读数这类诊断展示。
 */
export function formatValue(
  value: number,
  format: AnswerFormat,
  unit = "",
): FormattedValue {
  const result = roundFor(value, format);
  const relation: "=" | "≈" = isApproximation(result.rounded, value) ? "≈" : "=";
  const suffix = unit ? ` ${unit}` : "";

  return {
    relation,
    value: result.text,
    unit,
    text: `${relation} ${result.text}${suffix}`,
    significantDigits: format.significantDigits,
    approximate: result.text,
  };
}

/**
 * 最终答案：优先给精确形式。
 * 除得尽 → 小数；除不尽 → 最简分式 / 最简根式；确实无法精确表达才退回小数近似。
 */
export function formatExactAnswer(
  value: number,
  format: AnswerFormat,
  unit = "",
  options: ExactFormatOptions = {},
): FormattedValue {
  const tolerance = options.zeroTolerance ?? 0;
  // 吸附到 0：事件定位残差不应该显示成 1.2×10^-6 这种非物理数值
  const snapped = tolerance > 0 && Math.abs(value) < tolerance ? 0 : value;

  const approximate = roundFor(snapped, format).text;
  const suffix = unit ? ` ${unit}` : "";
  const exact = toExactForm(snapped, options.exactForm);

  if (exact) {
    return {
      relation: "=",
      value: exact.text,
      unit,
      text: `= ${exact.text}${suffix}`,
      significantDigits: format.significantDigits,
      exactKind: exact.kind,
      approximate,
    };
  }

  // 无法写成整齐的分数或根式，只能给小数近似
  return {
    relation: "≈",
    value: approximate,
    unit,
    text: `≈ ${approximate}${suffix}`,
    significantDigits: format.significantDigits,
    approximate,
  };
}

/** 给问项答案附上格式化结果，供页面直接渲染 */
export interface FormattedAnswer extends TargetAnswer {
  formatted: FormattedValue;
}

/**
 * 问项答案。数值来自引擎（数值积分 + 事件定位），
 * 因此精确形式识别使用 NUMERIC_EXACT_OPTIONS，容差与引擎精度对齐。
 */
export function formatAnswers(
  answers: readonly TargetAnswer[],
  format: AnswerFormat,
  options: ExactFormatOptions = { exactForm: NUMERIC_EXACT_OPTIONS },
): FormattedAnswer[] {
  return answers.map((answer) => ({
    ...answer,
    formatted: formatTypedAnswer(answer, format, options),
  }));
}
