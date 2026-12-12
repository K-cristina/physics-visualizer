export const SLIDER_PLANK_CASE_ID = "PHYS-SLIDER-PLANK-001" as const;
export const SLIDER_PLANK_CASE_SCHEMA_VERSION = 1 as const;

export type SliderPlankStage = "initial-common" | "sliding" | "common";
export type SliderPlankEventType = "FIRST_COMMON_VELOCITY";

export interface SliderPlankConfig {
  blockMassKg: number;
  plankMassKg: number;
  kineticFrictionCoefficient: number;
  gravityMS2: number;
  initialBlockVelocityMS: number;
  initialBlockPositionM: number;
  initialPlankPositionM: number;
  initialPlankVelocityMS: number;
  startTimeS: number;
  sampleIntervalS: number;
}

export interface SliderPlankDerived {
  frictionForceN: number;
  blockAccelerationMS2: number;
  plankAccelerationMS2: number;
  relativeAccelerationMS2: number;
  commonTimeS: number;
  commonVelocityMS: number;
  relativeDisplacementM: number;
  blockDisplacementM: number;
  plankDisplacementM: number;
  initialMomentumKgMS: number;
  finalMomentumKgMS: number;
  initialKineticEnergyJ: number;
  finalKineticEnergyJ: number;
  energyDissipatedJ: number;
  frictionWorkJ: number;
  durationS: number;
}

export interface SliderPlankState {
  timeS: number;
  stage: SliderPlankStage;
  blockPositionM: number;
  blockVelocityMS: number;
  blockAccelerationMS2: number;
  plankPositionM: number;
  plankVelocityMS: number;
  plankAccelerationMS2: number;
  relativePositionM: number;
  relativeVelocityMS: number;
  relativeAccelerationMS2: number;
  frictionMagnitudeN: number;
  frictionOnBlockN: number;
  frictionOnPlankN: number;
  isEventBoundary: boolean;
}

export interface SliderPlankEvent {
  id: string;
  type: SliderPlankEventType;
  timeS: number;
  velocityMS: number;
  relativeDisplacementM: number;
}

export interface SliderPlankFrame extends SliderPlankState {
  frameIndex: number;
}

export interface SliderPlankResult {
  caseId: typeof SLIDER_PLANK_CASE_ID;
  schemaVersion: typeof SLIDER_PLANK_CASE_SCHEMA_VERSION;
  config: SliderPlankConfig;
  derived: SliderPlankDerived;
  frames: SliderPlankFrame[];
  events: SliderPlankEvent[];
  meta: {
    sampleIntervalS: number;
    durationS: number;
    solver: string;
  };
}

export interface SliderPlankPlaybackSnapshot {
  timeS: number;
  playing: boolean;
  speed: number;
  frame: SliderPlankFrame;
  frameIndex: number;
}

export interface SliderPlankTeachingViewModel {
  caseId: typeof SLIDER_PLANK_CASE_ID;
  schemaVersion: typeof SLIDER_PLANK_CASE_SCHEMA_VERSION;
  timeS: number;
  playing: boolean;
  speed: number;
  frameIndex: number;
  frame: SliderPlankFrame;
  state: SliderPlankState;
  derived: SliderPlankDerived;
  parameters: SliderPlankConfig;
  durationS: number;
  event: SliderPlankEvent | null;
  isInitialCommon: boolean;
  isAtFirstCommon: boolean;
}
