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
    if (key === "sourceEvidenceIds" && Array.isArray(child)) {
      child.forEach((id, index) => {
        if (typeof id === "string") refs.push({ id, path: `${childPath}[${index}]` });
      });
    } else if (key === "evidenceId" && typeof child === "string") {
      // The evidence catalog defines IDs; every other singular evidenceId is a reference.
      if (!/^evidence\\[\\d+\\]$/.test(path)) refs.push({ id: child, path: childPath });
    } else if (key === "evidenceIds" && Array.isArray(child)) {
      child.forEach((id, index) => {
        if (typeof id === "string") refs.push({ id, path: `${childPath}[${index}]` });
      });
    } else {
      collectEvidenceReferences(child, childPath, refs);
    }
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

  for (const [groupName, fields] of [
    ["statement.knownConditions", value.statement?.knownConditions ?? []],
    ["statement.constraints", value.statement?.constraints ?? []],
  ] as const) {
    fields.forEach((field, index) => {
      if (typeof field.value === "number" && !field.unit) {
        issue(issues, "NUMERIC_VALUE_UNIT_REQUIRED", `${groupName}[${index}].unit`, "Numeric physical values must include an explicit unit.");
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
