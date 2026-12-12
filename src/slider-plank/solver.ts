import { validateSliderPlankConfig } from "./config.js";
import type {
  SliderPlankConfig,
  SliderPlankDerived,
  SliderPlankState,
} from "./types.js";

const TIME_EPS = 1e-9;

export function deriveSliderPlank(config: SliderPlankConfig): SliderPlankDerived {
  validateSliderPlankConfig(config);
  const m = config.blockMassKg;
  const M = config.plankMassKg;
  const mu = config.kineticFrictionCoefficient;
  const g = config.gravityMS2;
  const v0 = config.initialBlockVelocityMS;

  const frictionForceN = mu * m * g;
  const blockAccelerationMS2 = -mu * g;
  const plankAccelerationMS2 = (mu * m * g) / M;
  const relativeAccelerationMS2 = blockAccelerationMS2 - plankAccelerationMS2;
  const commonTimeS = (M * v0) / (mu * g * (M + m));
  const commonVelocityMS = (m * v0) / (M + m);
  const relativeDisplacementM = (M * v0 * v0) / (2 * mu * g * (M + m));

  const blockDisplacementM = v0 * commonTimeS + 0.5 * blockAccelerationMS2 * commonTimeS ** 2;
  const plankDisplacementM = 0.5 * plankAccelerationMS2 * commonTimeS ** 2;
  const initialMomentumKgMS = m * v0 + M * config.initialPlankVelocityMS;
  const finalMomentumKgMS = (m + M) * commonVelocityMS;
  const initialKineticEnergyJ =
    0.5 * m * v0 * v0 + 0.5 * M * config.initialPlankVelocityMS ** 2;
  const finalKineticEnergyJ = 0.5 * (m + M) * commonVelocityMS ** 2;
  const energyDissipatedJ = Math.max(0, initialKineticEnergyJ - finalKineticEnergyJ);
  const frictionWorkJ = frictionForceN * relativeDisplacementM;

  return {
    frictionForceN,
    blockAccelerationMS2,
    plankAccelerationMS2,
    relativeAccelerationMS2,
    commonTimeS,
    commonVelocityMS,
    relativeDisplacementM,
    blockDisplacementM,
    plankDisplacementM,
    initialMomentumKgMS,
    finalMomentumKgMS,
    initialKineticEnergyJ,
    finalKineticEnergyJ,
    energyDissipatedJ,
    frictionWorkJ,
    durationS: commonTimeS,
  };
}

function slidingState(config: SliderPlankConfig, timeS: number): SliderPlankState {
  const derived = deriveSliderPlank(config);
  const t = Math.max(0, Math.min(timeS, derived.commonTimeS));
  const blockVelocityMS = config.initialBlockVelocityMS + derived.blockAccelerationMS2 * t;
  const plankVelocityMS = config.initialPlankVelocityMS + derived.plankAccelerationMS2 * t;
  const blockPositionM = config.initialBlockPositionM + config.initialBlockVelocityMS * t + 0.5 * derived.blockAccelerationMS2 * t * t;
  const plankPositionM = config.initialPlankPositionM + config.initialPlankVelocityMS * t + 0.5 * derived.plankAccelerationMS2 * t * t;
  return {
    timeS: t,
    stage: "sliding",
    blockPositionM,
    blockVelocityMS,
    blockAccelerationMS2: derived.blockAccelerationMS2,
    plankPositionM,
    plankVelocityMS,
    plankAccelerationMS2: derived.plankAccelerationMS2,
    relativePositionM: blockPositionM - plankPositionM,
    relativeVelocityMS: blockVelocityMS - plankVelocityMS,
    relativeAccelerationMS2: derived.relativeAccelerationMS2,
    frictionMagnitudeN: derived.frictionForceN,
    frictionOnBlockN: -derived.frictionForceN,
    frictionOnPlankN: derived.frictionForceN,
    isEventBoundary: false,
  };
}

function commonState(config: SliderPlankConfig, timeS: number): SliderPlankState {
  const derived = deriveSliderPlank(config);
  const t = Math.max(0, Math.min(timeS, derived.commonTimeS));
  const ratio = derived.commonTimeS === 0 ? 0 : t / derived.commonTimeS;
  const blockPositionM = config.initialBlockPositionM + derived.blockDisplacementM * ratio;
  const plankPositionM = config.initialPlankPositionM + derived.plankDisplacementM * ratio;
  return {
    timeS: t,
    stage: config.initialBlockVelocityMS === 0 ? "initial-common" : "common",
    blockPositionM,
    blockVelocityMS: derived.commonVelocityMS,
    blockAccelerationMS2: 0,
    plankPositionM,
    plankVelocityMS: derived.commonVelocityMS,
    plankAccelerationMS2: 0,
    relativePositionM: derived.relativeDisplacementM * ratio,
    relativeVelocityMS: 0,
    relativeAccelerationMS2: 0,
    frictionMagnitudeN: 0,
    frictionOnBlockN: 0,
    frictionOnPlankN: 0,
    isEventBoundary: false,
  };
}

/** 解析状态查询：t < tc 用相对运动；t >= tc 固定为共速终点，绝不继续推进。 */
export function stateAt(config: SliderPlankConfig, timeS: number): SliderPlankState {
  validateSliderPlankConfig(config);
  const derived = deriveSliderPlank(config);
  if (!Number.isFinite(timeS)) throw new Error("查询时间必须是有限数");
  const t = Math.max(config.startTimeS, Math.min(timeS, derived.durationS));

  if (derived.commonTimeS <= TIME_EPS) {
    return { ...commonState(config, 0), timeS: 0 };
  }
  if (t < derived.commonTimeS - TIME_EPS) return slidingState(config, t);

  const state = commonState(config, derived.commonTimeS);
  return { ...state, timeS: derived.commonTimeS, isEventBoundary: true };
}

/** 能量守恒检查：动量守恒，机械能减少量等于摩擦耗散功。 */
export function checkConservation(
  config: SliderPlankConfig,
  toleranceJ = 1e-9,
): { momentumError: number; energyError: number; passed: boolean } {
  const derived = deriveSliderPlank(config);
  const momentumError = Math.abs(derived.finalMomentumKgMS - derived.initialMomentumKgMS);
  const energyError = Math.abs(derived.energyDissipatedJ - derived.frictionWorkJ);
  return {
    momentumError,
    energyError,
    passed: momentumError <= 1e-9 && energyError <= toleranceJ,
  };
}
