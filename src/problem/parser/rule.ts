import type {
  AssumptionIR,
  ProblemIR,
  Quantity,
  SIUnit,
  TargetIR,
} from "../index.js";
import { assembleProblemIR } from "./assemble.js";
import { targetSpecsOf } from "./catalog.js";
import {
  getScenarioRecipe,
  supportedScenarioIds,
  type QuantityHint,
} from "../scenarios/registry.js";
import { ProblemParseError, type ParseRequest, type ProblemParser } from "./types.js";
import { cleanUnit, normalizeUnit } from "./units.js";

function matchQuantity(
  text: string,
  id: string,
  label: string,
  symbol: string | undefined,
  pattern: RegExp,
  fallbackUnit: SIUnit,
): Quantity | null {
  const match = pattern.exec(text);
  if (!match) return null;
  const rawValue = Number(match[1]);
  if (!Number.isFinite(rawValue)) return null;

  const rawUnit = cleanUnit(match[2]);
  const normalized = normalizeUnit(rawValue, rawUnit, fallbackUnit);
  const start = match.index ?? 0;

  return {
    id,
    label,
    value: normalized.value,
    unit: normalized.unit,
    rawValue,
    rawUnit: rawUnit ?? fallbackUnit,
    sourceType: "explicit",
    sourceText: match[0],
    span: [start, start + match[0].length],
    confidence: 1,
    ...(symbol ? { symbol } : {}),
  };
}

function findTargets(text: string, scenarioKind: string): TargetIR[] {
  return targetSpecsOf(scenarioKind)
    .filter((item) => item.pattern.test(text))
    .map(({ id, label, unit }) => ({ id, label, unit }));
}

const CN_DIGITS: Record<string, number> = {
  一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6,
};

/** 题目显式规定的答案位数，如"保留两位有效数字""取3位有效数字""保留两位小数" */
const SIGNIFICANT_PATTERNS: RegExp[] = [
  /保留\s*([0-9一二两三四五六])\s*位有效数字/,
  /取\s*([0-9一二两三四五六])\s*位有效数字/,
  /有效数字\s*([0-9一二两三四五六])\s*位/,
];
const DECIMAL_PATTERNS: RegExp[] = [
  /保留\s*([0-9一二两三四五六])\s*位小数/,
  /保留\s*小数点后\s*([0-9一二两三四五六])\s*位/,
];

function digitOf(token: string): number | null {
  const numeric = Number(token);
  if (Number.isInteger(numeric) && numeric > 0 && numeric <= 6) return numeric;
  return CN_DIGITS[token] ?? null;
}

function findAnswerFormat(text: string): {
  significantDigits?: number;
  decimalPlaces?: number;
} | null {
  for (const pattern of SIGNIFICANT_PATTERNS) {
    const match = pattern.exec(text);
    if (match) {
      const digits = digitOf(match[1]);
      if (digits) return { significantDigits: digits };
    }
  }
  for (const pattern of DECIMAL_PATTERNS) {
    const match = pattern.exec(text);
    if (match) {
      const digits = digitOf(match[1]);
      if (digits !== null) return { decimalPlaces: digits };
    }
  }
  return null;
}

function findAssumptions(text: string): AssumptionIR[] {
  const assumptions: AssumptionIR[] = [];
  if (/不计空气阻力|忽略空气阻力|空气阻力不计/.test(text)) {
    assumptions.push({
      field: "no_air_resistance",
      value: true,
      reason: "题目明确说明不计空气阻力",
      sourceType: "explicit",
    });
  }
  if (/小球|质点/.test(text)) {
    assumptions.push({
      field: "point_mass",
      value: true,
      reason: "小球按质点建模",
      sourceType: "inferred",
    });
  }
  return assumptions;
}

/**
 * 规则版解析器：面向真实高考题文本，不做物理计算。
 * 识别出的缺失参数不补默认值，交由 assessProblemIR 产出 unknowns 与 status。
 */
export class RuleProblemParser implements ProblemParser {
  readonly kind = "rule" as const;

  async parse(request: ParseRequest): Promise<ProblemIR> {
    const text = request.text?.trim();
    if (!text) {
      throw new ProblemParseError("题面文本为空", "invalid_text");
    }
    const recipe = supportedScenarioIds()
      .map((id) => getScenarioRecipe(id))
      .find((item) => item?.capability.ruleHints.scenario.test(text));
    if (!recipe) {
      throw new ProblemParseError(
        `当前规则解析器未识别到已支持的场景（已支持：${supportedScenarioIds().join("、")}）`,
        "unsupported_scenario",
      );
    }

    const capability = recipe.capability;
    const extracted = capability.ruleHints.quantities.map((hint: QuantityHint) =>
      matchQuantity(
        text,
        hint.id,
        hint.label,
        hint.symbol,
        hint.pattern,
        hint.fallbackUnit,
      ),
    );
    const givens = extracted.filter((item): item is Quantity => item !== null);

    if (givens.length === 0) {
      throw new ProblemParseError("未从题面识别出任何物理量", "no_parameters");
    }

    const targets = findTargets(text, recipe.id);
    const assumptions = findAssumptions(text);
    const answerFormat = findAnswerFormat(text);
    const warnings: string[] = [];
    capability.ruleHints.quantities.forEach((hint, index) => {
      if (!extracted[index]) warnings.push(`未识别${hint.label} ${hint.id}`);
    });
    if (targets.length < capability.requiredTargets.length) {
      warnings.push("求解目标识别不完整");
    }

    const evidencePattern = new RegExp(
      `[^，。；\\s]*(?:${capability.ruleHints.scenario.source})[^，。；\\s]*`,
      "g",
    );

    return assembleProblemIR(request, {
      scenarioKind: recipe.id,
      givens,
      targets,
      assumptions,
      answerFormat: answerFormat ?? undefined,
      confidence: givens.length === capability.requiredGivens.length ? 1 : 0.85,
      evidence: text.match(evidencePattern) ?? [],
      warnings,
      parser: "rule",
    });
  }
}
