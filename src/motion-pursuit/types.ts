export const MOTION_PURSUIT_CASE_ID = "MOT-003" as const;
export const MOTION_PURSUIT_SCHEMA_VERSION = 1 as const;

export type MotionPursuitBodyId = "A" | "B";
export type MotionPursuitEventType =
  | "MEETING"
  | "RELATIVE_VELOCITY_ZERO"
  | "DISTANCE_MINIMUM"
  | "DISTANCE_MAXIMUM";
export type MotionPursuitBoundary = "start" | "end" | null;
export type MotionPursuitContinuousStateType =
  | "CONTINUOUS_COINCIDENCE"
  | "CONSTANT_SEPARATION";
export type MotionPursuitEditorMode = "exact" | "slider";
export type MotionPursuitParameterKey =
  | "xA0"
  | "vA0"
  | "aA"
  | "xB0"
  | "vB0"
  | "aB"
  | "t0"
  | "t1";

export interface MotionPursuitBodyParams {
  positionM: number;
  velocityMS: number;
  accelerationMS2: number;
}

export interface MotionPursuitParameterRange {
  min: number;
  max: number;
  step: number;
  default: number;
}

export interface MotionPursuitParameterRanges {
  positionM: MotionPursuitParameterRange;
  velocityMS: MotionPursuitParameterRange;
  accelerationMS2: MotionPursuitParameterRange;
  initialTimeS: MotionPursuitParameterRange;
  finalTimeS: MotionPursuitParameterRange;
}

export interface MotionPursuitConfig {
  caseId: typeof MOTION_PURSUIT_CASE_ID;
  schemaVersion: typeof MOTION_PURSUIT_SCHEMA_VERSION;
  initialTimeS: number;
  finalTimeS: number;
  sampleIntervalS: number;
  bodies: Record<MotionPursuitBodyId, MotionPursuitBodyParams>;
  ranges: MotionPursuitParameterRanges;
}

export interface MotionPursuitBodyState {
  id: MotionPursuitBodyId;
  timeS: number;
  positionM: number;
  velocityMS: number;
  accelerationMS2: number;
}

export interface MotionPursuitState {
  timeS: number;
  bodyA: MotionPursuitBodyState;
  bodyB: MotionPursuitBodyState;
  relativePositionM: number;
  relativeVelocityMS: number;
  relativeAccelerationMS2: number;
  distanceM: number;
  distanceRateMS: number;
}

export interface MotionPursuitDerived {
  durationS: number;
  initialRelativePositionM: number;
  initialRelativeVelocityMS: number;
  relativeAccelerationMS2: number;
  hasConstantRelativeVelocity: boolean;
  hasConstantRelativePosition: boolean;
}

export interface MotionPursuitEvent {
  id: string;
  type: MotionPursuitEventType;
  timeS: number;
  relativePositionM: number;
  relativeVelocityMS: number;
  distanceM: number;
  boundary: MotionPursuitBoundary;
  relatedEventIds: string[];
}

export interface MotionPursuitContinuousState {
  type: MotionPursuitContinuousStateType;
  timeRangeS: readonly [number, number];
  summary: string;
}

export interface MotionPursuitBoundaryCandidate {
  kind: "DISTANCE_MINIMUM" | "DISTANCE_MAXIMUM";
  timeS: number;
  distanceM: number;
  boundary: Exclude<MotionPursuitBoundary, null>;
}

export interface MotionPursuitEventDetection {
  events: MotionPursuitEvent[];
  continuousStates: MotionPursuitContinuousState[];
  boundaryCandidates: MotionPursuitBoundaryCandidate[];
}

export interface MotionPursuitFrame extends MotionPursuitState {
  frameIndex: number;
  isEventBoundary: boolean;
  eventIds: string[];
}

export interface MotionPursuitResultSummary {
  meetingTimesS: number[];
  relativeVelocityZeroTimesS: number[];
  distanceExtrema: Array<{
    type: "DISTANCE_MINIMUM" | "DISTANCE_MAXIMUM";
    timeS: number;
    distanceM: number;
  }>;
  minDistanceM: number;
  maxDistanceM: number;
  initialRelativePositionM: number;
  initialRelativeVelocityMS: number;
  relativeAccelerationMS2: number;
  continuousStateTypes: MotionPursuitContinuousStateType[];
}

export interface MotionPursuitResult {
  caseId: typeof MOTION_PURSUIT_CASE_ID;
  schemaVersion: typeof MOTION_PURSUIT_SCHEMA_VERSION;
  config: MotionPursuitConfig;
  derived: MotionPursuitDerived;
  events: MotionPursuitEvent[];
  continuousStates: MotionPursuitContinuousState[];
  boundaryCandidates: MotionPursuitBoundaryCandidate[];
  frames: MotionPursuitFrame[];
  summary: MotionPursuitResultSummary;
  meta: {
    sampleIntervalS: number;
    durationS: number;
    solver: "motion-pursuit-analytic-v1";
  };
}

export interface MotionPursuitPlaybackSnapshot {
  timeS: number;
  frameIndex: number;
  playing: boolean;
  speed: number;
}

export interface MotionPursuitParameterFeedback {
  changedKey: MotionPursuitParameterKey | null;
  before: MotionPursuitResultSummary;
  after: MotionPursuitResultSummary;
  causalText: string;
}

export interface MotionPursuitTeachingViewModel {
  caseId: typeof MOTION_PURSUIT_CASE_ID;
  config: MotionPursuitConfig;
  result: MotionPursuitResult;
  snapshot: MotionPursuitPlaybackSnapshot;
  frame: MotionPursuitFrame;
  state: MotionPursuitState;
  currentEvents: MotionPursuitEvent[];
  feedback: MotionPursuitParameterFeedback | null;
}
