import { stateAt } from "./solver.js";
import {
  SLIDER_PLANK_CASE_ID,
  SLIDER_PLANK_CASE_SCHEMA_VERSION,
} from "./types.js";
import type {
  SliderPlankPlaybackSnapshot,
  SliderPlankResult,
  SliderPlankTeachingViewModel,
} from "./types.js";

const TIME_EPS = 1e-9;

/** 从 result + snapshot 派生唯一 ViewModel；所有展示通道只读该结构。 */
export function selectSliderPlankViewModel(
  result: SliderPlankResult,
  snapshot: SliderPlankPlaybackSnapshot,
): SliderPlankTeachingViewModel {
  const state = stateAt(result.config, snapshot.timeS);
  const event = result.events[0] ?? null;
  return {
    caseId: SLIDER_PLANK_CASE_ID,
    schemaVersion: SLIDER_PLANK_CASE_SCHEMA_VERSION,
    timeS: snapshot.timeS,
    playing: snapshot.playing,
    speed: snapshot.speed,
    frameIndex: snapshot.frameIndex,
    frame: snapshot.frame,
    state,
    derived: result.derived,
    parameters: { ...result.config },
    durationS: result.derived.durationS,
    event,
    isInitialCommon: state.stage === "initial-common",
    isAtFirstCommon: event !== null && Math.abs(snapshot.timeS - event.timeS) <= TIME_EPS,
  };
}
