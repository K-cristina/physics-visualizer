import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import test from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
import type { ProblemSolvingCase } from "../src/problem-solving/contracts/types.js";
import { validateProblemSolvingCaseDomain } from "../src/problem-solving/contracts/validate.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schema = JSON.parse(readFileSync(path.join(root, "specs/problem-solving-case.schema.json"), "utf8"));
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validateSchema = ajv.compile(schema);

function baseCase(): ProblemSolvingCase {
  return {
    caseId: "case-001",
    schemaVersion: "1.0.0",
    createdAt: "2026-12-12T00:00:00.000Z",
    status: "received",
    input: { inputId: "input-001", media: [{ mediaId: "image-001", mediaType: "image", assetRef: "fixture://question.png" }] },
    stages: [],
    evidence: [{ evidenceId: "ev-input", sourceType: "user_input", description: "Student-provided problem image." }],
    errors: [],
  };
}

function verifiedCase(): ProblemSolvingCase {
  const value = baseCase();
  value.status = "solved_verified";
  value.statement = { normalizedText: "A verified sample problem.", knownConditions: [], unknownTargets: [], constraints: [], ambiguities: [] };
  value.derivation = { derivationId: "der-001", steps: [{ stepId: "step-1", statement: "Apply the governing relation.", formulaRefs: ["formula-1"], evidenceIds: ["ev-input"] }], formulas: [{ formulaId: "formula-1", latex: "F=ma", plainText: "F = ma" }] };
  value.computedResult = { values: [{ target: "acceleration", value: 2, unit: "m/s^2", evidenceIds: ["ev-input"] }] };
  value.verification = { status: "passed", checks: [{ checkId: "dimensions", status: "passed", description: "Dimensions are consistent.", evidenceIds: ["ev-input"] }] };
  value.presentation = { finalAnswer: "2 m/s^2", reasoningSteps: [{ stepId: "step-1", title: "Apply Newton's second law", content: "Substitute the known values." }], assumptions: [], caveats: [], verificationSummary: "All required checks passed." };
  value.stages = ["intake", "recognition", "understanding", "knowledge", "solving", "verification", "presentation"].map((stage) => ({ stage, status: "completed", attempt: 1 })) as ProblemSolvingCase["stages"];
  return value;
}

test("Draft 2020-12 schema compiles with Ajv2020", () => {
  assert.equal(validateSchema(baseCase()), true);
});

test("schema accepts text-only ProblemInput without fabricated media", () => {
  const value = baseCase();
  value.input = {
    inputId: "input-text",
    studentQuestion: "质量为 1 kg 的物块。",
    media: [],
    studentContext: {
      confusionText: "不清楚为什么临界时刻按静摩擦侧读数。",
      attemptedAnswer: "3.92 N",
      expectedAnswer: "1.96 s",
      sourceLabel: "练习册",
    },
  };
  assert.equal(validateSchema(value), true);
  assert.equal(validateProblemSolvingCaseDomain(value).valid, true);
});

test("schema accepts legacy media-only ProblemInput", () => {
  assert.equal(validateSchema(baseCase()), true);
});

test("schema accepts combined text and media ProblemInput", () => {
  const value = baseCase();
  value.input = {
    ...value.input,
    studentQuestion: "请解释这道题。",
  };
  assert.equal(validateSchema(value), true);
});

test("schema rejects ProblemInput with neither text nor media", () => {
  const value = baseCase() as unknown as Record<string, unknown>;
  value.input = { inputId: "input-empty", media: [] };
  assert.equal(validateSchema(value), false);

  const blank = baseCase() as unknown as Record<string, unknown>;
  blank.input = { inputId: "input-blank", media: [], studentQuestion: "   " };
  assert.equal(validateSchema(blank), false);
});

test("schema validates studentContext shape and rejects unknown context fields", () => {
  const value = baseCase();
  value.input = {
    inputId: "input-context",
    studentQuestion: "题目原文",
    media: [],
    studentContext: { confusionText: "不明白滑动阶段" },
  };
  assert.equal(validateSchema(value), true);

  const invalid = { ...value, input: { ...value.input, studentContext: { confusionText: "   " } } };
  assert.equal(validateSchema(invalid), false);

  const extra = {
    ...value,
    input: { ...value.input, studentContext: { confusionText: "疑问", invented: true } },
  };
  assert.equal(validateSchema(extra), false);
});

test("schema rejects missing required fields and unknown top-level fields", () => {
  const missing = baseCase() as unknown as Record<string, unknown>;
  delete missing.caseId;
  assert.equal(validateSchema(missing), false);

  const extra = { ...baseCase(), unrecognized: true };
  assert.equal(validateSchema(extra), false);
});

test("schema rejects solved_verified without all required artifacts", () => {
  const invalid = { ...baseCase(), status: "solved_verified" };
  assert.equal(validateSchema(invalid), false);
});

test("schema rejects solved_verified with inconclusive verification", () => {
  const invalid = { ...verifiedCase(), verification: { status: "inconclusive", checks: [] } };
  assert.equal(validateSchema(invalid), false);
});

test("schema accepts a complete solved_verified case", () => {
  assert.equal(validateSchema(verifiedCase()), true);
});

test("schema rejects solved_with_caveats without caveats", () => {
  const invalid = {
    ...baseCase(),
    status: "solved_with_caveats",
    verification: { status: "inconclusive", checks: [] },
    presentation: { finalAnswer: "Tentative", reasoningSteps: [], assumptions: [], caveats: [], verificationSummary: "Incomplete." },
  };
  assert.equal(validateSchema(invalid), false);
});

test("domain validator accepts a complete verified case", () => {
  const result = validateProblemSolvingCaseDomain(verifiedCase());
  assert.deepEqual(result, { valid: true, issues: [] });
});

test("domain validator requires units for numeric physical conditions", () => {
  const value = baseCase();
  value.statement = {
    normalizedText: "Mass is provided.",
    knownConditions: [{ value: 2, status: "confirmed", sourceEvidenceIds: ["ev-input"] }],
    unknownTargets: [],
    constraints: [],
    ambiguities: [],
  };
  const result = validateProblemSolvingCaseDomain(value);
  assert.ok(result.issues.some((item) => item.code === "NUMERIC_VALUE_UNIT_REQUIRED"));
});

test("domain validator rejects dangling evidence references", () => {
  const value = verifiedCase();
  value.derivation!.steps[0].evidenceIds = ["missing-evidence"];
  const result = validateProblemSolvingCaseDomain(value);
  assert.ok(result.issues.some((item) => item.code === "EVIDENCE_REFERENCE_NOT_FOUND"));
});

test("domain validator checks singular evidenceId references in recognition output", () => {
  const value = baseCase();
  value.recognition = {
    recognitionId: "rec-001",
    status: "completed",
    textBlocks: [{ blockId: "block-1", text: "m=1kg", status: "confirmed", evidenceId: "missing-recognition-evidence" }],
    formulas: [],
    diagramRegions: [],
  };
  const result = validateProblemSolvingCaseDomain(value);
  assert.ok(result.issues.some((item) => item.code === "EVIDENCE_REFERENCE_NOT_FOUND"));
});

test("domain validator rejects duplicate evidence IDs", () => {
  const value = baseCase();
  value.evidence.push({ evidenceId: "ev-input", sourceType: "ocr", description: "Duplicate." });
  const result = validateProblemSolvingCaseDomain(value);
  assert.ok(result.issues.some((item) => item.code === "DUPLICATE_EVIDENCE_ID"));
});

test("blocking ambiguity prevents solving artifacts and requires clarification status", () => {
  const value = verifiedCase();
  value.statement!.ambiguities.push({ ambiguityId: "amb-1", description: "Direction is unclear.", blocking: true });
  value.status = "solved_verified";
  const result = validateProblemSolvingCaseDomain(value);
  assert.ok(result.issues.some((item) => item.code === "BLOCKING_AMBIGUITY_HAS_SOLVING_ARTIFACTS"));
  assert.ok(result.issues.some((item) => item.code === "BLOCKING_AMBIGUITY_STATUS_MISMATCH"));
});

test("domain validator rejects stage progression gaps", () => {
  const value = baseCase();
  value.stages = [
    { stage: "intake", status: "completed", attempt: 1 },
    { stage: "recognition", status: "running", attempt: 1 },
    { stage: "understanding", status: "completed", attempt: 1 },
  ];
  const result = validateProblemSolvingCaseDomain(value);
  assert.ok(result.issues.some((item) => item.code === "STAGE_ORDER_VIOLATION"));
});

test("domain validator rejects a stage whose predecessor record is missing", () => {
  const value = baseCase();
  value.stages = [{ stage: "understanding", status: "running", attempt: 1 }];
  const result = validateProblemSolvingCaseDomain(value);
  assert.ok(result.issues.some((item) => item.code === "STAGE_ORDER_VIOLATION"));
});

test("domain validator rejects duplicate stage records", () => {
  const value = baseCase();
  value.stages = [
    { stage: "intake", status: "completed", attempt: 1 },
    { stage: "intake", status: "completed", attempt: 2 },
  ];
  const result = validateProblemSolvingCaseDomain(value);
  assert.ok(result.issues.some((item) => item.code === "DUPLICATE_STAGE"));
});

test("domain validator requires all stages complete for solved terminal states", () => {
  const value = verifiedCase();
  value.stages.pop();
  const result = validateProblemSolvingCaseDomain(value);
  assert.ok(result.issues.some((item) => item.code === "TERMINAL_STAGE_INCOMPLETE"));
});

test("needs_clarification requires a blocking ambiguity", () => {
  const value = baseCase();
  value.status = "needs_clarification";
  value.statement = { normalizedText: "Unclear problem.", knownConditions: [], unknownTargets: [], constraints: [], ambiguities: [] };
  const result = validateProblemSolvingCaseDomain(value);
  assert.ok(result.issues.some((item) => item.code === "CLARIFICATION_REASON_REQUIRED"));
});

test("unable_to_solve requires a structured error", () => {
  const value = baseCase();
  value.status = "unable_to_solve";
  const result = validateProblemSolvingCaseDomain(value);
  assert.ok(result.issues.some((item) => item.code === "ERROR_REQUIRED"));
});
