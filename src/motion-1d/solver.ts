import { validateMotion1DConfig } from "./config.js";
import {
  isInsideClosedInterval,
  nearlyZero,
  MOTION_1D_TIME_EPS,
} from "./numeric.js";
import type {
  Motion1DDerived,
  Motion1DEvent,
  Motion1DMotionState,
  Motion1DState,
  Motion1DConfig,
} from "./types.js";

export function positionAt(config: Motion1DConfig, timeS: number): number {
  const t = timeS;
  return (
    config.initialPositionM +
    config.initialVelocityMS * t +
    0.5 * config.accelerationMS2 * t * t
  );
}

export function velocityAt(config: Motion1DConfig, timeS: number): number {
  return config.initialVelocityMS + config.accelerationMS2 * timeS;
}

export function accelerationAt(config: Motion1DConfig): number {
  return config.accelerationMS2;
}

export function displacementAt(config: Motion1DConfig, timeS: number): number {
  return positionAt(config, timeS) - config.initialPositionM;
}

export function classifyMotion(
  velocityMS: number,
  accelerationMS2: number,
): Motion1DMotionState {
  const vZero = nearlyZero(velocityMS, Math.max(1, Math.abs(velocityMS)));
  const aZero = nearlyZero(accelerationMS2, Math.max(1, Math.abs(accelerationMS2)));
  if (vZero && aZero) return "STATIONARY";
  if (vZero) return "INSTANTANEOUS_REST";
  if (aZero) return velocityMS > 0 ? "FORWARD_UNIFORM" : "BACKWARD_UNIFORM";
  if (velocityMS > 0) return accelerationMS2 > 0 ? "FORWARD_SPEED_UP" : "FORWARD_SPEED_DOWN";
  return accelerationMS2 < 0 ? "BACKWARD_SPEED_UP" : "BACKWARD_SPEED_DOWN";
}

export function stateAt(config: Motion1DConfig, timeS: number): Motion1DState {
  validateMotion1DConfig(config);
  if (!Number.isFinite(timeS)) throw new Error("timeS 必须是有限数值");
  const velocityMS = velocityAt(config, timeS);
  const direction = nearlyZero(velocityMS, Math.max(1, Math.abs(velocityMS)))
    ? 0
    : velocityMS > 0
      ? 1
      : -1;
  return {
    timeS,
    positionM: positionAt(config, timeS),
    velocityMS,
    accelerationMS2: accelerationAt(config),
    speedMS: Math.abs(velocityMS),
    displacementM: displacementAt(config, timeS),
    direction,
    motionState: classifyMotion(velocityMS, config.accelerationMS2),
  };
}

export function stopTimeInClosedInterval(config: Motion1DConfig): number | null {
  if (nearlyZero(config.accelerationMS2, Math.max(1, Math.abs(config.accelerationMS2)))) return null;
  const candidate = -config.initialVelocityMS / config.accelerationMS2;
  return isInsideClosedInterval(candidate, 0, config.finalTimeS) ? candidate : null;
}

export function deriveMotion1D(config: Motion1DConfig): Motion1DDerived {
  validateMotion1DConfig(config);
  const stopTimeS = stopTimeInClosedInterval(config);
  const timeCandidates = [0, config.finalTimeS];
  if (stopTimeS !== null) timeCandidates.push(stopTimeS);
  const positions = timeCandidates.map((time) => positionAt(config, time));
  const velocities = timeCandidates.map((time) => velocityAt(config, time));
  return {
    initialPositionM: config.initialPositionM,
    initialVelocityMS: config.initialVelocityMS,
    accelerationMS2: config.accelerationMS2,
    durationS: config.finalTimeS,
    stopTimeS,
    minPositionM: Math.min(...positions),
    maxPositionM: Math.max(...positions),
    minVelocityMS: Math.min(...velocities),
    maxVelocityMS: Math.max(...velocities),
  };
}

export function hasInteriorReversal(
  config: Motion1DConfig,
  stopTimeS: number,
): boolean {
  if (config.finalTimeS <= MOTION_1D_TIME_EPS) return false;
  if (stopTimeS <= MOTION_1D_TIME_EPS) return false;
  if (stopTimeS >= config.finalTimeS - MOTION_1D_TIME_EPS) return false;
  const before = velocityAt(config, stopTimeS - Math.min(MOTION_1D_TIME_EPS * 10, stopTimeS / 2));
  const after = velocityAt(config, stopTimeS + Math.min(MOTION_1D_TIME_EPS * 10, (config.finalTimeS - stopTimeS) / 2));
  return before * after < 0;
}

export function distanceTravelled(config: Motion1DConfig, events: readonly Motion1DEvent[]): number {
  const reversal = events.find((event) => event.type === "DIRECTION_REVERSAL");
  const finalPosition = positionAt(config, config.finalTimeS);
  if (!reversal) return Math.abs(finalPosition - config.initialPositionM);
  return (
    Math.abs(reversal.positionM - config.initialPositionM) +
    Math.abs(finalPosition - reversal.positionM)
  );
}
