import {
  parseMotionVerticalParameter,
  validateMotionVerticalConfig,
} from "./config.js";
import type {
  MotionVerticalConfig,
  MotionVerticalLimit,
  MotionVerticalNumericParameterKey,
  MotionVerticalParameterKey,
  MotionVerticalParameterUpdate,
  MotionVerticalScene,
} from "./types.js";

function isScene(value: string): value is MotionVerticalScene {
  return value === "FREE_FALL" || value === "VERTICAL_UPWARD_THROW";
}

export function applyMotionVerticalSceneUpdate(
  config: MotionVerticalConfig,
  raw: string,
): MotionVerticalParameterUpdate {
  if (!isScene(raw)) {
    return { config, changed: false, error: "场景类型无效" };
  }
  if (raw === config.scene) return { config, changed: false, error: null };

  let next: MotionVerticalConfig;
  let note: string;
  if (raw === "FREE_FALL") {
    const initialHeightM =
      config.initialHeightM > config.groundHeightM
        ? config.initialHeightM
        : config.groundHeightM + 20;
    next = { ...config, scene: raw, initialVelocityMS: 0, initialHeightM };
    note = "切换为自由落体：初速度固定为 0；已保证初始高度高于地面";
  } else {
    next = {
      ...config,
      scene: raw,
      initialVelocityMS: config.initialVelocityMS > 0 ? config.initialVelocityMS : 20,
    };
    note = "切换为竖直上抛：初速度恢复为可编辑的正值";
  }

  try {
    validateMotionVerticalConfig(next);
    return { config: next, changed: true, error: null, note };
  } catch (error) {
    return {
      config,
      changed: false,
      error: error instanceof Error ? error.message : "场景切换失败",
    };
  }
}

export function applyMotionVerticalParameterUpdate(
  config: MotionVerticalConfig,
  key: MotionVerticalParameterKey,
  raw: string,
): MotionVerticalParameterUpdate {
  if (key === "scene") return applyMotionVerticalSceneUpdate(config, raw);
  try {
    if (config.scene === "FREE_FALL" && key === "initialVelocityMS") {
      throw new Error("自由落体初速度固定为 0，不能编辑");
    }
    const value = parseMotionVerticalParameter(key, raw);
    const next = { ...config, [key]: value };
    validateMotionVerticalConfig(next);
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

export interface MotionVerticalParameterDescriptor {
  key: MotionVerticalNumericParameterKey;
  label: string;
  symbol: string;
  unit: string;
  value: number;
  limit: MotionVerticalLimit;
}

export function buildMotionVerticalParameterDescriptors(
  config: MotionVerticalConfig,
  limits: Record<MotionVerticalNumericParameterKey, MotionVerticalLimit>,
): MotionVerticalParameterDescriptor[] {
  const descriptors: MotionVerticalParameterDescriptor[] = [
    {
      key: "initialHeightM",
      label: "初始高度",
      symbol: "y₀",
      unit: "m",
      value: config.initialHeightM,
      limit: limits.initialHeightM,
    },
    {
      key: "groundHeightM",
      label: "地面高度",
      symbol: "y_ground",
      unit: "m",
      value: config.groundHeightM,
      limit: limits.groundHeightM,
    },
    {
      key: "gravityMS2",
      label: "重力加速度大小",
      symbol: "g",
      unit: "m/s²",
      value: config.gravityMS2,
      limit: limits.gravityMS2,
    },
  ];
  if (config.scene === "VERTICAL_UPWARD_THROW") {
    descriptors.push({
      key: "initialVelocityMS",
      label: "初速度",
      symbol: "v₀",
      unit: "m/s",
      value: config.initialVelocityMS,
      limit: limits.initialVelocityMS,
    });
  }
  return descriptors;
}
