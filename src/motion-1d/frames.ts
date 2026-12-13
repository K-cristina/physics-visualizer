import { validateMotion1DConfig } from "./config.js";
import { detectMotion1DEvents } from "./events.js";
import { clampToRange, MOTION_1D_TIME_EPS } from "./numeric.js";
import { deriveMotion1D, distanceTravelled, positionAt, stateAt, velocityAt } from "./solver.js";
import type { Motion1DConfig, Motion1DFrame, Motion1DResult } from "./types.js";

function sortedUniqueTimes(times: readonly number[]): number[] {
  const sorted = [...times].sort((left, right) => left - right);
  const unique: number[] = [];
  for (const time of sorted) {
    const last = unique[unique.length - 1];
    if (last === undefined || Math.abs(time - last) > MOTION_1D_TIME_EPS) unique.push(time);
  }
  return unique;
}

export function generateMotion1DResult(config: Motion1DConfig): Motion1DResult {
  validateMotion1DConfig(config);
  const derived = deriveMotion1D(config);
  const events = detectMotion1DEvents(config);
  const sampleCount = 200;
  const sampleTimes: number[] = [];
  for (let index = 0; index <= sampleCount; index += 1) {
    sampleTimes.push((config.finalTimeS * index) / sampleCount);
  }
  const times = sortedUniqueTimes([
    ...sampleTimes,
    ...events.map((event) => event.timeS),
  ]);
  const frames: Motion1DFrame[] = times.map((timeS, frameIndex) => {
    const state = stateAt(config, timeS);
    const eventIds = events
      .filter((event) => Math.abs(event.timeS - timeS) <= MOTION_1D_TIME_EPS)
      .map((event) => event.id);
    return { ...state, frameIndex, eventIds };
  });
  const finalPositionM = positionAt(config, config.finalTimeS);
  const finalVelocityMS = velocityAt(config, config.finalTimeS);
  const displacementM = finalPositionM - config.initialPositionM;
  return {
    config,
    derived,
    events,
    frames,
    summary: {
      finalPositionM,
      finalVelocityMS,
      displacementM,
      distanceM: distanceTravelled(config, events),
      eventCount: events.length,
    },
  };
}

export function frameAt(result: Motion1DResult, timeS: number): Motion1DFrame {
  const time = clampToRange(timeS, 0, result.config.finalTimeS);
  const state = stateAt(result.config, time);
  const eventIds = result.events
    .filter((event) => Math.abs(event.timeS - time) <= MOTION_1D_TIME_EPS)
    .map((event) => event.id);
  const nearest = result.frames.reduce<Motion1DFrame>(
    (best, frame) =>
      Math.abs(frame.timeS - time) < Math.abs(best.timeS - time) ? frame : best,
    result.frames[0],
  );
  return { ...state, frameIndex: nearest.frameIndex, eventIds };
}

export function frameIndexAt(result: Motion1DResult, timeS: number): number {
  return frameAt(result, timeS).frameIndex;
}
