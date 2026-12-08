import {
  assessProblemIR,
  validateProblemIR,
  type AssumptionIR,
  type ProblemIR,
  type Quantity,
  type SIUnit,
  type TargetIR,
} from "../index.js";
import { ProblemParseError, type ParseRequest, type ProblemParser } from "./types.js";

type UnitRule = { unit: SIUnit; factor: number };

/** 确定性单位换算表（§5.2）：原始值/单位与标准值/单位同时保留 */
const UNIT_RULES: Record<string, UnitRule> = {
  m: { unit: "m", factor: 1 },
  cm: { unit: "m", factor: 0.01 },
  mm: { unit: "m", factor: 0.001 },
  km: { unit: "m", factor: 1000 },
  s: { unit: "s", factor: 1 },
  "m/s": { unit: "m/s", factor: 1 },
  "cm/s": { unit: "m/s", factor: 0.01 },
  "m/s^2": { unit: "m/s^2", factor: 1 },
  "m/s²": { unit: "m/s^2", factor: 1 },
  "m/s2": { unit: "m/s^2", factor: 1 },
  "cm/s^2": { unit: "m/s^2", factor: 0.01 },
  N: { unit: "N", factor: 1 },
  J: { unit: "J", factor: 1 },
  rad: { unit: "rad", factor: 1 },
  degree: { unit: "rad", factor: Math.PI / 180 },
};

const UNIT_CAPTURE =
  "(\\\\mathrm\\{[^}]+\\}|m\\/s²|m\\/s\\^2|m\\/s2|cm\\/s|m\\/s|[A-Za-z]+)?";

function makePattern(prefix: string, symbol: string): RegExp {
  return new RegExp(`${prefix}\\s*${symbol}\\s*=\\s*(-?\\d+(?:\\.\\d+)?)\\s*${UNIT_CAPTURE}`);
}

const H_PATTERN = makePattern("(?:桌面离地高度|离地高度|高度)?", "h");
const V0_PATTERN = makePattern("(?:小球初速度|初速度|速度)?", "v_?0");
const G_PATTERN = makePattern("(?:重力加速度)?", "g");

const TARGET_PATTERNS: Array<{ id: string; label: string; unit: SIUnit; pattern: RegExp }> = [
  {
    id: "flight_time",
    label: "小球在空中运动的时间",
    unit: "s",
    pattern: /在空中(?:运动)?(?:的)?时间|空中运动时间|飞行时间|运动的时间/,
  },
  {
    id: "horizontal_range",
    label: "落地点到抛出点的水平距离",
    unit: "m",
    pattern: /水平距离|落地点到抛出点/,
  },
  {
    id: "impact_speed",
    label: "落地瞬间的速度大小",
    unit: "m/s",
    pattern: /落地(?:瞬间)?(?:的)?速度|落地时(?:的)?速度/,
  },
];

function cleanUnit(raw?: string): string | undefined {
  if (!raw) return undefined;
  let unit = raw.trim();
  if (unit.startsWith("\\mathrm{") && unit.endsWith("}")) {
    unit = unit.slice("\\mathrm{".length, -1);
  }
  return unit.replace(/\s+/g, "") || undefined;
}

function normalizeUnit(rawValue: number, rawUnit: string | undefined, fallback: SIUnit) {
  const unit = cleanUnit(rawUnit);
  if (!unit) return { value: rawValue, unit: fallback };
  const rule = UNIT_RULES[unit];
  if (!rule) return { value: rawValue, unit: fallback };
  return { value: rawValue * rule.factor, unit: rule.unit };
}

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

function findTargets(text: string): TargetIR[] {
  return TARGET_PATTERNS.filter((item) => item.pattern.test(text)).map(
    ({ id, label, unit }) => ({ id, label, unit }),
  );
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
    if (!/水平抛出|平抛/.test(text)) {
      throw new ProblemParseError(
        "当前规则解析器仅支持水平抛体题，未识别到水平抛出条件",
        "unsupported_scenario",
      );
    }

    const h = matchQuantity(text, "h", "桌面离地高度", "h", H_PATTERN, "m");
    const v0 = matchQuantity(text, "v0", "小球初速度", "v₀", V0_PATTERN, "m/s");
    const g = matchQuantity(text, "g", "重力加速度", "g", G_PATTERN, "m/s^2");
    const givens = [h, v0, g].filter((item): item is Quantity => item !== null);

    if (givens.length === 0) {
      throw new ProblemParseError("未从题面识别出任何物理量", "no_parameters");
    }

    const targets = findTargets(text);
    const assumptions = findAssumptions(text);
    const answerFormat = findAnswerFormat(text);
    const warnings: string[] = [];
    if (!h) warnings.push("未识别桌面离地高度 h");
    if (!v0) warnings.push("未识别初速度 v0");
    if (!g) warnings.push("未识别重力加速度 g");
    if (targets.length < 3) warnings.push("求解目标识别不完整");

    const draft: ProblemIR = {
      schemaVersion: "1.0",
      sceneId: `scene_${request.questionId}`,
      questionId: request.questionId,
      status: "parsing",
      source: { kind: "gaokao_text", text: request.text },
      scenario: {
        kind: "projectile.horizontal_launch",
        confidence: givens.length === 3 ? 1 : 0.85,
        evidence: text.match(/[^，。；\s]*(?:水平抛出|平抛)[^，。；\s]*/g) ?? [],
      },
      frame: {
        units: "SI",
        originAnchor: "launch_point",
        origin: { x: 0, y: 0 },
        xAxis: "initial_velocity",
        yAxis: "up",
        gravityDirection: { x: 0, y: -1 },
        groundYExpr: "-h",
      },
      givens,
      assumptions,
      bodies: [
        {
          id: "ball_001",
          type: "ball",
          mass: null,
          initial: {
            position: { x: 0, y: 0 },
            velocity: v0 ? { x: v0.value, y: 0 } : null,
            motionState: "launched",
          },
          sourceType: "inferred",
          confidence: 0.95,
        },
      ],
      geometry: [
        {
          id: "table",
          kind: "table_top",
          params: { edgeAt: "origin" },
          sourceType: "inferred",
        },
        {
          id: "ground",
          kind: "ground",
          params: { y: h ? -h.value : null },
          sourceType: h ? "explicit" : "inferred",
        },
      ],
      relations: [
        {
          id: "rel_ball_table",
          type: "lies_on",
          sourceId: "ball_001",
          targetId: "table",
          contactSide: "unilateral-outer",
          sourceType: "inferred",
          verification: "pending_physics",
        },
        {
          id: "rel_table_ground",
          type: "connected_geometry",
          sourceId: "table",
          targetId: "ground",
          sourceType: "inferred",
        },
      ],
      constraints: [
        {
          id: "constraint.ground",
          type: "surface_constraint",
          objectId: "ball_001",
          geometryId: "ground",
          sourceType: "physical_model",
        },
      ],
      forces: [
        {
          id: "force.gravity",
          type: "gravity",
          targetObject: "ball_001",
          sourceType: "physical_model",
        },
      ],
      initialConditions: [
        {
          objectId: "ball_001",
          position: { x: 0, y: 0 },
          velocity: v0 ? { x: v0.value, y: 0 } : null,
          sourceType: "inferred",
        },
      ],
      motionStages: [
        {
          id: "stage.flight",
          objectId: "ball_001",
          motionType: "projectile_motion",
          regionId: "ground",
          sourceType: "inferred",
        },
      ],
      candidateEvents: [
        {
          id: "event.landing",
          type: "landing",
          objectId: "ball_001",
          sourceType: "inferred",
          verification: "pending_physics",
        },
      ],
      unknowns: [],
      targets,
      outputSpec: {
        showEventCoordinates: true,
        accelerationMode: "magnitude",
        showVectorArrows: true,
        precision: 6,
        ...(answerFormat
          ? { answerFormat: { ...answerFormat, source: "explicit" as const } }
          : {}),
      },
      validation: {
        schemaValid: true,
        parametersComplete: false,
        geometryValid: h !== null,
        constraintsValid: true,
        issues: [],
      },
      parseMeta: {
        parser: "rule",
        confidence: givens.length === 3 ? 1 : 0.85,
        unresolved: [],
        warnings,
      },
    };

    const assessment = assessProblemIR(draft);
    const result: ProblemIR = {
      ...draft,
      status: assessment.status,
      unknowns: assessment.unknowns,
      validation: {
        schemaValid: true,
        parametersComplete: assessment.status === "ready_for_simulation",
        geometryValid: h !== null,
        constraintsValid: true,
        issues: assessment.issues,
      },
      parseMeta: {
        ...draft.parseMeta,
        unresolved: assessment.issues,
      },
    };

    validateProblemIR(result);
    return result;
  }
}
