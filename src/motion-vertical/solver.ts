import { validateMotionVerticalConfig } from "./config.js";
import { clampToRange, nearlyEqual, sameTime, valueTolerance } from "./numeric.js";
import type {
  MotionVerticalConfig,
  MotionVerticalDerived,
  MotionVerticalPhase,
  MotionVerticalState,
} from "./types.js";

export function heightAt(config: MotionVerticalConfig, timeS: number): number {
  return (
    config.initialHeightM +
    config.initialVelocityMS * timeS -
    0.5 * config.gravityMS2 * timeS * timeS
  );
}

export function velocityAt(config: MotionVerticalConfig, timeS: number): number {
  return config.initialVelocityMS - config.gravityMS2 * timeS;
}

export function accelerationAt(config: MotionVerticalConfig): number {
  return -config.gravityMS2;
}

/** 地面到达时间：自由落体取正平方根，上抛取二次方程正根。 */
export function terminalTimeS(config: MotionVerticalConfig): number {
  validateMotionVerticalConfig(config);
  const heightDifference = config.initialHeightM - config.groundHeightM;
  let terminal: number;

  if (config.scene === "FREE_FALL") {
    const discriminant = (2 * heightDifference) / config.gravityMS2;
    if (!Number.isFinite(discriminant) || discriminant <= 0) {
      throw new Error("地面终止时间必须有限且为正；当前参数超出数值范围");
    }
    terminal = Math.sqrt(discriminant);
  } else {
    const discriminant =
      config.initialVelocityMS * config.initialVelocityMS +
      2 * config.gravityMS2 * heightDifference;
    if (!Number.isFinite(discriminant) || discriminant < 0) {
      throw new Error("竖直上抛地面方程无实根；当前参数超出数值范围");
    }
    terminal =
      (config.initialVelocityMS + Math.sqrt(discriminant)) / config.gravityMS2;
  }

  if (!Number.isFinite(terminal) || terminal <= 0) {
    throw new Error("地面终止时间必须有限且为正；当前参数超出数值范围");
  }
  const endHeight = heightAt(config, terminal);
  if (
    !Number.isFinite(endHeight) ||
    !nearlyEqual(
      endHeight,
      config.groundHeightM,
      config.initialHeightM,
      config.groundHeightM,
      config.gravityMS2 * terminal,
    )
  ) {
    throw new Error("终止时间回代校验失败；当前参数超出数值范围");
  }
  return terminal;
}

export function topInfo(config: MotionVerticalConfig): { timeS: number; heightM: number } | null {
  if (config.scene === "FREE_FALL") return null;
  const timeS = config.initialVelocityMS / config.gravityMS2;
  const heightM =
    config.initialHeightM +
    (config.initialVelocityMS * config.initialVelocityMS) / (2 * config.gravityMS2);
  if (!Number.isFinite(timeS) || !Number.isFinite(heightM)) {
    throw new Error("最高点计算超出数值范围");
  }
  return { timeS, heightM };
}

export function returnTimeS(config: MotionVerticalConfig): number | null {
  if (config.scene === "FREE_FALL") return null;
  const timeS = (2 * config.initialVelocityMS) / config.gravityMS2;
  return Number.isFinite(timeS) && timeS > 0 ? timeS : null;
}

export function classifyPhase(
  config: MotionVerticalConfig,
  timeS: number,
  durationS: number,
): MotionVerticalPhase {
  if (sameTime(timeS, 0, durationS)) {
    return config.scene === "FREE_FALL" ? "RELEASE_INSTANT" : "UPWARD_DECELERATION";
  }
  if (sameTime(timeS, durationS, durationS)) return "GROUND_REACHED";
  if (config.scene === "FREE_FALL") return "FREE_FALL_DESCENT";

  const top = topInfo(config);
  if (top && sameTime(timeS, top.timeS, durationS)) return "TOP_INSTANT_REST";
  if (top && timeS < top.timeS) return "UPWARD_DECELERATION";
  return "DOWNWARD_ACCELERATION";
}

export function deriveMotionVertical(config: MotionVerticalConfig): MotionVerticalDerived {
  validateMotionVerticalConfig(config);
  const durationS = terminalTimeS(config);
  const top = topInfo(config);
  const returned = returnTimeS(config);
  const endVelocity = velocityAt(config, durationS);
  const maxHeightM = top ? top.heightM : config.initialHeightM;
  const minHeightM = config.groundHeightM;
  const velocities = [config.initialVelocityMS, endVelocity, 0];

  if (![durationS, endVelocity, maxHeightM, minHeightM].every(Number.isFinite)) {
    throw new Error("解析结果包含非有限数值；当前参数超出数值范围");
  }

  return {
    durationS,
    topTimeS: top?.timeS ?? null,
    topHeightM: top?.heightM ?? null,
    returnTimeS: returned,
    impactVelocityMS: endVelocity,
    minHeightM,
    maxHeightM,
    minVelocityMS: Math.min(...velocities),
    maxVelocityMS: Math.max(...velocities),
  };
}

export function stateAt(config: MotionVerticalConfig, rawTimeS: number): MotionVerticalState {
  validateMotionVerticalConfig(config);
  if (!Number.isFinite(rawTimeS)) throw new Error("timeS 必须是有限数值");
  const durationS = terminalTimeS(config);
  const timeS = clampToRange(rawTimeS, 0, durationS);
  const heightM = heightAt(config, timeS);
  const rawVelocity = velocityAt(config, timeS);
  const velocityScale = valueTolerance(
    Math.abs(config.initialVelocityMS),
    Math.abs(config.gravityMS2 * durationS),
  );
  const velocityMS = Math.abs(rawVelocity) <= velocityScale ? 0 : rawVelocity;
  const phase = classifyPhase(config, timeS, durationS);

  if (!Number.isFinite(heightM) || !Number.isFinite(rawVelocity)) {
    throw new Error("解析状态包含非有限数值；当前参数超出数值范围");
  }

  return {
    timeS,
    heightM,
    velocityMS,
    accelerationMS2: accelerationAt(config),
    speedMS: Math.abs(velocityMS),
    phase,
    direction: velocityMS > 0 ? 1 : velocityMS < 0 ? -1 : 0,
    displacementM: heightM - config.initialHeightM,
  };
}
