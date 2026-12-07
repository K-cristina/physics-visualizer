import type { Vector2 } from "../scene/types.js";

export type StageName =
  | "incline"
  | "circular"
  | "projectile"
  | "landed"
  | "settled";

export type EventType =
  | "ENTER_CIRCULAR_TRACK"
  | "DETACH_TRACK"
  | "RECONTACT_TRACK"
  | "EXIT_TRACK_END"
  | "LANDING";

export interface PhysicsState {
  time: number;
  position: Vector2;
  velocity: Vector2;
  acceleration: Vector2;
  stage: StageName;
  forces: {
    gravity: Vector2;
    normal?: Vector2;
    friction?: Vector2;
  };
}

export interface SimulationFrame extends PhysicsState {}

export interface SimulationEvent {
  id: string;
  type: EventType;
  time: number;
  position: Vector2;
  velocity: Vector2;
  previousStage: StageName;
  nextStage: StageName;
}

export interface SimulationResult {
  frames: SimulationFrame[];
  events: SimulationEvent[];
  meta: {
    dt: number;
    duration: number;
    solver: string;
  };
}

export interface InclineVars {
  s: number;
  v: number;
}

export interface CircularVars {
  theta: number;
  v: number;
  dir: 1 | -1;
  N: number;
}

export interface ProjectileVars {
  t: number;
  x0: number;
  y0: number;
  vx0: number;
  vy0: number;
}

export type StageVars = InclineVars | CircularVars | ProjectileVars;

export interface StepResult {
  vars: StageVars;
  state: PhysicsState;
}

export interface SimulationOptions {
  dt?: number;
  maxDuration?: number;
}
