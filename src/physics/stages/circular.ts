import type { PhysicsScene } from "../../scene/types.js";
import type {
  CircularVars,
  EventType,
  PhysicsState,
  StepResult,
} from "../types.js";
import { add, rk4Step, scale, vec } from "../integrator.js";

export function normalForce(scene: PhysicsScene, v: number, theta: number): number {
  const { radius } = scene.circularTrack;
  return scene.object.mass * ((v * v) / radius - scene.gravity * Math.sin(theta));
}

export function initializeCircular(
  scene: PhysicsScene,
  state: PhysicsState,
  forcedDirection?: 1 | -1,
): CircularVars {
  const { center, radius } = scene.circularTrack;
  const theta = Math.atan2(
    state.position.y - center.y,
    state.position.x - center.x,
  );
  const baseTangent = vec(-Math.sin(theta), Math.cos(theta));
  const dot =
    state.velocity.x * baseTangent.x + state.velocity.y * baseTangent.y;
  const dir: 1 | -1 = forcedDirection ?? (dot >= 0 ? 1 : -1);
  const v = Math.abs(dot);
  return { theta, v, dir, N: normalForce(scene, v, theta) };
}

export function integrateCircular(
  scene: PhysicsScene,
  vars: CircularVars,
  state: PhysicsState,
  h: number,
): StepResult {
  const { radius } = scene.circularTrack;
  const { gravity, object } = scene;

  const [theta, v] = rk4Step([vars.theta, vars.v], h, (value) => [
    (vars.dir * value[1]) / radius,
    vars.dir * (-gravity * Math.cos(value[0])),
  ]);

  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const position = add(
    scene.circularTrack.center,
    vec(radius * cos, radius * sin),
  );
  const tangent = scale(vec(-sin, cos), vars.dir);
  const inward = vec(-cos, -sin);
  const velocity = scale(tangent, v);
  const tangentialAcceleration = vars.dir * (-gravity * cos);
  const acceleration = add(
    scale(tangent, tangentialAcceleration),
    scale(inward, (v * v) / radius),
  );
  const N = normalForce(scene, v, theta);

  return {
    vars: { theta, v, dir: vars.dir, N },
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
  const { startAngle, endAngle, radius } = scene.circularTrack;
  if (vars.v <= 1e-12) return Number.POSITIVE_INFINITY;

  if (vars.dir === 1) {
    if (endAngle === undefined) return Number.POSITIVE_INFINITY;
    const remaining = endAngle - vars.theta;
    return remaining <= 0 ? 0 : (remaining * radius) / vars.v;
  }

  const remaining = vars.theta - startAngle;
  return remaining <= 0 ? 0 : (remaining * radius) / vars.v;
}

export function circularCheckEvents(
  scene: PhysicsScene,
  previous: CircularVars,
  candidate: CircularVars,
): EventType[] {
  const events: EventType[] = [];
  const { startAngle, endAngle } = scene.circularTrack;

  if (
    previous.dir === 1 &&
    previous.N > 0 &&
    candidate.N <= 0 &&
    Math.sin(candidate.theta) > 0
  ) {
    events.push("DETACH_TRACK");
  }

  if (
    (candidate.dir === 1 &&
      endAngle !== undefined &&
      candidate.theta >= endAngle - 1e-12) ||
    (candidate.dir === -1 && candidate.theta <= startAngle + 1e-12)
  ) {
    events.push("EXIT_TRACK_END");
  }

  return events;
}
