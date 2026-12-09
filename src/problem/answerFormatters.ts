/**
 * 答案值格式化注册表：按 AnswerValueKind 分派展示方式。
 *
 * 新增答案值类型 = 新增一个 formatter 文件/注册调用，formatAnswers 不变。
 */
import type { TargetAnswer } from "./solve.js";
import {
  answerValueKind,
  isSymbolicValue,
  isVectorValue,
  type AnswerValueKind,
} from "./answerValue.js";
import {
  formatExactAnswer,
  type AnswerFormat,
  type ExactFormatOptions,
  type FormattedValue,
} from "./answerFormat.js";

export interface AnswerFormatter {
  kind: AnswerValueKind;
  format(
    answer: TargetAnswer,
    format: AnswerFormat,
    options?: ExactFormatOptions,
  ): FormattedValue;
}

const FORMATTERS = new Map<AnswerValueKind, AnswerFormatter>();

export function registerAnswerFormatter(formatter: AnswerFormatter): void {
  if (FORMATTERS.has(formatter.kind)) {
    throw new Error(`答案 formatter ${formatter.kind} 已注册，不能重复注册`);
  }
  FORMATTERS.set(formatter.kind, formatter);
}

export function formatterFor(kind: AnswerValueKind): AnswerFormatter | undefined {
  return FORMATTERS.get(kind);
}

export function registeredAnswerValueKinds(): AnswerValueKind[] {
  return [...FORMATTERS.keys()];
}

function plain(
  relation: "=" | "≈",
  value: string,
  unit: string,
  format: AnswerFormat,
): FormattedValue {
  const suffix = unit ? ` ${unit}` : "";
  return {
    relation,
    value,
    unit,
    text: `${relation} ${value}${suffix}`,
    significantDigits: format.significantDigits,
    approximate: value,
  };
}

registerAnswerFormatter({
  kind: "number",
  format(answer, format, options) {
    return formatExactAnswer(answer.value, format, answer.unit, options);
  },
});

registerAnswerFormatter({
  kind: "boolean",
  format(answer, format) {
    return plain("=", answer.typed === true ? "是" : "否", "", format);
  },
});

registerAnswerFormatter({
  kind: "symbolic",
  format(answer, format) {
    const text = isSymbolicValue(answer.typed) ? answer.typed.text : String(answer.value);
    return plain("=", text, answer.unit, format);
  },
});

registerAnswerFormatter({
  kind: "vector",
  format(answer, format) {
    const vector = isVectorValue(answer.typed)
      ? answer.typed
      : { x: answer.value, y: 0 };
    return plain("=", `(${vector.x}, ${vector.y})`, answer.unit, format);
  },
});

/** 按答案自身的类型查 formatter；未注册的类型由调用方显式报错，不静默降级。 */
export function formatTypedAnswer(
  answer: TargetAnswer,
  format: AnswerFormat,
  options?: ExactFormatOptions,
): FormattedValue {
  const kind = answerValueKind(answer.typed ?? answer.value);
  const formatter = formatterFor(kind);
  if (!formatter) throw new Error(`没有注册答案 formatter：${kind}`);
  return formatter.format(answer, format, options);
}
