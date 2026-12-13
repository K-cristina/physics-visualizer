import { validateMotionVerticalConfig } from "./config.js";
import { detectMotionVerticalEvents } from "./events.js";
import { clampToRange, sameTime } from "./numeric.js";
import { deriveMotionVertical, heightAt, stateAt, velocityAt } from "./solver.js";
import type {
  MotionVerticalConfig,
  MotionVerticalFrame,
  MotionVerticalResult,
} from "./types.js";

function sortedUniqueTimes(times: readonly number[], durationS: number): number[] {
  const sorted = [...times].sort((left, right) => left - right);
  const unique: number[] = [];
  for (const time of sorted) {
    const last = unique[unique.length - 1];
    if (last === undefined || !sameTime(time, last, durationS)) unique.push(time);
  }
  return unique;
}

export function generateMotionVerticalResult(
  config: MotionVerticalConfig,
): MotionVerticalResult {
  validateMotionVerticalConfig(config);
  const derived = deriveMotionVertical(config);
  const events = detectMotionVerticalEvents(config);
  const sampleCount = 200;
  const sampleTimes: number[] = [];
  for (let index = 0; index <= sampleCount; index += 1) {
    sampleTimes.push((derived.durationS * index) / sampleCount);
  }
  const times = sortedUniqueTimes(
    [...sampleTimes, ...events.map((event) => event.timeS)],
    derived.durationS,
  );

  const frames: MotionVerticalFrame[] = times.map((timeS, frameIndex) => {
    const state = stateAt(config, timeS);
    const eventIds = events
      .filter((event) => sameTime(event.timeS, timeS, derived.durationS))
      .map((event) => event.id);
    return { ...state, frameIndex, eventIds };
  });

  const finalHeightM = heightAt(config, derived.durationS);
  const finalVelocityMS = velocityAt(config, derived.durationS);
  if (![finalHeightM, finalVelocityMS].every(Number.isFinite)) {
    throw new Error("终点解析状态包含非有限数值；当前参数超出数值范围");
  }

  return {
    config,
    derived,
    events,
    frames,
    summary: {
      finalHeightM,
      finalVelocityMS,
      durationS: derived.durationS,
      maxHeightM: derived.maxHeightM,
      impactVelocityMS: derived.impactVelocityMS,
      eventCount: events.length,
    },
  };
}

export function frameAt(result: MotionVerticalResult, rawTimeS: number): MotionVerticalFrame {
  const durationS = result.derived.durationS;
  const timeS = clampToRange(rawTimeS, 0, durationS);
  const state = stateAt(result.config, timeS);
  const eventIds = result.events
    .filter((event) => sameTime(event.timeS, timeS, durationS))
    .map((event) => event.id);
  const nearest = result.frames.reduce<MotionVerticalFrame>(
    (best, frame) =>
      Math.abs(frame.timeS - timeS) < Math.abs(best.timeS - timeS) ? frame : best,
    result.frames[0],
  );
  return { ...state, frameIndex: nearest.frameIndex, eventIds };
}

export function frameIndexAt(result: MotionVerticalResult, timeS: number): number {
  return frameAt(result, timeS).frameIndex;
}
