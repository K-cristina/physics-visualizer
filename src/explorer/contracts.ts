/**
 * PRODUCT-RESET-001 架构骨架：跨层数据契约。
 *
 * 本文件只定义契约，不含任何物理计算。四份契约对应重置设计的四个核心对象：
 *   1. ProblemSpec        —— 归一化后的题目（带证据与歧义）
 *   2. CapabilityDefinition —— 能力注册项（含适用/排除条件与实现状态）
 *   3. TeachingTemplate   —— 教学模板契约（把 SolveResult 变成可渲染 ViewModel）
 *   4. TeachingViewModel  —— 唯一展示状态源（所有通道只读它）
 *
 * 设计约束（来自 PRODUCT-RESET-001 禁止事项）：
 *   - 不修改现有 Solver：能力适配器只调用，不侵入。
 *   - 不把未经核验的能力标记为 production-ready：状态枚举强约束。
 */

export const EXPLORER_SCHEMA_VERSION = "1.0.0" as const;

/* ------------------------------------------------------------------ *
 * 1. ProblemSpec
 * ------------------------------------------------------------------ */

/**
 * 字段状态沿用仓库既有 evidence 语义（见 src/problem-solving/contracts/types.ts），
 * 避免与 DEV-01/DEV-02 已建立的来源追溯体系冲突。
 */
export type SpecFieldStatus =
  | "confirmed"
  | "inferred"
  | "ambiguous"
  | "needs_confirmation";

export type SpecSourceType =
  | "user_input"
  | "image_region"
  | "ocr"
  | "formula_recognition"
  | "diagram_interpretation"
  | "model_inference"
  | "human_correction";

export interface SpecEvidence {
  evidenceId: string;
  sourceType: SpecSourceType;
  description: string;
  /** 题目图片中的区域，用于回溯“这个数是从图里哪块读出来的”。 */
  region?: { x: number; y: number; width: number; height: number };
  provider?: string;
  modelVersion?: string;
}

export interface SpecQuantity {
  /** 与 capability 适配器约定的稳定键名，如 "blockMassKg"。 */
  key: string;
  /** 高考书写符号，用于展示与 LaTeX，如 "m"、"v_0"。 */
  symbol: string;
  value: number;
  unit: string;
  status: SpecFieldStatus;
  evidenceIds: string[];
}

export interface SpecTarget {
  key: string;
  symbol: string;
  unit: string;
  description: string;
}

export interface SpecAmbiguity {
  ambiguityId: string;
  description: string;
  /** 阻断型歧义必须阻止进入确定性求解。 */
  blocking: boolean;
}

export interface ProblemSpec {
  specId: string;
  schemaVersion: typeof EXPLORER_SCHEMA_VERSION;
  createdAt: string;
  /** 机制 ID，引用 docs/domain/physics-mechanism-map.md。 */
  mechanismId: string;
  /** 学生原题文本，逐字保留，不被识别结果覆盖。 */
  statementText: string;
  quantities: SpecQuantity[];
  targets: SpecTarget[];
  assumptions: Array<{ key: string; label: string; confirmed: boolean }>;
  ambiguities: SpecAmbiguity[];
  evidence: SpecEvidence[];
}

/* ------------------------------------------------------------------ *
 * 2. Capability Registry
 * ------------------------------------------------------------------ */

/**
 * 与 docs/architecture/problem-solving-architecture.md 第 6 节保持一致。
 * 只有达到 solver_verified 才允许参与自动求解；只有 production_ready 才允许作为默认能力。
 */
export type ImplementationStatus =
  | "concept_defined"
  | "model_specified"
  | "solver_implemented"
  | "solver_verified"
  | "composable"
  | "production_ready";

export type SolverKind = "analytic" | "numeric" | "symbolic";

/** 适用条件：字段必须等于（或落在）给定范围，否则能力不适用。 */
export interface ApplicabilityRule {
  key: string;
  /** 固定值约束。现有 Solver 大量使用“参数锁死”的校验，这里必须如实表达。 */
  equals?: number;
  min?: number;
  max?: number;
  /** 人类可读的约束说明，直接展示给学生。 */
  label: string;
}

export interface SolveEvent {
  eventId: string;
  type: string;
  label: string;
  timeS: number;
  /** 该时刻的关键读数，用于 HUD 与图表标记。 */
  readouts: Array<{ symbol: string; value: number; unit: string }>;
}

export interface DerivedItem {
  key: string;
  symbol: string;
  label: string;
  value: number;
  unit: string;
  /** true 表示解析精确值，false 表示数值近似，展示时加 ≈。 */
  exact: boolean;
}

export interface InvariantCheck {
  checkId: string;
  label: string;
  error: number;
  tolerance: number;
  passed: boolean;
}

/** 统一求解结果查询面：模板只依赖这些字段，不依赖任何具体案例类型。 */
export interface SolveResult {
  capabilityId: string;
  modelVersion: string;
  durationS: number;
  events: SolveEvent[];
  derived: DerivedItem[];
  invariants: InvariantCheck[];
  /** 任意时刻的标量读数，供 HUD 与曲线使用。 */
  series: Array<{
    seriesId: string;
    label: string;
    unit: string;
    points: Array<{ timeS: number; value: number }>;
  }>;
  /** 交给具体场景渲染器的结构化状态（能力私有）。 */
  sceneStateAt(timeS: number): Record<string, number | string>;
}

export type CapabilitySolveOutcome =
  | { status: "solved"; result: SolveResult }
  | {
      status: "rejected";
      reasonCode: string;
      explanation: string;
      blockingFields: string[];
    };

export interface CapabilityDefinition {
  capabilityId: string;
  mechanismId: string;
  label: string;
  modelVersion: string;
  solverKind: SolverKind;
  implementationStatus: ImplementationStatus;
  applicability: ApplicabilityRule[];
  excludedConditions: string[];
  /** 测试证据引用（测试文件路径或报告路径）。 */
  testEvidenceRefs: string[];
  /** 独立审查记录；null 表示尚未取得。 */
  independentReviewRef: string | null;
  templateId: string;
  sceneRendererId: string;
  solve(spec: ProblemSpec): CapabilitySolveOutcome;
}

/* ------------------------------------------------------------------ *
 * 3. Teaching Template Contract
 * ------------------------------------------------------------------ */

export interface ChartSeries {
  label: string;
  points: Array<{ timeS: number; value: number }>;
}

export interface ChartSpec {
  chartId: string;
  title: string;
  yLabel: string;
  series: ChartSeries[];
  eventTimesS: number[];
}

export interface SolutionStep {
  stepId: string;
  title: string;
  /** 纯文本说明，可见文案必须为中文。 */
  body: string;
  /** LaTeX 公式，交由统一 mathRenderer 渲染。 */
  formulas: string[];
}

export interface Readout {
  key: string;
  symbol: string;
  label: string;
  valueText: string;
  unit: string;
  tone: "neutral" | "velocity" | "acceleration" | "event";
}

/**
 * 唯一展示状态源。场景、HUD、图表、解题说明全部只读这一个结构，
 * 不允许各自再调用 solver —— 这是消除“同一时刻多个数值”的根因。
 */
export interface TeachingViewModel {
  specId: string;
  capabilityId: string;
  templateId: string;
  sceneRendererId: string;
  timeS: number;
  durationS: number;
  playing: boolean;
  speed: number;
  phaseLabel: string;
  currentEvents: SolveEvent[];
  readouts: Readout[];
  derived: DerivedItem[];
  charts: ChartSpec[];
  solutionSteps: SolutionStep[];
  sceneState: Record<string, number | string>;
}

export interface PlaybackSnapshot {
  timeS: number;
  playing: boolean;
  speed: number;
}

export interface TeachingTemplate {
  templateId: string;
  label: string;
  /** 该模板能承载的能力 ID 白名单；空数组表示不限制。 */
  capabilityIds: string[];
  buildViewModel(
    result: SolveResult,
    snapshot: PlaybackSnapshot,
  ): TeachingViewModel;
}
