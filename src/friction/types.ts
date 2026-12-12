import type { Vector2 } from "../scene/types.js";

export const FRICTION_CASE_ID = "PHYS-FRICTION-001" as const;
export const FRICTION_CASE_SCHEMA_VERSION = 1 as const;

/** 案例阶段：静止 / 滑动。独立于 PHYS-001 的 StageName。 */
export type FrictionStage = "static" | "sliding";

/** 案例事件类型：独立于 PHYS-001 的 EventType。 */
export type FrictionEventType = "SLIP_START";

export interface ForceVector extends Vector2 {}

export interface FrictionForce {
  type: "static" | "kinetic";
  vector: ForceVector;
  magnitude: number;
}

export interface FrictionThresholdConfig {
  mass: number;
  gravity: number;
  staticFrictionCoefficient: number;
  kineticFrictionCoefficient: number;
  forceGrowthRate: number;
  initialPosition: number;
  initialVelocity: number;
  startTime: number;
  endTime: number;
  sampleInterval: number;
}

export interface FrictionDerived {
  normalForce: number;
  maxStaticFriction: number;
  kineticFriction: number;
  criticalTime: number;
  criticalPull: number;
  accelerationJustAfterCritical: number;
}

/** 临界点滑动侧（右极限）状态，用于保留跳变前后两侧语义。 */
export interface FrictionRightLimit {
  stage: "sliding";
  friction: FrictionForce;
  acceleration: Vector2;
  appliedForce: ForceVector;
  velocity: Vector2;
  position: Vector2;
}

/**
 * 案例帧数据。渲染层只读此结构，不重算物理。
 */
export interface FrictionThresholdFrame {
  time: number;
  stage: FrictionStage;
  position: Vector2;
  velocity: Vector2;
  acceleration: Vector2;
  appliedForce: ForceVector;
  frictionForce: FrictionForce;
  normalForce: ForceVector;
  gravityForce: ForceVector;
  normalMagnitude: number;
  appliedForceMagnitude: number;
  frictionMagnitude: number;
  isEventBoundary: boolean;
  /** 仅事件帧携带：t=tc 右侧的滑动状态。 */
  slipRightLimit?: FrictionRightLimit;
}

export interface FrictionThresholdEvent {
  id: string;
  type: FrictionEventType;
  time: number;
  thresholdForce: number;
  maxStaticFriction: number;
  kineticFriction: number;
}

export interface FrictionThresholdResult {
  caseId: typeof FRICTION_CASE_ID;
  schemaVersion: typeof FRICTION_CASE_SCHEMA_VERSION;
  config: FrictionThresholdConfig;
  derived: FrictionDerived;
  frames: FrictionThresholdFrame[];
  events: FrictionThresholdEvent[];
  meta: {
    dt: number;
    duration: number;
    solver: string;
  };
}

/** 播放快照，字段语义对齐旧 PlaybackSnapshot 但类型独立。 */
export interface FrictionPlaybackSnapshot {
  time: number;
  playing: boolean;
  speed: number;
  frame: FrictionThresholdFrame;
  frameIndex: number;
}

/**
 * 教学 ViewModel 的临界边界语义（P1-01）。
 * t=tc 归 static 侧（C3），滑动侧右极限单独保留，供 D/E 模块共用。
 */
export interface FrictionTeachingBoundary {
  /** 当前是否恰好位于临界边界 t=tc。 */
  isCriticalBoundary: boolean;
  /** 当前帧所属侧（与 frame.stage 一致）。 */
  side: "before" | "at-critical" | "after";
  /** 边界帧时间（解析值 tc）。 */
  criticalTime: number;
  /** 静止侧边界读数（t=tc 的当前帧值）。 */
  staticSide: {
    friction: number;
    acceleration: number;
    velocity: number;
    position: number;
  };
  /** 滑动侧右极限读数（仅事件帧有；取不到时为 null）。 */
  rightLimit: {
    friction: number;
    acceleration: number;
    velocity: number;
    position: number;
  } | null;
}

/**
 * 精确教学读数：来自解析状态查询 stateAt，而非动画帧插值。
 * 用于 D 曲线游标 / E 因果解释的稳定数值来源。
 */
export interface FrictionTeachingReadings {
  time: number;
  stage: FrictionStage;
  appliedForce: number;
  friction: number;
  frictionType: "static" | "kinetic";
  acceleration: number;
  velocity: number;
  position: number;
  normalForce: number;
  gravity: number;
}

/**
 * 固定案例参数（P2-002-001）：从 result.config 原样投影到 ViewModel，
 * 供规范解题文案引用，避免展示层硬编码第二套参数。只读、不重算。
 */
export interface FrictionCaseParameters {
  /** 质量 kg。 */
  mass: number;
  /** 重力加速度 m/s²。 */
  gravity: number;
  /** 静摩擦因数 μs。 */
  staticFrictionCoefficient: number;
  /** 动摩擦因数 μk。 */
  kineticFrictionCoefficient: number;
  /** 拉力增长率 k，N/s。 */
  forceGrowthRate: number;
  /** 起始时间 s。 */
  startTime: number;
  /** 结束时间 s。 */
  endTime: number;
}

/**
 * 统一教学 ViewModel。A/B/C/D/E 全部从此单一结构读取。
 * 纯派生：只由 result + snapshot 决定，不持有播放状态、不含计时器。
 */
/**
 * 统一 LaTeX 公式契约（P2-004-002）。
 * source 必须是由本案例模块编写的可信 LaTeX；任何动态文本只能作为数值占位符
 * 经受控校验后填入，不得把学生输入或不可信字符串拼进 source。
 */
export type MathDisplayMode = "inline" | "display";

/**
 * 公式插值值：latex 只能由精确数值 formatter 生成。
 * renderFormula 仍会对最终 source 做白名单校验，任意字符串不得直接进入公式。
 */
export interface MathFillValue {
  readonly latex: string;
  readonly text: string;
}

export type MathFill = number | MathFillValue | undefined;

export interface MathFormula {
  readonly id: string;
  readonly source: string;
  readonly mode: MathDisplayMode;
  /** 供 aria-label 与解析失败降级使用的可读文本，不参与 LaTeX 编译。 */
  readonly accessibleText: string;
}

export interface MathRenderResult {
  readonly id: string;
  readonly mode: MathDisplayMode;
  readonly html: string;
  readonly accessibleText: string;
  /** true 表示由 KaTeX 成功排版；false 表示已走安全降级。 */
  readonly rendered: boolean;
}

export interface FrictionTeachingViewModel {
  caseId: typeof FRICTION_CASE_ID;
  schemaVersion: typeof FRICTION_CASE_SCHEMA_VERSION;
  /** 与 snapshot.time 严格一致。 */
  time: number;
  playing: boolean;
  speed: number;
  frameIndex: number;
  /** 动画帧（可含帧插值，供 A 场景动画使用）。 */
  frame: FrictionThresholdFrame;
  /** 精确教学读数（解析查询，供游标/解释/读数使用）。 */
  readings: FrictionTeachingReadings;
  /** 临界边界语义与左右极限。 */
  boundary: FrictionTeachingBoundary;
  /** 标准窗口结束时间（4 s）。 */
  duration: number;
  /** 固定案例参数（来自 result.config，非展示层硬编码）。 */
  parameters: FrictionCaseParameters;
}
