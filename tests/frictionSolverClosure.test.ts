import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
import { stateAt } from "../src/friction/solver.js";
import type { FrictionThresholdConfig } from "../src/friction/types.js";
import { validateProblemSolvingCaseDomain } from "../src/problem-solving/contracts/validate.js";
import { invalidateDependents, restoreCurrent } from "../src/problem-solving/evidence/index.js";
import { mapWrongQuestionIntakeToCase } from "../src/problem-solving/intake/wrongQuestionIntake.js";
import { buildFrictionAdapterPreview } from "../src/problem-solving/solving/frictionAdapterPreview.js";
import {
  solveFrictionClosure,
  type FrictionSolverClosureResult,
} from "../src/problem-solving/solving/frictionSolverClosure.js";
import {
  parseFrictionPilot,
  type FrictionPilotConfirmation,
} from "../src/problem-solving/understanding/frictionPilotParser.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixture = JSON.parse(
  readFileSync(
    path.join(root, "fixtures/problem-solving/friction-solver-closure.json"),
    "utf8",
  ),
) as {
  standard: FixtureCase;
  variants: FixtureCase[];
  negative: FixtureCase[];
};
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
  expectedConfig?: FrictionThresholdConfig;
  expected?: Record<string, number>;
  expectedStatus?: string;
  expectedReasonCode?: string;
}

function prepare(item: FixtureCase) {
  const mapped = mapWrongQuestionIntakeToCase({
    inputId: item.caseId,
    questionText: item.questionText,
    confusionText: item.confusionText ?? "需要核对摩擦临界过程。",
  });
  assert.equal(mapped.ok, true, `${item.caseId} must be a valid intake`);
  if (!mapped.ok) throw new Error("unreachable");
  const understanding = parseFrictionPilot(mapped.value, item.confirmation ?? undefined);
  const preview = buildFrictionAdapterPreview(understanding);
  return { understanding, preview };
}

function solveFor(item: FixtureCase): FrictionSolverClosureResult {
  const { understanding, preview } = prepare(item);
  return solveFrictionClosure({ case: understanding.case, understanding, preview });
}

function closeTo(actual: number, expected: number, epsilon = 1e-6): void {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `expected ${expected}, received ${actual}`,
  );
}

function computedValues(result: FrictionSolverClosureResult): Record<string, number> {
  return Object.fromEntries(
    (result.case.computedResult?.values ?? []).map((entry) => [entry.target, Number(entry.value)]),
  );
}

test("MVP-A-01 standard WQ-FRICTION-001 closes through the existing solver", () => {
  const item = fixture.standard;
  const result = solveFor(item);
  assert.equal(result.status, "solved_pending_verification");
  assert.equal(result.case.status, "solved_pending_verification");
  assert.notEqual(result.case.status, "solved_verified");
  assert.deepEqual(result.solverResult?.config, item.expectedConfig);

  const values = computedValues(result);
  const expected = item.expected!;
  closeTo(values.normalForce, expected.normalForce);
  closeTo(values.maxStaticFriction, expected.maxStaticFriction);
  closeTo(values.slipStartTime, expected.criticalTime);
  closeTo(values.kineticFriction, expected.kineticFriction);
  closeTo(values.criticalStaticFriction, expected.criticalStaticFriction);
  closeTo(values.criticalStaticAcceleration, expected.criticalStaticAcceleration);
  closeTo(values.rightLimitFriction, expected.rightLimitFriction);
  closeTo(values.rightLimitAcceleration, expected.rightLimitAcceleration);
  closeTo(values.endpointAcceleration, expected.endpointAcceleration);
  closeTo(values.endpointVelocity, expected.endpointVelocity);
  closeTo(values.endpointPosition, expected.endpointPosition);
  assert.equal(values.frameCount, expected.frameCount);
  assert.equal(values.eventCount, expected.eventCount);
});

test("MVP-A-02 critical boundary keeps static current and sliding right limit separate", () => {
  const result = solveFor(fixture.standard);
  const config = result.solverResult!.config;
  const before = stateAt(config, 1.95);
  const at = stateAt(config, 1.96);
  const after = stateAt(config, 2);
  assert.equal(before.stage, "static");
  assert.equal(at.stage, "static");
  assert.equal(after.stage, "sliding");

  const eventFrame = result.solverResult!.frames.find((frame) => frame.isEventBoundary);
  assert.ok(eventFrame);
  closeTo(eventFrame.time, 1.96);
  assert.equal(eventFrame.stage, "static");
  closeTo(eventFrame.frictionMagnitude, 3.92);
  closeTo(eventFrame.acceleration.x, 0);
  assert.ok(eventFrame.slipRightLimit);
  closeTo(eventFrame.slipRightLimit.friction.magnitude, 2.94);
  closeTo(eventFrame.slipRightLimit.acceleration.x, 0.98);
});

test("MVP-A-03 solved aggregate is schema-valid, domain-valid and pending verification", () => {
  const result = solveFor(fixture.standard);
  assert.equal(validateSchema(result.case), true, JSON.stringify(validateSchema.errors));
  assert.deepEqual(validateProblemSolvingCaseDomain(result.case), { valid: true, issues: [] });

  const stageStatus = new Map(result.case.stages.map((stage) => [stage.stage, stage.status]));
  for (const stage of ["intake", "recognition", "understanding", "knowledge", "solving"]) {
    assert.equal(stageStatus.get(stage as never), "completed");
  }
  assert.equal(stageStatus.get("verification"), "not_started");
  assert.equal(stageStatus.get("presentation"), "not_started");
  assert.equal(result.case.verification, undefined);
  assert.equal(result.case.presentation, undefined);

  assert.ok(result.case.solutionPlan);
  assert.ok(result.case.derivation);
  assert.ok(result.case.computedResult);
  assert.equal(result.case.knowledgeMapping?.mechanismCandidates[0].mechanismId, "friction-threshold-static-kinetic-v1");
  const extension = result.case.extensions?.frictionSolverClosure as
    | { pendingVerification?: boolean; sourceEvidenceIds?: string[] }
    | undefined;
  assert.equal(extension?.pendingVerification, true);
  assert.ok((extension?.sourceEvidenceIds?.length ?? 0) > 0);

  const dependencyIds = (result.case.artifactDependencies ?? []).map((item) => item.artifactId);
  for (const artifactId of [
    "artifact-solution-plan",
    "artifact-derivation",
    "artifact-computed-result",
    "stage-solving",
  ]) {
    assert.ok(dependencyIds.includes(artifactId));
  }
  assert.ok(
    (result.case.artifactDependencies ?? []).every((item) => item.status === "current"),
  );
});

test("MVP-A-04 parameter variant matches solver and fixture expectations", () => {
  const item = fixture.variants[0];
  const result = solveFor(item);
  assert.equal(result.status, "solved_pending_verification");
  assert.deepEqual(result.solverResult?.config, item.expectedConfig);

  const values = computedValues(result);
  const expected = item.expected!;
  closeTo(values.normalForce, expected.normalForce);
  closeTo(values.maxStaticFriction, expected.maxStaticFriction);
  closeTo(values.slipStartTime, expected.criticalTime);
  closeTo(values.kineticFriction, expected.kineticFriction);
  closeTo(values.rightLimitAcceleration, expected.rightLimitAcceleration);
  closeTo(values.endpointAcceleration, expected.endpointAcceleration);
  closeTo(values.endpointVelocity, expected.endpointVelocity);
  closeTo(values.endpointPosition, expected.endpointPosition);
  assert.equal(values.frameCount, expected.frameCount);
});

test("MVP-A-05 needs-confirmation and unsupported inputs never reach solved state", () => {
  for (const item of fixture.negative) {
    const result = solveFor(item);
    assert.equal(result.status, item.expectedStatus, item.caseId);
    if (item.expectedReasonCode) {
      assert.equal(result.reasonCode, item.expectedReasonCode, item.caseId);
    }
    assert.equal(result.solverResult, undefined, item.caseId);
    assert.equal(result.case.solutionPlan, undefined, item.caseId);
    assert.equal(result.case.derivation, undefined, item.caseId);
    assert.equal(result.case.computedResult, undefined, item.caseId);
    assert.notEqual(result.case.status, "solved_verified", item.caseId);
    assert.notEqual(result.case.status, "solved_pending_verification", item.caseId);
  }
});

test("MVP-A-06 forged or mismatched inputs are rejected before solver", () => {
  const item = fixture.standard;
  const { understanding, preview } = prepare(item);

  const forgedPreview = {
    ...preview,
    status: "supported" as const,
    config: { ...preview.config!, mass: 99 },
  };
  const forged = solveFrictionClosure({
    case: understanding.case,
    understanding,
    preview: forgedPreview,
  });
  assert.equal(forged.status, "invalid_input");
  assert.equal(forged.reasonCode, "CONFIG_MISMATCH");
  assert.equal(forged.solverResult, undefined);

  const mismatchedCase = structuredClone(understanding.case);
  mismatchedCase.input.inputId = "different-input";
  const mismatch = solveFrictionClosure({
    case: mismatchedCase,
    understanding,
    preview,
  });
  assert.equal(mismatch.status, "invalid_input");
  assert.equal(mismatch.reasonCode, "INVALID_INPUT");

  const danglingCase = structuredClone(understanding.case);
  danglingCase.evidence = danglingCase.evidence.filter(
    (evidence) => evidence.evidenceId !== "evidence-question",
  );
  const dangling = solveFrictionClosure({
    case: danglingCase,
    understanding,
    preview,
  });
  assert.equal(dangling.status, "invalid_input");
  assert.equal(dangling.reasonCode, "INVALID_INPUT");

  const forgedUnderstanding = structuredClone(understanding);
  forgedUnderstanding.fields.mass = {
    ...forgedUnderstanding.fields.mass!,
    value: 1.5,
  };
  const forgedUnderstandingResult = solveFrictionClosure({
    case: understanding.case,
    understanding: forgedUnderstanding,
  });
  assert.equal(forgedUnderstandingResult.status, "invalid_input");
  assert.equal(forgedUnderstandingResult.reasonCode, "UNDERSTANDING_MISMATCH");
});

test("MVP-A-07 solver failure is surfaced without producing solved artifacts", () => {
  const { understanding, preview } = prepare(fixture.standard);
  const result = solveFrictionClosure({
    case: understanding.case,
    understanding,
    preview,
    solverApi: {
      generateResult: () => {
        throw new Error("injected solver failure");
      },
    },
  });
  assert.equal(result.status, "solver_failed");
  assert.equal(result.reasonCode, "SOLVER_FAILED");
  assert.equal(result.case.status, "unable_to_solve");
  assert.equal(result.case.computedResult, undefined);
  assert.equal(result.solverResult, undefined);
  assert.ok(result.case.errors.some((error) => error.code === "SOLVER_FAILED"));
});

test("MVP-A-08 upstream correction invalidates dependent solving artifacts", () => {
  const result = solveFor(fixture.standard);
  const invalidated = invalidateDependents(result.case, ["evidence-question"]);
  const stale = invalidated.staleArtifactIds;
  for (const artifactId of [
    "artifact-solution-plan",
    "artifact-derivation",
    "artifact-computed-result",
    "stage-solving",
  ]) {
    assert.ok(stale.includes(artifactId), `${artifactId} must become stale`);
  }

  const domain = validateProblemSolvingCaseDomain(invalidated.case);
  assert.ok(domain.issues.some((issue) => issue.code === "STALE_ARTIFACT_CANNOT_BE_CURRENT"));

  const { understanding, preview } = prepare(fixture.standard);
  const staleConsumption = solveFrictionClosure({
    case: invalidated.case,
    understanding,
    preview,
  });
  assert.equal(staleConsumption.status, "invalid_input");
  assert.equal(staleConsumption.reasonCode, "CASE_VALIDATION_FAILED");

  const restored = restoreCurrent(invalidated.case, invalidated.staleArtifactIds);
  // DEV-02 restoreCurrent completes every restored stage; MVP-A keeps
  // verification and presentation pending because MVP-B/C own those stages.
  for (const stage of restored.stages) {
    if (stage.stage === "verification" || stage.stage === "presentation") {
      stage.status = "not_started";
    }
  }
  const reprocessed = solveFrictionClosure({ case: restored, understanding, preview });
  assert.equal(reprocessed.status, "solved_pending_verification");
  assert.ok(
    (reprocessed.case.artifactDependencies ?? []).every((item) => item.status === "current"),
  );
});
