/**
 * 答案值类型化：number / boolean / symbolic / vector
 *
 * 数值答案继续保留 TargetAnswer.value(number) 供既有算式与 golden 直接消费；
 * 非数值答案通过 TargetAnswer.typed 表达，格式化层统一按 typed 判别。
 * 这样既扩了值域，又不让 20 多处数值消费点因为联合类型全部改写。
 */
export interface SymbolicValue {
  /** 展示文本，如 "√(2h/g)" */
  text: string;
  /** 可选语义说明，用于复核而非计算 */
  meaning?: string;
}

export interface VectorValue {
  x: number;
  y: number;
}

export type AnswerValue = number | boolean | SymbolicValue | VectorValue;
export type AnswerValueKind = "number" | "boolean" | "symbolic" | "vector";

export function isSymbolicValue(value: unknown): value is SymbolicValue {
  return (
    typeof value === "object" && value !== null && typeof (value as SymbolicValue).text === "string"
  );
}

export function isVectorValue(value: unknown): value is VectorValue {
  return (
    typeof value === "object" &&
    value !== null &&
    Number.isFinite((value as VectorValue).x) &&
    Number.isFinite((value as VectorValue).y)
  );
}

export function answerValueKind(value: AnswerValue): AnswerValueKind {
  if (typeof value === "number") return "number";
  if (typeof value === "boolean") return "boolean";
  if (isSymbolicValue(value)) return "symbolic";
  return "vector";
}

/** 数值 → 类型化答案值；cast 由输出声明给出，不靠猜测。 */
export function castAnswerValue(
  raw: number,
  cast: "boolean" | "symbolic" | "vector" | undefined,
  symbolicText?: string,
): AnswerValue {
  if (cast === "boolean") return raw === 1;
  if (cast === "symbolic") {
    const text = symbolicText ?? String(raw);
    return { text, ...(symbolicText ? { meaning: `由仿真值 ${raw} 标注` } : {}) };
  }
  if (cast === "vector") return { x: raw, y: 0 };
  return raw;
}
