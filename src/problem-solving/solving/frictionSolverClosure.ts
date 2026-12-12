import { validateFrictionConfig } from "../../friction/config.js";
import { generateResult } from "../../friction/frames.js";
import { slipRightState, stateAt, type FrictionState } from "../../friction/solver.js";
import type {
  FrictionThresholdConfig,
  FrictionThresholdResult,
  FrictionRightLimit,
} from "../../friction/types.js";
import type {
  ProblemSolvingCase,
  ProblemStageRecord,
  StageName,
} from "../contracts/types.js";
import { validateProblemSolvingCaseDomain } from "../contracts/validate.js";
import {
  appendEvidence,
  cloneCase,
  findEvidence,
  registerArtifactDependency,
} from "../evidence/index.js";
import type {
  FrictionPilotUnderstanding,
  Wq01ReasonCode,
} from "../understanding/frictionPilotParser.js";
import {
  buildFrictionAdapterPreview,
  type FrictionAdapterPreview,
} from "./frictionAdapterPreview.js";

export type FrictionSolverClosureStatus =
  | "solved_pending_verification"
  | "needs_confirmation"
  | "unsupported"
  | "invalid_input"
  | "solver_failed";

export type FrictionSolverClosureReasonCode =
  | Wq01ReasonCode
  | "INVALID_INPUT"
  | "CONFIG_MISMATCH"
  | "SOLVER_FAILED"
  | "CASE_VALIDATION_FAILED"
  | "UNDERSTANDING_MISMATCH";

export interface FrictionSolverApi {
  generateResult: typeof generateResult;
  stateAt: typeof stateAt;
  slipRightState: typeof slipRightState;
}

export interface FrictionSolverClosureInput {
  /** The parsed WQ-01 case. Never mutated by the adapter. */
  case: ProblemSolvingCase;
  /** The confirmed WQ-01 understanding that produced the case. */
  understanding: FrictionPilotUnderstanding;
  /** Optional preview for UI continuity; it is verified against a fresh WQ-01 preview. */
  preview?: FrictionAdapterPreview;
  /** Deterministic failure injection for tests; production uses the existing solver APIs. */
  solverApi?: Partial<FrictionSolverApi>;
}

export interface FrictionSolverClosureResult {
  status: FrictionSolverClosureStatus;
  case: ProblemSolvingCase;
  reasonCode?: FrictionSolverClosureReasonCode;
  explanation: string;
  /** Evidence IDs that authorize the computed result; empty on non-solved paths. */
  evidenceIds: string[];
  /** Available only on solved_pending_verification. */
  solverResult?: FrictionThresholdResult;
}

const SOLVER_EVIDENCE_ID = "evidence-friction-solver-result";
const CRITICAL_EVIDENCE_ID = "evidence-friction-critical-event";
const ASSUMPTION_EVIDENCE_ID = "evidence-app-assumptions";
const CAPABILITY_ID = "friction-threshold-static-kinetic-v1";
const SOLVER_OUTPUT_VERSION = "friction-threshold-analytic-v1";
const TIME_EPS = 1e-9;
const CONDITION_FIELD_KEYS = [
  "mass",
  "gravity",
  "staticFrictionCoefficient",
  "kineticFrictionCoefficient",
  "forceGrowthRate",
  "forceDirection",
  "surface",
] as const;

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

function stateToRightLimit(state: FrictionState): FrictionRightLimit {
  return {
    stage: "sliding",
    friction: {
      type: state.frictionForce.type,
      vector: { ...state.frictionForce.vector },
      magnitude: state.frictionForce.magnitude,
    },
    acceleration: { ...state.acceleration },
    appliedForce: { ...state.appliedForce },
    velocity: { ...state.velocity },
    position: { ...state.position },
  };
}

function questionText(value: ProblemSolvingCase): string {
  return "studentQuestion" in value.input && typeof value.input.studentQuestion === "string"
    ? value.input.studentQuestion
    : "";
}

function format(value: number): string {
  return Number.isFinite(value) ? value.toFixed(6) : String(value);
}

/** Confirms that the understanding is the WQ-01 derivation of this case statement. */
function understandingMatchesStatement(
  understanding: FrictionPilotUnderstanding,
  value: ProblemSolvingCase,
): boolean {
  const conditions = CONDITION_FIELD_KEYS.map((key) => understanding.fields[key]).filter(
    (field): field is NonNullable<typeof field> => Boolean(field),
  );
  const knownConditions = value.statement?.knownConditions ?? [];
  if (conditions.length !== knownConditions.length) return false;
  for (let index = 0; index < conditions.length; index += 1) {
    const field = conditions[index];
    const record = knownConditions[index];
    if (field.value !== record.value) return false;
    if (record.sourceEvidenceIds[0] !== field.sourceEvidenceId) return false;
  }

  const constraints = value.statement?.constraints ?? [];
  if (understanding.assumptions.length !== constraints.length) return false;
  for (let index = 0; index < understanding.assumptions.length; index += 1) {
    const assumption = understanding.assumptions[index];
    const record = constraints[index];
    if (assumption.value !== record.value) return false;
    if (record.sourceEvidenceIds[0] !== assumption.sourceEvidenceId) return false;
  }
  return true;
}

function setStageStatus(
  value: ProblemSolvingCase,
  stage: StageName,
  status: ProblemStageRecord["status"],
  outputVersion?: string,
): void {
  const record = value.stages.find((item) => item.stage === stage);
  if (!record) return;
  record.status = status;
  if (outputVersion) record.outputVersion = outputVersion;
}

function passthrough(
  input: FrictionSolverClosureInput,
  status: "needs_confirmation" | "unsupported",
  reasonCode: FrictionSolverClosureReasonCode | undefined,
  explanation: string,
): FrictionSolverClosureResult {
  return {
    status,
    case: cloneCase(input.case),
    reasonCode,
    explanation,
    evidenceIds: [],
  };
}

function fail(
  input: FrictionSolverClosureInput,
  status: "invalid_input" | "solver_failed",
  reasonCode: FrictionSolverClosureReasonCode,
  explanation: string,
  evidenceIds: string[] = [],
): FrictionSolverClosureResult {
  const next = cloneCase(input.case);
  next.status = "unable_to_solve";
  next.errors = [
    ...next.errors,
    {
      code: reasonCode,
      stage: "solving",
      message: explanation,
      userMessage: explanation,
      retryable: status === "solver_failed",
      evidenceIds: evidenceIds.length > 0 ? evidenceIds : undefined,
    },
  ];
  return { status, case: next, reasonCode, explanation, evidenceIds };
}

function appendEvidenceIfMissing(
  value: ProblemSolvingCase,
  evidence: ProblemSolvingCase["evidence"][number],
): ProblemSolvingCase {
  if (findEvidence(value, evidence.evidenceId)) return value;
  return appendEvidence(value, evidence).case;
}

function collectConditionEvidenceIds(
  understanding: FrictionPilotUnderstanding,
): string[] {
  const fieldIds = Object.values(understanding.fields)
    .map((field) => field?.sourceEvidenceId)
    .filter((id): id is string => Boolean(id));
  const assumptionIds = understanding.assumptions.map((item) => item.sourceEvidenceId);
  return uniqueSorted([...fieldIds, ...assumptionIds]);
}

function buildKnowledgeMapping(evidenceIds: string[]) {
  return {
    courseNodeIds: ["high1-mechanics-friction-threshold"],
    mechanismCandidates: [
      {
        mechanismId: CAPABILITY_ID,
        mappingStatus: "validated" as const,
        implementationStatus: "solver_implemented" as const,
        applicability:
          "单物体、粗糙水平面、初始静止、向右线性拉力 F(t)=k·t，且静摩擦到滑动摩擦发生转换。",
        excludedConditions: [
          "斜面或多物体",
          "滑轮、弹簧或额外外力",
          "非零初速度或变化法向力",
          "非线性或带截距拉力",
          "临界时刻不在观察窗口内",
        ],
        evidenceIds,
      },
    ],
  };
}

function buildSolutionPlan(evidenceIds: string[]) {
  return {
    planId: `plan-${CAPABILITY_ID}`,
    researchObjects: ["single-block-on-rough-horizontal-surface"],
    systemBoundary:
      "单一物块、水平粗糙面、向右线性拉力；仅由 WQ-01 已确认并验证的 FrictionThresholdConfig 驱动。",
    steps: [
      {
        stepId: "SP-1",
        objective: "锁定已确认条件与模型假设",
        method: "WQ-01 窄语法解析 + 学生确认 + validateFrictionConfig",
        inputRefs: evidenceIds,
        outputRefs: ["statement"],
      },
      {
        stepId: "SP-2",
        objective: "定位静摩擦到滑动的精确临界点",
        method: "现有 SLIP_START 事件定位与解析状态查询",
        inputRefs: evidenceIds,
        outputRefs: ["criticalEvent", "criticalBoundary"],
      },
      {
        stepId: "SP-3",
        objective: "计算观察窗口终点运动量",
        method: "现有 friction solver 解析状态查询",
        inputRefs: evidenceIds,
        outputRefs: ["computedResult"],
      },
    ],
    capabilityIds: [CAPABILITY_ID],
  };
}

function buildDerivation(
  config: FrictionThresholdConfig,
  solverResult: FrictionThresholdResult,
  criticalFrame: NonNullable<FrictionThresholdResult["frames"][number]>,
  rightLimit: FrictionRightLimit,
  evidenceIds: string[],
  resolveState: typeof stateAt,
) {
  const { derived } = solverResult;
  const endpoint = resolveState(config, config.endTime);
  return {
    derivationId: `derivation-${CAPABILITY_ID}`,
    steps: [
      {
        stepId: "D-1",
        statement: "支持力由质量与重力加速度确定。",
        formulaRefs: ["F-N"],
        substitutions: [`N=${format(config.mass)}×${format(config.gravity)}=${format(derived.normalForce)} N`],
        evidenceIds,
      },
      {
        stepId: "D-2",
        statement: "最大静摩擦力与滑动摩擦力分别由对应因数乘支持力得到。",
        formulaRefs: ["F-fsmax", "F-fk"],
        substitutions: [
          `f_s,max=${format(derived.maxStaticFriction)} N`,
          `f_k=${format(derived.kineticFriction)} N`,
        ],
        evidenceIds,
      },
      {
        stepId: "D-3",
        statement: "拉力增长到最大静摩擦力时发生 SLIP_START；t=tc 当前读数取静止侧。",
        formulaRefs: ["F-tc", "F-boundary"],
        substitutions: [
          `t_c=${format(derived.criticalTime)} s`,
          `t=${format(criticalFrame.time)} s 当前 f=${format(criticalFrame.frictionMagnitude)} N，a=${format(criticalFrame.acceleration.x)} m/s²`,
        ],
        evidenceIds,
      },
      {
        stepId: "D-4",
        statement: "滑动侧右极限独立记录，不与静止侧合并。",
        formulaRefs: ["F-right-limit"],
        substitutions: [
          `f(t_c+)=${format(rightLimit.friction.magnitude)} N`,
          `a(t_c+)=${format(rightLimit.acceleration.x)} m/s²`,
        ],
        evidenceIds,
      },
      {
        stepId: "D-5",
        statement: "观察窗口终点运动量由现有 solver 的解析状态查询给出。",
        formulaRefs: ["F-a", "F-v", "F-x"],
        substitutions: [
          `a(${format(config.endTime)}s)=${format(endpoint.acceleration.x)} m/s²`,
          `v(${format(config.endTime)}s)=${format(endpoint.velocity.x)} m/s`,
          `x(${format(config.endTime)}s)=${format(endpoint.position.x)} m`,
        ],
        evidenceIds,
      },
    ],
    formulas: [
      { formulaId: "F-N", latex: "N=mg", plainText: "N = m g", variableRefs: ["mass", "gravity"] },
      { formulaId: "F-fsmax", latex: "f_{s,\\max}=\\mu_s N", plainText: "f_s,max = μs N", variableRefs: ["staticFrictionCoefficient"] },
      { formulaId: "F-fk", latex: "f_k=\\mu_k N", plainText: "f_k = μk N", variableRefs: ["kineticFrictionCoefficient"] },
      { formulaId: "F-tc", latex: "t_c=\\frac{f_{s,\\max}}{k}", plainText: "tc = fs,max / k", variableRefs: ["forceGrowthRate"] },
      { formulaId: "F-boundary", latex: "t=t_c\\Rightarrow\\text{static side}", plainText: "at tc use static-side current value", variableRefs: [] },
      { formulaId: "F-right-limit", latex: "f(t_c^+)=f_k,\\quad a(t_c^+)=\\frac{f_{s,\\max}-f_k}{m}", plainText: "right-limit friction and acceleration", variableRefs: [] },
      { formulaId: "F-a", latex: "a(t)=\\frac{k t-f_k}{m}", plainText: "sliding acceleration", variableRefs: [] },
      {
        formulaId: "F-v",
        latex: "v(t)=\\frac{k}{2m}(t-t_c)^2+\\frac{f_{s,\\max}-f_k}{m}(t-t_c)",
        plainText: "sliding velocity for t > tc",
        variableRefs: [],
      },
      {
        formulaId: "F-x",
        latex: "x(t)=\\frac{k}{6m}(t-t_c)^3+\\frac{f_{s,\\max}-f_k}{2m}(t-t_c)^2",
        plainText: "sliding position for t > tc",
        variableRefs: [],
      },
    ],
  };
}

function buildComputedResult(
  solverResult: FrictionThresholdResult,
  criticalFrame: NonNullable<FrictionThresholdResult["frames"][number]>,
  rightLimit: FrictionRightLimit,
  evidenceIds: string[],
  resolveState: typeof stateAt,
) {
  const { derived, config } = solverResult;
  const endpoint = resolveState(config, config.endTime);
  const value = (target: string, amount: number, unit: string, signConvention?: string) => ({
    target,
    value: amount,
    unit,
    signConvention,
    evidenceIds,
  });
  return {
    values: [
      value("normalForce", derived.normalForce, "N"),
      value("maxStaticFriction", derived.maxStaticFriction, "N", "magnitude"),
      value("kineticFriction", derived.kineticFriction, "N", "magnitude"),
      value("slipStartTime", derived.criticalTime, "s"),
      value("criticalAppliedForce", derived.criticalPull, "N"),
      value("criticalStaticFriction", criticalFrame.frictionMagnitude, "N", "static-side current"),
      value("criticalStaticAcceleration", criticalFrame.acceleration.x, "m/s²", "static-side current"),
      value("rightLimitFriction", rightLimit.friction.magnitude, "N", "sliding right-limit"),
      value("rightLimitAcceleration", rightLimit.acceleration.x, "m/s²", "sliding right-limit"),
      value("endpointAppliedForce", endpoint.appliedForce.x, "N"),
      value("endpointAcceleration", endpoint.acceleration.x, "m/s²"),
      value("endpointVelocity", endpoint.velocity.x, "m/s"),
      value("endpointPosition", endpoint.position.x, "m"),
      value("frameCount", solverResult.frames.length, "frames"),
      value("eventCount", solverResult.events.length, "events"),
    ],
  };
}

/**
 * Closes the WQ-01 to friction-solver gap. The only accepted configuration is
 * one recomputed from the confirmed WQ-01 understanding; supplied previews are
 * checked but never trusted as an independent config source.
 */
export function solveFrictionClosure(input: FrictionSolverClosureInput): FrictionSolverClosureResult {
  const canonicalPreview = buildFrictionAdapterPreview(input.understanding);
  if (canonicalPreview.status === "needs_confirmation") {
    return passthrough(
      input,
      "needs_confirmation",
      canonicalPreview.reasonCode,
      canonicalPreview.explanation,
    );
  }
  if (canonicalPreview.status === "unsupported") {
    return passthrough(
      input,
      "unsupported",
      canonicalPreview.reasonCode,
      canonicalPreview.explanation,
    );
  }

  if (
    input.preview &&
    (input.preview.status !== canonicalPreview.status ||
      JSON.stringify(input.preview.config ?? null) !==
        JSON.stringify(canonicalPreview.config ?? null))
  ) {
    return fail(input, "invalid_input", "CONFIG_MISMATCH", "提供的预览配置不是当前 WQ-01 确认结果的确定性产物。");
  }

  const config = canonicalPreview.config;
  if (!config) {
    return fail(input, "invalid_input", "INVALID_INPUT", "WQ-01 预览未产生配置，不能进入 solver。");
  }

  if (
    input.case.input.inputId !== input.understanding.case.input.inputId ||
    questionText(input.case) !== questionText(input.understanding.case)
  ) {
    return fail(input, "invalid_input", "INVALID_INPUT", "传入的 ProblemSolvingCase 与 WQ-01 理解结果不属于同一次输入。");
  }
  if (!understandingMatchesStatement(input.understanding, input.case)) {
    return fail(input, "invalid_input", "UNDERSTANDING_MISMATCH", "理解结果与 ProblemSolvingCase.statement 的字段值或证据来源不一致；不能视为 WQ-01 产物。");
  }

  const fields = Object.values(input.understanding.fields).filter(
    (field): field is NonNullable<typeof field> => Boolean(field),
  );
  if (
    input.understanding.status !== "ready_for_adapter" ||
    fields.length === 0 ||
    fields.some((field) => field.status !== "confirmed") ||
    input.understanding.assumptions.some((assumption) => !assumption.confirmed)
  ) {
    return fail(input, "invalid_input", "INVALID_INPUT", "存在未确认字段或模型假设，不能进入 solver。");
  }

  const conditionEvidenceIds = collectConditionEvidenceIds(input.understanding);
  if (
    !conditionEvidenceIds.includes(ASSUMPTION_EVIDENCE_ID) ||
    conditionEvidenceIds.some((id) => !findEvidence(input.case, id))
  ) {
    return fail(
      input,
      "invalid_input",
      "INVALID_INPUT",
      "字段或模型假设引用了不存在的 evidence，不能进入 solver。",
      conditionEvidenceIds,
    );
  }

  const caseDomain = validateProblemSolvingCaseDomain(input.case);
  if (!caseDomain.valid) {
    return fail(
      input,
      "invalid_input",
      "CASE_VALIDATION_FAILED",
      `WQ-01 case 未通过 domain validation：${caseDomain.issues.map((item) => item.code).join(", ")}`,
      conditionEvidenceIds,
    );
  }

  try {
    validateFrictionConfig(config);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return fail(input, "invalid_input", "INVALID_INPUT", `配置未通过 validateFrictionConfig：${message}`, conditionEvidenceIds);
  }

  const solverApi: FrictionSolverApi = {
    generateResult,
    stateAt,
    slipRightState,
    ...input.solverApi,
  };
  let solverResult: FrictionThresholdResult;
  let endpoint: ReturnType<typeof stateAt>;
  let criticalFrame: NonNullable<FrictionThresholdResult["frames"][number]> | undefined;
  let rightLimit: FrictionRightLimit;
  try {
    solverResult = solverApi.generateResult(config);
    endpoint = solverApi.stateAt(config, config.endTime);
    criticalFrame = solverResult.frames.find(
      (frame) => frame.isEventBoundary && Math.abs(frame.time - solverResult.derived.criticalTime) <= TIME_EPS,
    );
    if (!criticalFrame) throw new Error("missing SLIP_START critical event frame");
    rightLimit = criticalFrame.slipRightLimit ?? stateToRightLimit(solverApi.slipRightState(config));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return fail(input, "solver_failed", "SOLVER_FAILED", `现有 friction solver 执行失败：${message}`, conditionEvidenceIds);
  }

  const solverEvidenceIds = uniqueSorted([...conditionEvidenceIds, SOLVER_EVIDENCE_ID, CRITICAL_EVIDENCE_ID]);
  let next = cloneCase(input.case);
  next.extensions = {
    ...(next.extensions ?? {}),
    frictionSolverClosure: {
      mechanismId: CAPABILITY_ID,
      solver: solverResult.meta.solver,
      status: "solved_pending_verification",
      supportedScope: {
        surface: "rough_horizontal",
        force: "F(t)=k*t with k>0 and zero intercept",
        initialState: "x0=0, v0=0, t0=0",
      },
      criticalBoundary: {
        time: solverResult.derived.criticalTime,
        staticSide: {
          friction: criticalFrame.frictionMagnitude,
          acceleration: criticalFrame.acceleration.x,
        },
        slidingRightLimit: {
          friction: rightLimit.friction.magnitude,
          acceleration: rightLimit.acceleration.x,
        },
      },
      pendingVerification: true,
      sourceEvidenceIds: solverEvidenceIds,
    },
  };

  next = appendEvidenceIfMissing(next, {
    evidenceId: SOLVER_EVIDENCE_ID,
    sourceType: "deterministic_solver",
    description: `Deterministic friction solver ${solverResult.meta.solver}: tc=${format(solverResult.derived.criticalTime)}s, a(${format(config.endTime)}s)=${format(endpoint.acceleration.x)}m/s2, v=${format(endpoint.velocity.x)}m/s, x=${format(endpoint.position.x)}m.`,
    derivedFromEvidenceIds: conditionEvidenceIds,
  });
  next = appendEvidenceIfMissing(next, {
    evidenceId: CRITICAL_EVIDENCE_ID,
    sourceType: "deterministic_solver",
    description: `SLIP_START at ${format(criticalFrame.time)}s: static-side f=${format(criticalFrame.frictionMagnitude)}N/a=${format(criticalFrame.acceleration.x)}m/s2; sliding right-limit f=${format(rightLimit.friction.magnitude)}N/a=${format(rightLimit.acceleration.x)}m/s2.`,
    derivedFromEvidenceIds: uniqueSorted([...conditionEvidenceIds, SOLVER_EVIDENCE_ID]),
  });

  next.knowledgeMapping = buildKnowledgeMapping(conditionEvidenceIds);
  next.solutionPlan = buildSolutionPlan(solverEvidenceIds);
  next.derivation = buildDerivation(
    config,
    solverResult,
    criticalFrame,
    rightLimit,
    solverEvidenceIds,
    solverApi.stateAt,
  );
  next.computedResult = buildComputedResult(
    solverResult,
    criticalFrame,
    rightLimit,
    solverEvidenceIds,
    solverApi.stateAt,
  );

  for (const stageName of ["intake", "recognition", "understanding", "knowledge", "solving"] as const) {
    setStageStatus(next, stageName, "completed");
  }
  setStageStatus(next, "solving", "completed", SOLVER_OUTPUT_VERSION);
  setStageStatus(next, "verification", "not_started");
  setStageStatus(next, "presentation", "not_started");
  next.status = "solved_pending_verification";
  next.errors = [];

  const artifactSpecs = [
    {
      artifactId: "artifact-knowledge-mapping",
      artifactKind: "knowledgeMapping" as const,
      dependsOnEvidenceIds: conditionEvidenceIds,
    },
    {
      artifactId: "artifact-solution-plan",
      artifactKind: "solutionPlan" as const,
      dependsOnEvidenceIds: solverEvidenceIds,
    },
    {
      artifactId: "artifact-derivation",
      artifactKind: "derivation" as const,
      dependsOnEvidenceIds: solverEvidenceIds,
    },
    {
      artifactId: "artifact-computed-result",
      artifactKind: "computedResult" as const,
      dependsOnEvidenceIds: solverEvidenceIds,
    },
    {
      artifactId: "stage-knowledge",
      artifactKind: "stage" as const,
      stage: "knowledge" as StageName,
      dependsOnEvidenceIds: conditionEvidenceIds,
    },
    {
      artifactId: "stage-solving",
      artifactKind: "stage" as const,
      stage: "solving" as StageName,
      dependsOnEvidenceIds: solverEvidenceIds,
    },
  ];
  for (const spec of artifactSpecs) {
    next = registerArtifactDependency(next, spec);
  }

  const finalDomain = validateProblemSolvingCaseDomain(next);
  if (!finalDomain.valid) {
    return fail(
      input,
      "solver_failed",
      "CASE_VALIDATION_FAILED",
      `求解结果未通过 domain validation：${finalDomain.issues.map((item) => item.code).join(", ")}`,
      solverEvidenceIds,
    );
  }

  return {
    status: "solved_pending_verification",
    case: next,
    explanation: "已由现有 friction solver 生成待独立核验结果；未标记 solved_verified。",
    evidenceIds: solverEvidenceIds,
    solverResult,
  };
}
