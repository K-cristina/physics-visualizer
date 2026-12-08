import type { ProblemIR, Quantity, SIUnit, SceneRevisionIR } from "./types.js";
import { assessProblemIR, validateProblemIR } from "./validate.js";

/** 用户补入的单个参数值。已知参数可省略 unit，未知参数必须显式给出。 */
export interface UserCorrection {
  field: string;
  value: number;
  unit?: SIUnit;
  note?: string;
}

const DEFAULT_UNITS: Record<string, SIUnit> = {
  h: "m",
  v0: "m/s",
  g: "m/s^2",
};

const LABELS: Record<string, string> = {
  h: "桌面离地高度",
  v0: "小球初速度",
  g: "重力加速度",
};

/** 去掉 givens. 前缀，得到参数 id */
export function normalizeField(field: string): string {
  return field.startsWith("givens.") ? field.slice("givens.".length) : field;
}

/** 参数的默认单位；无约定时返回 undefined，此时补参必须显式给 unit */
export function defaultUnitFor(field: string): SIUnit | undefined {
  return DEFAULT_UNITS[normalizeField(field)];
}

/** 参数的中文标签，用于补参表单 */
export function labelFor(field: string): string {
  const id = normalizeField(field);
  return LABELS[id] ?? id;
}

/**
 * 用户补齐题目未给出的参数（文档 §8.3）。
 * 原始识别值不覆盖：修正写入 revisions[]，并记录时间与来源。
 */
export function applyUserCorrections(
  ir: ProblemIR,
  corrections: readonly UserCorrection[],
  now: Date = new Date(),
): ProblemIR {
  const givens: Quantity[] = ir.givens.map((given) => ({ ...given }));
  const revisions: SceneRevisionIR[] = [...(ir.revisions ?? [])];

  for (const correction of corrections) {
    const id = normalizeField(correction.field);
    if (!id) throw new Error("用户修正的 field 不能为空");

    const unit = correction.unit ?? DEFAULT_UNITS[id];
    if (!unit) {
      throw new Error(`未知的可修正参数 ${id}，请显式提供 unit`);
    }
    if (!Number.isFinite(correction.value)) {
      throw new Error(`${id} 必须是有限数字`);
    }

    const correctedAt = now.toISOString();
    const index = givens.findIndex((given) => given.id === id);

    if (index >= 0) {
      const previous = givens[index];
      revisions.push({
        field: `givens.${id}`,
        originalValue: previous.value,
        correctedValue: correction.value,
        source: "user",
        correctedAt,
        note: correction.note,
      });
      givens[index] = {
        ...previous,
        value: correction.value,
        unit,
        sourceType: "explicit",
        sourceText: "用户补充",
        confidence: 1,
      };
    } else {
      revisions.push({
        field: `givens.${id}`,
        originalValue: null,
        correctedValue: correction.value,
        source: "user",
        correctedAt,
        note: correction.note,
      });
      givens.push({
        id,
        label: LABELS[id] ?? id,
        value: correction.value,
        unit,
        rawValue: correction.value,
        rawUnit: unit,
        sourceType: "explicit",
        sourceText: "用户补充",
        confidence: 1,
      });
    }
  }

  const valueOf = (id: string): number | undefined =>
    givens.find((given) => given.id === id)?.value;
  const h = valueOf("h");
  const v0 = valueOf("v0");

  const bodies = ir.bodies.map((body) =>
    body.id === "ball_001"
      ? {
          ...body,
          initial: {
            ...body.initial,
            velocity:
              v0 !== undefined ? { x: v0, y: 0 } : (body.initial?.velocity ?? null),
          },
        }
      : body,
  );

  const initialConditions = ir.initialConditions.map((initial) =>
    initial.objectId === "ball_001" && v0 !== undefined
      ? { ...initial, velocity: { x: v0, y: 0 } }
      : initial,
  );

  const geometry = ir.geometry.map((item) =>
    item.id === "ground" && h !== undefined
      ? { ...item, params: { ...item.params, y: -h } }
      : item,
  );

  const givenIds = new Set(givens.map((given) => given.id));
  const remainingUnknowns = ir.unknowns.filter((unknown) => {
    if (!unknown.field.startsWith("givens.")) return true;
    return !givenIds.has(unknown.field.slice("givens.".length));
  });

  const draft: ProblemIR = {
    ...ir,
    givens,
    bodies,
    initialConditions,
    geometry,
    unknowns: remainingUnknowns,
    revisions,
  };

  const assessment = assessProblemIR(draft);
  const result: ProblemIR = {
    ...draft,
    status: assessment.status,
    unknowns: assessment.unknowns,
    validation: {
      ...ir.validation,
      parametersComplete: assessment.status === "ready_for_simulation",
      geometryValid: h !== undefined,
      issues: assessment.issues,
    },
    parseMeta: {
      ...ir.parseMeta,
      unresolved: assessment.issues,
    },
  };

  validateProblemIR(result);
  return result;
}
