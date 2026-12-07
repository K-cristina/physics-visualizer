import type { PhysicsScene, Vector2 } from "./types.js";
import { validateScene } from "./validate.js";

export const DEFAULT_PARAMETERS = {
  gravity: 9.8,
  mass: 1,
  inclineLength: 4,
  inclineAngleDeg: 30,
  friction: 0,
  radius: 2,
  centerX: 1,
  centerY: Math.sqrt(3),
  startAngleDeg: -120,
  endAngleDeg: 30,
  direction: 1 as 1 | -1,
  airResistance: false,
  groundY: 0,
  initialSpeed: 0,
  displayEndAngleDeg: 30,
};

export type SceneParameters = typeof DEFAULT_PARAMETERS;

export function deg2rad(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function buildScene(
  overrides: Partial<SceneParameters> = {},
): PhysicsScene {
  const p: SceneParameters = { ...DEFAULT_PARAMETERS, ...overrides };

  const center: Vector2 = { x: p.centerX, y: p.centerY };
  const theta0 = deg2rad(p.startAngleDeg);

  const inclineEnd: Vector2 = {
    x: center.x + p.radius * Math.cos(theta0),
    y: center.y + p.radius * Math.sin(theta0),
  };

  const entryTangent: Vector2 = {
    x: -Math.sin(theta0),
    y: Math.cos(theta0),
  };

  const inclineStart: Vector2 = {
    x: inclineEnd.x - p.inclineLength * entryTangent.x,
    y: inclineEnd.y - p.inclineLength * entryTangent.y,
  };

  const angle = deg2rad(p.inclineAngleDeg);
  const slopeNormal: Vector2 = {
    x: Math.sin(angle),
    y: Math.cos(angle),
  };

  const scene: PhysicsScene = {
    id: "PHYS-001",
    gravity: p.gravity,
    object: { id: "block_001", mass: p.mass },
    incline: { length: p.inclineLength, angle, friction: p.friction },
    circularTrack: {
      radius: p.radius,
      center,
      startAngle: theta0,
      endAngle: deg2rad(p.endAngleDeg),
      direction: p.direction,
    },
    environment: {
      airResistance: p.airResistance,
      groundY: p.groundY,
    },
    initial: { speed: p.initialSpeed },
    derived: {
      inclineStart,
      inclineEnd,
      entryTangent,
      slopeNormal,
      displayEndAngle: deg2rad(p.displayEndAngleDeg),
    },
  };

  validateScene(scene);
  return scene;
}
