import { parseMotion1DParameter, validateMotion1DConfig } from "./config.js";
import type { Motion1DConfig, Motion1DParameterKey, Motion1DParameterUpdate } from "./types.js";

export function applyMotion1DParameterUpdate(
  config: Motion1DConfig,
  key: Motion1DParameterKey,
  raw: string,
): Motion1DParameterUpdate {
  try {
    const value = parseMotion1DParameter(key, raw);
    const next = { ...config, [key]: value };
    validateMotion1DConfig(next);
    if (next[key] === config[key]) return { config, changed: false, error: null };
    return { config: next, changed: true, error: null };
  } catch (error) {
    return {
      config,
      changed: false,
      error: error instanceof Error ? error.message : "参数无效",
    };
  }
}

export interface Motion1DParameterDescriptor {
  key: Motion1DParameterKey;
  label: string;
  symbol: string;
  unit: string;
  value: number;
  step: number;
  min?: number;
}

export function buildMotion1DParameterDescriptors(
  config: Motion1DConfig,
  limits: Record<Motion1DParameterKey, { min: number; max: number; step: number }>,
): Motion1DParameterDescriptor[] {
  return [
    { key: "initialPositionM", label: "初始位置", symbol: "x₀", unit: "m", value: config.initialPositionM, step: limits.initialPositionM.step, min: limits.initialPositionM.min },
    { key: "initialVelocityMS", label: "初速度", symbol: "v₀", unit: "m/s", value: config.initialVelocityMS, step: limits.initialVelocityMS.step, min: limits.initialVelocityMS.min },
    { key: "accelerationMS2", label: "加速度", symbol: "a", unit: "m/s²", value: config.accelerationMS2, step: limits.accelerationMS2.step, min: limits.accelerationMS2.min },
    { key: "finalTimeS", label: "仿真时长", symbol: "T", unit: "s", value: config.finalTimeS, step: limits.finalTimeS.step, min: limits.finalTimeS.min },
  ];
}
