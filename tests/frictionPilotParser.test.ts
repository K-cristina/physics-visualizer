import assert from "node:assert/strict";
import test from "node:test";
import { mapWrongQuestionIntakeToCase } from "../src/problem-solving/intake/wrongQuestionIntake.js";
import { validateProblemSolvingCaseDomain } from "../src/problem-solving/contracts/validate.js";
import {
  parseFrictionPilot,
  type FrictionPilotConfirmation,
} from "../src/problem-solving/understanding/frictionPilotParser.js";

const canonicalQuestion =
  "A 1.0 kg block is initially at rest on a rough horizontal surface. " +
  "The coefficients of maximum static friction and kinetic friction are 0.40 and 0.30. " +
  "A horizontal force directed to the right increases uniformly according to F(t)=2t N. " +
  "Take g=9.8 m/s², x(0)=0 and v(0)=0. Determine the motion during 0–4 s.";

const allAssumptions = {
  initialPosition: true,
  initialVelocity: true,
  startTime: true,
  endTime: true,
  sampleInterval: true,
} as const;

const canonicalConfirmation: FrictionPilotConfirmation = {
  values: {
    mass: 1,
    gravity: 9.8,
    staticFrictionCoefficient: 0.4,
    kineticFrictionCoefficient: 0.3,
    forceGrowthRate: 2,
    forceDirection: "right",
    surface: "horizontal_rough",
  },
  assumptions: { ...allAssumptions },
};

function caseFor(questionText: string, confusionText = "不理解临界时刻") {
  const result = mapWrongQuestionIntakeToCase({
    inputId: "parser-input",
    questionText,
    confusionText,
  });
  assert.equal(result.ok, true);
  if (!result.ok) throw new Error("test fixture must be valid");
  return result.value;
}

test("WQ-PARSE-01 canonical question extracts all supported values with units and evidence", () => {
  const understanding = parseFrictionPilot(caseFor(canonicalQuestion));

  assert.equal(understanding.status, "needs_confirmation");
  assert.deepEqual(
    {
      mass: understanding.fields.mass?.value,
      gravity: understanding.fields.gravity?.value,
      static: understanding.fields.staticFrictionCoefficient?.value,
      kinetic: understanding.fields.kineticFrictionCoefficient?.value,
      rate: understanding.fields.forceGrowthRate?.value,
      direction: understanding.fields.forceDirection?.value,
      surface: understanding.fields.surface?.value,
    },
    {
      mass: 1,
      gravity: 9.8,
      static: 0.4,
      kinetic: 0.3,
      rate: 2,
      direction: "right",
      surface: "horizontal_rough",
    },
  );
  assert.equal(understanding.fields.mass?.unit, "kg");
  assert.equal(understanding.fields.gravity?.unit, "m/s²");
  assert.equal(understanding.fields.forceGrowthRate?.unit, "N/s");
  assert.equal(understanding.fields.staticFrictionCoefficient?.unit, "dimensionless");
  assert.equal(understanding.fields.mass?.sourceEvidenceId, "evidence-question");
  assert.equal(understanding.fields.gravity?.source, "student");
  assert.equal(understanding.assumptions.length, 5);
  assert.ok(understanding.assumptions.every((item) => item.confirmed === false));
  assert.deepEqual(validateProblemSolvingCaseDomain(understanding.case), {
    valid: true,
    issues: [],
  });
});

test("WQ-PARSE-02 full confirmation marks every field and assumption confirmed", () => {
  const understanding = parseFrictionPilot(caseFor(canonicalQuestion), canonicalConfirmation);
  assert.equal(understanding.status, "ready_for_adapter");
  assert.deepEqual(understanding.blockingFields, []);
  assert.ok(Object.values(understanding.fields).every((field) => field?.status === "confirmed"));
  assert.ok(understanding.assumptions.every((item) => item.confirmed));
  assert.equal(understanding.case.status, "processing");
  assert.deepEqual(understanding.case.statement?.ambiguities, []);
  assert.deepEqual(validateProblemSolvingCaseDomain(understanding.case), {
    valid: true,
    issues: [],
  });
});

test("WQ-PARSE-03 conflicting numeric matches require confirmation", () => {
  const question =
    "质量为 1 kg 的物块置于粗糙水平面，m=2kg，静摩擦因数 μs=0.4，" +
    "动摩擦因数 μk=0.3，水平向右拉力 F(t)=2t N，g=9.8 m/s²。";
  const understanding = parseFrictionPilot(caseFor(question));
  assert.equal(understanding.fields.mass, undefined);
  assert.equal(understanding.fieldIssues.mass?.code, "CONFLICTING_FIELD");
  assert.ok(understanding.blockingFields.includes("mass"));
  assert.equal(understanding.status, "needs_confirmation");
});

test("WQ-PARSE-04 unsupported units never produce a field value", () => {
  const question =
    "质量为 1 g 的物块置于粗糙水平面，静摩擦因数 μs=0.4，动摩擦因数 μk=0.3，" +
    "水平向右拉力 F(t)=2t N，g=9.8 m/s²。";
  const understanding = parseFrictionPilot(caseFor(question));
  assert.equal(understanding.fields.mass, undefined);
  assert.equal(understanding.fieldIssues.mass?.code, "UNSUPPORTED_UNIT");
});

test("WQ-PARSE-05 missing coefficient blocks adapter readiness", () => {
  const question =
    "质量为 1 kg 的物块置于粗糙水平面，静摩擦因数 μs=0.4，" +
    "水平向右拉力 F(t)=2t N，g=9.8 m/s²。";
  const understanding = parseFrictionPilot(caseFor(question));
  assert.equal(understanding.fields.kineticFrictionCoefficient, undefined);
  assert.equal(understanding.fieldIssues.kineticFrictionCoefficient?.code, "MISSING_REQUIRED_FIELD");
  assert.equal(understanding.status, "needs_confirmation");
});

test("WQ-PARSE-06 missing or ambiguous direction requires confirmation or is unsupported", () => {
  const missingDirection =
    "质量为 1 kg 的物块置于粗糙水平面，静摩擦因数 μs=0.4，动摩擦因数 μk=0.3，" +
    "拉力 F(t)=2t N，g=9.8 m/s²。";
  const missing = parseFrictionPilot(caseFor(missingDirection));
  assert.equal(missing.fieldIssues.forceDirection?.code, "MISSING_REQUIRED_FIELD");

  const bothDirections = `${missingDirection} 拉力方向向左。`;
  const ambiguous = parseFrictionPilot(caseFor(bothDirections));
  assert.equal(ambiguous.status, "unsupported");
  assert.equal(ambiguous.reasonCode, "FORCE_DIRECTION_UNSUPPORTED");
});

test("WQ-PARSE-07 non-linear or non-zero-intercept force is unsupported", () => {
  for (const expression of ["F(t)=2t+1 N", "F(t)=t^2 N"]) {
    const question = canonicalQuestion.replace("F(t)=2t N", expression);
    const understanding = parseFrictionPilot(caseFor(question));
    assert.equal(understanding.status, "unsupported");
    assert.equal(understanding.reasonCode, "FORCE_FUNCTION_UNSUPPORTED");
  }
});

test("WQ-PARSE-08 out-of-scope mechanisms return stable reason codes", () => {
  const cases: Array<[string, string]> = [
    ["物块沿斜面运动，质量为 1 kg。", "SURFACE_UNSUPPORTED"],
    ["两个物块通过滑轮连接，质量为 1 kg。", "EXTRA_BODY_UNSUPPORTED"],
    ["质量为 1 kg 的物块连接弹簧。", "EXTERNAL_FORCE_UNSUPPORTED"],
    ["质量为 1 kg 的物块在 0–5 s 内运动。", "TIME_WINDOW_UNSUPPORTED"],
  ];
  for (const [question, expectedCode] of cases) {
    const understanding = parseFrictionPilot(caseFor(question));
    assert.equal(understanding.status, "unsupported", question);
    assert.equal(understanding.reasonCode, expectedCode, question);
    assert.equal(understanding.case.status, "unable_to_solve");
    assert.equal(understanding.case.errors[0].code, expectedCode);
  }
});

test("WQ-PARSE-09 student attempt and expected answer are never parsed as conditions", () => {
  const understanding = parseFrictionPilot(
    caseFor(canonicalQuestion, "我认为质量是 99 kg，μs=0.99，g=100 m/s²"),
  );
  assert.equal(understanding.fields.mass?.value, 1);
  assert.equal(understanding.fields.staticFrictionCoefficient?.value, 0.4);
  assert.equal(understanding.fields.gravity?.value, 9.8);
  assert.equal(understanding.case.input.studentContext?.confusionText, "我认为质量是 99 kg，μs=0.99，g=100 m/s²");
});

test("WQ-PARSE-10 human correction creates new evidence without overwriting original", () => {
  const original = caseFor(canonicalQuestion);
  const understanding = parseFrictionPilot(original, {
    ...canonicalConfirmation,
    values: { ...canonicalConfirmation.values, kineticFrictionCoefficient: 0 },
  });
  const field = understanding.fields.kineticFrictionCoefficient;
  assert.equal(field?.value, 0);
  assert.equal(field?.status, "confirmed");
  assert.equal(field?.source, "confirmation");
  assert.equal(field?.sourceEvidenceId, "evidence-confirmation-kineticFrictionCoefficient");
  assert.ok(understanding.case.evidence.some((item) => item.evidenceId === "evidence-question"));
  assert.ok(understanding.case.evidence.some((item) => item.sourceType === "human_correction"));
  assert.equal(original.input.studentQuestion, canonicalQuestion);
  assert.equal(original.evidence.length, 2);
});

test("WQ-PARSE-11 original case is not mutated by parsing", () => {
  const original = caseFor(canonicalQuestion);
  const before = structuredClone(original);
  parseFrictionPilot(original, canonicalConfirmation);
  assert.deepEqual(original, before);
});
