import { nearlyZero } from "./numeric.js";
import type {
  MotionPursuitConfig,
  MotionPursuitDerived,
  MotionPursuitState,
} from "./types.js";

export function deriveMotionPursuit(config: MotionPursuitConfig): MotionPursuitDerived {
  const durationS = config.finalTimeS - config.initialTimeS;
  const initialRelativePositionM = config.bodies.B.positionM - config.bodies.A.positionM;
  const initialRelativeVelocityMS = config.bodies.B.velocityMS - config.bodies.A.velocityMS;
  const relativeAccelerationMS2 = config.bodies.B.accelerationMS2 - config.bodies.A.accelerationMS2;
  const hasConstantRelativeVelocity =
    nearlyZero(relativeAccelerationMS2, relativeAccelerationMS2) &&
    nearlyZero(initialRelativeVelocityMS, initialRelativeVelocityMS);
  const hasConstantRelativePosition =
    hasConstantRelativeVelocity && nearlyZero(initialRelativePositionM, initialRelativePositionM);
  return {
    durationS,
    initialRelativePositionM,
    initialRelativeVelocityMS,
    relativeAccelerationMS2,
    hasConstantRelativeVelocity,
    hasConstantRelativePosition,
  };
}

function bodyState(
  id: "A" | "B",
  config: MotionPursuitConfig,
  timeS: number,
): MotionPursuitState["bodyA"] {
  const params = config.bodies[id];
  const tau = timeS - config.initialTimeS;
  return {
    id,
    timeS,
    positionM: params.positionM + params.velocityMS * tau + 0.5 * params.accelerationMS2 * tau * tau,
    velocityMS: params.velocityMS + params.accelerationMS2 * tau,
    accelerationMS2: params.accelerationMS2,
  };
}

/** 解析状态查询；所有展示帧必须由该函数采样，不用离散积分。 */
export function stateAt(config: MotionPursuitConfig, timeS: number): MotionPursuitState {
  const bodyA = bodyState("A", config, timeS);
  const bodyB = bodyState("B", config, timeS);
  const relativePositionM = bodyB.positionM - bodyA.positionM;
  const relativeVelocityMS = bodyB.velocityMS - bodyA.velocityMS;
  const relativeAccelerationMS2 = bodyB.accelerationMS2 - bodyA.accelerationMS2;
  const sign = Math.sign(relativePositionM);
  return {
    timeS,
    bodyA,
    bodyB,
    relativePositionM,
    relativeVelocityMS,
    relativeAccelerationMS2,
    distanceM: Math.abs(relativePositionM),
    distanceRateMS: sign === 0 ? 0 : sign * relativeVelocityMS,
  };
}

export function relativePositionAt(config: MotionPursuitConfig, timeS: number): number {
  return stateAt(config, timeS).relativePositionM;
}

export function relativeVelocityAt(config: MotionPursuitConfig, timeS: number): number {
  return stateAt(config, timeS).relativeVelocityMS;
}

export function distanceAt(config: MotionPursuitConfig, timeS: number): number {
  return stateAt(config, timeS).distanceM;
}
