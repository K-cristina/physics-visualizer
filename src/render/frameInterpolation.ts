import type { Vector2 } from "../scene/types.js";
import type {
  PhysicsState,
  SimulationFrame,
  SimulationResult,
  StageName,
} from "../physics/types.js";

export interface RenderState {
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

const TIME_EPS = 1e-12;

function copyVector(vector: Vector2): Vector2 {
  return { x: vector.x, y: vector.y };
}

function lerpVector(a: Vector2, b: Vector2, u: number): Vector2 {
  return {
    x: a.x + (b.x - a.x) * u,
    y: a.y + (b.y - a.y) * u,
  };
}

function lerpOptional(
  a: Vector2 | undefined,
  b: Vector2 | undefined,
  u: number,
): Vector2 | undefined {
  if (!a && !b) return undefined;
  return lerpVector(a ?? { x: 0, y: 0 }, b ?? { x: 0, y: 0 }, u);
}

export function snapshotFrame(frame: SimulationFrame): RenderState {
  return {
    time: frame.time,
    position: copyVector(frame.position),
    velocity: copyVector(frame.velocity),
    acceleration: copyVector(frame.acceleration),
    stage: frame.stage,
    forces: {
      gravity: copyVector(frame.forces.gravity),
      normal: frame.forces.normal ? copyVector(frame.forces.normal) : undefined,
      friction: frame.forces.friction
        ? copyVector(frame.forces.friction)
        : undefined,
    },
  };
}

export function frameIndexAt(result: SimulationResult, t: number): number {
  const frames = result.frames;
  let lo = 0;
  let hi = frames.length - 1;
  let answer = 0;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].time <= t + TIME_EPS) {
      answer = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return answer;
}

export function frameAt(result: SimulationResult, t: number): RenderState {
  const index = frameIndexAt(result, t);
  const current = result.frames[index];
  const next = result.frames[index + 1];

  if (!next || Math.abs(current.time - t) <= TIME_EPS) {
    return snapshotFrame(current);
  }

  const u = (t - current.time) / (next.time - current.time);
  return {
    time: t,
    position: lerpVector(current.position, next.position, u),
    velocity: lerpVector(current.velocity, next.velocity, u),
    acceleration: lerpVector(current.acceleration, next.acceleration, u),
    stage: current.stage,
    forces: {
      gravity: lerpVector(current.forces.gravity, next.forces.gravity, u),
      normal: lerpOptional(current.forces.normal, next.forces.normal, u),
      friction: lerpOptional(current.forces.friction, next.forces.friction, u),
    },
  };
}

export function stateFromFrame(frame: PhysicsState): RenderState {
  return {
    time: frame.time,
    position: copyVector(frame.position),
    velocity: copyVector(frame.velocity),
    acceleration: copyVector(frame.acceleration),
    stage: frame.stage,
    forces: {
      gravity: copyVector(frame.forces.gravity),
      normal: frame.forces.normal ? copyVector(frame.forces.normal) : undefined,
      friction: frame.forces.friction
        ? copyVector(frame.forces.friction)
        : undefined,
    },
  };
}
