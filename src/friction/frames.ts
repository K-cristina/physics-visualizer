import { locateSlipStart } from "./events.js";
import { deriveFriction, slipRightState, stateAt, type FrictionState } from "./solver.js";
import type {
  FrictionThresholdConfig,
  FrictionThresholdFrame,
  FrictionThresholdResult,
  FrictionRightLimit,
} from "./types.js";
import { FRICTION_CASE_ID, FRICTION_CASE_SCHEMA_VERSION } from "./types.js";

const TIME_EPS = 1e-9;

function toFrame(state: FrictionState, isEventBoundary: boolean): FrictionThresholdFrame {
  return {
    time: state.time,
    stage: state.stage,
    position: { ...state.position },
    velocity: { ...state.velocity },
    acceleration: { ...state.acceleration },
    appliedForce: { ...state.appliedForce },
    frictionForce: {
      type: state.frictionForce.type,
      vector: { ...state.frictionForce.vector },
      magnitude: state.frictionForce.magnitude,
    },
    normalForce: { ...state.normalForce },
    gravityForce: { ...state.gravityForce },
    normalMagnitude: state.normalMagnitude,
    appliedForceMagnitude: state.appliedForceMagnitude,
    frictionMagnitude: state.frictionMagnitude,
    isEventBoundary,
  };
}

function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

function lerpFrame(
  a: FrictionThresholdFrame,
  b: FrictionThresholdFrame,
  t: number,
): FrictionThresholdFrame {
  const u = (t - a.time) / (b.time - a.time);
  return {
    time: t,
    stage: a.stage,
    position: { x: lerp(a.position.x, b.position.x, u), y: lerp(a.position.y, b.position.y, u) },
    velocity: { x: lerp(a.velocity.x, b.velocity.x, u), y: lerp(a.velocity.y, b.velocity.y, u) },
    acceleration: {
      x: lerp(a.acceleration.x, b.acceleration.x, u),
      y: lerp(a.acceleration.y, b.acceleration.y, u),
    },
    appliedForce: {
      x: lerp(a.appliedForce.x, b.appliedForce.x, u),
      y: lerp(a.appliedForce.y, b.appliedForce.y, u),
    },
    frictionForce: {
      type: a.frictionForce.type,
      vector: {
        x: lerp(a.frictionForce.vector.x, b.frictionForce.vector.x, u),
        y: lerp(a.frictionForce.vector.y, b.frictionForce.vector.y, u),
      },
      magnitude: lerp(a.frictionForce.magnitude, b.frictionForce.magnitude, u),
    },
    normalForce: {
      x: lerp(a.normalForce.x, b.normalForce.x, u),
      y: lerp(a.normalForce.y, b.normalForce.y, u),
    },
    gravityForce: {
      x: lerp(a.gravityForce.x, b.gravityForce.x, u),
      y: lerp(a.gravityForce.y, b.gravityForce.y, u),
    },
    normalMagnitude: lerp(a.normalMagnitude, b.normalMagnitude, u),
    appliedForceMagnitude: lerp(a.appliedForceMagnitude, b.appliedForceMagnitude, u),
    frictionMagnitude: lerp(a.frictionMagnitude, b.frictionMagnitude, u),
    isEventBoundary: false,
  };
}

/** 生成标准帧：采样帧 + tc 精确事件帧（规格 4.2D / 6.2）。 */
export function generateFrames(config: FrictionThresholdConfig): FrictionThresholdFrame[] {
  const frames: FrictionThresholdFrame[] = [];
  const { startTime, endTime, sampleInterval } = config;

  for (let t = startTime; t <= endTime + TIME_EPS; t += sampleInterval) {
    const clamped = Math.min(endTime, t);
    frames.push(toFrame(stateAt(config, clamped), false));
    if (clamped >= endTime) break;
  }

  const event = locateSlipStart(config);
  const right = slipRightState(config);
  const rightLimit: FrictionRightLimit = {
    stage: "sliding",
    friction: {
      type: right.frictionForce.type,
      vector: { ...right.frictionForce.vector },
      magnitude: right.frictionForce.magnitude,
    },
    acceleration: { ...right.acceleration },
    appliedForce: { ...right.appliedForce },
    velocity: { ...right.velocity },
    position: { ...right.position },
  };

  const eventFrame = toFrame(stateAt(config, event.time), true);
  eventFrame.slipRightLimit = rightLimit;

  const existing = frames.findIndex((f) => Math.abs(f.time - event.time) <= TIME_EPS);
  if (existing >= 0) {
    frames[existing] = eventFrame;
  } else {
    frames.push(eventFrame);
    frames.sort((a, b) => a.time - b.time);
  }
  return frames;
}

export function generateResult(config: FrictionThresholdConfig): FrictionThresholdResult {
  const frames = generateFrames(config);
  return {
    caseId: FRICTION_CASE_ID,
    schemaVersion: FRICTION_CASE_SCHEMA_VERSION,
    config: { ...config },
    derived: deriveFriction(config),
    frames,
    events: [locateSlipStart(config)],
    meta: {
      dt: config.sampleInterval,
      duration: config.endTime - config.startTime,
      solver: "friction-threshold-analytic-v1",
    },
  };
}

/** 帧索引：返回 time <= t 的最后一帧下标。 */
export function frameIndexAtCase(result: FrictionThresholdResult, t: number): number {
  const frames = result.frames;
  let lo = 0;
  let hi = frames.length - 1;
  let answer = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].time <= t + TIME_EPS) {
      answer = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return answer;
}

/**
 * 案例专用分段查询（规格 6.2）。
 * - t = tc：返回带 slipRightLimit 的精确事件帧。
 * - 同一阶段内：位置/速度/力线性插值（连续量）。
 * - 跨越临界点的区间：调用解析求解器按 t 求该侧状态，
 *   绝不对摩擦力/加速度做跨阶段插值（禁止 T10）。
 */
export function frameAtCase(result: FrictionThresholdResult, t: number): FrictionThresholdFrame {
  const frames = result.frames;
  const clamped = Math.min(result.config.endTime, Math.max(result.config.startTime, t));
  const index = frameIndexAtCase(result, clamped);
  const current = frames[index];
  const next = frames[index + 1];

  if (current.isEventBoundary && Math.abs(current.time - clamped) <= TIME_EPS) {
    return current;
  }

  if (!next) return current;
  if (Math.abs(current.time - clamped) <= TIME_EPS) return current;

  if (current.stage === next.stage && !current.isEventBoundary) {
    return lerpFrame(current, next, clamped);
  }

  // 跨阶段：用解析式取当前时刻所属侧的状态，不插值不连续量。
  return toFrame(stateAt(result.config, clamped), false);
}
