import { EVENT_LABELS, MOTION_STATE_LABELS, sig } from "./notation.js";
import { stateAt } from "./solver.js";
import type {
  Motion1DPlaybackSnapshot,
  Motion1DResult,
  Motion1DTeachingViewModel,
} from "./types.js";

export function selectMotion1DViewModel(
  result: Motion1DResult,
  snapshot: Motion1DPlaybackSnapshot,
): Motion1DTeachingViewModel {
  const state = stateAt(result.config, snapshot.timeS);
  const currentEvent =
    result.events.find((event) => Math.abs(event.timeS - snapshot.timeS) <= 1e-9) ?? null;
  const initialState = stateAt(result.config, 0);
  const finalState = stateAt(result.config, result.config.finalTimeS);
  const reversal = result.events[0];
  const parts = [
    `初始${MOTION_STATE_LABELS[initialState.motionState]}`,
    reversal
      ? `${sig(reversal.timeS)} s 在 ${sig(reversal.positionM)} m 处${EVENT_LABELS[reversal.type]}`
      : result.derived.stopTimeS !== null && result.config.finalTimeS > 0
        ? `${sig(result.derived.stopTimeS)} s 为速度过零边界，不记录为内部反转`
        : "区间内无内部方向反转",
    `末态${MOTION_STATE_LABELS[finalState.motionState]}`,
  ];
  return {
    config: result.config,
    result,
    state,
    snapshot,
    currentEvent,
    intervalDescription: parts.join("；") + "。",
  };
}
