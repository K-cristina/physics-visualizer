import { detectMotionPursuitEvents } from "./events.js";
import { clampTime, nearlyEqualTime, uniqueSortedTimes } from "./numeric.js";
import { deriveMotionPursuit, stateAt } from "./solver.js";
import type {
  MotionPursuitConfig,
  MotionPursuitEvent,
  MotionPursuitFrame,
  MotionPursuitResult,
  MotionPursuitResultSummary,
} from "./types.js";

function eventsAtTime(events: MotionPursuitEvent[], timeS: number, config: MotionPursuitConfig): string[] {
  return events
    .filter((event) => nearlyEqualTime(event.timeS, timeS, config.initialTimeS, config.finalTimeS))
    .map((event) => event.id);
}

function buildSummary(
  config: MotionPursuitConfig,
  events: MotionPursuitEvent[],
  frames: MotionPursuitFrame[],
  continuousStateTypes: MotionPursuitResultSummary["continuousStateTypes"],
): MotionPursuitResultSummary {
  const derived = deriveMotionPursuit(config);
  const distances = frames.map((frame) => frame.distanceM);
  return {
    meetingTimesS: events.filter((event) => event.type === "MEETING").map((event) => event.timeS),
    relativeVelocityZeroTimesS: events
      .filter((event) => event.type === "RELATIVE_VELOCITY_ZERO")
      .map((event) => event.timeS),
    distanceExtrema: events
      .filter(
        (event): event is MotionPursuitEvent & { type: "DISTANCE_MINIMUM" | "DISTANCE_MAXIMUM" } =>
          event.type === "DISTANCE_MINIMUM" || event.type === "DISTANCE_MAXIMUM",
      )
      .map((event) => ({ type: event.type, timeS: event.timeS, distanceM: event.distanceM })),
    minDistanceM: distances.length ? Math.min(...distances) : 0,
    maxDistanceM: distances.length ? Math.max(...distances) : 0,
    initialRelativePositionM: derived.initialRelativePositionM,
    initialRelativeVelocityMS: derived.initialRelativeVelocityMS,
    relativeAccelerationMS2: derived.relativeAccelerationMS2,
    continuousStateTypes,
  };
}

export function generateMotionPursuitResult(config: MotionPursuitConfig): MotionPursuitResult {
  const derived = deriveMotionPursuit(config);
  const detection = detectMotionPursuitEvents(config);
  const times: number[] = [];
  const steps = Math.max(1, Math.ceil(derived.durationS / config.sampleIntervalS));
  const dt = derived.durationS / steps;
  for (let i = 0; i <= steps; i += 1) {
    times.push(i === steps ? config.finalTimeS : config.initialTimeS + i * dt);
  }
  for (const event of detection.events) times.push(event.timeS);
  for (const candidate of detection.boundaryCandidates) times.push(candidate.timeS);
  const sampled = uniqueSortedTimes(times, config.initialTimeS, config.finalTimeS);

  const frames: MotionPursuitFrame[] = sampled.map((timeS, index) => {
    const eventIds = eventsAtTime(detection.events, timeS, config);
    return {
      ...stateAt(config, timeS),
      frameIndex: index,
      isEventBoundary: eventIds.length > 0,
      eventIds,
    };
  });

  return {
    caseId: config.caseId,
    schemaVersion: config.schemaVersion,
    config,
    derived,
    events: detection.events,
    continuousStates: detection.continuousStates,
    boundaryCandidates: detection.boundaryCandidates,
    frames,
    summary: buildSummary(
      config,
      detection.events,
      frames,
      detection.continuousStates.map((state) => state.type),
    ),
    meta: {
      sampleIntervalS: config.sampleIntervalS,
      durationS: derived.durationS,
      solver: "motion-pursuit-analytic-v1",
    },
  };
}

export function frameIndexAt(result: MotionPursuitResult, timeS: number): number {
  const config = result.config;
  const clamped = clampTime(timeS, config.initialTimeS, config.finalTimeS);
  let bestIndex = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  result.frames.forEach((frame, index) => {
    const distance = Math.abs(frame.timeS - clamped);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = index;
    }
  });
  return bestIndex;
}

export function frameAt(result: MotionPursuitResult, timeS: number): MotionPursuitFrame {
  const config = result.config;
  const clamped = clampTime(timeS, config.initialTimeS, config.finalTimeS);
  const eventIds = eventsAtTime(result.events, clamped, config);
  return {
    ...stateAt(config, clamped),
    frameIndex: frameIndexAt(result, clamped),
    isEventBoundary: eventIds.length > 0,
    eventIds,
  };
}
