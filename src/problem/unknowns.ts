/**
 * 补参表单（P4-1）
 *
 * 题面缺参时，`assessProblemIR` 会在 `unknowns[]` 里列出缺什么。
 * 本模块把 unknowns 转成可渲染的表单字段，并把用户输入解析成
 * `UserCorrection[]`，交给 `applyUserCorrections()` 重算。
 *
 * 纯逻辑、不碰 DOM，便于直接测试。
 */
import { defaultUnitFor, labelFor, type UserCorrection } from "./corrections.js";
import type { ProblemIR, SIUnit } from "./types.js";

export interface UnknownField {
  /** 完整字段名，如 "givens.g" */
  field: string;
  /** 去掉 givens. 前缀的参数名，如 "g" */
  id: string;
  /** 中文标签，如 "重力加速度" */
  label: string;
  /** 默认单位；为 null 时用户必须自己选单位 */
  unit: SIUnit | null;
  /** 给用户的提问 */
  question: string;
  /** 缺了就跑不了 */
  required: boolean;
}

export class UnknownInputError extends Error {
  constructor(
    message: string,
    public readonly fields: string[],
  ) {
    super(message);
    this.name = "UnknownInputError";
  }
}

/**
 * 从 unknowns 生成表单字段。
 * 只列 `givens.*` 这类可直接补值的参数；其余（如几何、约束）不在此处补。
 */
export function buildUnknownFields(ir: ProblemIR): UnknownField[] {
  return ir.unknowns
    .filter((unknown) => unknown.field.startsWith("givens."))
    .map((unknown) => {
      const id = unknown.field.slice("givens.".length);
      return {
        field: unknown.field,
        id,
        label: labelFor(unknown.field),
        unit: defaultUnitFor(unknown.field) ?? null,
        question: unknown.questionToUser ?? `请补充${labelFor(unknown.field)}`,
        required: unknown.importance === "required",
      };
    });
}

/** 表单是否还有必填项没填（用于按钮可用性判断） */
export function hasRequiredBlanks(
  fields: readonly UnknownField[],
  values: Readonly<Record<string, string>>,
): boolean {
  return fields.some(
    (field) => field.required && !(values[field.field] ?? "").trim(),
  );
}

/**
 * 把用户输入解析成补参列表。
 * 空值直接跳过（允许只补一部分）；非数字、非有限值统一报错并列出字段。
 */
export function parseUnknownInputs(
  fields: readonly UnknownField[],
  values: Readonly<Record<string, string>>,
): UserCorrection[] {
  const corrections: UserCorrection[] = [];
  const invalid: string[] = [];

  for (const field of fields) {
    const raw = (values[field.field] ?? "").trim();
    if (!raw) continue;

    const value = Number(raw);
    if (!Number.isFinite(value)) {
      invalid.push(`${field.label}（${raw}）`);
      continue;
    }

    corrections.push({
      field: field.field,
      value,
      ...(field.unit ? { unit: field.unit } : {}),
      note: "用户在页面补参",
    });
  }

  if (invalid.length > 0) {
    throw new UnknownInputError(
      `以下参数不是有效数字：${invalid.join("、")}`,
      invalid,
    );
  }

  return corrections;
}
