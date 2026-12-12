import type {
  FrictionVerificationCheck,
  FrictionVerificationCheckCategory,
  FrictionVerificationReport,
  ProblemSolvingCase,
  ProblemStageRecord,
} from "../contracts/types.js";
import { validateProblemSolvingCaseDomain } from "../contracts/validate.js";
import {
  appendEvidence,
  cloneCase,
  findEvidence,
  registerArtifactDependency,
} from "../evidence/index.js";
import {
  deriveIndependentFrictionExpectations,
  type IndependentFrictionModel,
} from "./frictionVerificationMath.js";

export type FrictionVerificationStatus = "passed" | "failed" | "inconclusive";

export type FrictionVerificationReasonCode =
  | "INVALID_INPUT"
  | "UNSUPPORTED_CONDITION"
  | "MISSING_EVIDENCE"
  | "STALE_SOLVING_ARTIFACT"
  | "ARTIFACT_BINDING_MISMATCH"
  | "NUMERIC_MISMATCH"
  | "UNIT_OR_SIGN_MISMATCH"
  | "INCOMPLETE_OBSERVATION"
  | "DOMAIN_VALIDATION_FAILED";

/** Structural observation type. The verifier never calls or imports the solver. */
export interface FrictionSolverObservation {
  config: IndependentFrictionModel;
  frames: Array<{
    time: number;
    stage: string;
    position: { x: number };
    velocity: { x: number };
    acceleration: { x: number };
    appliedForce: { x: number };
    frictionForce: { type: string; vector: { x: number }; magnitude: number };
    frictionMagnitude: number;
    normalForce: { y: number };
    gravityForce: { y: number };
    isEventBoundary?: boolean;
    slipRightLimit?: {
      friction: { magnitude: number };
      acceleration: { x: number };
      velocity: { x: number };
      position: { x: number };
    };
  }>;
  events: Array<{ time: number; type?: string }>;
}

export interface FrictionVerificationInput {
  /** MVP-A output. It is cloned and never mutated by this function. */
  case: ProblemSolvingCase;
  /** Solver observations supplied by the caller; used as observed facts, never as oracle. */
  solverResult?: FrictionSolverObservation;
  verifiedAt?: string;
}

export interface FrictionVerificationResult {
  status: FrictionVerificationStatus;
  case: ProblemSolvingCase;
  report: FrictionVerificationReport;
  reasonCode?: FrictionVerificationReasonCode;
  explanation: string;
}

interface CheckState {
  checks: FrictionVerificationCheck[];
  hasFailure: boolean;
  hasInconclusive: boolean;
}

interface ExtractedModel {
  ok: boolean;
  model?: IndependentFrictionModel;
  sourceEvidenceIds: string[];
  reasonCode?: FrictionVerificationReasonCode;
  explanation?: string;
}

interface ComputedEntry {
  value: number | string;
  unit: string;
  evidenceIds: string[];
}

const MECHANISM_ID = "friction-threshold-static-kinetic-v1" as const;
const INDEPENDENT_METHOD = "newton-force-balance-and-integral-reconstruction-v1" as const;
const SOLVER_EVIDENCE_ID = "evidence-friction-solver-result";
const CRITICAL_EVIDENCE_ID = "evidence-friction-critical-event";
const VERIFICATION_EVIDENCE_ID = "evidence-friction-verification";
const SOLVING_OUTPUT_VERSION = "friction-threshold-analytic-v1";
const VERIFICATION_OUTPUT_VERSION = "friction-newton-integration-v1";
const TOLERANCE = 1e-6;
const TIME_EPS = 1e-9;

const CONDITION_SPECS = [
  { key: "mass", unit: "kg", kind: "number" },
  { key: "gravity", unit: "m/s²", kind: "number" },
  { key: "staticFrictionCoefficient", unit: "dimensionless", kind: "number" },
  { key: "kineticFrictionCoefficient", unit: "dimensionless", kind: "number" },
  { key: "forceGrowthRate", unit: "N/s", kind: "number" },
  { key: "forceDirection", unit: "", kind: "right" },
  { key: "surface", unit: "", kind: "horizontal_rough" },
] as const;

const ASSUMPTION_SPECS = [
  { key: "initialPosition", unit: "m" },
  { key: "initialVelocity", unit: "m/s" },
  { key: "startTime", unit: "s" },
  { key: "endTime", unit: "s" },
  { key: "sampleInterval", unit: "s" },
] as const;

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function close(actual: number, expected: number, tolerance = TOLERANCE): boolean {
  return Math.abs(actual - expected) <= tolerance + Number.EPSILON * Math.abs(expected);
}

function addCheck(
  state: CheckState,
  options: {
    checkId: string;
    category: FrictionVerificationCheckCategory;
    description: string;
    status: FrictionVerificationCheck["status"];
    expected: number | string;
    observed?: number | string | null;
    unit?: string;
    tolerance?: number;
    method: string;
    evidenceIds?: string[];
    sourceEvidenceIds?: string[];
  },
): void {
  state.checks.push({
    checkId: options.checkId,
    category: options.category,
    description: options.description,
    status: options.status,
    expected: options.expected,
    observed: options.observed,
    unit: options.unit,
    tolerance: options.tolerance,
    method: options.method,
    evidenceIds: options.evidenceIds,
    sourceEvidenceIds: options.sourceEvidenceIds,
  });
  if (options.status === "failed") state.hasFailure = true;
  if (options.status === "inconclusive") state.hasInconclusive = true;
}

function numericCheck(
  state: CheckState,
  options: {
    checkId: string;
    category: FrictionVerificationCheckCategory;
    description: string;
    expected: number;
    observed: unknown;
    unit: string;
    method: string;
    evidenceIds?: string[];
    sourceEvidenceIds?: string[];
    tolerance?: number;
  },
): void {
  const tolerance = options.tolerance ?? TOLERANCE;
  const status = !finite(options.expected) || !finite(options.observed)
    ? "inconclusive"
    : close(options.observed, options.expected, tolerance)
      ? "passed"
      : "failed";
  addCheck(state, {
    ...options,
    observed: finite(options.observed) ? options.observed : null,
    tolerance,
    status,
  });
}

function stringCheck(
  state: CheckState,
  options: {
    checkId: string;
    category: FrictionVerificationCheckCategory;
    description: string;
    expected: string;
    observed: unknown;
    method: string;
    evidenceIds?: string[];
    sourceEvidenceIds?: string[];
  },
): void {
  addCheck(state, {
    ...options,
    observed: typeof options.observed === "string" ? options.observed : null,
    status: options.observed === options.expected ? "passed" : "failed",
  });
}

function extractModel(value: ProblemSolvingCase): ExtractedModel {
  const known = value.statement?.knownConditions ?? [];
  const constraints = value.statement?.constraints ?? [];
  const allFields = [...known, ...constraints];
  const sourceEvidenceIds = uniqueSorted(
    allFields.flatMap((field) => field.sourceEvidenceIds ?? []),
  );
  const evidenceIds = new Set(value.evidence.map((item) => item.evidenceId));
  const missingEvidence = sourceEvidenceIds.filter((id) => !evidenceIds.has(id));
  if (missingEvidence.length > 0) {
    return {
      ok: false,
      sourceEvidenceIds,
      reasonCode: "MISSING_EVIDENCE",
      explanation: `题目条件或固定假设引用了不存在的 evidence：${missingEvidence.join(", ")}。`,
    };
  }
  if (known.length !== CONDITION_SPECS.length || constraints.length !== ASSUMPTION_SPECS.length) {
    return {
      ok: false,
      sourceEvidenceIds,
      reasonCode: "UNSUPPORTED_CONDITION",
      explanation: "statement 的条件或固定假设数量不属于摩擦力试点范围。",
    };
  }
  if (allFields.some((field) => field.status !== "confirmed")) {
    return {
      ok: false,
      sourceEvidenceIds,
      reasonCode: "UNSUPPORTED_CONDITION",
      explanation: "存在未确认的条件或固定假设，不能独立核验。",
    };
  }

  const numericValues: Record<string, number> = {};
  for (const [index, spec] of CONDITION_SPECS.entries()) {
    const field = known[index];
    if (spec.kind === "number") {
      if (!finite(field.value) || field.unit !== spec.unit) {
        return {
          ok: false,
          sourceEvidenceIds,
          reasonCode: "UNSUPPORTED_CONDITION",
          explanation: `${spec.key} 的数值或单位不符合摩擦力试点要求。`,
        };
      }
      numericValues[spec.key] = field.value;
      continue;
    }
    if (field.value !== spec.kind || (field.unit ?? "") !== spec.unit) {
      return {
        ok: false,
        sourceEvidenceIds,
        reasonCode: "UNSUPPORTED_CONDITION",
        explanation: `${spec.key} 不是已支持的 ${spec.kind}。`,
      };
    }
  }

  const assumptionValues: Record<string, number> = {};
  for (const [index, spec] of ASSUMPTION_SPECS.entries()) {
    const field = constraints[index];
    if (!finite(field.value) || field.unit !== spec.unit) {
      return {
        ok: false,
        sourceEvidenceIds,
        reasonCode: "UNSUPPORTED_CONDITION",
        explanation: `${spec.key} 固定假设的数值或单位不受支持。`,
      };
    }
    assumptionValues[spec.key] = field.value;
  }

  const model: IndependentFrictionModel = {
    mass: numericValues.mass,
    gravity: numericValues.gravity,
    staticFrictionCoefficient: numericValues.staticFrictionCoefficient,
    kineticFrictionCoefficient: numericValues.kineticFrictionCoefficient,
    forceGrowthRate: numericValues.forceGrowthRate,
    initialPosition: assumptionValues.initialPosition,
    initialVelocity: assumptionValues.initialVelocity,
    startTime: assumptionValues.startTime,
    endTime: assumptionValues.endTime,
  };

  if (
    model.mass <= 0 ||
    model.gravity <= 0 ||
    model.forceGrowthRate <= 0 ||
    model.staticFrictionCoefficient <= model.kineticFrictionCoefficient ||
    model.kineticFrictionCoefficient < 0 ||
    !(model.endTime > model.startTime) ||
    model.initialPosition !== 0 ||
    model.initialVelocity !== 0 ||
    model.startTime !== 0
  ) {
    return {
      ok: false,
      sourceEvidenceIds,
      reasonCode: "UNSUPPORTED_CONDITION",
      explanation: "参数不满足本摩擦力试点的物理不变量或固定初始条件。",
    };
  }

  const expected = deriveIndependentFrictionExpectations(model);
  if (
    !(expected.criticalTime > model.startTime) ||
    !(expected.criticalTime < model.endTime)
  ) {
    return {
      ok: false,
      sourceEvidenceIds,
      reasonCode: "UNSUPPORTED_CONDITION",
      explanation: "独立推导的临界时刻不在观察窗口内。",
    };
  }

  return { ok: true, model, sourceEvidenceIds };
}

function computedValues(value: ProblemSolvingCase): Map<string, ComputedEntry> {
  const result = new Map<string, ComputedEntry>();
  for (const entry of value.computedResult?.values ?? []) {
    result.set(entry.target, {
      value: entry.value,
      unit: entry.unit,
      evidenceIds: entry.evidenceIds ?? [],
    });
  }
  return result;
}

function closureExtension(value: ProblemSolvingCase): Record<string, unknown> | undefined {
  const extension = value.extensions?.frictionSolverClosure;
  return extension && typeof extension === "object"
    ? (extension as Record<string, unknown>)
    : undefined;
}

function solverEvidenceIds(value: ProblemSolvingCase, sourceEvidenceIds: string[]): string[] {
  const extension = closureExtension(value);
  const fromExtension = Array.isArray(extension?.sourceEvidenceIds)
    ? extension.sourceEvidenceIds.filter((id): id is string => typeof id === "string")
    : [];
  return uniqueSorted([
    ...sourceEvidenceIds,
    ...fromExtension,
    SOLVER_EVIDENCE_ID,
    CRITICAL_EVIDENCE_ID,
  ]);
}

function setStage(
  value: ProblemSolvingCase,
  status: ProblemStageRecord["status"],
  outputVersion: string,
  verifiedAt?: string,
): void {
  const stage = value.stages.find((item) => item.stage === "verification");
  if (!stage) {
    value.stages.push({ stage: "verification", status, attempt: 1, outputVersion });
  } else {
    stage.status = status;
    stage.outputVersion = outputVersion;
  }
  if (verifiedAt) {
    const current = value.stages.find((item) => item.stage === "verification")!;
    current.startedAt = verifiedAt;
    current.completedAt = verifiedAt;
  }
}

function finalize(
  input: FrictionVerificationInput,
  state: CheckState,
  sourceEvidenceIds: string[],
  reasonCode: FrictionVerificationReasonCode | undefined,
  explanation: string,
): FrictionVerificationResult {
  const status: FrictionVerificationStatus = state.hasFailure
    ? "failed"
    : state.hasInconclusive
      ? "inconclusive"
      : "passed";
  const base = cloneCase(input.case);
  const solverIds = solverEvidenceIds(base, sourceEvidenceIds);
  const knownEvidenceIds = new Set(base.evidence.map((item) => item.evidenceId));
  const bindingEvidenceIds = uniqueSorted(sourceEvidenceIds.filter((id) => knownEvidenceIds.has(id)));
  const bindingSolverIds = uniqueSorted(solverIds.filter((id) => knownEvidenceIds.has(id)));
  const checks = state.checks.map((check) => ({
    ...check,
    evidenceIds: check.evidenceIds?.filter((id) => knownEvidenceIds.has(id)),
    sourceEvidenceIds: check.sourceEvidenceIds?.filter((id) => knownEvidenceIds.has(id)),
  }));
  const report: FrictionVerificationReport = {
    status,
    mechanismId: MECHANISM_ID,
    independentMethod: INDEPENDENT_METHOD,
    reviewer: "independent-friction-verifier-v1",
    ...(input.verifiedAt ? { verifiedAt: input.verifiedAt } : {}),
    ...(status === "passed" ? {} : { reasonCode: reasonCode ?? "INCOMPLETE_OBSERVATION" }),
    binding: {
      artifactId: "artifact-computed-result",
      artifactKind: "computedResult",
      outputVersion: SOLVING_OUTPUT_VERSION,
      sourceEvidenceIds: bindingEvidenceIds,
      solverEvidenceIds: bindingSolverIds,
    },
    bindings: [
      {
        artifactId: "artifact-computed-result",
        artifactKind: "computedResult",
        status: "current",
        outputVersion: SOLVING_OUTPUT_VERSION,
        evidenceIds: bindingSolverIds,
      },
      {
        artifactId: "artifact-verification",
        artifactKind: "verification",
        status: "current",
        outputVersion: VERIFICATION_OUTPUT_VERSION,
        evidenceIds: bindingSolverIds,
      },
    ],
    checks,
  };

  let next = cloneCase(input.case);
  next.verification = report;
  setStage(
    next,
    status === "passed" ? "completed" : status === "failed" ? "failed" : "blocked",
    VERIFICATION_OUTPUT_VERSION,
    input.verifiedAt,
  );
  if (status === "passed") {
    next.status = next.presentation ? "solved_verified" : "verified_pending_presentation";
    next.errors = [];
  } else {
    next.status = "solved_pending_verification";
    next.errors = [
      ...next.errors,
      {
        code: reasonCode ?? "INCOMPLETE_OBSERVATION",
        stage: "verification",
        message: explanation,
        userMessage: explanation,
        retryable: status === "inconclusive",
        evidenceIds: bindingEvidenceIds.length > 0 ? bindingEvidenceIds : undefined,
      },
    ];
  }

  if (!findEvidence(next, VERIFICATION_EVIDENCE_ID)) {
    next = appendEvidence(next, {
      evidenceId: VERIFICATION_EVIDENCE_ID,
      sourceType: "verification_rule",
      description: `Independent Newton/integration verification: ${status}. ${explanation}`,
      derivedFromEvidenceIds: uniqueSorted([...bindingEvidenceIds, ...bindingSolverIds]),
    }).case;
  }

  const dependencyEvidenceIds = uniqueSorted([...bindingEvidenceIds, ...bindingSolverIds]);
  next = registerArtifactDependency(next, {
    artifactId: "artifact-verification",
    artifactKind: "verification",
    status: "current",
    outputVersion: VERIFICATION_OUTPUT_VERSION,
    dependsOnEvidenceIds: dependencyEvidenceIds,
  });
  next = registerArtifactDependency(next, {
    artifactId: "stage-verification",
    artifactKind: "stage",
    stage: "verification",
    status: "current",
    outputVersion: VERIFICATION_OUTPUT_VERSION,
    dependsOnEvidenceIds: dependencyEvidenceIds,
  });

  return { status, case: next, report, reasonCode, explanation };
}

/**
 * Verifies MVP-A solving output with an independent Newton/integration path.
 * Solver output is supplied only as observed data; expected values are always
 * reconstructed from evidence-backed input conditions.
 */
export function verifyFrictionClosure(
  input: FrictionVerificationInput,
): FrictionVerificationResult {
  const state: CheckState = { checks: [], hasFailure: false, hasInconclusive: false };
  const value = cloneCase(input.case);
  const extension = closureExtension(value);
  const extraction = extractModel(value);

  addCheck(state, {
    checkId: "FV-01",
    category: "provenance",
    description: "输入条件与固定假设具备完整、已确认的 evidence",
    status: extraction.ok ? "passed" : "inconclusive",
    expected: "confirmed evidence-backed model",
    observed: extraction.ok ? "confirmed" : extraction.explanation ?? "unsupported",
    method: "Read statement conditions/constraints and verify evidence lineage",
    evidenceIds: extraction.sourceEvidenceIds,
    sourceEvidenceIds: extraction.sourceEvidenceIds,
  });

  if (!extraction.ok || !extraction.model) {
    return finalize(
      input,
      state,
      extraction.sourceEvidenceIds,
      extraction.reasonCode ?? "UNSUPPORTED_CONDITION",
      extraction.explanation ?? "无法从已确认输入重建独立模型。",
    );
  }

  const model = extraction.model;
  const expected = deriveIndependentFrictionExpectations(model);
  const values = computedValues(value);
  const methodBalance = "vertical force balance and horizontal Newton threshold";
  const methodIntegral = "integrate a(t) from the sliding right-limit boundary";
  const solverEvidence = solverEvidenceIds(value, extraction.sourceEvidenceIds);

  const solvingStage = value.stages.find((stage) => stage.stage === "solving");
  const deps = new Map((value.artifactDependencies ?? []).map((item) => [item.artifactId, item]));
  const solvingArtifactIds = ["artifact-computed-result", "artifact-derivation", "stage-solving"];
  const staleArtifacts = solvingArtifactIds.filter((id) => deps.get(id)?.status !== "current");
  addCheck(state, {
    checkId: "FV-02",
    category: "artifact_binding",
    description: "待核验 solving artifact 存在且均为 current",
    status: staleArtifacts.length === 0 ? "passed" : "inconclusive",
    expected: solvingArtifactIds.join(", "),
    observed: staleArtifacts.length === 0 ? "all current" : `not current: ${staleArtifacts.join(", ")}`,
    method: "Inspect DEV-02 artifact dependency markers",
    evidenceIds: solverEvidence,
  });

  addCheck(state, {
    checkId: "FV-03",
    category: "artifact_binding",
    description: "solving stage 与 MVP-A 输出版本、机制标记一致",
    status:
      solvingStage?.status === "completed" &&
      solvingStage.outputVersion === SOLVING_OUTPUT_VERSION &&
      extension?.mechanismId === MECHANISM_ID &&
      extension?.status === "solved_pending_verification"
        ? "passed"
        : "failed",
    expected: `${SOLVING_OUTPUT_VERSION} / ${MECHANISM_ID} / solved_pending_verification`,
    observed: `${solvingStage?.outputVersion ?? "none"} / ${String(extension?.mechanismId ?? "none")} / ${String(extension?.status ?? "none")}`,
    method: "Compare stage outputVersion and closure extension with the accepted MVP-A contract",
    evidenceIds: solverEvidence,
  });

  const missingSolverEvidence = solverEvidence.filter((id) => !findEvidence(value, id));
  addCheck(state, {
    checkId: "FV-04",
    category: "provenance",
    description: "solver evidence 与临界 evidence 均存在",
    status: missingSolverEvidence.length === 0 ? "passed" : "inconclusive",
    expected: `${SOLVER_EVIDENCE_ID}, ${CRITICAL_EVIDENCE_ID}`,
    observed: missingSolverEvidence.length === 0 ? "present" : `missing: ${missingSolverEvidence.join(", ")}`,
    method: "Check evidence catalog for solver-derived references",
    evidenceIds: extraction.sourceEvidenceIds,
  });

  const numeric = (
    checkId: string,
    description: string,
    target: string,
    expectedValue: number,
    unit: string,
    method: string,
    category: FrictionVerificationCheckCategory = "force_balance",
  ): void => {
    const entry = values.get(target);
    numericCheck(state, {
      checkId,
      category,
      description,
      expected: expectedValue,
      observed: entry?.value,
      unit,
      method,
      evidenceIds: entry?.evidenceIds ?? solverEvidence,
      sourceEvidenceIds: extraction.sourceEvidenceIds,
    });
  };

  numeric("FV-05", "支持力满足竖直方向平衡 N=mg", "normalForce", expected.normalForce, "N", methodBalance);
  numeric("FV-06", "最大静摩擦力满足 f_s,max=μsN", "maxStaticFriction", expected.maxStaticFriction, "N", methodBalance, "threshold");
  numeric("FV-07", "滑动摩擦力满足 f_k=μkN", "kineticFriction", expected.kineticFriction, "N", methodBalance, "threshold");
  numeric("FV-08", "临界时刻满足 k·tc=f_s,max", "slipStartTime", expected.criticalTime, "s", methodBalance, "threshold");
  numeric("FV-09", "临界拉力等于最大静摩擦力", "criticalAppliedForce", expected.criticalAppliedForce, "N", methodBalance, "threshold");
  numeric("FV-10", "临界静止侧摩擦力仍为 f_s,max", "criticalStaticFriction", expected.maxStaticFriction, "N", methodBalance, "critical_boundary");
  numeric("FV-11", "临界静止侧加速度为 0", "criticalStaticAcceleration", 0, "m/s²", methodBalance, "critical_boundary");
  numeric("FV-12", "滑动右极限摩擦力为 f_k", "rightLimitFriction", expected.kineticFriction, "N", methodBalance, "critical_boundary");
  numeric("FV-13", "滑动右极限加速度由牛顿第二定律给出", "rightLimitAcceleration", expected.rightLimitAcceleration, "m/s²", methodBalance, "critical_boundary");
  numeric("FV-14", "终点拉力等于 k·t_end", "endpointAppliedForce", expected.appliedForceAt(model.endTime), "N", methodBalance, "endpoint_motion");
  numeric("FV-15", "终点加速度由 (kt-f_k)/m 给出", "endpointAcceleration", expected.accelerationAt(model.endTime), "m/s²", methodBalance, "endpoint_motion");
  numeric("FV-16", "终点速度由加速度积分给出", "endpointVelocity", expected.velocityAt(model.endTime), "m/s", methodIntegral, "endpoint_motion");
  numeric("FV-17", "终点位置由速度二次积分给出", "endpointPosition", expected.positionAt(model.endTime), "m", methodIntegral, "endpoint_motion");

  const staticJumpExpected = expected.maxStaticFriction - expected.kineticFriction;
  numericCheck(state, {
    checkId: "FV-18",
    category: "jump",
    description: "临界处摩擦力发生 f_s,max−f_k 的正向跳变",
    expected: staticJumpExpected,
    observed:
      finite(values.get("criticalStaticFriction")?.value) && finite(values.get("rightLimitFriction")?.value)
        ? Number(values.get("criticalStaticFriction")!.value) - Number(values.get("rightLimitFriction")!.value)
        : null,
    unit: "N",
    method: "Compare independent limiting frictions; jump must be positive",
    evidenceIds: solverEvidence,
    sourceEvidenceIds: extraction.sourceEvidenceIds,
  });
  numericCheck(state, {
    checkId: "FV-19",
    category: "jump",
    description: "临界处加速度发生向右跳变",
    expected: expected.rightLimitAcceleration,
    observed:
      finite(values.get("rightLimitAcceleration")?.value) && finite(values.get("criticalStaticAcceleration")?.value)
        ? Number(values.get("rightLimitAcceleration")!.value) - Number(values.get("criticalStaticAcceleration")!.value)
        : null,
    unit: "m/s²",
    method: "Right-limit acceleration minus static-side acceleration",
    evidenceIds: solverEvidence,
    sourceEvidenceIds: extraction.sourceEvidenceIds,
  });

  const expectedUnits: Record<string, string> = {
    normalForce: "N",
    maxStaticFriction: "N",
    kineticFriction: "N",
    slipStartTime: "s",
    criticalAppliedForce: "N",
    criticalStaticFriction: "N",
    criticalStaticAcceleration: "m/s²",
    rightLimitFriction: "N",
    rightLimitAcceleration: "m/s²",
    endpointAppliedForce: "N",
    endpointAcceleration: "m/s²",
    endpointVelocity: "m/s",
    endpointPosition: "m",
  };
  const unitErrors = Object.entries(expectedUnits).filter(([target, unit]) => values.get(target)?.unit !== unit);
  addCheck(state, {
    checkId: "FV-20",
    category: "unit_sign",
    description: "所有物理读数使用正确单位",
    status: unitErrors.length === 0 ? "passed" : "failed",
    expected: "all units match",
    observed: unitErrors.length === 0 ? "consistent" : unitErrors.map(([target]) => target).join(", "),
    method: "Compare declared units with independent dimensional analysis",
    evidenceIds: solverEvidence,
  });

  numeric("FV-21", "SLIP_START 事件数量为 1", "eventCount", 1, "events", "one threshold crossing in the observation window", "threshold");

  if (!input.solverResult) {
    for (const [checkId, description] of [
      ["FV-22", "静止阶段保持 a=0、v=0、f=kt"],
      ["FV-23", "t=tc 当前帧为静止侧"],
      ["FV-24", "临界位置连续"],
      ["FV-25", "临界速度连续"],
      ["FV-26", "力的方向与符号正确"],
    ] as const) {
      addCheck(state, {
        checkId,
        category: checkId === "FV-26" ? "unit_sign" : "phase_condition",
        description,
        status: "inconclusive",
        expected: "solver observations required",
        observed: null,
        method: "Observation-dependent check; no solver result was supplied",
        evidenceIds: solverEvidence,
      });
    }
  } else {
    const frames = input.solverResult.frames;
    const staticFrames = frames.filter(
      (frame) => finite(frame.time) && frame.time < expected.criticalTime - TIME_EPS,
    );
    const badStatic = staticFrames.filter(
      (frame) =>
        frame.stage !== "static" ||
        !close(frame.acceleration.x, 0) ||
        !close(frame.velocity.x, model.initialVelocity) ||
        !close(frame.frictionMagnitude, expected.staticFrictionAt(frame.time)) ||
        frame.frictionMagnitude > expected.maxStaticFriction + TOLERANCE,
    );
    addCheck(state, {
      checkId: "FV-22",
      category: "phase_condition",
      description: "静止阶段保持 a=0、v=0、f=kt 且 f≤f_s,max",
      status: staticFrames.length === 0 || badStatic.length > 0 ? "failed" : "passed",
      expected: `${staticFrames.length} static frames valid`,
      observed: `${badStatic.length} invalid frames`,
      method: "Inspect observed frames against independently derived static-phase invariants",
      evidenceIds: solverEvidence,
      sourceEvidenceIds: extraction.sourceEvidenceIds,
    });

    const criticalFrame = frames.find(
      (frame) => frame.isEventBoundary && finite(frame.time) && close(frame.time, expected.criticalTime),
    );
    addCheck(state, {
      checkId: "FV-23",
      category: "critical_boundary",
      description: "t=tc 当前帧为静止侧，f=f_s,max 且 a=0",
      status:
        criticalFrame &&
        criticalFrame.stage === "static" &&
        close(criticalFrame.frictionMagnitude, expected.maxStaticFriction) &&
        close(criticalFrame.acceleration.x, 0)
          ? "passed"
          : criticalFrame
            ? "failed"
            : "inconclusive",
      expected: `static / ${expected.maxStaticFriction} N / 0 m/s²`,
      observed: criticalFrame
        ? `${criticalFrame.stage} / ${criticalFrame.frictionMagnitude} N / ${criticalFrame.acceleration.x} m/s²`
        : null,
      method: "Inspect the observed SLIP_START boundary frame",
      evidenceIds: solverEvidence,
    });

    const rightLimit = criticalFrame?.slipRightLimit;
    numericCheck(state, {
      checkId: "FV-24",
      category: "continuity",
      description: "临界位置连续：滑动右极限位置等于静止侧位置",
      expected: expected.positionAt(expected.criticalTime),
      observed: rightLimit?.position.x ?? null,
      unit: "m",
      method: "Compare right-limit observation with x(tc+) from the fixed initial condition",
      evidenceIds: solverEvidence,
      sourceEvidenceIds: extraction.sourceEvidenceIds,
    });
    numericCheck(state, {
      checkId: "FV-25",
      category: "continuity",
      description: "临界速度连续：滑动右极限速度等于静止侧速度",
      expected: expected.velocityAt(expected.criticalTime),
      observed: rightLimit?.velocity.x ?? null,
      unit: "m/s",
      method: "Compare right-limit observation with v(tc+) from the fixed initial condition",
      evidenceIds: solverEvidence,
      sourceEvidenceIds: extraction.sourceEvidenceIds,
    });

    const endpointFrame = frames.find(
      (frame) => finite(frame.time) && close(frame.time, model.endTime),
    );
    const signOk =
      Boolean(endpointFrame) &&
      endpointFrame!.appliedForce.x > 0 &&
      endpointFrame!.frictionForce.vector.x < 0 &&
      endpointFrame!.normalForce.y > 0 &&
      endpointFrame!.gravityForce.y < 0 &&
      Math.abs(endpointFrame!.frictionForce.magnitude + endpointFrame!.frictionForce.vector.x) <= TOLERANCE;
    addCheck(state, {
      checkId: "FV-26",
      category: "unit_sign",
      description: "拉力向右、摩擦力向左、支持力向上、重力向下，且摩擦力大小与向量一致",
      status: endpointFrame ? (signOk ? "passed" : "failed") : "inconclusive",
      expected: "+x pull / −x friction / +y normal / −y gravity",
      observed: endpointFrame
        ? `${endpointFrame.appliedForce.x} / ${endpointFrame.frictionForce.vector.x} / ${endpointFrame.normalForce.y} / ${endpointFrame.gravityForce.y}`
        : null,
      method: "Check observed force vector signs and magnitudes",
      evidenceIds: solverEvidence,
    });
  }

  const domain = validateProblemSolvingCaseDomain(input.case);
  addCheck(state, {
    checkId: "FV-27",
    category: "domain",
    description: "输入 case 在独立核验前已通过 domain validation",
    status: domain.valid ? "passed" : "inconclusive",
    expected: "domain valid",
    observed: domain.valid ? "valid" : domain.issues.map((item) => item.code).join(", "),
    method: "Run contract domain validator without modifying the input",
    evidenceIds: solverEvidence,
  });

  const failure = state.hasFailure;
  const reasonCode: FrictionVerificationReasonCode | undefined = failure
    ? "NUMERIC_MISMATCH"
    : state.hasInconclusive
      ? "INCOMPLETE_OBSERVATION"
      : undefined;
  const explanation = failure
    ? "独立物理核验发现硬性检查失败；不得标记 solved_verified。"
    : state.hasInconclusive
      ? "独立物理核验信息不足或存在 stale/缺失证据；结果保持待核验。"
      : "已通过独立牛顿受力与积分路径核验；未使用生产 solver 输出作为 expected oracle。";

  return finalize(input, state, extraction.sourceEvidenceIds, reasonCode, explanation);
}
