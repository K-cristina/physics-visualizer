import { frameAt } from "./frames.js";
import { nearlyEqualTime } from "./numeric.js";
import type {
  MotionPursuitParameterFeedback,
  MotionPursuitPlaybackSnapshot,
  MotionPursuitResult,
  MotionPursuitTeachingViewModel,
} from "./types.js";

export function selectMotionPursuitViewModel(
  result: MotionPursuitResult,
  snapshot: MotionPursuitPlaybackSnapshot,
  feedback: MotionPursuitParameterFeedback | null = null,
): MotionPursuitTeachingViewModel {
  const frame = frameAt(result, snapshot.timeS);
  const currentEvents = result.events.filter((event) =>
    nearlyEqualTime(event.timeS, snapshot.timeS, result.config.initialTimeS, result.config.finalTimeS),
  );
  return {
    caseId: result.caseId,
    config: result.config,
    result,
    snapshot,
    frame,
    state: frame,
    currentEvents,
    feedback,
  };
}
