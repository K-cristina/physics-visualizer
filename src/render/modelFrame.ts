/**
 * ModelSimulationResult 的帧插值
 *
 * 与 legacy `frameInterpolation` 保持同样的语义（线性插值、事件时刻精确命中），
 * 但输入输出都用统一模型结构，不经过旧 PhysicsState。
 */
import type { ModelPhysicsState, ModelSimulationResult, ModelVec2 } from "../model/types.js";

export interface ModelRenderState {
  time: number;
  position: ModelVec2;
  velocity: ModelVec2;
  acceleration: ModelVec2;
  stageId: string;
  forces: Record<string, ModelVec2>;
  scalars: Record<string, number>;
}

const TIME_EPS = 1e-12;

function copy(v: ModelVec2): ModelVec2 {
  return { x: v.x, y: v.y };
}

function lerp(a: ModelVec2, b: ModelVec2, u: number): ModelVec2 {
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
}

function lerpMap(
  a: Record<string, ModelVec2>,
  b: Record<string, ModelVec2>,
  u: number,
): Record<string, ModelVec2> {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  const result: Record<string, ModelVec2> = {};
  for (const key of keys) {
    const from = a[key] ?? { x: 0, y: 0 };
    const to = b[key] ?? { x: 0, y: 0 };
    result[key] = lerp(from, to, u);
  }
  return result;
}

export function snapshotModelFrame(frame: ModelPhysicsState): ModelRenderState {
  return {
    time: frame.time,
    position: copy(frame.body.position),
    velocity: copy(frame.body.velocity),
    acceleration: copy(frame.body.acceleration),
    stageId: frame.stageId,
    forces: Object.fromEntries(
      Object.entries(frame.forces).map(([key, value]) => [key, copy(value)]),
    ),
    scalars: { ...frame.scalars },
  };
}

export function modelFrameIndexAt(result: ModelSimulationResult, t: number): number {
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

export function modelFrameAt(result: ModelSimulationResult, t: number): ModelRenderState {
  const index = modelFrameIndexAt(result, t);
  const current = result.frames[index];
  const next = result.frames[index + 1];

  if (!next || Math.abs(current.time - t) <= TIME_EPS) {
    return snapshotModelFrame(current);
  }

  const u = (t - current.time) / (next.time - current.time);
  return {
    time: t,
    position: lerp(current.body.position, next.body.position, u),
    velocity: lerp(current.body.velocity, next.body.velocity, u),
    acceleration: lerp(current.body.acceleration, next.body.acceleration, u),
    stageId: current.stageId,
    forces: lerpMap(current.forces, next.forces, u),
    scalars: { ...current.scalars },
  };
}

export function modelDuration(result: ModelSimulationResult): number {
  return result.frames[result.frames.length - 1].time;
}
