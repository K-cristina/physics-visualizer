import type { PhysicsScene } from "../scene/types.js";
import { scale, vec } from "./integrator.js";
import { buildEvent, locateEventTime } from "./eventSystem.js";
import {
  circularCheckEvents,
  circularTimeToEvent,
  initializeCircular,
  integrateCircular,
  normalForce,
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
  radialDelta,
} from "./stages/projectile.js";
import type {
  CircularVars,
  EventType,
  PhysicsState,
  ProjectileVars,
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
        checkEvents: (_previousVars, candidateVars) =>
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
        checkEvents: (previousVars, candidateVars) =>
          projectileCheckEvents(
            scene,
            previousVars as ProjectileVars,
            candidateVars as ProjectileVars,
          ),
      };
    default:
      throw new Error(`阶段 ${stage} 没有可用模块`);
  }
}

function nextStageFor(event: EventType): StageName {
  switch (event) {
    case "ENTER_CIRCULAR_TRACK":
    case "RECONTACT_TRACK":
      return "circular";
    case "DETACH_TRACK":
      return "projectile";
    case "EXIT_TRACK_END":
      return "settled";
    case "LANDING":
      return "landed";
  }
}

function prioritize(events: EventType[]): EventType {
  if (events.includes("RECONTACT_TRACK")) return "RECONTACT_TRACK";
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
  while (
    t < maxDuration &&
    state.stage !== "landed" &&
    state.stage !== "settled"
  ) {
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
    let recontactDir: 1 | -1 = 1;

    if (eventType === "DETACH_TRACK") {
      eventStep = locateEventTime(
        {
          integrate: (step) => module.integrate(vars, state, step),
          hasEvent: (result) => {
            const circularVars = result.vars as CircularVars;
            return (
              circularVars.N <= 0 &&
              normalForce(scene, circularVars.v, circularVars.theta) <= 0
            );
          },
        },
        h,
      );
    }

    if (eventType === "RECONTACT_TRACK") {
      eventStep = locateEventTime(
        {
          integrate: (step) => module.integrate(vars, state, step),
          hasEvent: (result) =>
            radialDelta(scene, result.vars as ProjectileVars, (result.vars as ProjectileVars).t) >= 0,
        },
        h,
      );
    }

    const at = module.integrate(vars, state, eventStep);
    const nextStage = nextStageFor(eventType);
    let eventState: PhysicsState = {
      ...at.state,
      time: t + eventStep,
      stage: nextStage,
    };

    if (eventType === "ENTER_CIRCULAR_TRACK") {
      const circularVars = initializeCircular(scene, eventState);
      eventState = {
        ...integrateCircular(scene, circularVars, eventState, 0).state,
        time: t + eventStep,
        stage: "circular",
      };
    }

    if (eventType === "DETACH_TRACK") {
      const projectileVars = initializeProjectile(eventState);
      eventState = {
        ...integrateProjectile(scene, projectileVars, eventState, 0).state,
        time: t + eventStep,
        stage: "projectile",
        forces: {
          gravity: vec(0, -scene.object.mass * scene.gravity),
          normal: vec(0, 0),
        },
      };
    }

    if (eventType === "RECONTACT_TRACK") {
      const { center } = scene.circularTrack;
      const theta = Math.atan2(
        eventState.position.y - center.y,
        eventState.position.x - center.x,
      );
      const tangent = vec(-Math.sin(theta), Math.cos(theta));
      const tangentialVelocity =
        eventState.velocity.x * tangent.x + eventState.velocity.y * tangent.y;
      recontactDir = tangentialVelocity >= 0 ? 1 : -1;

      eventState = {
        ...eventState,
        velocity: scale(tangent, tangentialVelocity),
        acceleration: vec(0, 0),
        stage: "circular",
      };
      const circularVars = initializeCircular(scene, eventState, recontactDir);
      eventState = {
        ...integrateCircular(scene, circularVars, eventState, 0).state,
        time: t + eventStep,
        stage: "circular",
      };
    }

    if (eventType === "EXIT_TRACK_END") {
      eventState = { ...eventState, stage: "settled" };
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
      vars = initializeCircular(scene, state, 1);
    } else if (eventType === "RECONTACT_TRACK") {
      vars = initializeCircular(scene, state, recontactDir);
    } else if (eventType === "DETACH_TRACK") {
      vars = initializeProjectile(state);
    } else {
      break;
    }
  }

  if (state.stage !== "landed" && state.stage !== "settled") {
    throw new Error(`模拟在 ${maxDuration}s 内未结束`);
  }

  return {
    frames,
    events,
    meta: { dt, duration: t, solver: "RK4 + bisection + recontact" },
  };
}
