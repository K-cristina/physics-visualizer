import type {
  ProblemSolvingCase,
  StudentContext,
} from "../contracts/types.js";
import { validateProblemSolvingCaseDomain } from "../contracts/validate.js";

/** App-level fields collected by the WQ-01 intake form. */
export interface WrongQuestionIntake {
  inputId: string;
  questionText: string;
  confusionText: string;
  attemptedAnswer?: string;
  expectedAnswer?: string;
  sourceLabel?: string;
}

export interface IntakeIssue {
  code: string;
  field: string;
  message: string;
}

export interface IntakeValidationResult {
  valid: boolean;
  issues: IntakeIssue[];
}

export interface IntakeMappingOptions {
  /** Injected in tests so the generated case is deterministic. */
  createdAt?: string;
  /** Overrides the derived caseId when supplied. */
  caseId?: string;
}

export type IntakeMappingResult =
  | { ok: true; value: ProblemSolvingCase }
  | { ok: false; issues: IntakeIssue[] };

const DTO_FIELDS = new Set([
  "inputId",
  "questionText",
  "confusionText",
  "attemptedAnswer",
  "expectedAnswer",
  "sourceLabel",
]);

const OPTIONAL_TEXT_FIELDS = [
  "attemptedAnswer",
  "expectedAnswer",
  "sourceLabel",
] as const;

const STAGE_NAMES = [
  "intake",
  "recognition",
  "understanding",
  "knowledge",
  "solving",
  "verification",
  "presentation",
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function issue(code: string, field: string, message: string): IntakeIssue {
  return { code, field, message };
}

/**
 * Validates only the app DTO. Values are preserved byte-for-byte; trimming is
 * used exclusively to reject blank required text.
 */
export function validateWrongQuestionIntake(value: unknown): IntakeValidationResult {
  const issues: IntakeIssue[] = [];

  if (!isRecord(value)) {
    return {
      valid: false,
      issues: [issue("INVALID_INTAKE_OBJECT", "$", "WrongQuestionIntake must be an object.")],
    };
  }

  for (const field of Object.keys(value)) {
    if (!DTO_FIELDS.has(field)) {
      issues.push(issue("UNKNOWN_FIELD", field, `Unknown intake field: ${field}.`));
    }
  }

  for (const field of ["inputId", "questionText", "confusionText"] as const) {
    const fieldValue = value[field];
    if (typeof fieldValue !== "string") {
      issues.push(issue("FIELD_TYPE_INVALID", field, `${field} must be a string.`));
    } else if (fieldValue.trim().length === 0) {
      issues.push(issue("REQUIRED_TEXT_BLANK", field, `${field} must not be blank.`));
    }
  }

  for (const field of OPTIONAL_TEXT_FIELDS) {
    const fieldValue = value[field];
    if (fieldValue !== undefined && typeof fieldValue !== "string") {
      issues.push(issue("FIELD_TYPE_INVALID", field, `${field} must be a string when present.`));
    }
  }

  return { valid: issues.length === 0, issues };
}

function buildStudentContext(intake: WrongQuestionIntake): StudentContext {
  const context: StudentContext = { confusionText: intake.confusionText };
  if (intake.attemptedAnswer !== undefined) {
    context.attemptedAnswer = intake.attemptedAnswer;
  }
  if (intake.expectedAnswer !== undefined) {
    context.expectedAnswer = intake.expectedAnswer;
  }
  if (intake.sourceLabel !== undefined) {
    context.sourceLabel = intake.sourceLabel;
  }
  return context;
}

/**
 * Maps a validated intake DTO onto the existing ProblemSolvingCase aggregate.
 * The original question and each context field get independent evidence; no
 * parsed value is written into solving artifacts at this stage.
 */
export function mapWrongQuestionIntakeToCase(
  value: unknown,
  options: IntakeMappingOptions = {},
): IntakeMappingResult {
  const validation = validateWrongQuestionIntake(value);
  if (!validation.valid) return { ok: false, issues: validation.issues };

  // Validation above guarantees the DTO shape; this narrow cast keeps the
  // original strings untouched, including whitespace and punctuation.
  const intake = value as WrongQuestionIntake;
  const evidence: ProblemSolvingCase["evidence"] = [
    {
      evidenceId: "evidence-question",
      sourceType: "user_input",
      description: `Original question text: ${intake.questionText}`,
    },
    {
      evidenceId: "evidence-confusion",
      sourceType: "user_input",
      description: `Student confusion: ${intake.confusionText}`,
    },
  ];

  if (intake.attemptedAnswer !== undefined) {
    evidence.push({
      evidenceId: "evidence-attempted-answer",
      sourceType: "user_input",
      description: `Student attempted answer: ${intake.attemptedAnswer}`,
    });
  }
  if (intake.expectedAnswer !== undefined) {
    evidence.push({
      evidenceId: "evidence-expected-answer",
      sourceType: "user_input",
      description: `Student-supplied expected answer: ${intake.expectedAnswer}`,
    });
  }
  if (intake.sourceLabel !== undefined) {
    evidence.push({
      evidenceId: "evidence-source-label",
      sourceType: "user_input",
      description: `Question source: ${intake.sourceLabel}`,
    });
  }

  const mapped: ProblemSolvingCase = {
    caseId: options.caseId ?? `case-${intake.inputId}`,
    schemaVersion: "1.0.0",
    createdAt: options.createdAt ?? new Date().toISOString(),
    status: "received",
    input: {
      inputId: intake.inputId,
      studentQuestion: intake.questionText,
      media: [],
      studentContext: buildStudentContext(intake),
    },
    stages: STAGE_NAMES.map((stage) => ({
      stage,
      status: stage === "intake" ? "completed" : "not_started",
      attempt: 1,
    })),
    evidence,
    errors: [],
  };

  const domain = validateProblemSolvingCaseDomain(mapped);
  if (!domain.valid) {
    return {
      ok: false,
      issues: domain.issues.map((item) =>
        issue("MAPPED_CASE_INVALID", item.path, item.message),
      ),
    };
  }

  return { ok: true, value: mapped };
}

/** Returns the verbatim question text used by the deterministic parser. */
export function getOriginalQuestionText(value: ProblemSolvingCase): string {
  return typeof value.input.studentQuestion === "string"
    ? value.input.studentQuestion
    : "";
}
