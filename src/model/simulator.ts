import type { PhysicsScene } from "../scene/types.js";
import type {
  EventType,
  SimulationOptions,
  SimulationResult,
  StageName,
} from "../physics/types.js";
import {
  legacySceneToModelConfig,
  legacyStateToModelState,
  modelStateToLegacyState,
} from "./adapters.js";
import {
  buildEvent,
  createEventProbe,
  estimateEventTime,
  eventShouldTrigger,
  locateEventTime,
} from "./eventSystem.js";
import { createEventRegistry } from "./events.js";
import { createMotionRegistry } from "./motions.js";
import type {
  ModelContext,
  ModelEventModel,
  ModelGeometryDef,
  ModelPhysicsState,
  ModelSceneConfig,
  ModelSimulationEvent,
  ModelSimulationResult,
  ModelStatePatch,
} from "./types.js";

const SOLVER_NAME = "RK4 + bisection + recontact";

function isTerminalStage(config: ModelSceneConfig, stageId: string): boolean {
  return (
    config.stageGraph.find((stage) => stage.id === stageId)?.terminal === true
  );
}

/**
 * 按初始阶段的运动模型生成初始状态。
 * 配置级入口走 `motion.initialize`，避免依赖斜面几何做特判；
 * legacy 入口传入自定义构造器以保持 PHYS-001 的初始值逐字节不变。
 *
 * 初始化后再用运动模型以 h=0 走一步，让初始帧带上与后续帧一致的受力记录
 * （斜面阶段因此包含 N 与 f），否则 t=0 时受力箭头会缺项。
 */
function buildInitialState(
  config: ModelSceneConfig,
  motions: ReturnType<typeof createMotionRegistry>,
  build: (config: ModelSceneConfig) => ModelPhysicsState,
): ModelPhysicsState {
  const base = build(config);
  const motion = motions.forStage(config.initial.stageId);
  const q = motion.initialize(base, config);
  const geometry = Object.fromEntries(
    config.geometry.map((item) => [item.id, item]),
  ) as Record<string, ModelGeometryDef>;
  const ctx = makeContext({ ...base, q }, config, geometry);
  return { ...motion.integrate(q, ctx, 0).state, time: 0 };
}

function cloneState(state: ModelPhysicsState): ModelPhysicsState {
  return {
    time: state.time,
    body: {
      ...state.body,
      position: { ...state.body.position },
      velocity: { ...state.body.velocity },
      acceleration: { ...state.body.acceleration },
    },
    stageId: state.stageId,
    q: { ...state.q },
    activeConstraints: [...state.activeConstraints],
    forces: Object.fromEntries(
      Object.entries(state.forces).map(([key, value]) => [key, { ...value }]),
    ),
    scalars: { ...state.scalars },
    ...(state.bodies
      ? {
          bodies: Object.fromEntries(
            Object.entries(state.bodies).map(([id, body]) => [
              id,
              {
                ...body,
                position: { ...body.position },
                velocity: { ...body.velocity },
                acceleration: { ...body.acceleration },
              },
            ]),
          ),
        }
      : {}),
  };
}

export function applyModelPatch(
  state: ModelPhysicsState,
  patch: ModelStatePatch,
): ModelPhysicsState {
  const next = cloneState(state);
  const target =
    (patch.bodyId ? next.bodies?.[patch.bodyId] : undefined) ?? next.body;
  if (patch.position) target.position = { ...patch.position };
  if (patch.velocity) target.velocity = { ...patch.velocity };
  if (target !== next.body && target.id === next.body.id) {
    next.body = {
      ...target,
      position: { ...target.position },
      velocity: { ...target.velocity },
      acceleration: { ...target.acceleration },
    };
  }
  if (patch.bodyPatches && next.bodies) {
    for (const [id, bodyPatch] of Object.entries(patch.bodyPatches)) {
      const body = next.bodies[id];
      if (!body) continue;
      if (bodyPatch.position) body.position = { ...bodyPatch.position };
      if (bodyPatch.velocity) body.velocity = { ...bodyPatch.velocity };
      if (bodyPatch.acceleration) body.acceleration = { ...bodyPatch.acceleration };
      if (body.id === next.body.id) {
        next.body = {
          ...body,
          position: { ...body.position },
          velocity: { ...body.velocity },
          acceleration: { ...body.acceleration },
        };
      }
    }
  }
  if (patch.q) next.q = { ...next.q, ...patch.q };
  if (patch.stageId) next.stageId = patch.stageId;
  if (patch.scalars) next.scalars = { ...next.scalars, ...patch.scalars };
  if (patch.forces) {
    next.forces = { ...next.forces, ...patch.forces };
  }
  if (patch.activeConstraints) {
    for (const id of patch.activeConstraints.deactivate ?? []) {
      next.activeConstraints = next.activeConstraints.filter((item) => item !== id);
    }
    for (const id of patch.activeConstraints.activate ?? []) {
      if (!next.activeConstraints.includes(id)) next.activeConstraints.push(id);
    }
  }
  return next;
}

function makeContext(
  state: ModelPhysicsState,
  scene: ModelSceneConfig,
  geometry: Record<string, ModelGeometryDef>,
  previous?: { state: ModelPhysicsState; q: Record<string, number> },
): ModelContext {
  return {
    time: state.time,
    state,
    scene,
    q: state.q,
    geometry,
    previous,
  };
}

function initialModelState(scene: ModelSceneConfig): ModelPhysicsState {
  const body = scene.initial.body;
  const line = scene.geometry.find((g) => g.kind === "line");
  if (!line || line.kind !== "line") throw new Error("场景缺少斜面几何");

  const speed =
    body.velocity.x * line.tangent.x + body.velocity.y * line.tangent.y;
  const mass = body.mass;
  const gravity = scene.environment.gravity;
  const normalMagnitude = mass * gravity * line.tangent.x;

  return {
    time: 0,
    body: {
      ...body,
      position: { ...body.position },
      velocity: { ...body.velocity },
      acceleration: { x: 0, y: 0 },
    },
    stageId: scene.initial.stageId,
    q: { ...scene.initial.q, v: speed },
    activeConstraints: [...scene.initial.activeConstraints],
    forces: {
      gravity: { x: 0, y: -mass * gravity },
      normal: {
        x: line.normal.x * normalMagnitude,
        y: line.normal.y * normalMagnitude,
      },
      friction: { x: 0, y: 0 },
    },
    scalars: {},
  };
}

function prioritize(events: ModelEventModel[]): ModelEventModel {
  return events.reduce((best, event) =>
    event.priority > best.priority ? event : best,
  );
}

function simulateConfig(
  config: ModelSceneConfig,
  options: SimulationOptions,
  makeInitial: (
    config: ModelSceneConfig,
    motions: ReturnType<typeof createMotionRegistry>,
  ) => ModelPhysicsState,
): ModelSimulationResult {
  const dt = options.dt ?? 0.001;
  const maxDuration = options.maxDuration ?? 20;
  const geometry = Object.fromEntries(
    config.geometry.map((item) => [item.id, item]),
  ) as Record<string, (typeof config.geometry)[number]>;
  const motions = createMotionRegistry(config);
  const events = createEventRegistry(config.events);

  let state = makeInitial(config, motions);
  const frames: ModelPhysicsState[] = [cloneState(state)];
  const modelEvents: ModelSimulationEvent[] = [];
  let t = 0;
  let iterations = 0;

  while (
    t < maxDuration &&
    !isTerminalStage(config, state.stageId)
  ) {
    iterations += 1;
    if (iterations > 1_000_000) {
      throw new Error("模拟迭代次数超限，请检查场景参数");
    }

    const motion = motions.forStage(state.stageId);
    const ctx = makeContext(state, config, geometry);
    const stageEvents = events.forStage(state.stageId);
    const safeTime = stageEvents.reduce(
      (value, event) => Math.min(value, estimateEventTime(event, ctx)),
      Number.POSITIVE_INFINITY,
    );
    const h = Math.max(0, Math.min(dt, safeTime));
    if (!Number.isFinite(h)) throw new Error("事件时间为无穷大，无法推进");

    const previous = { state: cloneState(state), q: { ...state.q } };
    const candidate = motion.integrate(state.q, ctx, h);
    const candidateCtx = makeContext(candidate.state, config, geometry, previous);
    const detected = stageEvents.filter((event) =>
      eventShouldTrigger(event, candidateCtx),
    );

    if (detected.length === 0) {
      state = cloneState({ ...candidate.state, time: t + h });
      frames.push(cloneState(state));
      t += h;
      continue;
    }

    const event = prioritize(detected);
    let eventStep = h;
    if (event.locateCondition) {
      const locateCondition = event.locateCondition;
      const probe = createEventProbe(
        (step) => motion.integrate(state.q, ctx, step),
        (result) => {
          const resultCtx = makeContext(result.state, config, geometry, previous);
          return locateCondition(resultCtx, previous);
        },
      );
      eventStep = locateEventTime(probe, h);
    }

    const at = motion.integrate(state.q, ctx, eventStep);
    const atCtx = makeContext(at.state, config, geometry, previous);
    const patch = event.action(atCtx);
    let eventState = applyModelPatch(at.state, patch);
    let nextQ = { ...at.q, ...(patch.q ?? {}) };

    if (event.rebuildNextStage) {
      const nextMotion = motions.forStage(eventState.stageId);
      const transitionQ = nextMotion.initialize(eventState, config);
      const nextCtx = makeContext(eventState, config, geometry);
      const rebuilt = nextMotion.integrate(transitionQ, nextCtx, 0).state;
      eventState = {
        ...rebuilt,
        time: t + eventStep,
        stageId: eventState.stageId,
      };
      if (patch.forces) {
        eventState.forces = { ...eventState.forces, ...patch.forces };
      }
      nextQ = nextMotion.initialize(eventState, config);
    }

    eventState = cloneState({ ...eventState, time: t + eventStep });
    frames.push(cloneState(eventState));
    modelEvents.push(buildEvent(event, state, eventState, modelEvents.length));
    t += eventStep;
    state = eventState;
    state.q = nextQ;

    if (patch.terminate || isTerminalStage(config, state.stageId)) break;
  }

  if (!isTerminalStage(config, state.stageId)) {
    throw new Error(`模拟在 ${maxDuration}s 内未结束`);
  }

  return {
    frames,
    events: modelEvents,
    meta: {
      dt,
      duration: t,
      solver: SOLVER_NAME,
      tolerance: { frameTime: 1e-12, eventDomain: 1e-9 },
    },
  };
}

/** legacy 入口：保持 PHYS-001 的初始状态构造方式不变 */
export function runModelSimulation(
  scene: PhysicsScene,
  options: SimulationOptions = {},
): ModelSimulationResult {
  const config = legacySceneToModelConfig(scene);
  return simulateConfig(config, options, (cfg) => initialModelState(cfg));
}

/**
 * 配置级入口：直接执行任意 ModelSceneConfig（如 Builder 产物）。
 * 初始状态由初始阶段的运动模型初始化，不依赖斜面几何。
 */
export function runModelConfigSimulation(
  config: ModelSceneConfig,
  options: SimulationOptions = {},
): ModelSimulationResult {
  return simulateConfig(config, options, (cfg, motions) =>
    buildInitialState(cfg, motions, (target) => {
      const body = target.initial.body;
      return {
        time: 0,
        body: {
          ...body,
          position: { ...body.position },
          velocity: { ...body.velocity },
          acceleration: { ...body.acceleration },
        },
        stageId: target.initial.stageId,
        q: { ...target.initial.q },
        activeConstraints: [...target.initial.activeConstraints],
        forces: {
          gravity: {
            x: 0,
            y: -body.mass * target.environment.gravity,
          },
        },
        scalars: {},
        ...(target.bodies.length > 1
          ? {
              bodies: Object.fromEntries(
                target.bodies.map((item) => [
                  item.id,
                  {
                    ...item,
                    position: { ...item.position },
                    velocity: { ...item.velocity },
                    acceleration: { ...item.acceleration },
                  },
                ]),
              ),
            }
          : {}),
      };
    }),
  );
}

function toLegacyResult(result: ModelSimulationResult): SimulationResult {
  return {
    frames: result.frames.map(modelStateToLegacyState),
    events: result.events.map((event) => ({
      id: event.id,
      type: event.type as EventType,
      time: event.time,
      position: { ...event.position },
      velocity: { ...event.velocity },
      previousStage: event.previousStage as StageName,
      nextStage: event.nextStage as StageName,
    })),
    meta: {
      dt: result.meta.dt,
      duration: result.meta.duration,
      solver: result.meta.solver,
    },
  };
}

export function simulateModel(
  scene: PhysicsScene,
  options: SimulationOptions = {},
): SimulationResult {
  return toLegacyResult(runModelSimulation(scene, options));
}
