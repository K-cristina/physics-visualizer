export const MOTION_1D_CASE_ID = "MOTION-1D" as const;

export type Motion1DMotionState =
  | "STATIONARY"
  | "FORWARD_UNIFORM"
  | "BACKWARD_UNIFORM"
  | "FORWARD_SPEED_UP"
  | "FORWARD_SPEED_DOWN"
  | "BACKWARD_SPEED_UP"
  | "BACKWARD_SPEED_DOWN"
  | "INSTANTANEOUS_REST";

export type Motion1DEventType = "DIRECTION_REVERSAL";

export interface Motion1DConfig {
  initialPositionM: number;
  initialVelocityMS: number;
  accelerationMS2: number;
  finalTimeS: number;
}

export interface Motion1DState {
  timeS: number;
  positionM: number;
  velocityMS: number;
  accelerationMS2: number;
  speedMS: number;
  displacementM: number;
  direction: -1 | 0 | 1;
  motionState: Motion1DMotionState;
}

export interface Motion1DEvent {
  id: string;
  type: Motion1DEventType;
  timeS: number;
  positionM: number;
  velocityMS: number;
  description: string;
  semantics: readonly ["VELOCITY_ZERO", "DIRECTION_REVERSAL"];
}

export interface Motion1DDerived {
  initialPositionM: number;
  initialVelocityMS: number;
  accelerationMS2: number;
  durationS: number;
  stopTimeS: number | null;
  minPositionM: number;
  maxPositionM: number;
  minVelocityMS: number;
  maxVelocityMS: number;
}

export interface Motion1DFrame extends Motion1DState {
  frameIndex: number;
  eventIds: readonly string[];
}

export interface Motion1DSummary {
  finalPositionM: number;
  finalVelocityMS: number;
  displacementM: number;
  distanceM: number;
  eventCount: number;
}

export interface Motion1DResult {
  config: Motion1DConfig;
  derived: Motion1DDerived;
  events: readonly Motion1DEvent[];
  frames: readonly Motion1DFrame[];
  summary: Motion1DSummary;
}

export interface Motion1DPlaybackSnapshot {
  timeS: number;
  playing: boolean;
  speed: number;
  frameIndex: number;
}

export interface Motion1DTeachingViewModel {
  config: Motion1DConfig;
  result: Motion1DResult;
  state: Motion1DState;
  snapshot: Motion1DPlaybackSnapshot;
  currentEvent: Motion1DEvent | null;
  intervalDescription: string;
}

export type Motion1DParameterKey = keyof Motion1DConfig;

export interface Motion1DParameterUpdate {
  config: Motion1DConfig;
  changed: boolean;
  error: string | null;
}

export interface Motion1DLimit {
  min: number;
  max: number;
  step: number;
}
