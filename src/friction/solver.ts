import type {
  ForceVector,
  FrictionDerived,
  FrictionForce,
  FrictionStage,
  FrictionThresholdConfig,
} from "./types.js";
import type { Vector2 } from "../scene/types.js";

export interface FrictionState {
  time: number;
  stage: FrictionStage;
  position: Vector2;
  velocity: Vector2;
  acceleration: Vector2;
  appliedForce: ForceVector;
  frictionForce: FrictionForce;
  normalForce: ForceVector;
  gravityForce: ForceVector;
  normalMagnitude: number;
  appliedForceMagnitude: number;
  frictionMagnitude: number;
}

export function deriveFriction(config: FrictionThresholdConfig): FrictionDerived {
  const normalForce = config.mass * config.gravity;
  const maxStaticFriction = config.staticFrictionCoefficient * normalForce;
  const kineticFriction = config.kineticFrictionCoefficient * normalForce;
  const criticalTime = maxStaticFriction / config.forceGrowthRate;
  return {
    normalForce,
    maxStaticFriction,
    kineticFriction,
    criticalTime,
    criticalPull: config.forceGrowthRate * criticalTime,
    accelerationJustAfterCritical: (maxStaticFriction - kineticFriction) / config.mass,
  };
}

export function pullForce(config: FrictionThresholdConfig, t: number): number {
  return config.forceGrowthRate * t;
}

/**
 * 阶段判定（人工决定 C3）：t=tc 归为 static 侧；t>tc 为 sliding。
 * 规格 6.3 的 t<tc / t=tc / t>tc 三分支语义由此函数与事件帧的
 * slipRightLimit 共同表达。
 */
export function stageAt(config: FrictionThresholdConfig, t: number): FrictionStage {
  const { criticalTime } = deriveFriction(config);
  return t > criticalTime ? "sliding" : "static";
}

/**
 * 解析求解任意时刻的物理状态（规格 2.4 / 2.5）。
 * 使用 t_c 参数化形式，避免 RES-001 中记录的常数笔误。
 * 滑动段公式仅在 t > tc 有效；本函数按 stageAt 分支保证不越界使用。
 */
export function stateAt(config: FrictionThresholdConfig, t: number): FrictionState {
  const derived = deriveFriction(config);
  const tc = derived.criticalTime;
  const F = pullForce(config, t);
  const stage = stageAt(config, t);

  let positionX = config.initialPosition;
  let velocityX = 0;
  let accelerationX = 0;
  let frictionType: FrictionForce["type"] = "static";
  let frictionMagnitude = F;

  if (stage === "sliding") {
    const dt = t - tc;
    accelerationX = (config.forceGrowthRate * t - derived.kineticFriction) / config.mass;
    velocityX =
      (config.forceGrowthRate / (2 * config.mass)) * (t * t - tc * tc) -
      config.kineticFrictionCoefficient * config.gravity * dt;
    const displacement =
      (config.forceGrowthRate / (6 * config.mass)) * (t * t * t - tc * tc * tc) -
      ((config.forceGrowthRate * tc * tc) / (2 * config.mass)) * dt -
      (config.kineticFrictionCoefficient * config.gravity * dt * dt) / 2;
    positionX = config.initialPosition + displacement;
    frictionType = "kinetic";
    frictionMagnitude = derived.kineticFriction;
  }

  // 摩擦力方向与相对滑动趋势相反：本案例拉力向右，摩擦力向左（-x）。
  const frictionVector: ForceVector = { x: -frictionMagnitude, y: 0 };
  const appliedForce: ForceVector = { x: F, y: 0 };
  const normalForce: ForceVector = { x: 0, y: derived.normalForce };
  const gravityForce: ForceVector = { x: 0, y: -config.mass * config.gravity };

  return {
    time: t,
    stage,
    position: { x: positionX, y: 0 },
    velocity: { x: velocityX + config.initialVelocity, y: 0 },
    acceleration: { x: accelerationX, y: 0 },
    appliedForce,
    frictionForce: { type: frictionType, vector: frictionVector, magnitude: frictionMagnitude },
    normalForce,
    gravityForce,
    normalMagnitude: derived.normalForce,
    appliedForceMagnitude: F,
    frictionMagnitude,
  };
}

/**
 * 临界点滑动侧（右极限）状态。
 * 由解析式在 tc 处取极限：位置/速度连续（均为 0），
 * 摩擦力跳变为 f_k，加速度跳变为 a(tc+) = (μs-μk)g。
 * 不依赖 Math.nextUp（Node 22 未提供）。
 */
export function slipRightState(config: FrictionThresholdConfig): FrictionState {
  const derived = deriveFriction(config);
  const tc = derived.criticalTime;
  const frictionMagnitude = derived.kineticFriction;
  return {
    time: tc,
    stage: "sliding",
    position: { x: config.initialPosition, y: 0 },
    velocity: { x: config.initialVelocity, y: 0 },
    acceleration: { x: derived.accelerationJustAfterCritical, y: 0 },
    appliedForce: { x: derived.criticalPull, y: 0 },
    frictionForce: {
      type: "kinetic",
      vector: { x: -frictionMagnitude, y: 0 },
      magnitude: frictionMagnitude,
    },
    normalForce: { x: 0, y: derived.normalForce },
    gravityForce: { x: 0, y: -config.mass * config.gravity },
    normalMagnitude: derived.normalForce,
    appliedForceMagnitude: derived.criticalPull,
    frictionMagnitude,
  };
}
