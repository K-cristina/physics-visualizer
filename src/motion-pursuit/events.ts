import {
  isFiniteNumber,
  nearlyEqualTime,
  nearlyZero,
  normalizeRootTime,
  uniqueSortedTimes,
} from "./numeric.js";
import { deriveMotionPursuit, stateAt } from "./solver.js";
import type {
  MotionPursuitBoundary,
  MotionPursuitBoundaryCandidate,
  MotionPursuitConfig,
  MotionPursuitEvent,
  MotionPursuitEventDetection,
  MotionPursuitEventType,
  MotionPursuitParameterRange,
} from "./types.js";

function eventId(type: MotionPursuitEventType, timeS: number): string {
  return `MOT-003:${type}:${timeS.toFixed(6)}`;
}

function boundaryAt(
  timeS: number,
  config: MotionPursuitConfig,
): Exclude<MotionPursuitBoundary, null> | null {
  if (nearlyEqualTime(timeS, config.initialTimeS, config.initialTimeS, config.finalTimeS)) {
    return "start";
  }
  if (nearlyEqualTime(timeS, config.finalTimeS, config.initialTimeS, config.finalTimeS)) {
    return "end";
  }
  return null;
}

function makeEvent(
  config: MotionPursuitConfig,
  type: MotionPursuitEventType,
  timeS: number,
  relatedEventIds: string[] = [],
): MotionPursuitEvent {
  const state = stateAt(config, timeS);
  return {
    id: eventId(type, timeS),
    type,
    timeS,
    relativePositionM: state.relativePositionM,
    relativeVelocityMS: state.relativeVelocityMS,
    distanceM: state.distanceM,
    boundary: boundaryAt(timeS, config),
    relatedEventIds,
  };
}

function meetingRoots(config: MotionPursuitConfig): number[] {
  const derived = deriveMotionPursuit(config);
  const r0 = derived.initialRelativePositionM;
  const vr0 = derived.initialRelativeVelocityMS;
  const ar = derived.relativeAccelerationMS2;
  const roots: number[] = [];

  if (nearlyZero(ar, ar)) {
    if (!nearlyZero(vr0, vr0)) {
      const tau = -r0 / vr0;
      if (isFiniteNumber(tau)) roots.push(config.initialTimeS + tau);
    }
    return roots;
  }

  const discriminant = vr0 * vr0 - 2 * ar * r0;
  if (discriminant < 0 && !nearlyZero(discriminant, Math.max(Math.abs(vr0 * vr0), Math.abs(2 * ar * r0)))) {
    return roots;
  }
  const safeDiscriminant = Math.max(0, discriminant);
  const sqrt = Math.sqrt(safeDiscriminant);
  roots.push(config.initialTimeS + (-vr0 - sqrt) / ar);
  roots.push(config.initialTimeS + (-vr0 + sqrt) / ar);
  return roots;
}

function relativeVelocityRoots(config: MotionPursuitConfig): number[] {
  const derived = deriveMotionPursuit(config);
  if (nearlyZero(derived.relativeAccelerationMS2, derived.relativeAccelerationMS2)) return [];
  const tau = -derived.initialRelativeVelocityMS / derived.relativeAccelerationMS2;
  return isFiniteNumber(tau) ? [config.initialTimeS + tau] : [];
}

function filterRoots(config: MotionPursuitConfig, roots: number[]): number[] {
  const normalized = roots
    .map((time) => normalizeRootTime(time, config.initialTimeS, config.finalTimeS))
    .filter((time): time is number => time !== null);
  return uniqueSortedTimes(normalized, config.initialTimeS, config.finalTimeS);
}

function distanceExtremumType(
  config: MotionPursuitConfig,
  timeS: number,
): "DISTANCE_MINIMUM" | "DISTANCE_MAXIMUM" {
  const state = stateAt(config, timeS);
  const sign = Math.sign(state.relativePositionM);
  const curvature = state.relativeAccelerationMS2;
  return curvature * sign > 0 ? "DISTANCE_MINIMUM" : "DISTANCE_MAXIMUM";
}

function boundaryCandidatesFromRoots(
  config: MotionPursuitConfig,
  times: number[],
  forceMinimum: boolean,
): MotionPursuitBoundaryCandidate[] {
  const result: MotionPursuitBoundaryCandidate[] = [];
  for (const time of times) {
    const boundary = boundaryAt(time, config);
    if (!boundary) continue;
    const state = stateAt(config, time);
    result.push({
      kind: forceMinimum ? "DISTANCE_MINIMUM" : distanceExtremumType(config, time),
      timeS: time,
      distanceM: state.distanceM,
      boundary,
    });
  }
  return result;
}

/** 检测相遇、相对速度零点和实际距离极值；事件时刻保持解析精度。 */
export function detectMotionPursuitEvents(config: MotionPursuitConfig): MotionPursuitEventDetection {
  const derived = deriveMotionPursuit(config);
  const detection: MotionPursuitEventDetection = {
    events: [],
    continuousStates: [],
    boundaryCandidates: [],
  };

  if (derived.hasConstantRelativePosition && nearlyZero(derived.initialRelativePositionM, derived.initialRelativePositionM)) {
    detection.continuousStates.push({
      type: "CONTINUOUS_COINCIDENCE",
      timeRangeS: [config.initialTimeS, config.finalTimeS],
      summary: "两物体在全区间持续重合，相对位置恒为零，不生成重复离散事件。",
    });
    for (const boundary of ["start", "end"] as const) {
      const time = boundary === "start" ? config.initialTimeS : config.finalTimeS;
      detection.boundaryCandidates.push({
        kind: "DISTANCE_MINIMUM",
        timeS: time,
        distanceM: 0,
        boundary,
      });
    }
    return detection;
  }

  if (derived.hasConstantRelativeVelocity) {
    detection.continuousStates.push({
      type: "CONSTANT_SEPARATION",
      timeRangeS: [config.initialTimeS, config.finalTimeS],
      summary: "相对速度在全区间恒为零，间距保持不变，不生成重复离散事件。",
    });
    for (const boundary of ["start", "end"] as const) {
      const time = boundary === "start" ? config.initialTimeS : config.finalTimeS;
      detection.boundaryCandidates.push({
        kind: "DISTANCE_MINIMUM",
        timeS: time,
        distanceM: Math.abs(derived.initialRelativePositionM),
        boundary,
      });
    }
    return detection;
  }

  const meetingTimes = filterRoots(config, meetingRoots(config));
  const relativeVelocityTimes = filterRoots(config, relativeVelocityRoots(config));

  const meetings = meetingTimes.map((time) => makeEvent(config, "MEETING", time));
  const velocityZeros = relativeVelocityTimes.map((time) =>
    makeEvent(config, "RELATIVE_VELOCITY_ZERO", time),
  );
  detection.events.push(...meetings, ...velocityZeros);
  detection.boundaryCandidates.push(...boundaryCandidatesFromRoots(config, meetingTimes, true));

  for (const meeting of meetings) {
    if (meeting.boundary) continue;
    const sameTimeVelocityZero = velocityZeros.find((event) =>
      nearlyEqualTime(event.timeS, meeting.timeS, config.initialTimeS, config.finalTimeS),
    );
    const related = [meeting.id];
    if (sameTimeVelocityZero) related.push(sameTimeVelocityZero.id);
    detection.events.push(
      makeEvent(config, "DISTANCE_MINIMUM", meeting.timeS, related),
    );
  }

  for (const event of velocityZeros) {
    const state = stateAt(config, event.timeS);
    if (nearlyZero(state.relativePositionM, state.relativePositionM)) continue;
    const kind = distanceExtremumType(config, event.timeS);
    if (event.boundary) {
      detection.boundaryCandidates.push({
        kind,
        timeS: event.timeS,
        distanceM: state.distanceM,
        boundary: event.boundary,
      });
      continue;
    }
    detection.events.push(makeEvent(config, kind, event.timeS, [event.id]));
  }

  const typeOrder: Record<MotionPursuitEventType, number> = {
    MEETING: 0,
    RELATIVE_VELOCITY_ZERO: 1,
    DISTANCE_MINIMUM: 2,
    DISTANCE_MAXIMUM: 3,
  };
  detection.events.sort(
    (a, b) => a.timeS - b.timeS || typeOrder[a.type] - typeOrder[b.type] || a.id.localeCompare(b.id),
  );
  return detection;
}

export function getParameterRange(
  config: MotionPursuitConfig,
  key: "positionM" | "velocityMS" | "accelerationMS2" | "initialTimeS" | "finalTimeS",
): MotionPursuitParameterRange {
  return config.ranges[key];
}
