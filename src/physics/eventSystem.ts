import type {
  EventType,
  PhysicsState,
  SimulationEvent,
  StageName,
  StepResult,
} from "./types.js";

export interface EventProbe {
  integrate(h: number): StepResult;
  hasEvent(result: StepResult): boolean;
}

export function locateEventTime(
  probe: EventProbe,
  h: number,
  iterations = 48,
): number {
  let lo = 0;
  let hi = h;

  if (!probe.hasEvent(probe.integrate(h))) return h;

  for (let i = 0; i < iterations; i += 1) {
    const mid = (lo + hi) / 2;
    if (probe.hasEvent(probe.integrate(mid))) {
      hi = mid;
    } else {
      lo = mid;
    }
  }

  return (lo + hi) / 2;
}

export function buildEvent(
  type: EventType,
  before: PhysicsState,
  at: PhysicsState,
  nextStage: StageName,
  index: number,
): SimulationEvent {
  return {
    id: `${type}_${index}`,
    type,
    time: at.time,
    position: { ...at.position },
    velocity: { ...at.velocity },
    previousStage: before.stage,
    nextStage,
  };
}
