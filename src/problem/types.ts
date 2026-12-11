import type { Vector2 } from "../scene/types.js";

export const PHYSICS_PROBLEM_INPUT_SCHEMA_VERSION = 1 as const;

export type ProblemId = "PHYS-001";
export type UnitSystem = "SI";

export type ProblemInputStatus =
  | "ready"
  | "needs_input"
  | "invalid"
  | "unsupported";

export type ParameterSource = "user" | "default" | "missing";

export type PhysicsProblemParameterName =
  | "gravity"
  | "mass"
  | "inclineLength"
  | "inclineAngleDeg"
  | "friction"
  | "radius"
  | "center"
  | "startAngleDeg"
  | "endAngleDeg"
  | "direction"
  | "airResistance"
  | "groundY"
  | "initialSpeed"
  | "displayEndAngleDeg";

export const PHYSICS_PROBLEM_PARAMETER_NAMES: readonly PhysicsProblemParameterName[] = [
  "gravity",
  "mass",
  "inclineLength",
  "inclineAngleDeg",
  "friction",
  "radius",
  "center",
  "startAngleDeg",
  "endAngleDeg",
  "direction",
  "airResistance",
  "groundY",
  "initialSpeed",
  "displayEndAngleDeg",
];

export type ProblemAssumption =
  | "si_units"
  | "single_body_point_mass"
  | "world_xy_y_up"
  | "unilateral_track_contact";

export const REQUIRED_PROBLEM_ASSUMPTIONS: readonly ProblemAssumption[] = [
  "si_units",
  "single_body_point_mass",
  "world_xy_y_up",
  "unilateral_track_contact",
];

export type UnsupportedConcept =
  | "air_resistance"
  | "spring"
  | "tension"
  | "drag"
  | "multi_body"
  | "general_collision"
  | "natural_language"
  | "unsupported_scene";

export interface PhysicsProblemParameters {
  /** m/s^2 */
  gravity: number;
  /** kg */
  mass: number;
  /** m */
  inclineLength: number;
  /** degree */
  inclineAngleDeg: number;
  /** dimensionless */
  friction: number;
  /** m */
  radius: number;
  /** m, world coordinates */
  center: Vector2;
  /** degree */
  startAngleDeg: number;
  /** degree */
  endAngleDeg: number;
  /** 1 or -1 */
  direction: 1 | -1;
  /** Reserved flag. true is not implemented by the current engine. */
  airResistance: boolean;
  /** m */
  groundY: number;
  /** m/s */
  initialSpeed: number;
  /** degree, display only */
  displayEndAngleDeg: number;
}

/**
 * Structured problem input v1. Only PHYS-001 is supported.
 *
 * A parameter is taken from `parameters` when present. A missing parameter is
 * filled from DEFAULT_PARAMETERS only when its name is explicitly listed in
 * `defaults`; otherwise the result is `needs_input`.
 */
export interface PhysicsProblemInput {
  schemaVersion: typeof PHYSICS_PROBLEM_INPUT_SCHEMA_VERSION;
  problemId: ProblemId;
  units: UnitSystem;
  assumptions: ProblemAssumption[];
  parameters: Partial<PhysicsProblemParameters>;
  defaults?: PhysicsProblemParameterName[];
  unsupported?: UnsupportedConcept[];
}

export interface ProblemInputIssue {
  code: string;
  message: string;
  field?: string;
}

export interface ResolvedProblemInput {
  schemaVersion: typeof PHYSICS_PROBLEM_INPUT_SCHEMA_VERSION;
  problemId: ProblemId;
  units: UnitSystem;
  parameters: PhysicsProblemParameters;
  assumptions: ProblemAssumption[];
  sources: Record<PhysicsProblemParameterName, Extract<ParameterSource, "user" | "default">>;
}

export interface ProblemInputValidationResult {
  status: ProblemInputStatus;
  issues: ProblemInputIssue[];
  missing: PhysicsProblemParameterName[];
  defaultsApplied: PhysicsProblemParameterName[];
  assumptions: ProblemAssumption[];
  unsupported: UnsupportedConcept[];
  sources: Record<PhysicsProblemParameterName, ParameterSource>;
  resolved?: ResolvedProblemInput;
}
