import { locateFirstCommonVelocity } from "./events.js";
import { deriveSliderPlank, stateAt } from "./solver.js";
import {
  SLIDER_PLANK_CASE_ID,
  SLIDER_PLANK_CASE_SCHEMA_VERSION,
} from "./types.js";
import type {
  SliderPlankConfig,
  SliderPlankFrame,
  SliderPlankResult,
} from "./types.js";

const TIME_EPS = 1e-9;

function toFrame(config: SliderPlankConfig, timeS: number, index: number): SliderPlankFrame {
  return { ...stateAt(config, timeS), frameIndex: index };
}

/** 生成覆盖 0–tc 的采样帧；v0=0 时只有初始共速帧。 */
export function generateSliderPlankFrames(config: SliderPlankConfig): SliderPlankFrame[] {
  const derived = deriveSliderPlank(config);
  const frames: SliderPlankFrame[] = [];
  if (derived.durationS <= TIME_EPS) {
    frames.push(toFrame(config, 0, 0));
    return frames;
  }

  const steps = Math.max(1, Math.ceil(derived.durationS / config.sampleIntervalS));
  const dt = derived.durationS / steps;
  for (let i = 0; i <= steps; i += 1) {
    const timeS = i === steps ? derived.durationS : i * dt;
    frames.push(toFrame(config, timeS, i));
  }
  return frames;
}

export function generateSliderPlankResult(config: SliderPlankConfig): SliderPlankResult {
  const derived = deriveSliderPlank(config);
  const frames = generateSliderPlankFrames(config);
  const event = locateFirstCommonVelocity(config);
  return {
    caseId: SLIDER_PLANK_CASE_ID,
    schemaVersion: SLIDER_PLANK_CASE_SCHEMA_VERSION,
    config: { ...config },
    derived,
    frames,
    events: event ? [event] : [],
    meta: {
      sampleIntervalS: derived.durationS / Math.max(1, frames.length - 1),
      durationS: derived.durationS,
      solver: "slider-plank-relative-motion-analytic-v1",
    },
  };
}

export function frameIndexAt(result: SliderPlankResult, timeS: number): number {
  if (result.frames.length <= 1) return 0;
  const clamped = Math.max(0, Math.min(result.derived.durationS, timeS));
  let lo = 0;
  let hi = result.frames.length - 1;
  let answer = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (result.frames[mid].timeS <= clamped + TIME_EPS) {
      answer = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return answer;
}

/** 当前帧直接解析查询，不做跨时间插值，确保 A–E 读取同一时刻精确状态。 */
export function frameAt(result: SliderPlankResult, timeS: number): SliderPlankFrame {
  const clamped = Math.max(0, Math.min(result.derived.durationS, timeS));
  const index = frameIndexAt(result, clamped);
  const state = stateAt(result.config, clamped);
  return { ...state, frameIndex: index };
}
