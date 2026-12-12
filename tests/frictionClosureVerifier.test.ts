import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
import { validateProblemSolvingCaseDomain } from "../src/problem-solving/contracts/validate.js";
import { invalidateDependents } from "../src/problem-solving/evidence/index.js";
import { mapWrongQuestionIntakeToCase } from "../src/problem-solving/intake/wrongQuestionIntake.js";
import { buildFrictionAdapterPreview } from "../src/problem-solving/solving/frictionAdapterPreview.js";
import { solveFrictionClosure } from "../src/problem-solving/solving/frictionSolverClosure.js";
import {
  parseFrictionPilot,
  type FrictionPilotConfirmation,
} from "../src/problem-solving/understanding/frictionPilotParser.js";
import { verifyFrictionClosure } from "../src/problem-solving/verification/index.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixture = JSON.parse(
  readFileSync(path.join(root, "fixtures/problem-solving/friction-solver-closure.json"), "utf8"),
) as { standard: FixtureCase; variants: FixtureCase[] };
const schema = JSON.parse(
  readFileSync(path.join(root, "specs/problem-solving-case.schema.json"), "utf8"),
);
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validateSchema = ajv.compile(schema);

interface FixtureCase {
  caseId: string;
  questionText: string;
  confusionText?: string;
  confirmation: FrictionPilotConfirmation | null;
}

function solveFor(item: FixtureCase) {
  const mapped = mapWrongQuestionIntakeToCase({
    inputId: item.caseId,
    questionText: item.questionText,
    confusionText: item.confusionText ?? "需要独立核验。",
  });
  assert.equal(mapped.ok, true);
  if (!mapped.ok) throw new Error("unreachable");
  const understanding = parseFrictionPilot(mapped.value, item.confirmation ?? undefined);
  const preview = buildFrictionAdapterPreview(understanding);
  const solved = solveFrictionClosure({ case: understanding.case, understanding, preview });
  assert.equal(solved.status, "solved_pending_verification");
  assert.ok(solved.solverResult);
  return solved;
}

function closeTo(actual: number, expected: number, tolerance = 1e-6): void {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${expected}, received ${actual}`,
  );
}

function checkById(status: { checks: Array<{ checkId: string; status: string }> }, id: string) {
  const found = status.checks.find((item) => item.checkId === id);
  assert.ok(found, `missing check ${id}`);
  return found;
}

function computedValues(caseValue: ReturnType<typeof solveFor>["case"]): Record<string, number> {
  return Object.fromEntries(
    (caseValue.computedResult?.values ?? []).map((entry) => [entry.target, Number(entry.value)]),
  );
}

test("MVP-B-01 standard case passes independent Newton/integration verification", () => {
  const solved = solveFor(fixture.standard);
  const original = structuredClone(solved.case);
  const result = verifyFrictionClosure({ case: solved.case, solverResult: solved.solverResult });

  assert.equal(result.status, "passed");
  assert.equal(result.report.status, "passed");
  assert.equal(result.report.mechanismId, "friction-threshold-static-kinetic-v1");
  assert.equal(result.report.independentMethod, "newton-force-balance-and-integral-reconstruction-v1");
  assert.equal(result.case.status, "verified_pending_presentation");
  assert.equal(result.case.presentation, undefined);
  assert.deepEqual(result.case.computedResult, original.computedResult);
  assert.deepEqual(solved.case, original, "verification must not mutate solver output");

  assert.deepEqual(result.case.computedResult, original.computedResult);
  assert.equal(result.case.verification?.status, "passed");
  assert.ok(result.case.verification?.checks.every((check) => check.status === "passed"));
  assert.equal(
    result.case.stages.find((stage) => stage.stage === "verification")?.status,
    "completed",
  );
  assert.equal(result.case.stages.find((stage) => stage.stage === "presentation")?.status, "not_started");
  assert.ok(result.case.evidence.some((item) => item.evidenceId === "evidence-friction-verification"));
  const artifactIds = (result.case.artifactDependencies ?? []).map((item) => item.artifactId);
  for (const artifactId of ["artifact-verification", "stage-verification"]) {
    assert.ok(artifactIds.includes(artifactId));
  }
  assert.equal(validateSchema(result.case), true, JSON.stringify(validateSchema.errors));
  assert.deepEqual(validateProblemSolvingCaseDomain(result.case), { valid: true, issues: [] });
});

test("MVP-B-02 standard expected values are reproduced by the independent path", () => {
  const solved = solveFor(fixture.standard);
  const result = verifyFrictionClosure({ case: solved.case, solverResult: solved.solverResult });
  assert.equal(result.status, "passed");

  const values = computedValues(result.case);
  closeTo(values.normalForce, 9.8);
  closeTo(values.maxStaticFriction, 3.92);
  closeTo(values.slipStartTime, 1.96);
  closeTo(values.kineticFriction, 2.94);
  closeTo(values.endpointAcceleration, 5.06);
  closeTo(values.endpointVelocity, 6.1608);
  closeTo(values.endpointPosition, 4.869072);

  for (const id of ["FV-05", "FV-06", "FV-07", "FV-08", "FV-15", "FV-16", "FV-17"]) {
    assert.equal(checkById(result.report, id).status, "passed", id);
  }
});

test("MVP-B-03 critical boundary checks static side, right limit, jump and continuity", () => {
  const solved = solveFor(fixture.standard);
  const result = verifyFrictionClosure({ case: solved.case, solverResult: solved.solverResult });
  assert.equal(result.status, "passed");
  for (const id of ["FV-10", "FV-11", "FV-12", "FV-13", "FV-18", "FV-19", "FV-22", "FV-23", "FV-24", "FV-25", "FV-26"]) {
    assert.equal(checkById(result.report, id).status, "passed", id);
  }
  const extension = result.case.extensions?.frictionSolverClosure as {
    criticalBoundary: {
      staticSide: { friction: number; acceleration: number };
      slidingRightLimit: { friction: number; acceleration: number };
    };
  };
  closeTo(extension.criticalBoundary.staticSide.friction, 3.92);
  assert.equal(extension.criticalBoundary.staticSide.acceleration, 0);
  closeTo(extension.criticalBoundary.slidingRightLimit.friction, 2.94);
  closeTo(extension.criticalBoundary.slidingRightLimit.acceleration, 0.98);
});

test("MVP-B-04 parameter variant passes the same independent path", () => {
  const solved = solveFor(fixture.variants[0]);
  const result = verifyFrictionClosure({ case: solved.case, solverResult: solved.solverResult });
  assert.equal(result.status, "passed");
  const values = computedValues(result.case);
  closeTo(values.maxStaticFriction, 10);
  closeTo(values.kineticFriction, 8);
  closeTo(values.slipStartTime, 10 / 3);
  closeTo(values.endpointAcceleration, 2);
  closeTo(values.endpointVelocity, 1);
  closeTo(values.endpointPosition, 8 / 27);
});

test("MVP-B-05 numeric mutation blocks solved_verified", () => {
  const solved = solveFor(fixture.standard);
  const mutated = structuredClone(solved.case);
  for (const entry of mutated.computedResult!.values) {
    if (entry.target === "endpointVelocity") entry.value = Number(entry.value) + 0.1;
    if (entry.target === "slipStartTime") entry.value = Number(entry.value) + 0.01;
  }
  const result = verifyFrictionClosure({ case: mutated, solverResult: solved.solverResult });
  assert.equal(result.status, "failed");
  assert.equal(result.report.status, "failed");
  assert.equal(result.report.reasonCode, "NUMERIC_MISMATCH");
  assert.equal(result.case.status, "solved_pending_verification");
  assert.notEqual(result.case.status, "solved_verified");
  assert.equal(checkById(result.report, "FV-08").status, "failed");
  assert.equal(checkById(result.report, "FV-16").status, "failed");
});

test("MVP-B-06 unit and sign mutations are blocked", () => {
  const solved = solveFor(fixture.standard);
  const wrongUnit = structuredClone(solved.case);
  const observed = structuredClone(solved.solverResult!);
  for (const entry of wrongUnit.computedResult!.values) {
    if (entry.target === "endpointPosition") entry.unit = "cm";
  }
  const endpoint = observed.frames.find((frame) => Math.abs(frame.time - 4) < 1e-9)!;
  endpoint.frictionForce.vector.x = Math.abs(endpoint.frictionForce.vector.x);

  const result = verifyFrictionClosure({ case: wrongUnit, solverResult: observed });
  assert.equal(result.status, "failed");
  assert.equal(checkById(result.report, "FV-20").status, "failed");
  assert.equal(checkById(result.report, "FV-26").status, "failed");
  assert.equal(result.case.status, "solved_pending_verification");
});

test("MVP-B-07 missing solver evidence makes verification inconclusive", () => {
  const solved = solveFor(fixture.standard);
  const missing = structuredClone(solved.case);
  missing.evidence = missing.evidence.filter(
    (item) => item.evidenceId !== "evidence-friction-solver-result",
  );
  const result = verifyFrictionClosure({ case: missing, solverResult: solved.solverResult });
  assert.equal(result.status, "inconclusive");
  assert.equal(checkById(result.report, "FV-04").status, "inconclusive");
  assert.equal(result.case.status, "solved_pending_verification");
  assert.notEqual(result.case.status, "solved_verified");
});

test("MVP-B-08 stale solving artifacts block verification", () => {
  const solved = solveFor(fixture.standard);
  const invalidated = invalidateDependents(solved.case, ["evidence-question"]);
  const result = verifyFrictionClosure({
    case: invalidated.case,
    solverResult: solved.solverResult,
  });
  assert.notEqual(result.status, "passed");
  assert.ok(result.status === "failed" || result.status === "inconclusive");
  assert.equal(checkById(result.report, "FV-02").status, "inconclusive");
  assert.equal(result.case.status, "solved_pending_verification");
  assert.notEqual(result.case.status, "solved_verified");
});

test("MVP-B-09 unsupported condition is inconclusive and never verified", () => {
  const solved = solveFor(fixture.standard);
  const unsupported = structuredClone(solved.case);
  unsupported.statement!.knownConditions[0].value = -1;
  const result = verifyFrictionClosure({
    case: unsupported,
    solverResult: solved.solverResult,
  });
  assert.equal(result.status, "inconclusive");
  assert.equal(result.report.reasonCode, "UNSUPPORTED_CONDITION");
  assert.equal(result.case.status, "solved_pending_verification");
});

test("MVP-B-10 missing solver observations keep phase and continuity checks inconclusive", () => {
  const solved = solveFor(fixture.standard);
  const result = verifyFrictionClosure({ case: solved.case });
  assert.equal(result.status, "inconclusive");
  for (const id of ["FV-22", "FV-23", "FV-24", "FV-25", "FV-26"]) {
    assert.equal(checkById(result.report, id).status, "inconclusive", id);
  }
  assert.notEqual(result.case.status, "solved_verified");
});

test("MVP-B-11 verification module does not import or call the production solver", () => {
  const verificationDir = path.join(root, "src/problem-solving/verification");
  const files = readdirSync(verificationDir);
  assert.ok(files.length >= 2);
  for (const file of files.filter((name) => name.endsWith(".ts"))) {
    const source = readFileSync(path.join(verificationDir, file), "utf8");
    assert.doesNotMatch(source, /\.\.\/\.\.\/friction\/(solver|frames)\.js/);
    assert.doesNotMatch(source, /\b(?:generateResult|stateAt|slipRightState|deriveFriction)\s*\(/);
  }
});
