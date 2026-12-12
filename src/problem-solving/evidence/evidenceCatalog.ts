import type {
  EvidenceRef,
  ProblemSolvingCase,
} from "../contracts/types.js";

export interface AppendEvidenceResult {
  case: ProblemSolvingCase;
  evidence: EvidenceRef;
}

export interface AppendCorrectionEvidenceOptions {
  fieldKey: string;
  description: string;
  derivedFromEvidenceIds: string[];
  /** Deterministic test injection; defaults to the next revision for the field. */
  revision?: number;
  /** Deterministic test injection; defaults to `<prefix>-<field>-rev-<revision>`. */
  evidenceId?: string;
  prefix?: string;
}

export function cloneCase(value: ProblemSolvingCase): ProblemSolvingCase {
  return structuredClone(value);
}

export function findEvidence(
  value: ProblemSolvingCase,
  evidenceId: string,
): EvidenceRef | undefined {
  return value.evidence.find((item) => item.evidenceId === evidenceId);
}

/** Appends to a clone; the input catalog is never mutated. */
export function appendEvidence(
  value: ProblemSolvingCase,
  evidence: EvidenceRef,
): AppendEvidenceResult {
  if (findEvidence(value, evidence.evidenceId)) {
    throw new Error(`Evidence ID already exists: ${evidence.evidenceId}`);
  }
  for (const parentId of evidence.derivedFromEvidenceIds ?? []) {
    if (!findEvidence(value, parentId)) {
      throw new Error(`Parent evidence does not exist: ${parentId}`);
    }
  }
  const next = cloneCase(value);
  next.evidence.push(evidence);
  return { case: next, evidence: next.evidence[next.evidence.length - 1] };
}

export function nextFieldRevision(
  value: ProblemSolvingCase,
  fieldKey: string,
): number {
  return value.evidence.reduce((max, item) => {
    if (item.subjectField !== fieldKey || item.sourceType !== "human_correction") {
      return max;
    }
    return Math.max(max, item.revision ?? 1);
  }, 0) + 1;
}

export function buildCorrectionEvidenceId(
  fieldKey: string,
  revision: number,
  prefix = "evidence-confirmation",
): string {
  return `${prefix}-${fieldKey}-rev-${revision}`;
}

/**
 * Appends a distinct correction record with an explicit parent chain. Repeated
 * corrections to the same field never reuse an evidence identity.
 */
export function appendCorrectionEvidence(
  value: ProblemSolvingCase,
  options: AppendCorrectionEvidenceOptions,
): AppendEvidenceResult {
  const revision = options.revision ?? nextFieldRevision(value, options.fieldKey);
  if (!Number.isInteger(revision) || revision < 1) {
    throw new Error("Correction revision must be a positive integer");
  }
  const evidenceId =
    options.evidenceId ??
    buildCorrectionEvidenceId(
      options.fieldKey,
      revision,
      options.prefix ?? "evidence-confirmation",
    );
  return appendEvidence(value, {
    evidenceId,
    sourceType: "human_correction",
    description: options.description,
    revision,
    subjectField: options.fieldKey,
    derivedFromEvidenceIds: [...options.derivedFromEvidenceIds],
  });
}

/** Returns all ancestors newest-first; throws on missing parents or cycles. */
export function getEvidenceChain(
  value: ProblemSolvingCase,
  evidenceId: string,
): EvidenceRef[] {
  const chain: EvidenceRef[] = [];
  const visited = new Set<string>();

  const walk = (id: string, path: Set<string>): void => {
    if (path.has(id)) {
      throw new Error(`Evidence lineage cycle at ${id}`);
    }
    if (visited.has(id)) return;
    const evidence = findEvidence(value, id);
    if (!evidence) {
      throw new Error(`Evidence does not exist: ${id}`);
    }
    visited.add(id);
    chain.push(evidence);
    const nextPath = new Set(path).add(id);
    const parents = evidence.derivedFromEvidenceIds ?? [];
    // Declared parent order is preserved in the returned chain.
    for (const parentId of parents) {
      walk(parentId, nextPath);
    }
  };

  walk(evidenceId, new Set<string>());
  return chain;
}
