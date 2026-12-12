export type CaseStatus =
  | "received"
  | "processing"
  | "solved_pending_verification"
  | "verified_pending_presentation"
  | "solved_verified"
  | "solved_with_caveats"
  | "needs_clarification"
  | "unable_to_solve";

export type EvidenceSourceType =
  | "user_input"
  | "image_region"
  | "ocr"
  | "formula_recognition"
  | "diagram_interpretation"
  | "model_inference"
  | "human_correction"
  | "deterministic_solver"
  | "verification_rule";

export type FieldStatus =
  | "confirmed"
  | "inferred"
  | "ambiguous"
  | "needs_confirmation"
  | "unavailable";

export type StageName =
  | "intake"
  | "recognition"
  | "understanding"
  | "knowledge"
  | "solving"
  | "verification"
  | "presentation";

export interface EvidenceRef {
  evidenceId: string;
  sourceType: EvidenceSourceType;
  description: string;
  assetRef?: string;
  region?: { x: number; y: number; width: number; height: number };
  provider?: string;
  modelVersion?: string;
  /** 1-based revision for correction evidence; omitted for original evidence. */
  revision?: number;
  /** Field key this evidence supports or corrects. */
  subjectField?: string;
  /** Earlier evidence items this item derives from, forming an append-only chain. */
  derivedFromEvidenceIds?: string[];
}

export type ArtifactState = "current" | "stale";

export type ArtifactKind =
  | "statement"
  | "knowledgeMapping"
  | "solutionPlan"
  | "derivation"
  | "computedResult"
  | "verification"
  | "presentation"
  | "stage";

export interface ArtifactDependency {
  artifactId: string;
  artifactKind: ArtifactKind;
  status: ArtifactState;
  dependsOnEvidenceIds: string[];
  invalidatedByEvidenceIds?: string[];
  stage?: StageName;
  /** Version of the bound artifact output, when the artifact is versioned. */
  outputVersion?: string;
}

export interface FieldValue<T = unknown> {
  value: T;
  unit?: string;
  status: FieldStatus;
  confidence?: number;
  sourceEvidenceIds: string[];
  notes?: string;
}

export interface ProblemMediaRef {
  mediaId: string;
  mediaType: "image" | "pdf_page";
  assetRef: string;
  pageNumber?: number;
  mimeType?: string;
  width?: number;
  height?: number;
}

export interface StudentContext {
  /** The student's own explanation of what they do not understand. */
  confusionText: string;
  /** Context only: never authoritative for extracted question conditions. */
  attemptedAnswer?: string;
  /** Context only: never authoritative for extracted question conditions. */
  expectedAnswer?: string;
  sourceLabel?: string;
}

interface ProblemInputBase {
  inputId: string;
  media: ProblemMediaRef[];
  studentContext?: StudentContext;
}

export interface TextProblemInput extends ProblemInputBase {
  /** Required for text-only input; preserved byte-for-byte from the UI. */
  studentQuestion: string;
  media: [];
}

export interface MediaProblemInput extends ProblemInputBase {
  /** Legacy media input; optional text may accompany it. */
  studentQuestion?: string;
  /** Schema requires at least one media entry on this branch. */
  media: [ProblemMediaRef, ...ProblemMediaRef[]];
}

/**
 * At least one non-empty studentQuestion or non-empty media entry is required.
 * `media` stays required for backward compatibility; text-only input uses `[]`.
 */
export type ProblemInput = TextProblemInput | MediaProblemInput;

export interface ProblemAmbiguity {
  ambiguityId: string;
  description: string;
  blocking: boolean;
  candidateInterpretations?: string[];
}

export interface ProblemStageRecord {
  stage: StageName;
  status: "not_started" | "running" | "completed" | "failed" | "blocked" | "stale";
  attempt: number;
  startedAt?: string;
  completedAt?: string;
  outputVersion?: string;
}

export type VerificationCheckStatus = "passed" | "failed" | "not_applicable" | "inconclusive";

export interface VerificationCheck {
  checkId: string;
  status: VerificationCheckStatus;
  description: string;
  evidenceIds?: string[];
}

export type FrictionVerificationCheckCategory =
  | "provenance"
  | "artifact_binding"
  | "force_balance"
  | "threshold"
  | "phase_condition"
  | "critical_boundary"
  | "continuity"
  | "jump"
  | "endpoint_motion"
  | "unit_sign"
  | "domain";

export interface FrictionVerificationCheck extends VerificationCheck {
  category: FrictionVerificationCheckCategory;
  expected: number | string;
  observed?: number | string | null;
  unit?: string;
  tolerance?: number;
  /** Independent derivation path used to produce the expected value. */
  method: string;
  sourceEvidenceIds?: string[];
}

export type FrictionArtifactBindingStatus = "current" | "stale" | "missing";

export interface FrictionVerificationArtifactBinding {
  artifactId: string;
  artifactKind: ArtifactKind;
  status: FrictionArtifactBindingStatus;
  outputVersion?: string;
  evidenceIds: string[];
}

export interface FrictionVerificationBinding {
  artifactId: string;
  artifactKind: Extract<ArtifactKind, "derivation" | "computedResult">;
  outputVersion: string;
  sourceEvidenceIds: string[];
  solverEvidenceIds: string[];
}

export interface VerificationReport {
  status: "passed" | "failed" | "inconclusive";
  checks: VerificationCheck[];
  reviewer?: string;
  verifiedAt?: string;
}

/** Friction-only extension of VerificationReport. It never reuses solver output as oracle. */
export interface FrictionVerificationReport extends VerificationReport {
  mechanismId: "friction-threshold-static-kinetic-v1";
  independentMethod: "newton-force-balance-and-integral-reconstruction-v1";
  binding: FrictionVerificationBinding;
  bindings?: FrictionVerificationArtifactBinding[];
  reasonCode?: string;
  checks: FrictionVerificationCheck[];
}

export interface SolutionPresentation {
  finalAnswer: string;
  reasoningSteps: Array<{
    stepId: string;
    title: string;
    content: string;
    formulaRefs?: string[];
  }>;
  assumptions: string[];
  caveats: string[];
  visualizations?: Array<{
    type: "scene" | "animation" | "chart" | "diagram";
    assetRef: string;
    description?: string;
  }>;
  verificationSummary: string;
}

/** Aggregate contract for one wrong-question attempt; not a persistence model. */
export interface ProblemSolvingCase {
  caseId: string;
  schemaVersion: "1.0.0";
  createdAt: string;
  status: CaseStatus;
  input: ProblemInput;
  recognition?: {
    recognitionId: string;
    status: "completed" | "partial" | "failed" | "needs_confirmation";
    textBlocks: Array<{ blockId: string; text: string; status: FieldStatus; evidenceId: string; confidence?: number }>;
    formulas: Array<{ formulaId: string; latex: string; plainText?: string; status: FieldStatus; evidenceId: string; confidence?: number }>;
    diagramRegions: Array<{ diagramId: string; status: FieldStatus; evidenceId: string; description?: string; entities?: object[]; relations?: object[] }>;
    provider?: string;
    modelVersion?: string;
  };
  statement?: {
    normalizedText: string;
    knownConditions: FieldValue[];
    unknownTargets: Array<{ name: string; unit?: string; description?: string }>;
    constraints: FieldValue[];
    ambiguities: ProblemAmbiguity[];
  };
  knowledgeMapping?: {
    courseNodeIds: string[];
    mechanismCandidates: Array<{
      mechanismId: string;
      mappingStatus: "candidate" | "reviewed" | "validated" | "rejected";
      implementationStatus: "concept_defined" | "model_specified" | "solver_implemented" | "solver_verified" | "composable" | "production_ready";
      applicability: string;
      excludedConditions?: string[];
      evidenceIds?: string[];
    }>;
  };
  solutionPlan?: {
    planId: string;
    researchObjects: string[];
    systemBoundary: string;
    steps: Array<{ stepId: string; objective: string; method: string; inputRefs?: string[]; outputRefs?: string[] }>;
    capabilityIds: string[];
  };
  derivation?: {
    derivationId: string;
    steps: Array<{ stepId: string; statement: string; formulaRefs: string[]; substitutions?: string[]; evidenceIds: string[] }>;
    formulas: Array<{ formulaId: string; latex: string; plainText: string; variableRefs?: string[] }>;
  };
  computedResult?: {
    values: Array<{ target: string; value: number | string; unit: string; signConvention?: string; evidenceIds: string[] }>;
  };
  verification?: VerificationReport;
  presentation?: SolutionPresentation;
  stages: ProblemStageRecord[];
  evidence: EvidenceRef[];
  /** Current/stale markers with explicit evidence dependencies for downstream outputs. */
  artifactDependencies?: ArtifactDependency[];
  errors: Array<{ code: string; stage: string; message: string; userMessage?: string; retryable: boolean; evidenceIds?: string[] }>;
  extensions?: Record<string, unknown>;
}
