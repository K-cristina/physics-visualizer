import type { PhysicsScene } from "../../scene/types.js";
import type {
  EventType,
  PhysicsState,
  ProjectileVars,
  StepResult,
} from "../types.js";
import { vec } from "../integrator.js";

export function landingTime(scene: PhysicsScene, vars: ProjectileVars): number {
  const { gravity, environment } = scene;
  const height = vars.y0 - environment.groundY;
  const discriminant = vars.vy0 * vars.vy0 + 2 * gravity * height;
  if (discriminant < 0) return Number.POSITIVE_INFINITY;
  return (vars.vy0 + Math.sqrt(discriminant)) / gravity;
}

export function initializeProjectile(
  state: PhysicsState,
): ProjectileVars {
  return {
    t: 0,
    x0: state.position.x,
    y0: state.position.y,
    vx0: state.velocity.x,
    vy0: state.velocity.y,
  };
}

export function integrateProjectile(
  scene: PhysicsScene,
  vars: ProjectileVars,
  state: PhysicsState,
  h: number,
): StepResult {
  const t = vars.t + h;
  const { gravity, object } = scene;
  const x = vars.x0 + vars.vx0 * t;
  const y = vars.y0 + vars.vy0 * t - 0.5 * gravity * t * t;
  const vx = vars.vx0;
  const vy = vars.vy0 - gravity * t;

  return {
    vars: { ...vars, t },
    state: {
      ...state,
      position: vec(x, y),
      velocity: vec(vx, vy),
      acceleration: vec(0, -gravity),
      stage: "projectile",
      forces: { gravity: vec(0, -object.mass * gravity) },
    },
  };
}

export function projectileTimeToEvent(
  scene: PhysicsScene,
  vars: ProjectileVars,
): number {
  return landingTime(scene, vars) - vars.t;
}

export function projectileCheckEvents(
  scene: PhysicsScene,
  vars: ProjectileVars,
): EventType[] {
  const tLand = landingTime(scene, vars);
  return Number.isFinite(tLand) && vars.t >= tLand - 1e-12
    ? ["LANDING"]
    : [];
}
