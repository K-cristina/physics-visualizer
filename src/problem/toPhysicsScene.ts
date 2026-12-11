import { buildScene } from "../scene/sceneConfig.js";
import type { PhysicsScene } from "../scene/types.js";
import type { PhysicsProblemInput, ProblemInputValidationResult } from "./types.js";
import { validateProblemInput } from "./validateProblemInput.js";

export class ProblemInputConversionError extends Error {
  readonly result: ProblemInputValidationResult;

  constructor(result: ProblemInputValidationResult) {
    const details = result.issues
      .map((issue) => `${issue.code}: ${issue.message}`)
      .join(" | ");
    super(`无法将 PhysicsProblemInput 转换为 PhysicsScene (${result.status})${details ? ` - ${details}` : ""}`);
    this.name = "ProblemInputConversionError";
    this.result = result;
  }
}

/**
 * Convert a validated structured problem input into the existing PhysicsScene.
 *
 * Geometry derivation and scene validation stay in buildScene(); this module
 * only maps SI parameters and does not reimplement physics or geometry.
 */
export function toPhysicsScene(input: PhysicsProblemInput): PhysicsScene {
  const validation = validateProblemInput(input);
  if (validation.status !== "ready" || !validation.resolved) {
    throw new ProblemInputConversionError(validation);
  }

  const p = validation.resolved.parameters;
  return buildScene({
    gravity: p.gravity,
    mass: p.mass,
    inclineLength: p.inclineLength,
    inclineAngleDeg: p.inclineAngleDeg,
    friction: p.friction,
    radius: p.radius,
    centerX: p.center.x,
    centerY: p.center.y,
    startAngleDeg: p.startAngleDeg,
    endAngleDeg: p.endAngleDeg,
    direction: p.direction,
    airResistance: p.airResistance,
    groundY: p.groundY,
    initialSpeed: p.initialSpeed,
    displayEndAngleDeg: p.displayEndAngleDeg,
  });
}
