import { locateSlipStart } from "./events.js";
import { stateAt } from "./solver.js";
import type {
  FrictionTeachingBoundary,
  FrictionTeachingReadings,
  FrictionTeachingViewModel,
  FrictionThresholdFrame,
  FrictionThresholdResult,
  FrictionPlaybackSnapshot,
} from "./types.js";
import { FRICTION_CASE_ID, FRICTION_CASE_SCHEMA_VERSION } from "./types.js";

const TIME_EPS = 1e-9;

/**
 * 从解析状态查询构造精确教学读数（P1-01）。
 * 关键：数值来自 stateAt 的解析解，绝不使用动画帧的插值结果，
 * 以免把帧插值误当作精确物理查询。
 */
export function toTeachingReadings(
  result: FrictionThresholdResult,
  time: number,
): FrictionTeachingReadings {
  const state = stateAt(result.config, time);
  return {
    time: state.time,
    stage: state.stage,
    appliedForce: state.appliedForceMagnitude,
    friction: state.frictionMagnitude,
    frictionType: state.frictionForce.type,
    acceleration: state.acceleration.x,
    velocity: state.velocity.x,
    position: state.position.x,
    normalForce: state.normalMagnitude,
    gravity: Math.abs(state.gravityForce.y),
  };
}

/**
 * 构造临界边界语义。
 * - side = at-critical 时（t=tc），静止侧读数来自事件帧，右极限来自
 *   slipRightLimit；二者分离表达 C3 / T10，不合并成单一平滑值。
 * - t≠tc 时，静止侧读数仍保留（来自事件帧），右极限同样保留，
 *   供 D 曲线绘制 f/a 跳变、E 因果解释复用。
 */
export function toTeachingBoundary(
  result: FrictionThresholdResult,
  time: number,
): FrictionTeachingBoundary {
  const criticalTime = result.derived.criticalTime;
  const event = locateSlipStart(result.config);
  const eventTime = event.time;

  const eventFrame: FrictionThresholdFrame | undefined = result.frames.find(
    (frame) => frame.isEventBoundary && Math.abs(frame.time - eventTime) <= TIME_EPS,
  );

  const staticSide = eventFrame
    ? {
        friction: eventFrame.frictionMagnitude,
        acceleration: eventFrame.acceleration.x,
        velocity: eventFrame.velocity.x,
        position: eventFrame.position.x,
      }
    : {
        friction: event.maxStaticFriction,
        acceleration: 0,
        velocity: 0,
        position: 0,
      };

  const right = eventFrame?.slipRightLimit;
  const rightLimit = right
    ? {
        friction: right.friction.magnitude,
        acceleration: right.acceleration.x,
        velocity: right.velocity.x,
        position: right.position.x,
      }
    : null;

  const isCriticalBoundary = Math.abs(time - criticalTime) <= TIME_EPS;
  const side: FrictionTeachingBoundary["side"] =
    time < criticalTime - TIME_EPS
      ? "before"
      : isCriticalBoundary
        ? "at-critical"
        : "after";

  return {
    isCriticalBoundary,
    side,
    criticalTime,
    staticSide,
    rightLimit,
  };
}

/**
 * 从 result + snapshot 派生统一教学 ViewModel（纯函数）。
 *
 * 约束：
 * - 不创建 timer / controller，不持有任何播放状态；
 * - 不复制物理公式，数值一律经 stateAt / 事件帧解析查询；
 * - frame 来自 snapshot（动画帧），readings 来自解析查询，
 *   二者 time 均严格等于 snapshot.time，确保 A–E 同帧同步。
 */
export function selectTeachingViewModel(
  result: FrictionThresholdResult,
  snapshot: FrictionPlaybackSnapshot,
): FrictionTeachingViewModel {
  const time = snapshot.time;
  return {
    caseId: FRICTION_CASE_ID,
    schemaVersion: FRICTION_CASE_SCHEMA_VERSION,
    time,
    playing: snapshot.playing,
    speed: snapshot.speed,
    frameIndex: snapshot.frameIndex,
    frame: snapshot.frame,
    readings: toTeachingReadings(result, time),
    boundary: toTeachingBoundary(result, time),
    duration: result.config.endTime - result.config.startTime,
    // P2-002-001：从 result.config 原样投影固定案例参数，不在此计算新物理量。
    parameters: {
      mass: result.config.mass,
      gravity: result.config.gravity,
      staticFrictionCoefficient: result.config.staticFrictionCoefficient,
      kineticFrictionCoefficient: result.config.kineticFrictionCoefficient,
      forceGrowthRate: result.config.forceGrowthRate,
      startTime: result.config.startTime,
      endTime: result.config.endTime,
    },
  };
}
