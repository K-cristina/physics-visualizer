import type {
  FieldValue,
  ProblemAmbiguity,
  ProblemSolvingCase,
} from "../contracts/types.js";
import {
  appendCorrectionEvidence,
  registerArtifactDependency,
  stageArtifactId,
} from "../evidence/index.js";

/** Stable machine-readable codes used by the WQ-01 UI and tests. */
export const WQ01_REASON_CODES = [
  "MEDIA_INPUT_UNSUPPORTED",
  "MISSING_REQUIRED_FIELD",
  "CONFLICTING_FIELD",
  "UNSUPPORTED_UNIT",
  "FORCE_FUNCTION_UNSUPPORTED",
  "FORCE_DIRECTION_UNSUPPORTED",
  "SURFACE_UNSUPPORTED",
  "EXTRA_BODY_UNSUPPORTED",
  "EXTERNAL_FORCE_UNSUPPORTED",
  "INITIAL_STATE_UNSUPPORTED",
  "TIME_WINDOW_UNSUPPORTED",
  "CONFIRMATION_REQUIRED",
  "INVALID_CONFIRMED_VALUE",
  "COEFFICIENT_ORDER_UNSUPPORTED",
  "CRITICAL_TIME_OUT_OF_WINDOW",
  "CONFIG_VALIDATION_FAILED",
] as const;

export type Wq01ReasonCode = (typeof WQ01_REASON_CODES)[number];

export type NumericFieldKey =
  | "mass"
  | "gravity"
  | "staticFrictionCoefficient"
  | "kineticFrictionCoefficient"
  | "forceGrowthRate";

export type ConfirmableFieldKey = NumericFieldKey | "forceDirection" | "surface";
export type AssumptionKey =
  | "initialPosition"
  | "initialVelocity"
  | "startTime"
  | "endTime"
  | "sampleInterval";

export type ConfirmableValue = number | "right" | "horizontal_rough";

export interface ParsedFrictionField {
  key: ConfirmableFieldKey;
  label: string;
  value: ConfirmableValue;
  unit: string;
  status: "inferred" | "confirmed";
  sourceEvidenceId: string;
  source: "student" | "confirmation";
}

export interface FrictionAssumption {
  key: AssumptionKey;
  label: string;
  value: number;
  unit: string;
  sourceEvidenceId: string;
  confirmed: boolean;
}

export interface FieldIssue {
  code: Wq01ReasonCode;
  description: string;
  candidateInterpretations?: string[];
}

export interface FrictionPilotUnderstanding {
  status: "needs_confirmation" | "ready_for_adapter" | "unsupported";
  /** A new case with understanding artifacts; the caller's case is not mutated. */
  case: ProblemSolvingCase;
  fields: Partial<Record<ConfirmableFieldKey, ParsedFrictionField>>;
  assumptions: FrictionAssumption[];
  ambiguities: ProblemAmbiguity[];
  reasonCode?: Wq01ReasonCode;
  explanation: string;
  blockingFields: string[];
  /** Internal issue map; exposed so the UI can render field-level prompts. */
  fieldIssues: Partial<Record<ConfirmableFieldKey, FieldIssue>>;
}

export interface FrictionPilotConfirmation {
  values?: Partial<Record<ConfirmableFieldKey, ConfirmableValue>>;
  assumptions?: Partial<Record<AssumptionKey, boolean>>;
}

const QUESTION_EVIDENCE_ID = "evidence-question";
const ASSUMPTION_EVIDENCE_ID = "evidence-app-assumptions";

const FIELD_LABELS: Record<ConfirmableFieldKey, string> = {
  mass: "质量",
  gravity: "重力加速度",
  staticFrictionCoefficient: "最大静摩擦因数",
  kineticFrictionCoefficient: "动摩擦因数",
  forceGrowthRate: "拉力增长率",
  forceDirection: "拉力方向",
  surface: "接触面",
};

const FIELD_UNITS: Record<ConfirmableFieldKey, string> = {
  mass: "kg",
  gravity: "m/s²",
  staticFrictionCoefficient: "dimensionless",
  kineticFrictionCoefficient: "dimensionless",
  forceGrowthRate: "N/s",
  forceDirection: "",
  surface: "",
};

const CONFIRMABLE_KEYS: ConfirmableFieldKey[] = [
  "mass",
  "gravity",
  "staticFrictionCoefficient",
  "kineticFrictionCoefficient",
  "forceGrowthRate",
  "forceDirection",
  "surface",
];

const ASSUMPTION_DEFINITIONS: Array<Omit<FrictionAssumption, "confirmed">> = [
  {
    key: "initialPosition",
    label: "初始位置固定为 0 m",
    value: 0,
    unit: "m",
    sourceEvidenceId: ASSUMPTION_EVIDENCE_ID,
  },
  {
    key: "initialVelocity",
    label: "初速度固定为 0 m/s",
    value: 0,
    unit: "m/s",
    sourceEvidenceId: ASSUMPTION_EVIDENCE_ID,
  },
  {
    key: "startTime",
    label: "起始时间固定为 0 s",
    value: 0,
    unit: "s",
    sourceEvidenceId: ASSUMPTION_EVIDENCE_ID,
  },
  {
    key: "endTime",
    label: "标准观察窗口固定为 0–4 s",
    value: 4,
    unit: "s",
    sourceEvidenceId: ASSUMPTION_EVIDENCE_ID,
  },
  {
    key: "sampleInterval",
    label: "采样间隔固定为 1/60 s",
    value: 1 / 60,
    unit: "s",
    sourceEvidenceId: ASSUMPTION_EVIDENCE_ID,
  },
];

interface HardUnsupportedRule {
  pattern: RegExp;
  code: Wq01ReasonCode;
  explanation: string;
}

const HARD_UNSUPPORTED_RULES: HardUnsupportedRule[] = [
  {
    pattern: /斜面|倾斜面|inclined\s+plane|incline/i,
    code: "SURFACE_UNSUPPORTED",
    explanation: "当前试点只支持粗糙水平面，不支持斜面或倾斜接触面。",
  },
  {
    pattern: /滑轮|pulley/i,
    code: "EXTRA_BODY_UNSUPPORTED",
    explanation: "当前试点不支持滑轮机构。",
  },
  {
    pattern: /弹簧|spring/i,
    code: "EXTERNAL_FORCE_UNSUPPORTED",
    explanation: "当前试点不支持弹簧力。",
  },
  {
    pattern: /两个物块|两个物体|第二个物块|second\s+block|two\s+blocks|multiple\s+bodies/i,
    code: "EXTRA_BODY_UNSUPPORTED",
    explanation: "当前试点只支持一个物块。",
  },
  {
    pattern: /额外(?:的)?外力|另一个力|additional\s+force|another\s+force/i,
    code: "EXTERNAL_FORCE_UNSUPPORTED",
    explanation: "当前试点只支持一个随时间线性增加的拉力。",
  },
  {
    pattern: /撤去(?:拉力|外力)|force\s+removed/i,
    code: "EXTERNAL_FORCE_UNSUPPORTED",
    explanation: "当前试点不支持中途撤去外力的情形。",
  },
  {
    pattern: /法向力(?:随|改变|变化)|changing\s+normal\s+force/i,
    code: "EXTERNAL_FORCE_UNSUPPORTED",
    explanation: "当前试点要求支持力保持为 mg。",
  },
  {
    pattern: /向左|向左侧|to\s+the\s+left|leftward/i,
    code: "FORCE_DIRECTION_UNSUPPORTED",
    explanation: "当前试点只支持水平向右的拉力。",
  },
  {
    pattern: /(?:初速度|初始速度)(?:为|=)\s*[1-9]\d*(?:\.\d+)?\s*(?:m\/s|米\/秒)?/i,
    code: "INITIAL_STATE_UNSUPPORTED",
    explanation: "当前试点要求初速度为 0。",
  },
  {
    pattern: /initial\s+velocity\s*(?:is|=)\s*[1-9]/i,
    code: "INITIAL_STATE_UNSUPPORTED",
    explanation: "当前试点要求初速度为 0。",
  },
];

// LaTeX inputs frequently place spacing/commands between a number and its
// unit, e.g. `1.0\,\mathrm{kg}`. These fragments keep the grammar bounded to
// the same supported units while accepting that presentation form.
const LATEX_GAP = String.raw`(?:\\,|\\;|\\!|\\:|\\ |\s)*`;
const KG_UNIT = String.raw`(?:kg|\\mathrm\{kg\}|\\text\{kg\})`;
const NEWTON_UNIT = String.raw`(?:N|\\mathrm\{N\}|\\text\{N\})`;
const SECOND_UNIT = String.raw`(?:s|\\mathrm\{s\}|\\text\{s\})`;

const MASS_PATTERNS: RegExp[] = [
  new RegExp(
    String.raw`(?:质量为|质量)\s*\\?\(?\s*(\d+(?:\.\d+)?)\s*` +
      LATEX_GAP +
      KG_UNIT +
      String.raw`\s*\\?\)?`,
    "gi",
  ),
  new RegExp(
    String.raw`\bm\s*=\s*\\?\(?\s*(\d+(?:\.\d+)?)\s*` +
      LATEX_GAP +
      KG_UNIT +
      String.raw`\s*\\?\)?`,
    "gi",
  ),
  new RegExp(
    String.raw`(?:a|the)\s+\\?\(?\s*(\d+(?:\.\d+)?)\s*` +
      LATEX_GAP +
      KG_UNIT +
      String.raw`\s*\)?\s+block`,
    "gi",
  ),
];

const GRAVITY_PATTERNS: RegExp[] = [
  /\bg\s*=\s*(\d+(?:\.\d+)?)(?:\s*m\s*\/\s*s\s*(?:\^?\s*2|²))?/gi,
  /重力加速度(?:为|取)?\s*(\d+(?:\.\d+)?)/gi,
];

const STATIC_PATTERNS: RegExp[] = [
  /(?:最大静摩擦(?:力)?因数|静摩擦因数)(?:为|=)?\s*(?:[μµ]\s*_?\s*s\s*=\s*)?\\?\(?\s*(\d+(?:\.\d+)?)/gi,
  /(?:maximum\s+)?static\s+friction\s+coefficient\s*(?:is|=)?\s*(\d+(?:\.\d+)?)/gi,
  /[μµ]\s*_?\s*s\s*=\s*(\d+(?:\.\d+)?)/gi,
];

const KINETIC_PATTERNS: RegExp[] = [
  /(?:动摩擦因数(?:为|=)?)\s*(?:[μµ]\s*_?\s*k\s*=\s*)?\\?\(?\s*(\d+(?:\.\d+)?)/gi,
  /kinetic\s+friction\s+coefficient\s*(?:is|=)?\s*(\d+(?:\.\d+)?)/gi,
  /[μµ]\s*_?\s*k\s*=\s*(\d+(?:\.\d+)?)/gi,
];

const LINEAR_FORCE_PATTERN = new RegExp(
  String.raw`F\s*\(\s*t\s*\)\s*=\s*(\d+(?:\.\d+)?)\s*t\s*` +
    LATEX_GAP +
    NEWTON_UNIT,
  "gi",
);
const CHINESE_FORCE_RATE_PATTERNS: RegExp[] = [
  /(?:拉力大小|拉力)(?:随时间)?(?:按|以)\s*(\d+(?:\.\d+)?)\s*N\s*\/\s*s\s*(?:均匀)?增加/gi,
  /(?:拉力大小|拉力)(?:随时间)?每秒增加\s*(\d+(?:\.\d+)?)\s*N/gi,
];

const RIGHT_PATTERNS: RegExp[] = [
  /水平向右/,
  /向右/,
  /directed\s+to\s+the\s+right/i,
  /horizontal\s+force[^\n.]*\bright\b/i,
];

const HORIZONTAL_PATTERNS: RegExp[] = [
  /粗糙水平面|水平面|水平地面/,
  /rough\s+horizontal|horizontal\s+surface/i,
];

const UNSUPPORTED_UNIT_RULES: Array<{ key: ConfirmableFieldKey; pattern: RegExp }> = [
  {
    key: "mass",
    pattern: /(?:(?:质量为|质量)|\bm\s*=)\s*\d+(?:\.\d+)?\s*(?:g|克|lb|磅|N)\b/gi,
  },
  {
    key: "gravity",
    pattern: /\bg\s*=\s*\d+(?:\.\d+)?\s*(?:cm|ft|km)\s*\/\s*s\s*(?:\^?\s*2|²)?/gi,
  },
  {
    key: "forceGrowthRate",
    pattern: /F\s*\(\s*t\s*\)\s*=\s*\d+(?:\.\d+)?\s*t\s*(?:kg|kN|lb)/gi,
  },
  {
    key: "forceGrowthRate",
    pattern: /(?:拉力大小|拉力)(?:随时间)?(?:按|以)\s*\d+(?:\.\d+)?\s*(?:kg|lb|kN)(?!\s*\/\s*s)/gi,
  },
];

function cloneCase(value: ProblemSolvingCase): ProblemSolvingCase {
  return structuredClone(value);
}

function appendEvidenceOnce(
  target: ProblemSolvingCase,
  evidence: ProblemSolvingCase["evidence"][number],
): void {
  if (!target.evidence.some((item) => item.evidenceId === evidence.evidenceId)) {
    target.evidence.push(evidence);
  }
}

type EvidenceEntry = ProblemSolvingCase["evidence"][number];

/** Newest correction for a field; ties resolve to the later catalog entry. */
function findLatestCorrectionEvidence(
  value: ProblemSolvingCase,
  fieldKey: ConfirmableFieldKey,
): EvidenceEntry | undefined {
  let latest: EvidenceEntry | undefined;
  for (const item of value.evidence) {
    if (item.sourceType !== "human_correction" || item.subjectField !== fieldKey) {
      continue;
    }
    if (!latest || (item.revision ?? 1) >= (latest.revision ?? 1)) {
      latest = item;
    }
  }
  return latest;
}

/** Reads the value that a prior correction made authoritative, if available. */
function findEvidenceBackedValue(
  value: ProblemSolvingCase,
  evidenceId: string,
): ConfirmableValue | undefined {
  const field = value.statement?.knownConditions.find((item) =>
    item.sourceEvidenceIds.includes(evidenceId),
  );
  const candidate = field?.value;
  if (typeof candidate === "number" && Number.isFinite(candidate)) return candidate;
  if (candidate === "right" || candidate === "horizontal_rough") return candidate;
  return undefined;
}

function collectNumbers(text: string, patterns: RegExp[]): number[] {
  const values = new Set<number>();
  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed)) values.add(parsed);
    }
  }
  return [...values];
}

function collectPairValues(
  text: string,
  pattern: RegExp,
): { left: number[]; right: number[] } {
  const left = new Set<number>();
  const right = new Set<number>();
  pattern.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const first = Number(match[1]);
    const second = Number(match[2]);
    if (Number.isFinite(first)) left.add(first);
    if (Number.isFinite(second)) right.add(second);
  }
  return { left: [...left], right: [...right] };
}

function hasAnyPattern(text: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => {
    pattern.lastIndex = 0;
    return pattern.test(text);
  });
}

function getQuestionText(value: ProblemSolvingCase): string {
  return typeof value.input.studentQuestion === "string"
    ? value.input.studentQuestion
    : "";
}

function makeAmbiguity(
  key: ConfirmableFieldKey | `assumption.${AssumptionKey}`,
  issueValue: FieldIssue,
): ProblemAmbiguity {
  return {
    ambiguityId: `amb-${key.replace(".", "-")}`,
    description: issueValue.description,
    blocking: true,
    candidateInterpretations: issueValue.candidateInterpretations,
  };
}

function makeField(
  key: ConfirmableFieldKey,
  value: ConfirmableValue,
  status: ParsedFrictionField["status"],
  source: ParsedFrictionField["source"],
  sourceEvidenceId: string,
): ParsedFrictionField {
  return {
    key,
    label: FIELD_LABELS[key],
    value,
    unit: FIELD_UNITS[key],
    status,
    sourceEvidenceId,
    source,
  };
}

function toFieldValue(field: ParsedFrictionField): FieldValue {
  return {
    value: field.value,
    unit: field.unit || undefined,
    status: field.status,
    sourceEvidenceIds: [field.sourceEvidenceId],
    notes: `${field.label}（来源：${field.source === "student" ? "题目原文" : "学生确认"}）`,
  };
}

function buildStatement(
  normalizedText: string,
  fields: Partial<Record<ConfirmableFieldKey, ParsedFrictionField>>,
  assumptions: FrictionAssumption[],
  ambiguities: ProblemAmbiguity[],
): NonNullable<ProblemSolvingCase["statement"]> {
  const knownConditions = CONFIRMABLE_KEYS
    .map((key) => fields[key])
    .filter((field): field is ParsedFrictionField => Boolean(field))
    .map(toFieldValue);

  const constraints: FieldValue[] = assumptions.map((assumption) => ({
    value: assumption.value,
    unit: assumption.unit,
    status: assumption.confirmed ? "confirmed" : "needs_confirmation",
    sourceEvidenceIds: [assumption.sourceEvidenceId],
    notes: assumption.label,
  }));

  return {
    normalizedText,
    knownConditions,
    unknownTargets: [
      { name: "motionStartTime", unit: "s", description: "开始运动的时刻" },
      { name: "frictionBeforeAndAfterTransition", unit: "N", description: "临界前后摩擦力" },
      { name: "accelerationAfterMotionBegins", unit: "m/s²", description: "滑动后的加速度" },
      { name: "motionDuringWindow", description: "0–4 s 内的运动情况" },
    ],
    constraints,
    ambiguities,
  };
}

function markUnderstandingStages(target: ProblemSolvingCase): void {
  const byName = new Map(target.stages.map((stage) => [stage.stage, stage]));
  const recognition = byName.get("recognition");
  const understanding = byName.get("understanding");
  // Text intake needs no OCR; recognition is a verbatim passthrough and is
  // therefore complete before understanding runs.
  if (recognition) {
    recognition.status = "completed";
    recognition.outputVersion = "text-passthrough-v1";
  }
  if (understanding) understanding.status = "completed";
}

function makeUnsupportedUnderstanding(
  original: ProblemSolvingCase,
  questionText: string,
  code: Wq01ReasonCode,
  explanation: string,
): FrictionPilotUnderstanding {
  const working = cloneCase(original);
  working.status = "unable_to_solve";
  working.statement = buildStatement(questionText, {}, [], []);
  markUnderstandingStages(working);
  working.errors = [
    {
      code,
      stage: "understanding",
      message: explanation,
      userMessage: explanation,
      retryable: true,
    },
  ];
  return {
    status: "unsupported",
    case: working,
    fields: {},
    assumptions: [],
    ambiguities: [],
    reasonCode: code,
    explanation,
    blockingFields: [],
    fieldIssues: {},
  };
}

/**
 * Extracts only explicitly supported tokens from the original question.
 * Student attempt/reference answers are never passed to this function.
 */
export function parseFrictionPilot(
  original: ProblemSolvingCase,
  confirmation: FrictionPilotConfirmation = {},
): FrictionPilotUnderstanding {
  const questionText = getQuestionText(original);
  if (questionText.trim().length === 0) {
    if (original.input.media.length > 0) {
      return makeUnsupportedUnderstanding(
        original,
        questionText,
        "MEDIA_INPUT_UNSUPPORTED",
        "WQ-01 仅支持文字输入；当前没有可用的 OCR，不能从图片或 PDF 推断题目条件。",
      );
    }
    return makeUnsupportedUnderstanding(
      original,
      questionText,
      "MISSING_REQUIRED_FIELD",
      "题目原文为空，无法确定题目条件。",
    );
  }

  let working = cloneCase(original);
  appendEvidenceOnce(working, {
    evidenceId: ASSUMPTION_EVIDENCE_ID,
    sourceType: "model_inference",
    description: "App-controlled fixed assumptions displayed for student confirmation.",
    subjectField: "app-assumptions",
  });

  for (const rule of HARD_UNSUPPORTED_RULES) {
    if (rule.pattern.test(questionText)) {
      return makeUnsupportedUnderstanding(
        original,
        questionText,
        rule.code,
        rule.explanation,
      );
    }
  }

  const linearForceValues = collectNumbers(questionText, [LINEAR_FORCE_PATTERN]);
  const forceExpressionRemainder = questionText.replace(
    new RegExp(LINEAR_FORCE_PATTERN.source, "gi"),
    "",
  );
  if (/F\s*\(\s*t\s*\)\s*=/i.test(forceExpressionRemainder)) {
    return makeUnsupportedUnderstanding(
      original,
      questionText,
      "FORCE_FUNCTION_UNSUPPORTED",
      "只支持 F(t)=k·t（零截距、线性）的拉力；当前拉力表达式不在支持范围内。",
    );
  }

  const timeWindowPattern = new RegExp(
    String.raw`0\s*(?:[–—\-~至到]|\\sim)\s*(\d+(?:\.\d+)?)\s*` +
      LATEX_GAP +
      SECOND_UNIT,
    "gi",
  );
  let timeWindowMatch: RegExpExecArray | null;
  while ((timeWindowMatch = timeWindowPattern.exec(questionText)) !== null) {
    const end = Number(timeWindowMatch[1]);
    if (Number.isFinite(end) && end !== 4) {
      return makeUnsupportedUnderstanding(
        original,
        questionText,
        "TIME_WINDOW_UNSUPPORTED",
        "WQ-01 仅支持标准 0–4 s 观察窗口。",
      );
    }
  }

  const coefficientPairPattern =
    /coefficients?\s+of\s+maximum\s+static\s+friction\s+and\s+kinetic\s+friction\s+are\s+(\d+(?:\.\d+)?)\s+and\s+(\d+(?:\.\d+)?)/gi;
  const coefficientPair = collectPairValues(questionText, coefficientPairPattern);

  const rawValues: Record<NumericFieldKey, number[]> = {
    mass: collectNumbers(questionText, MASS_PATTERNS),
    gravity: collectNumbers(questionText, GRAVITY_PATTERNS),
    staticFrictionCoefficient: [
      ...new Set([
        ...collectNumbers(questionText, STATIC_PATTERNS),
        ...coefficientPair.left,
      ]),
    ],
    kineticFrictionCoefficient: [
      ...new Set([
        ...collectNumbers(questionText, KINETIC_PATTERNS),
        ...coefficientPair.right,
      ]),
    ],
    forceGrowthRate: [
      ...new Set([
        ...linearForceValues,
        ...collectNumbers(questionText, CHINESE_FORCE_RATE_PATTERNS),
      ]),
    ],
  };

  const fields: Partial<Record<ConfirmableFieldKey, ParsedFrictionField>> = {};
  const fieldIssues: Partial<Record<ConfirmableFieldKey, FieldIssue>> = {};

  for (const key of Object.keys(rawValues) as NumericFieldKey[]) {
    const values = rawValues[key];
    if (values.length === 0) {
      fieldIssues[key] = {
        code: "MISSING_REQUIRED_FIELD",
        description: `未能从题目原文唯一确定「${FIELD_LABELS[key]}」，请补充或确认。`,
      };
    } else if (values.length > 1) {
      fieldIssues[key] = {
        code: "CONFLICTING_FIELD",
        description: `题目中出现多个不同的「${FIELD_LABELS[key]}」取值，必须确认唯一值。`,
        candidateInterpretations: values.map(String),
      };
    } else {
      fields[key] = makeField(key, values[0], "inferred", "student", QUESTION_EVIDENCE_ID);
    }
  }

  for (const rule of UNSUPPORTED_UNIT_RULES) {
    rule.pattern.lastIndex = 0;
    if (rule.pattern.test(questionText)) {
      fieldIssues[rule.key] = {
        code: "UNSUPPORTED_UNIT",
        description: `「${FIELD_LABELS[rule.key]}」使用了本试点不支持的单位，请按 kg、m/s² 或 N/s 确认数值。`,
      };
      delete fields[rule.key];
    }
  }

  if (hasAnyPattern(questionText, RIGHT_PATTERNS)) {
    fields.forceDirection = makeField(
      "forceDirection",
      "right",
      "inferred",
      "student",
      QUESTION_EVIDENCE_ID,
    );
  } else {
    fieldIssues.forceDirection = {
      code: "MISSING_REQUIRED_FIELD",
      description: "题目未明确说明拉力是否水平向右，请确认。",
      candidateInterpretations: ["水平向右"],
    };
  }

  if (hasAnyPattern(questionText, HORIZONTAL_PATTERNS)) {
    fields.surface = makeField(
      "surface",
      "horizontal_rough",
      "inferred",
      "student",
      QUESTION_EVIDENCE_ID,
    );
  } else {
    fieldIssues.surface = {
      code: "MISSING_REQUIRED_FIELD",
      description: "题目未明确说明接触面为粗糙水平面，请确认。",
      candidateInterpretations: ["粗糙水平面"],
    };
  }

  const confirmValues = confirmation.values ?? {};
  for (const key of CONFIRMABLE_KEYS) {
    const supplied = confirmValues[key];
    if (supplied === undefined) continue;

    if (key === "forceDirection" && supplied !== "right") {
      return makeUnsupportedUnderstanding(
        original,
        questionText,
        "FORCE_DIRECTION_UNSUPPORTED",
        "当前试点只支持水平向右的拉力。",
      );
    }
    if (key === "surface" && supplied !== "horizontal_rough") {
      return makeUnsupportedUnderstanding(
        original,
        questionText,
        "SURFACE_UNSUPPORTED",
        "当前试点只支持粗糙水平面。",
      );
    }
    if (
      key !== "forceDirection" &&
      key !== "surface" &&
      (typeof supplied !== "number" || !Number.isFinite(supplied))
    ) {
      fieldIssues[key] = {
        code: "INVALID_CONFIRMED_VALUE",
        description: `「${FIELD_LABELS[key]}」确认值必须是有限数字。`,
      };
      delete fields[key];
      continue;
    }

    const existing = fields[key];
    const latestCorrection = findLatestCorrectionEvidence(working, key);
    const previousEvidenceId =
      latestCorrection?.evidenceId ?? existing?.sourceEvidenceId ?? QUESTION_EVIDENCE_ID;
    const previousValue =
      (latestCorrection
        ? findEvidenceBackedValue(original, latestCorrection.evidenceId)
        : undefined) ?? existing?.value;
    if (previousValue === supplied) {
      fields[key] = makeField(
        key,
        supplied,
        "confirmed",
        latestCorrection ? "confirmation" : "student",
        previousEvidenceId,
      );
    } else {
      const correction = appendCorrectionEvidence(working, {
        fieldKey: key,
        description: `Student-confirmed ${FIELD_LABELS[key]}: ${String(supplied)}`,
        derivedFromEvidenceIds: [previousEvidenceId],
      });
      working = correction.case;
      fields[key] = makeField(
        key,
        supplied,
        "confirmed",
        "confirmation",
        correction.evidence.evidenceId,
      );
    }
    delete fieldIssues[key];
  }

  const assumptions = ASSUMPTION_DEFINITIONS.map((definition) => ({
    ...definition,
    confirmed: confirmation.assumptions?.[definition.key] === true,
  }));

  const provenanceEvidenceIds = [
    ...new Set([
      ...Object.values(fields)
        .map((field) => field?.sourceEvidenceId)
        .filter((id): id is string => Boolean(id)),
      ...assumptions.map((assumption) => assumption.sourceEvidenceId),
    ]),
  ].sort((a, b) => a.localeCompare(b));

  working = registerArtifactDependency(working, {
    artifactId: "artifact-statement",
    artifactKind: "statement",
    dependsOnEvidenceIds: provenanceEvidenceIds,
  });
  working = registerArtifactDependency(working, {
    artifactId: stageArtifactId("understanding"),
    artifactKind: "stage",
    stage: "understanding",
    dependsOnEvidenceIds: provenanceEvidenceIds,
  });

  const blockingFields: string[] = [];
  for (const key of CONFIRMABLE_KEYS) {
    if (!fields[key] || fields[key].status !== "confirmed") {
      blockingFields.push(key);
      if (!fieldIssues[key]) {
        fieldIssues[key] = {
          code: "CONFIRMATION_REQUIRED",
          description: `请确认「${FIELD_LABELS[key]}」。`,
        };
      }
    }
  }
  for (const assumption of assumptions) {
    if (!assumption.confirmed) {
      const blockKey = `assumption.${assumption.key}` as const;
      blockingFields.push(blockKey);
    }
  }

  const ambiguities: ProblemAmbiguity[] = [];
  for (const key of CONFIRMABLE_KEYS) {
    const issueValue = fieldIssues[key];
    if (issueValue && blockingFields.includes(key)) {
      ambiguities.push(makeAmbiguity(key, issueValue));
    }
  }
  for (const assumption of assumptions) {
    if (!assumption.confirmed) {
      ambiguities.push(
        makeAmbiguity(`assumption.${assumption.key}`, {
          code: "CONFIRMATION_REQUIRED",
          description: `请确认固定模型假设：${assumption.label}。`,
        }),
      );
    }
  }

  const firstIssue =
    CONFIRMABLE_KEYS.map((key) => fieldIssues[key]?.code).find(
      (code): code is Wq01ReasonCode => Boolean(code) && blockingFields.length > 0,
    ) ??
    (blockingFields.length > 0 ? "CONFIRMATION_REQUIRED" : undefined);

  working.status = blockingFields.length > 0 ? "needs_clarification" : "processing";
  working.statement = buildStatement(questionText, fields, assumptions, ambiguities);
  working.errors = [];
  markUnderstandingStages(working);

  return {
    status: blockingFields.length > 0 ? "needs_confirmation" : "ready_for_adapter",
    case: working,
    fields,
    assumptions,
    ambiguities,
    reasonCode: firstIssue,
    explanation:
      blockingFields.length > 0
        ? "已保留题目原文；请确认或补充被标记的字段与固定模型假设。"
        : "所有必需条件与固定模型假设均已确认，可以生成适配预览。",
    blockingFields,
    fieldIssues,
  };
}
