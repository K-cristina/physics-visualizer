import type {
  ArtifactDependency,
  ProblemSolvingCase,
  StageName,
} from "../contracts/types.js";
import { cloneCase } from "./evidenceCatalog.js";

export const ARTIFACT_STAGE_ORDER: readonly StageName[] = [
  "intake",
  "recognition",
  "understanding",
  "knowledge",
  "solving",
  "verification",
  "presentation",
];

export interface InvalidationResult {
  case: ProblemSolvingCase;
  staleArtifactIds: string[];
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

export function stageArtifactId(stage: StageName): string {
  return `stage-${stage}`;
}

/** Owning stage of each non-stage artifact kind. */
const ARTIFACT_OWNER_STAGE: Partial<Record<ArtifactDependency["artifactKind"], StageName>> = {
  statement: "understanding",
  knowledgeMapping: "knowledge",
  solutionPlan: "solving",
  derivation: "solving",
  computedResult: "solving",
  verification: "verification",
  presentation: "presentation",
};

/** Adds or replaces a dependency marker without mutating the input aggregate. */
export function registerArtifactDependency(
  value: ProblemSolvingCase,
  dependency: Omit<ArtifactDependency, "status"> & { status?: ArtifactDependency["status"] },
): ProblemSolvingCase {
  const next = cloneCase(value);
  const dependencies = (next.artifactDependencies ??= []);
  const marker: ArtifactDependency = {
    ...dependency,
    status: dependency.status ?? "current",
    dependsOnEvidenceIds: uniqueSorted(dependency.dependsOnEvidenceIds),
  };
  if (marker.invalidatedByEvidenceIds) {
    marker.invalidatedByEvidenceIds = uniqueSorted(marker.invalidatedByEvidenceIds);
  }
  const existingIndex = dependencies.findIndex(
    (item) => item.artifactId === dependency.artifactId,
  );
  if (existingIndex >= 0) {
    dependencies[existingIndex] = marker;
  } else {
    dependencies.push(marker);
  }
  return next;
}

/**
 * Marks artifacts whose declared evidence dependencies changed. Stage
 * dependencies propagate forward through the fixed stage order because later
 * stages depend on earlier ones; artifacts without a dependency on the changed
 * evidence remain current.
 */
export function invalidateDependents(
  value: ProblemSolvingCase,
  changedEvidenceIds: string[],
): InvalidationResult {
  const next = cloneCase(value);
  const changed = uniqueSorted(changedEvidenceIds);
  const dependencies = (next.artifactDependencies ??= []);
  if (changed.length === 0) {
    return { case: next, staleArtifactIds: [] };
  }

  const changedSet = new Set(changed);
  for (const dependency of dependencies) {
    const hits = dependency.dependsOnEvidenceIds.filter((id) => changedSet.has(id));
    if (hits.length === 0) continue;
    dependency.status = "stale";
    dependency.invalidatedByEvidenceIds = uniqueSorted([
      ...(dependency.invalidatedByEvidenceIds ?? []),
      ...hits,
    ]);
  }

  const staleStages = new Set<StageName>(
    dependencies
      .filter(
        (item) =>
          item.status === "stale" &&
          item.artifactKind === "stage" &&
          item.stage !== undefined,
      )
      .map((item) => item.stage as StageName),
  );
  for (let index = 0; index < ARTIFACT_STAGE_ORDER.length; index += 1) {
    const stage = ARTIFACT_STAGE_ORDER[index];
    if (!staleStages.has(stage)) continue;
    for (let later = index + 1; later < ARTIFACT_STAGE_ORDER.length; later += 1) {
      staleStages.add(ARTIFACT_STAGE_ORDER[later]);
    }
  }

  for (const stage of staleStages) {
    const artifactId = stageArtifactId(stage);
    const stageRecord = next.stages.find((item) => item.stage === stage);
    if (stageRecord) stageRecord.status = "stale";
    if (!dependencies.some((item) => item.artifactId === artifactId)) {
      dependencies.push({
        artifactId,
        artifactKind: "stage",
        status: "stale",
        stage,
        dependsOnEvidenceIds: [...changed],
        invalidatedByEvidenceIds: [...changed],
      });
    }
  }

  return {
    case: next,
    staleArtifactIds: uniqueSorted(
      dependencies.filter((item) => item.status === "stale").map((item) => item.artifactId),
    ),
  };
}

/** Restores current status after valid reprocessing; history is never deleted. */
export function restoreCurrent(
  value: ProblemSolvingCase,
  artifactIds: string[],
): ProblemSolvingCase {
  const next = cloneCase(value);
  const restore = new Set(artifactIds);
  const restoredStages = new Set<StageName>();
  const stageEvidence = new Map<StageName, string[]>();
  const dependencies = (next.artifactDependencies ??= []);
  for (const dependency of dependencies) {
    if (!restore.has(dependency.artifactId)) continue;
    dependency.status = "current";
    delete dependency.invalidatedByEvidenceIds;
    const ownerStage =
      dependency.artifactKind === "stage"
        ? dependency.stage
        : ARTIFACT_OWNER_STAGE[dependency.artifactKind];
    if (!ownerStage) continue;
    restoredStages.add(ownerStage);
    stageEvidence.set(ownerStage, [
      ...(stageEvidence.get(ownerStage) ?? []),
      ...dependency.dependsOnEvidenceIds,
    ]);
  }
  for (const stage of restoredStages) {
    const artifactId = stageArtifactId(stage);
    let marker = dependencies.find((item) => item.artifactId === artifactId);
    if (!marker) {
      marker = {
        artifactId,
        artifactKind: "stage",
        status: "current",
        stage,
        dependsOnEvidenceIds: uniqueSorted(stageEvidence.get(stage) ?? []),
      };
      dependencies.push(marker);
    } else {
      marker.status = "current";
      delete marker.invalidatedByEvidenceIds;
    }
    const stageRecord = next.stages.find((item) => item.stage === stage);
    if (stageRecord) stageRecord.status = "completed";
  }
  return next;
}

export function getStaleArtifactIds(value: ProblemSolvingCase): string[] {
  return uniqueSorted(
    (value.artifactDependencies ?? [])
      .filter((item) => item.status === "stale")
      .map((item) => item.artifactId),
  );
}
