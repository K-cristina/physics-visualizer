/**
 * legacy 仿真入口：兼容旧 PhysicsScene 链路（PHYS-001 golden 走这里）。
 *
 * 这一层是"兼容尾"：它把旧场景/旧状态形状桥接到内核 ModelSceneConfig，
 * 再调用内核 simulateConfig。内核 src/model/ 不依赖本目录。
 * 核心积分逻辑逐字保留，确保 PHYS-001 golden 逐字节不变。
 */
import type { PhysicsScene } from "../scene/types.js";
import {
  simulateConfig,
} from "../model/simulator.js";
import type { ModelSimulationOptions } from "../model/types.js";
import type {
  EventType,
  PhysicsState,
  SimulationOptions,
  SimulationResult,
  StageName,
} from "./types.js";
import { scale, vec } from "./integrator.js";
import {
  legacySceneToModelConfig,
  modelStateToLegacyState,
} from "./adapters.js";
import type {
  ModelPhysicsState,
  ModelSceneConfig,
  ModelSimulationResult,
} from "../model/types.js";

/** 旧入口的初始状态构造（PHYS-001 原样）。 */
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

/**
 * 保持 PHYS-001 的初始状态构造方式不变：从斜面几何派生 q.v 与法向力。
 * 这是 legacy 专用的构造器，不再放在内核 simulator.ts。
 */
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

/** legacy 入口：保持 PHYS-001 的初始状态构造方式不变。 */
export function runModelSimulation(
  scene: PhysicsScene,
  options: ModelSimulationOptions = {},
): ModelSimulationResult {
  const config = legacySceneToModelConfig(scene);
  return simulateConfig(config, options, (cfg) => initialModelState(cfg));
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

/** 原 physics/simulator.ts 的兼容门面。 */
export function simulate(
  scene: PhysicsScene,
  options: SimulationOptions = {},
): SimulationResult {
  return simulateModel(scene, options);
}
