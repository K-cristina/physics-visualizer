import assert from "node:assert/strict";
import test from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  mapWrongQuestionIntakeToCase,
  validateWrongQuestionIntake,
  type WrongQuestionIntake,
} from "../src/problem-solving/intake/wrongQuestionIntake.js";
import { validateProblemSolvingCaseDomain } from "../src/problem-solving/contracts/validate.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schema = JSON.parse(readFileSync(path.join(root, "specs/problem-solving-case.schema.json"), "utf8"));
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validateSchema = ajv.compile(schema);

const intake: WrongQuestionIntake = {
  inputId: "input-001",
  questionText: "  质量为 1.0 kg 的物块。  ",
  confusionText: "  为什么 t=1.96 s 取静摩擦侧？  ",
  attemptedAnswer: "3.92 N",
  expectedAnswer: "1.96 s",
  sourceLabel: "练习册第 3 题",
};

test("WQ-IN-01 validates a complete text-first intake", () => {
  const result = validateWrongQuestionIntake(intake);
  assert.deepEqual(result, { valid: true, issues: [] });
});

test("WQ-IN-02 rejects blank required fields and unknown fields", () => {
  const blank = validateWrongQuestionIntake({
    inputId: "input-002",
    questionText: "   ",
    confusionText: "疑问",
  });
  assert.ok(blank.issues.some((item) => item.code === "REQUIRED_TEXT_BLANK" && item.field === "questionText"));

  const extra = validateWrongQuestionIntake({ ...intake, invented: true });
  assert.ok(extra.issues.some((item) => item.code === "UNKNOWN_FIELD" && item.field === "invented"));
});

test("WQ-IN-03 maps text-only intake onto a schema-valid ProblemSolvingCase", () => {
  const result = mapWrongQuestionIntakeToCase(intake, {
    createdAt: "2026-12-12T00:00:00.000Z",
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;

  const value = result.value;
  assert.equal(validateSchema(value), true);
  assert.deepEqual(validateProblemSolvingCaseDomain(value), { valid: true, issues: [] });
  assert.equal(value.input.studentQuestion, intake.questionText);
  assert.deepEqual(value.input.media, []);
  assert.deepEqual(value.input.studentContext, {
    confusionText: intake.confusionText,
    attemptedAnswer: intake.attemptedAnswer,
    expectedAnswer: intake.expectedAnswer,
    sourceLabel: intake.sourceLabel,
  });
  assert.equal(value.status, "received");
});

test("WQ-IN-04 preserves raw strings byte-for-byte and creates separate context evidence", () => {
  const result = mapWrongQuestionIntakeToCase(intake, {
    createdAt: "2026-12-12T00:00:00.000Z",
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;

  const ids = result.value.evidence.map((item) => item.evidenceId);
  assert.deepEqual(ids, [
    "evidence-question",
    "evidence-confusion",
    "evidence-attempted-answer",
    "evidence-expected-answer",
    "evidence-source-label",
  ]);
  assert.ok(result.value.evidence.every((item) => item.sourceType === "user_input"));
  assert.ok(result.value.evidence[0].description.includes(intake.questionText));
  assert.ok(result.value.evidence[1].description.includes(intake.confusionText));
  assert.equal(result.value.statement, undefined);
  assert.equal(result.value.derivation, undefined);
  assert.equal(result.value.computedResult, undefined);
});

test("WQ-IN-05 omits absent optional context fields instead of writing undefined", () => {
  const result = mapWrongQuestionIntakeToCase(
    { inputId: "input-003", questionText: "题目", confusionText: "疑问" },
    { createdAt: "2026-12-12T00:00:00.000Z" },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;

  assert.deepEqual(result.value.input.studentContext, { confusionText: "疑问" });
  assert.deepEqual(result.value.evidence.map((item) => item.evidenceId), [
    "evidence-question",
    "evidence-confusion",
  ]);
  assert.equal("attemptedAnswer" in (result.value.input.studentContext ?? {}), false);
});

test("WQ-IN-06 refuses invalid DTOs without producing a case", () => {
  const result = mapWrongQuestionIntakeToCase({
    inputId: "input-004",
    questionText: "题目",
    confusionText: "",
  });
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.ok(result.issues.some((item) => item.code === "REQUIRED_TEXT_BLANK"));
});
