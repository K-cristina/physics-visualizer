import type { PhysicsScene } from "../scene/types.js";
import { scale, vec } from "./integrator.js";
import { simulateModel } from "../model/simulator.js";
import type {
  PhysicsState,
  SimulationOptions,
  SimulationResult,
} from "./types.js";

export function initialState(scene: PhysicsScene): PhysicsState {
  const { object, gravity, derived } = scene;
  return {
    time: 0,
    position: { ...derived.inclineStart },
    velocity: scale(derived.entryTangent, scene.initial.speed),
    acceleration: vec(0, 0),
    stage: "incline",
    forces: {
      gravity: vec(0, -object.mass * gravity),
      normal: scale(
        derived.slopeNormal,
        object.mass * gravity * Math.cos(scene.incline.angle),
      ),
      friction: vec(0, 0),
    },
  };
}

export function simulate(
  scene: PhysicsScene,
  options: SimulationOptions = {},
): SimulationResult {
  return simulateModel(scene, options);
}
