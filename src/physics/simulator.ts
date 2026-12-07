import type { PhysicsScene } from "../scene/types.js";
import { scale, vec } from "./integrator.js";
import { buildEvent, locateEventTime } from "./eventSystem.js";
import {
  circularCheckEvents,
  circularTimeToEvent,
  initializeCircular,
  integrateCircular,
  normalForce,
  thetaFromPsi,
} from "./stages/circular.js";
import {
  inclineCheckEvents,
  inclineTimeToEvent,
  initializeIncline,
  integrateIncline,
} from "./stages/incline.js";
import {
  initializeProjectile,
  integrateProjectile,
  projectileCheckEvents,
  projectileTimeToEvent,
} from "./stages/projectile.js";
import type {
  EventType,
  PhysicsState,
  SimulationOptions,
  SimulationResult,
  StageName,
  StageVars,
  StepResult,
} from "./types.js";

function cloneState(state: PhysicsState): PhysicsState {
  return {
    ...state,
    position: { ...state.position },
    velocity: { ...state.velocity },
    acceleration: { ...state.acceleration },
    forces: {
      gravity: { ...state.forces.gravity },
      normal: state.forces.normal ? { ...state.forces.normal } : undefined,
      friction: state.forces.friction ? { ...state.forces.friction } : undefined,
    },
  };
}

export function initialState(scene: PhysicsScene): PhysicsState {
  const { object, gravity, derived } = scene;
  return {
    time: 0,
    position: { ...derived.inclineStart },
    velocity: scale(derived.entryTangent, scene.initial.speed),
    acceleration: vec(0, 0),
    stage: "incline",
    forces: {
      gravity: vec(0, -object.mass * gravity),
      normal: scale(
        derived.slopeNormal,
        object.mass * gravity * Math.cos(scene.incline.angle),
      ),
      friction: vec(0, 0),
    },
  };
}

interface StageModule {
  initialize(state: PhysicsState): StageVars;
  integrate(vars: StageVars, state: PhysicsState, h: number): StepResult;
  timeToEvent(vars: StageVars, state: PhysicsState): number;
  checkEvents(
    previousVars: StageVars,
    candidateVars: StepResult["vars"],
    candidateState: PhysicsState,
  ): EventType[];
}

function moduleFor(scene: PhysicsScene, stage: StageName): StageModule {
  switch (stage) {
    case "incline":
      return {
        initialize: (state) => initializeIncline(scene, state),
        integrate: (vars, state, h) =>
          integrateIncline(scene, vars as never, state, h),
        timeToEvent: (vars) => inclineTimeToEvent(scene, vars as never),
        checkEvents: (previousVars, candidateVars) =>
          inclineCheckEvents(scene, candidateVars as never),
      };
    case "circular":
      return {
        initialize: (state) => initializeCircular(scene, state),
        integrate: (vars, state, h) =>
          integrateCircular(scene, vars as never, state, h),
        timeToEvent: (vars) => circularTimeToEvent(scene, vars as never),
        checkEvents: (previousVars, candidateVars) =>
          circularCheckEvents(scene, previousVars as never, candidateVars as never),
      };
    case "projectile":
      return {
        initialize: (state) => initializeProjectile(state),
        integrate: (vars, state, h) =>
          integrateProjectile(scene, vars as never, state, h),
        timeToEvent: (vars) => projectileTimeToEvent(scene, vars as never),
        checkEvents: (_previousVars, candidateVars) =>
          projectileCheckEvents(scene, candidateVars as never),
      };
    default:
      throw new Error(`阶段 ${stage} 没有可用模块`);
  }
}

function nextStageFor(event: EventType): StageName {
  switch (event) {
    case "ENTER_CIRCULAR_TRACK":
      return "circular";
    case "DETACH_TRACK":
    case "EXIT_TRACK_END":
      return "projectile";
    case "LANDING":
      return "landed";
  }
}

function prioritize(events: EventType[]): EventType {
  if (events.includes("DETACH_TRACK")) return "DETACH_TRACK";
  if (events.includes("LANDING")) return "LANDING";
  return events[0];
}

export function simulate(
  scene: PhysicsScene,
  options: SimulationOptions = {},
): SimulationResult {
  const dt = options.dt ?? 0.001;
  const maxDuration = options.maxDuration ?? 20;
  const frames: PhysicsState[] = [];
  const events: SimulationResult["events"] = [];

  let t = 0;
  let state = initialState(scene);
  let vars: StageVars = initializeIncline(scene, state);
  frames.push(cloneState(state));

  let iterations = 0;
  while (t < maxDuration && state.stage !== "landed") {
    iterations += 1;
    if (iterations > 1_000_000) {
      throw new Error("模拟迭代次数超限，请检查场景参数");
    }

    const module = moduleFor(scene, state.stage);
    const safeTime = module.timeToEvent(vars, state);
    const h = Math.max(0, Math.min(dt, safeTime));
    if (!Number.isFinite(h)) {
      throw new Error("事件时间为无穷大，无法推进");
    }

    const candidate = module.integrate(vars, state, h);
    const detected = module.checkEvents(vars, candidate.vars, candidate.state);

    if (detected.length === 0) {
      state = cloneState({ ...candidate.state, time: t + h });
      vars = candidate.vars;
      t += h;
      frames.push(cloneState(state));
      continue;
    }

    const eventType = prioritize(detected);
    let eventStep = h;

    if (eventType === "DETACH_TRACK") {
      eventStep = locateEventTime(
        {
          integrate: (step) => module.integrate(vars, state, step),
          hasEvent: (result) => {
            const circularVars = result.vars as {
              psi: number;
              v: number;
              N: number;
            };
            return (
              circularVars.N <= 0 &&
              normalForce(
                scene,
                circularVars.v,
                thetaFromPsi(scene, circularVars.psi),
              ) <= 0
            );
          },
        },
        h,
      );
    }

    const at = module.integrate(vars, state, eventStep);
    const nextStage = nextStageFor(eventType);
    let eventState: PhysicsState = { ...at.state, time: t + eventStep, stage: nextStage };

    if (eventType === "ENTER_CIRCULAR_TRACK") {
      const circularVars = initializeCircular(scene, eventState);
      eventState = {
        ...integrateCircular(scene, circularVars, eventState, 0).state,
        time: t + eventStep,
        stage: "circular",
      };
    }

    if (eventType === "DETACH_TRACK" || eventType === "EXIT_TRACK_END") {
      const projectileVars = initializeProjectile(eventState);
      eventState = {
        ...integrateProjectile(scene, projectileVars, eventState, 0).state,
        time: t + eventStep,
        stage: nextStage,
        forces: {
          gravity: vec(0, -scene.object.mass * scene.gravity),
          normal: vec(0, 0),
        },
      };
    }
    if (eventType === "LANDING") {
      eventState = {
        ...eventState,
        position: { x: eventState.position.x, y: scene.environment.groundY },
      };
    }

    frames.push(cloneState(eventState));
    events.push(buildEvent(eventType, state, eventState, nextStage, events.length));

    t += eventStep;
    state = cloneState(eventState);

    if (eventType === "ENTER_CIRCULAR_TRACK") {
      vars = initializeCircular(scene, state);
    } else if (eventType === "LANDING") {
      break;
    } else {
      vars = initializeProjectile(state);
    }
  }

  if (state.stage !== "landed") {
    throw new Error(`模拟在 ${maxDuration}s 内未落地`);
  }

  return {
    frames,
    events,
    meta: { dt, duration: t, solver: "RK4 + bisection" },
  };
}
