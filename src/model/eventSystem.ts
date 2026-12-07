import type {
  ModelContext,
  ModelEventModel,
  ModelEventProbe,
  ModelPhysicsState,
  ModelSimulationEvent,
  ModelStepResult,
} from "./types.js";

export function createEventProbe(
  integrate: (h: number) => ModelStepResult,
  hasEvent: (result: ModelStepResult) => boolean,
): ModelEventProbe {
  return { integrate, hasEvent };
}

export function locateEventTime(
  probe: ModelEventProbe,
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

export function eventShouldTrigger(
  event: ModelEventModel,
  ctx: ModelContext,
): boolean {
  return event.guard(ctx) && event.condition(ctx);
}

export function estimateEventTime(
  event: ModelEventModel,
  ctx: ModelContext,
): number {
  return event.estimateTime ? event.estimateTime(ctx) : Number.POSITIVE_INFINITY;
}

export function buildEvent(
  event: Pick<ModelEventModel, "id" | "type">,
  before: ModelPhysicsState,
  at: ModelPhysicsState,
  index: number,
): ModelSimulationEvent {
  return {
    id: `${event.type}_${index}`,
    type: event.type,
    time: at.time,
    position: { ...at.body.position },
    velocity: { ...at.body.velocity },
    previousStage: before.stageId,
    nextStage: at.stageId,
  };
}
