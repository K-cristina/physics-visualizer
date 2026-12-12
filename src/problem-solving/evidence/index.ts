export {
  appendCorrectionEvidence,
  appendEvidence,
  buildCorrectionEvidenceId,
  cloneCase,
  findEvidence,
  getEvidenceChain,
  nextFieldRevision,
  type AppendCorrectionEvidenceOptions,
  type AppendEvidenceResult,
} from "./evidenceCatalog.js";

export {
  ARTIFACT_STAGE_ORDER,
  getStaleArtifactIds,
  invalidateDependents,
  registerArtifactDependency,
  restoreCurrent,
  stageArtifactId,
  type InvalidationResult,
} from "./invalidation.js";
