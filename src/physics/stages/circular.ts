import type { PhysicsScene } from "../../scene/types.js";
import type {
  CircularVars,
  EventType,
  PhysicsState,
  StepResult,
} from "../types.js";
import { add, rk4Step, scale, vec } from "../integrator.js";

export function thetaFromPsi(scene: PhysicsScene, psi: number): number {
  return scene.circularTrack.startAngle + scene.circularTrack.direction * psi;
}

export function normalForce(scene: PhysicsScene, v: number, theta: number): number {
  const { radius } = scene.circularTrack;
  return scene.object.mass * ((v * v) / radius - scene.gravity * Math.sin(theta));
}

export function initializeCircular(
  scene: PhysicsScene,
  state: PhysicsState,
): CircularVars {
  const v = Math.hypot(state.velocity.x, state.velocity.y);
  return {
    psi: 0,
    v,
    N: normalForce(scene, v, thetaFromPsi(scene, 0)),
  };
}

export function integrateCircular(
  scene: PhysicsScene,
  vars: CircularVars,
  state: PhysicsState,
  h: number,
): StepResult {
  const { radius, direction } = scene.circularTrack;
  const { gravity, object } = scene;

  const [psi, v] = rk4Step([vars.psi, vars.v], h, (value) => {
    const theta = thetaFromPsi(scene, value[0]);
    return [value[1] / radius, direction * (-gravity * Math.cos(theta))];
  });

  const theta = thetaFromPsi(scene, psi);
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const position = add(
    scene.circularTrack.center,
    vec(radius * cos, radius * sin),
  );
  const tangent = scale(vec(-sin, cos), direction);
  const inward = vec(-cos, -sin);
  const velocity = scale(tangent, v);
  const tangentialAcceleration = direction * (-gravity * cos);
  const acceleration = add(
    scale(tangent, tangentialAcceleration),
    scale(inward, (v * v) / radius),
  );
  const N = normalForce(scene, v, theta);

  return {
    vars: { psi, v, N },
    state: {
      ...state,
      position,
      velocity,
      acceleration,
      stage: "circular",
      forces: {
        gravity: vec(0, -object.mass * gravity),
        normal: scale(inward, N),
      },
    },
  };
}

export function circularTimeToEvent(
  scene: PhysicsScene,
  vars: CircularVars,
): number {
  const endAngle = scene.circularTrack.endAngle;
  if (endAngle === undefined || vars.v <= 1e-12) {
    return Number.POSITIVE_INFINITY;
  }
  const theta = thetaFromPsi(scene, vars.psi);
  const remainingPsi =
    (endAngle - theta) / scene.circularTrack.direction;
  if (remainingPsi <= 0) return 0;
  return (remainingPsi * scene.circularTrack.radius) / vars.v;
}

export function circularCheckEvents(
  scene: PhysicsScene,
  previous: CircularVars,
  candidate: CircularVars,
): EventType[] {
  const events: EventType[] = [];
  const endAngle = scene.circularTrack.endAngle;

  if (
    previous.N > 0 &&
    candidate.N <= 0 &&
    Math.sin(thetaFromPsi(scene, candidate.psi)) > 0
  ) {
    events.push("DETACH_TRACK");
  }

  if (
    endAngle !== undefined &&
    (endAngle - thetaFromPsi(scene, candidate.psi)) /
      scene.circularTrack.direction <=
      1e-12
  ) {
    events.push("EXIT_TRACK_END");
  }

  return events;
}
