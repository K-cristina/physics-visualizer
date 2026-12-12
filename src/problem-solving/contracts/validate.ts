import type { ProblemSolvingCase } from "./types.js";

export interface ValidationIssue {
  code: string;
  path: string;
  message: string;
}

export interface DomainValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
}

const STAGE_ORDER = [
  "intake",
  "recognition",
  "understanding",
  "knowledge",
  "solving",
  "verification",
  "presentation",
] as const;

const SOLVED_PENDING_VERIFICATION = "solved_pending_verification";
const VERIFIED_PENDING_PRESENTATION = "verified_pending_presentation";

function issue(issues: ValidationIssue[], code: string, path: string, message: string): void {
  issues.push({ code, path, message });
}

function collectEvidenceReferences(value: unknown, path: string, refs: Array<{ id: string; path: string }>): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectEvidenceReferences(item, `${path}[${index}]`, refs));
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    const childPath = path ? `${path}.${key}` : key;
    if (
      (        key === "sourceEvidenceIds" ||
        key === "solverEvidenceIds" ||
        key === "derivedFromEvidenceIds" ||
        key === "dependsOnEvidenceIds" ||
        key === "invalidatedByEvidenceIds") &&
      Array.isArray(child)
    ) {
      child.forEach((id, index) => {
        if (typeof id === "string") refs.push({ id, path: `${childPath}[${index}]` });
      });
    } else if (key === "evidenceId" && typeof child === "string") {
      // The evidence catalog defines IDs; every other singular evidenceId is a reference.
      if (!/^evidence\[\d+\]$/.test(path)) refs.push({ id: child, path: childPath });
    } else if (key === "evidenceIds" && Array.isArray(child)) {
      child.forEach((id, index) => {
        if (typeof id === "string") refs.push({ id, path: `${childPath}[${index}]` });
      });
    } else {
      collectEvidenceReferences(child, childPath, refs);
    }
  }
}

function validateEvidenceLineage(
  value: ProblemSolvingCase,
  issues: ValidationIssue[],
  evidenceIds: Set<string>,
): void {
  const parentsById = new Map<string, string[]>();
  value.evidence.forEach((item, index) => {
    if (
      item.revision !== undefined &&
      (!Number.isInteger(item.revision) || item.revision < 1)
    ) {
      issue(issues, "INVALID_EVIDENCE_REVISION", `evidence[${index}].revision`, "Evidence revision must be a positive integer.");
    }
    const parents = item.derivedFromEvidenceIds;
    if (!parents) return;
    if (parents.length === 0) {
      issue(issues, "EVIDENCE_LINEAGE_INVALID", `evidence[${index}].derivedFromEvidenceIds`, "Derived evidence must name at least one parent.");
      return;
    }
    if (new Set(parents).size !== parents.length) {
      issue(issues, "DUPLICATE_EVIDENCE_PARENT", `evidence[${index}].derivedFromEvidenceIds`, "A parent evidence ID must not repeat.");
    }
    parents.forEach((parentId, parentIndex) => {
      const path = `evidence[${index}].derivedFromEvidenceIds[${parentIndex}]`;
      if (parentId === item.evidenceId) {
        issue(issues, "EVIDENCE_SELF_REFERENCE", path, "Evidence must not derive from itself.");
      } else if (!evidenceIds.has(parentId)) {
        issue(issues, "EVIDENCE_PARENT_NOT_FOUND", path, `Parent evidence does not exist: ${parentId}`);
      }
    });
    parentsById.set(item.evidenceId, parents);
  });

  const state = new Map<string, 0 | 1 | 2>();
  const visit = (id: string): void => {
    const current = state.get(id) ?? 0;
    if (current === 1) {
      issue(issues, "EVIDENCE_LINEAGE_CYCLE", "evidence", `Evidence lineage cycle detected at ${id}.`);
      return;
    }
    if (current === 2) return;
    state.set(id, 1);
    for (const parentId of parentsById.get(id) ?? []) {
      if (evidenceIds.has(parentId)) visit(parentId);
    }
    state.set(id, 2);
  };
  for (const id of evidenceIds) visit(id);
}

function validateArtifactDependencies(
  value: ProblemSolvingCase,
  issues: ValidationIssue[],
): void {
  const seenArtifactIds = new Set<string>();
  const terminalSolvingKinds = new Set([
    "solutionPlan",
    "derivation",
    "computedResult",
    "verification",
    "presentation",
  ]);
  const terminalStages = new Set(["solving", "verification", "presentation"]);
  let terminalArtifactStale = false;
  for (const [index, dependency] of (value.artifactDependencies ?? []).entries()) {
    if (seenArtifactIds.has(dependency.artifactId)) {
      issue(issues, "DUPLICATE_ARTIFACT_DEPENDENCY", `artifactDependencies[${index}].artifactId`, `Duplicate artifactId: ${dependency.artifactId}`);
    }
    seenArtifactIds.add(dependency.artifactId);
    if (dependency.artifactKind === "stage" && !dependency.stage) {
      issue(issues, "ARTIFACT_STAGE_REQUIRED", `artifactDependencies[${index}].stage`, "Stage artifacts must name their stage.");
    }
    if (dependency.status === "stale" && !(dependency.invalidatedByEvidenceIds?.length)) {
      issue(issues, "STALE_ARTIFACT_REASON_REQUIRED", `artifactDependencies[${index}].invalidatedByEvidenceIds`, "A stale artifact must record invalidating evidence IDs.");
    }
    if (dependency.status === "current" && (dependency.invalidatedByEvidenceIds?.length ?? 0) > 0) {
      issue(issues, "CURRENT_ARTIFACT_HAS_INVALIDATION", `artifactDependencies[${index}].status`, "A current artifact must not retain invalidation evidence IDs.");
    }
    const staleTerminalArtifact =
      dependency.status === "stale" && terminalSolvingKinds.has(dependency.artifactKind);
    const staleTerminalStage =
      dependency.status === "stale" &&
      dependency.artifactKind === "stage" &&
      dependency.stage !== undefined &&
      terminalStages.has(dependency.stage);
    if (staleTerminalArtifact || staleTerminalStage) {
      terminalArtifactStale = true;
    }
  }
  if (
    terminalArtifactStale &&
    ["solved_verified", "solved_with_caveats", SOLVED_PENDING_VERIFICATION, VERIFIED_PENDING_PRESENTATION].includes(value.status)
  ) {
    issue(issues, "STALE_ARTIFACT_CANNOT_BE_CURRENT", "status", "A solved case cannot retain stale solving, verification, or presentation artifacts.");
  }
}

export function validateProblemSolvingCaseDomain(
  value: ProblemSolvingCase,
): DomainValidationResult {
  const issues: ValidationIssue[] = [];
  const evidenceIds = new Set<string>();
  value.evidence.forEach((item, index) => {
    if (evidenceIds.has(item.evidenceId)) {
      issue(issues, "DUPLICATE_EVIDENCE_ID", `evidence[${index}].evidenceId`, `Duplicate evidenceId: ${item.evidenceId}`);
    }
    evidenceIds.add(item.evidenceId);
  });

  const references: Array<{ id: string; path: string }> = [];
  collectEvidenceReferences(value, "", references);
  for (const ref of references) {
    if (!evidenceIds.has(ref.id)) {
      issue(issues, "EVIDENCE_REFERENCE_NOT_FOUND", ref.path, `Evidence reference does not exist: ${ref.id}`);
    }
  }
  validateEvidenceLineage(value, issues, evidenceIds);
  validateArtifactDependencies(value, issues);

  for (const [groupName, fields] of [
    ["statement.knownConditions", value.statement?.knownConditions ?? []],
    ["statement.constraints", value.statement?.constraints ?? []],
  ] as const) {
    fields.forEach((field, index) => {
      if (typeof field.value === "number" && !field.unit) {
        issue(issues, "NUMERIC_VALUE_UNIT_REQUIRED", `${groupName}[${index}].unit`, "Numeric physical values must include an explicit unit.");
      }
      if (
        ["inferred", "confirmed"].includes(field.status) &&
        (!field.sourceEvidenceIds || field.sourceEvidenceIds.length === 0)
      ) {
        issue(issues, "FIELD_PROVENANCE_REQUIRED", `${groupName}[${index}].sourceEvidenceIds`, "Inferred and confirmed fields must reference existing evidence.");
      }
    });
  }

  const ambiguityList = value.statement?.ambiguities ?? [];
  const hasBlockingAmbiguity = ambiguityList.some((item) => item.blocking);
  const solvingStage = value.stages.find((item) => item.stage === "solving");
  const hasSolvingArtifacts = Boolean(value.solutionPlan || value.derivation || value.computedResult);

  if (hasBlockingAmbiguity) {
    if (solvingStage && ["running", "completed"].includes(solvingStage.status)) {
      issue(issues, "BLOCKING_AMBIGUITY_REACHED_SOLVING", "stages", "A blocking ambiguity must prevent the solving stage from running or completing.");
    }
    if (hasSolvingArtifacts) {
      issue(issues, "BLOCKING_AMBIGUITY_HAS_SOLVING_ARTIFACTS", "statement.ambiguities", "A case with a blocking ambiguity cannot contain solving artifacts.");
    }
    if (value.status !== "needs_clarification") {
      issue(issues, "BLOCKING_AMBIGUITY_STATUS_MISMATCH", "status", "A blocking ambiguity requires status needs_clarification.");
    }
  }

  const stageByName = new Map(value.stages.map((stage) => [stage.stage, stage]));
  if (stageByName.size !== value.stages.length) {
    issue(issues, "DUPLICATE_STAGE", "stages", "Each stage may appear at most once.");
  }

  for (let index = 0; index < STAGE_ORDER.length; index += 1) {
    const current = stageByName.get(STAGE_ORDER[index]);
    if (!current) continue;
    const previousStages = STAGE_ORDER.slice(0, index);
    for (const previousName of previousStages) {
      const previous = stageByName.get(previousName);
      if (["running", "completed"].includes(current.status) && (!previous || previous.status !== "completed")) {
        issue(issues, "STAGE_ORDER_VIOLATION", `stages.${current.stage}`, `${current.stage} cannot run or complete before ${previousName} is completed.`);
      }
    }
  }

  if (["solved_verified", "solved_with_caveats"].includes(value.status)) {
    for (const stageName of STAGE_ORDER) {
      const stage = stageByName.get(stageName);
      if (!stage || stage.status !== "completed") {
        issue(issues, "TERMINAL_STAGE_INCOMPLETE", "stages", `Terminal solved case requires completed stage: ${stageName}.`);
      }
    }
  }

  if (value.status === SOLVED_PENDING_VERIFICATION) {
    const solvingIndex = STAGE_ORDER.indexOf("solving");
    for (const stageName of STAGE_ORDER.slice(0, solvingIndex + 1)) {
      const stage = stageByName.get(stageName);
      if (!stage || stage.status !== "completed") {
        issue(issues, "PENDING_VERIFICATION_STAGE_INCOMPLETE", "stages", `Pending-verification case requires completed stage: ${stageName}.`);
      }
    }
    for (const stageName of ["verification", "presentation"] as const) {
      const stage = stageByName.get(stageName);
      if (stage && stage.status !== "not_started") {
        issue(issues, "PENDING_VERIFICATION_STAGE_NOT_PENDING", `stages.${stageName}`, `${stageName} must remain not_started until independent verification runs.`);
      }
    }
    if (!value.solutionPlan || !value.derivation || !value.computedResult) {
      issue(issues, "PENDING_VERIFICATION_ARTIFACTS_REQUIRED", "solutionPlan", "Pending-verification case requires solutionPlan, derivation and computedResult.");
    }
    if (value.verification?.status === "passed") {
      issue(issues, "PENDING_VERIFICATION_HAS_PASSED_REPORT", "verification.status", "A pending-verification case cannot carry a passed verification report.");
    }
    if (value.presentation) {
      issue(issues, "PENDING_VERIFICATION_HAS_PRESENTATION", "presentation", "Pending-verification case must not contain final presentation.");
    }
  }

  if (value.status === VERIFIED_PENDING_PRESENTATION) {
    const verificationIndex = STAGE_ORDER.indexOf("verification");
    for (const stageName of STAGE_ORDER.slice(0, verificationIndex + 1)) {
      const stage = stageByName.get(stageName);
      if (!stage || stage.status !== "completed") {
        issue(issues, "VERIFIED_PRESENTATION_STAGE_INCOMPLETE", "stages", `Verified-pending-presentation case requires completed stage: ${stageName}.`);
      }
    }
    const presentationStage = stageByName.get("presentation");
    if (presentationStage && presentationStage.status !== "not_started") {
      issue(issues, "VERIFIED_PRESENTATION_STAGE_NOT_PENDING", "stages.presentation", "Presentation must remain not_started until MVP-C runs.");
    }
    if (value.verification?.status !== "passed") {
      issue(issues, "VERIFIED_PRESENTATION_REPORT_NOT_PASSED", "verification.status", "Verified-pending-presentation requires verification.status=passed.");
    }
    if (value.presentation) {
      issue(issues, "VERIFIED_PRESENTATION_HAS_PRESENTATION", "presentation", "Verified-pending-presentation case must not contain final presentation yet.");
    }
  }

  if (value.status === "solved_verified" && value.verification?.status !== "passed") {
    issue(issues, "VERIFICATION_NOT_PASSED", "verification.status", "solved_verified requires verification.status=passed.");
  }
  if (value.status === "solved_with_caveats") {
    if (value.verification?.status !== "inconclusive") {
      issue(issues, "CAVEAT_VERIFICATION_MISMATCH", "verification.status", "solved_with_caveats requires verification.status=inconclusive.");
    }
    if (!value.presentation?.caveats.length) {
      issue(issues, "CAVEATS_REQUIRED", "presentation.caveats", "solved_with_caveats requires at least one caveat.");
    }
  }

  if (value.status === "unable_to_solve" && value.errors.length === 0) {
    issue(issues, "ERROR_REQUIRED", "errors", "unable_to_solve requires at least one structured error.");
  }
  if (value.status === "needs_clarification" && !hasBlockingAmbiguity) {
    issue(issues, "CLARIFICATION_REASON_REQUIRED", "statement.ambiguities", "needs_clarification requires at least one blocking ambiguity.");
  }

  return { valid: issues.length === 0, issues };
}
