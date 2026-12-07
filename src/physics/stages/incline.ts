import type { PhysicsScene } from "../../scene/types.js";
import type {
  EventType,
  InclineVars,
  PhysicsState,
  StepResult,
} from "../types.js";
import { add, rk4Step, scale, vec } from "../integrator.js";

export function inclineAcceleration(
  scene: PhysicsScene,
  direction = 1,
): number {
  const { gravity, incline } = scene;
  return gravity * (Math.sin(incline.angle) - incline.friction * Math.cos(incline.angle) * direction);
}

export function initializeIncline(
  scene: PhysicsScene,
  state: PhysicsState,
): InclineVars {
  const { entryTangent } = scene.derived;
  return {
    s: 0,
    v: state.velocity.x * entryTangent.x + state.velocity.y * entryTangent.y,
  };
}

export function integrateIncline(
  scene: PhysicsScene,
  vars: InclineVars,
  state: PhysicsState,
  h: number,
): StepResult {
  const direction = vars.v >= 0 ? 1 : -1;
  const a = inclineAcceleration(scene, direction);
  const [s, v] = rk4Step([vars.s, vars.v], h, (value) => [value[1], a]);

  const { derived, object, gravity } = scene;
  const position = add(derived.inclineStart, scale(derived.entryTangent, s));
  const velocity = scale(derived.entryTangent, v);
  const acceleration = scale(derived.entryTangent, a);
  const normal = scale(
    derived.slopeNormal,
    object.mass * gravity * Math.cos(scene.incline.angle),
  );
  const friction =
    scene.incline.friction > 0
      ? scale(
          derived.entryTangent,
          -scene.incline.friction * object.mass * gravity * Math.cos(scene.incline.angle) * direction,
        )
      : vec(0, 0);

  return {
    vars: { s, v },
    state: {
      ...state,
      position,
      velocity,
      acceleration,
      stage: "incline",
      forces: {
        gravity: vec(0, -object.mass * gravity),
        normal,
        friction,
      },
    },
  };
}

export function inclineTimeToEvent(scene: PhysicsScene, vars: InclineVars): number {
  if (vars.v <= 1e-12) return Number.POSITIVE_INFINITY;
  return (scene.incline.length - vars.s) / vars.v;
}

export function inclineCheckEvents(
  scene: PhysicsScene,
  vars: InclineVars,
): EventType[] {
  return vars.s >= scene.incline.length - 1e-12
    ? ["ENTER_CIRCULAR_TRACK"]
    : [];
}
