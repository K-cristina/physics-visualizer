import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
import {
  appendCorrectionEvidence,
  appendEvidence,
  getEvidenceChain,
  getStaleArtifactIds,
  invalidateDependents,
  registerArtifactDependency,
  restoreCurrent,
} from "../src/problem-solving/evidence/index.js";
import { mapWrongQuestionIntakeToCase } from "../src/problem-solving/intake/wrongQuestionIntake.js";
import {
  parseFrictionPilot,
  type FrictionPilotConfirmation,
} from "../src/problem-solving/understanding/frictionPilotParser.js";
import { validateProblemSolvingCaseDomain } from "../src/problem-solving/contracts/validate.js";
import type { ProblemSolvingCase } from "../src/problem-solving/contracts/types.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schema = JSON.parse(readFileSync(path.join(root, "specs/problem-solving-case.schema.json"), "utf8"));
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validateSchema = ajv.compile(schema);

const questionText =
  "质量为 1 kg 的物块放在粗糙水平面上，静摩擦因数 μs=0.4，动摩擦因数 μk=0.3，" +
  "水平向右拉力 F(t)=2t N，g=9.8 m/s²。";

const confirmation: FrictionPilotConfirmation = {
  values: {
    mass: 1,
    gravity: 9.8,
    staticFrictionCoefficient: 0.4,
    kineticFrictionCoefficient: 0.3,
    forceGrowthRate: 2,
    forceDirection: "right",
    surface: "horizontal_rough",
  },
  assumptions: {
    initialPosition: true,
    initialVelocity: true,
    startTime: true,
    endTime: true,
    sampleInterval: true,
  },
};

function makeCase(): ProblemSolvingCase {
  const mapped = mapWrongQuestionIntakeToCase({
    inputId: "dev02-input",
    questionText,
    confusionText: "不理解临界时刻",
  });
  assert.equal(mapped.ok, true);
  if (!mapped.ok) throw new Error("fixture must be valid");
  return mapped.value;
}

function hasIssue(value: ProblemSolvingCase, code: string): boolean {
  return validateProblemSolvingCaseDomain(value).issues.some((item) => item.code === code);
}

test("DEV02-SCHEMA-01 additive provenance fields keep schemaVersion 1.0.0", () => {
  const value = makeCase();
  value.evidence[0].revision = 1;
  value.evidence[0].subjectField = "question";
  value.evidence[0].derivedFromEvidenceIds = ["evidence-question"];
  value.artifactDependencies = [
    {
      artifactId: "artifact-statement",
      artifactKind: "statement",
      status: "current",
      dependsOnEvidenceIds: ["evidence-question"],
    },
  ];
  assert.equal(validateSchema(value), true);
  assert.equal(value.schemaVersion, "1.0.0");

  const invalid = structuredClone(value) as unknown as Record<string, unknown>;
  const evidence = invalid.evidence as Array<Record<string, unknown>>;
  evidence[0].revision = "one";
  assert.equal(validateSchema(invalid), false);
});

test("DEV02-EVID-01 multiple corrections append distinct IDs with a traceable chain", () => {
  const original = makeCase();
  const first = appendCorrectionEvidence(original, {
    fieldKey: "mass",
    description: "Student-confirmed mass: 2 kg",
    derivedFromEvidenceIds: ["evidence-question"],
  });
  const second = appendCorrectionEvidence(first.case, {
    fieldKey: "mass",
    description: "Student-confirmed mass: 3 kg",
    derivedFromEvidenceIds: [first.evidence.evidenceId],
  });

  assert.equal(first.evidence.evidenceId, "evidence-confirmation-mass-rev-1");
  assert.equal(second.evidence.evidenceId, "evidence-confirmation-mass-rev-2");
  assert.equal(first.evidence.revision, 1);
  assert.equal(second.evidence.revision, 2);
  assert.deepEqual(
    getEvidenceChain(second.case, second.evidence.evidenceId).map((item) => item.evidenceId),
    ["evidence-confirmation-mass-rev-2", "evidence-confirmation-mass-rev-1", "evidence-question"],
  );
  assert.deepEqual(original.evidence, makeCase().evidence);
  assert.deepEqual(validateProblemSolvingCaseDomain(second.case), { valid: true, issues: [] });
});

test("DEV02-EVID-02 WQ-01 confirmations use revision-safe evidence and never overwrite originals", () => {
  const original = makeCase();
  const first = parseFrictionPilot(original, {
    ...confirmation,
    values: { ...confirmation.values, mass: 2 },
  });
  const second = parseFrictionPilot(first.case, {
    ...confirmation,
    values: { ...confirmation.values, mass: 3 },
  });

  assert.equal(
    first.fields.mass?.sourceEvidenceId,
    "evidence-confirmation-mass-rev-1",
  );
  assert.equal(
    second.fields.mass?.sourceEvidenceId,
    "evidence-confirmation-mass-rev-2",
  );
  assert.deepEqual(
    getEvidenceChain(second.case, second.fields.mass!.sourceEvidenceId).map(
      (item) => item.evidenceId,
    ),
    ["evidence-confirmation-mass-rev-2", "evidence-confirmation-mass-rev-1", "evidence-question"],
  );
  assert.equal(original.input.studentQuestion, questionText);
  assert.equal(original.evidence.length, 2);
  assert.equal(
    second.case.evidence.find((item) => item.evidenceId === "evidence-question")?.description,
    original.evidence[0].description,
  );
  assert.deepEqual(validateProblemSolvingCaseDomain(second.case), { valid: true, issues: [] });
});

test("DEV02-LINEAGE-01 self-reference, missing parent, duplicate ID and cycle are rejected", () => {
  const self = makeCase();
  self.evidence[0].derivedFromEvidenceIds = [self.evidence[0].evidenceId];
  assert.ok(hasIssue(self, "EVIDENCE_SELF_REFERENCE"));

  const missing = makeCase();
  missing.evidence[0].derivedFromEvidenceIds = ["evidence-does-not-exist"];
  assert.ok(hasIssue(missing, "EVIDENCE_PARENT_NOT_FOUND"));

  const duplicate = makeCase();
  duplicate.evidence.push({ ...duplicate.evidence[0] });
  assert.ok(hasIssue(duplicate, "DUPLICATE_EVIDENCE_ID"));

  const first = appendEvidence(makeCase(), {
    evidenceId: "ev-a",
    sourceType: "human_correction",
    description: "A",
    revision: 1,
    subjectField: "mass",
    derivedFromEvidenceIds: ["evidence-question"],
  }).case;
  const withB = appendEvidence(first, {
    evidenceId: "ev-b",
    sourceType: "human_correction",
    description: "B",
    revision: 2,
    subjectField: "mass",
    derivedFromEvidenceIds: ["ev-a"],
  }).case;
  const cyclic = structuredClone(withB);
  cyclic.evidence.find((item) => item.evidenceId === "ev-a")!.derivedFromEvidenceIds = ["ev-b"];
  assert.ok(hasIssue(cyclic, "EVIDENCE_LINEAGE_CYCLE"));
});

test("DEV02-LINEAGE-02 inferred fields require existing evidence references", () => {
  const parsed = parseFrictionPilot(makeCase()).case;
  const dangling = structuredClone(parsed);
  dangling.statement!.knownConditions[0].sourceEvidenceIds = ["missing-evidence"];
  assert.ok(hasIssue(dangling, "EVIDENCE_REFERENCE_NOT_FOUND"));

  const empty = structuredClone(parsed);
  empty.statement!.knownConditions[0].sourceEvidenceIds = [];
  assert.ok(hasIssue(empty, "FIELD_PROVENANCE_REQUIRED"));
});

function caseWithDependencies() {
  const correction = appendCorrectionEvidence(makeCase(), {
    fieldKey: "mass",
    description: "Student-confirmed mass: 2 kg",
    derivedFromEvidenceIds: ["evidence-question"],
  });
  let value = correction.case;
  value = registerArtifactDependency(value, {
    artifactId: "artifact-statement",
    artifactKind: "statement",
    dependsOnEvidenceIds: ["evidence-question"],
  });
  value = registerArtifactDependency(value, {
    artifactId: "stage-understanding",
    artifactKind: "stage",
    stage: "understanding",
    dependsOnEvidenceIds: ["evidence-question"],
  });
  value = registerArtifactDependency(value, {
    artifactId: "artifact-computed-result",
    artifactKind: "computedResult",
    dependsOnEvidenceIds: [correction.evidence.evidenceId],
  });
  return { value, correctionEvidenceId: correction.evidence.evidenceId };
}

test("DEV02-INVALIDATE-01 changed evidence marks only dependent artifacts and stages stale", () => {
  const { value, correctionEvidenceId } = caseWithDependencies();
  const before = structuredClone(value);

  const questionChange = invalidateDependents(value, ["evidence-question"]);
  assert.ok(questionChange.staleArtifactIds.includes("artifact-statement"));
  assert.ok(questionChange.staleArtifactIds.includes("stage-understanding"));
  assert.ok(questionChange.staleArtifactIds.includes("stage-presentation"));
  assert.equal(questionChange.staleArtifactIds.includes("artifact-computed-result"), false);

  const correctionChange = invalidateDependents(value, [correctionEvidenceId]);
  assert.deepEqual(correctionChange.staleArtifactIds, ["artifact-computed-result"]);

  const unrelated = invalidateDependents(value, ["evidence-confusion"]);
  assert.deepEqual(unrelated.staleArtifactIds, []);
  assert.deepEqual(value, before);
});

test("DEV02-INVALIDATE-02 stale solving artifacts are rejected and valid reprocessing restores current", () => {
  const { value } = caseWithDependencies();
  const invalidated = invalidateDependents(value, ["evidence-confirmation-mass-rev-1"]);
  const solved = structuredClone(invalidated.case);
  solved.status = "solved_verified";
  assert.ok(hasIssue(solved, "STALE_ARTIFACT_CANNOT_BE_CURRENT"));

  const restored = restoreCurrent(invalidated.case, invalidated.staleArtifactIds);
  assert.deepEqual(getStaleArtifactIds(restored), []);
  assert.equal(
    restored.stages.find((item) => item.stage === "solving")?.status,
    "completed",
  );
});

test("DEV02-INVALIDATE-03 invalid artifact dependency metadata is rejected", () => {
  const value = makeCase();
  value.artifactDependencies = [
    {
      artifactId: "artifact-computed-result",
      artifactKind: "computedResult",
      status: "stale",
      dependsOnEvidenceIds: ["evidence-question"],
    },
  ];
  assert.ok(hasIssue(value, "STALE_ARTIFACT_REASON_REQUIRED"));

  const currentWithInvalidation = structuredClone(value);
  currentWithInvalidation.artifactDependencies![0].status = "current";
  currentWithInvalidation.artifactDependencies![0].invalidatedByEvidenceIds = [
    "evidence-question",
  ];
  assert.ok(hasIssue(currentWithInvalidation, "CURRENT_ARTIFACT_HAS_INVALIDATION"));
});

test("DEV02-EVID-03 evidence chain includes every parent branch", () => {
  let value = appendCorrectionEvidence(makeCase(), {
    fieldKey: "mass",
    description: "Student-confirmed mass: 2 kg",
    derivedFromEvidenceIds: ["evidence-question"],
  }).case;
  value = appendEvidence(value, {
    evidenceId: "ev-model-branch",
    sourceType: "model_inference",
    description: "Independent model branch",
  }).case;
  value = appendEvidence(value, {
    evidenceId: "ev-merged",
    sourceType: "human_correction",
    description: "Merged correction",
    revision: 1,
    subjectField: "mass",
    derivedFromEvidenceIds: ["evidence-confirmation-mass-rev-1", "ev-model-branch"],
  }).case;

  assert.deepEqual(
    getEvidenceChain(value, "ev-merged").map((item) => item.evidenceId),
    ["ev-merged", "evidence-confirmation-mass-rev-1", "evidence-question", "ev-model-branch"],
  );
});

test("DEV02-INVALIDATE-04 stale terminal stage markers are rejected in solved cases", () => {
  let value = makeCase();
  value.status = "solved_verified";
  for (const stage of value.stages) stage.status = "completed";
  value.verification = { status: "passed", checks: [] };
  value = registerArtifactDependency(value, {
    artifactId: "stage-solving",
    artifactKind: "stage",
    stage: "solving",
    status: "stale",
    dependsOnEvidenceIds: ["evidence-question"],
    invalidatedByEvidenceIds: ["evidence-question"],
  });

  assert.ok(hasIssue(value, "STALE_ARTIFACT_CANNOT_BE_CURRENT"));
});

test("DEV02-INVALIDATE-05 restoring an owner artifact also restores its stage marker", () => {
  const correction = appendCorrectionEvidence(makeCase(), {
    fieldKey: "mass",
    description: "Student-confirmed mass: 2 kg",
    derivedFromEvidenceIds: ["evidence-question"],
  });
  let value = correction.case;
  for (const stageName of ["recognition", "understanding"] as const) {
    const stage = value.stages.find((item) => item.stage === stageName);
    if (stage) stage.status = "completed";
  }
  value = registerArtifactDependency(value, {
    artifactId: "artifact-statement",
    artifactKind: "statement",
    dependsOnEvidenceIds: ["evidence-question"],
  });
  value = registerArtifactDependency(value, {
    artifactId: "stage-understanding",
    artifactKind: "stage",
    stage: "understanding",
    dependsOnEvidenceIds: ["evidence-question"],
  });

  const invalidated = invalidateDependents(value, ["evidence-question"]);
  assert.ok(getStaleArtifactIds(invalidated.case).includes("stage-understanding"));

  const restored = restoreCurrent(invalidated.case, ["artifact-statement"]);
  const marker = restored.artifactDependencies!.find(
    (item) => item.artifactId === "stage-understanding",
  );
  assert.equal(marker?.status, "current");
  assert.equal(marker?.invalidatedByEvidenceIds, undefined);
  assert.equal(
    restored.stages.find((item) => item.stage === "understanding")?.status,
    "completed",
  );
  assert.equal(getStaleArtifactIds(restored).includes("stage-understanding"), false);
  assert.ok(getStaleArtifactIds(restored).includes("stage-presentation"));
  assert.deepEqual(validateProblemSolvingCaseDomain(restored), { valid: true, issues: [] });
});
