export const MOTION_VERTICAL_CASE_ID = "MOT-005" as const;

export type MotionVerticalScene = "FREE_FALL" | "VERTICAL_UPWARD_THROW";

export type MotionVerticalEventType =
  | "RELEASE"
  | "THROW"
  | "MAX_HEIGHT"
  | "RETURN_TO_INITIAL_HEIGHT"
  | "GROUND_IMPACT";

export type MotionVerticalPhase =
  | "RELEASE_INSTANT"
  | "FREE_FALL_DESCENT"
  | "UPWARD_DECELERATION"
  | "TOP_INSTANT_REST"
  | "DOWNWARD_ACCELERATION"
  | "GROUND_REACHED";

export interface MotionVerticalConfig {
  scene: MotionVerticalScene;
  initialHeightM: number;
  groundHeightM: number;
  gravityMS2: number;
  initialVelocityMS: number;
}

export interface MotionVerticalState {
  timeS: number;
  heightM: number;
  velocityMS: number;
  accelerationMS2: number;
  speedMS: number;
  phase: MotionVerticalPhase;
  direction: -1 | 0 | 1;
  displacementM: number;
}

export interface MotionVerticalEvent {
  id: string;
  type: MotionVerticalEventType;
  timeS: number;
  heightM: number;
  velocityMS: number;
  description: string;
  semantics: readonly string[];
}

export interface MotionVerticalDerived {
  durationS: number;
  topTimeS: number | null;
  topHeightM: number | null;
  returnTimeS: number | null;
  impactVelocityMS: number;
  minHeightM: number;
  maxHeightM: number;
  minVelocityMS: number;
  maxVelocityMS: number;
}

export interface MotionVerticalFrame extends MotionVerticalState {
  frameIndex: number;
  eventIds: readonly string[];
}

export interface MotionVerticalSummary {
  finalHeightM: number;
  finalVelocityMS: number;
  durationS: number;
  maxHeightM: number;
  impactVelocityMS: number;
  eventCount: number;
}

export interface MotionVerticalResult {
  config: MotionVerticalConfig;
  derived: MotionVerticalDerived;
  events: readonly MotionVerticalEvent[];
  frames: readonly MotionVerticalFrame[];
  summary: MotionVerticalSummary;
}

export interface MotionVerticalPlaybackSnapshot {
  timeS: number;
  playing: boolean;
  speed: number;
  frameIndex: number;
}

export interface MotionVerticalTeachingViewModel {
  config: MotionVerticalConfig;
  result: MotionVerticalResult;
  state: MotionVerticalState;
  snapshot: MotionVerticalPlaybackSnapshot;
  currentEvents: readonly MotionVerticalEvent[];
  phaseDescription: string;
  intervalDescription: string;
}

export type MotionVerticalNumericParameterKey =
  | "initialHeightM"
  | "groundHeightM"
  | "gravityMS2"
  | "initialVelocityMS";

export type MotionVerticalParameterKey =
  | "scene"
  | MotionVerticalNumericParameterKey;

export interface MotionVerticalParameterUpdate {
  config: MotionVerticalConfig;
  changed: boolean;
  error: string | null;
  note?: string;
}

export interface MotionVerticalLimit {
  min: number;
  max: number;
  step: number;
}
