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
