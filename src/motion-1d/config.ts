import type { Motion1DConfig, Motion1DLimit, Motion1DParameterKey } from "./types.js";

export const MOTION_1D_PREVIEW_LABEL = "工程验收预览（非产品默认案例）";

export const DEFAULT_MOTION_1D_CONFIG: Motion1DConfig = {
  initialPositionM: 0,
  initialVelocityMS: 6,
  accelerationMS2: -2,
  finalTimeS: 5,
};

/** UI 提示范围；解析校验只要求有限数值且 T >= 0，不把这些范围当作物理约束。 */
export const MOTION_1D_UI_LIMITS: Record<Motion1DParameterKey, Motion1DLimit> = {
  initialPositionM: { min: -50, max: 50, step: 0.1 },
  initialVelocityMS: { min: -50, max: 50, step: 0.1 },
  accelerationMS2: { min: -50, max: 50, step: 0.1 },
  finalTimeS: { min: 0, max: 20, step: 0.1 },
};

export const MOTION_1D_PARAMETER_ORDER: readonly Motion1DParameterKey[] = [
  "initialPositionM",
  "initialVelocityMS",
  "accelerationMS2",
  "finalTimeS",
];

export function createMotion1DConfig(overrides: Partial<Motion1DConfig> = {}): Motion1DConfig {
  return { ...DEFAULT_MOTION_1D_CONFIG, ...overrides };
}

export function validateMotion1DConfig(config: Motion1DConfig): void {
  if (!config || typeof config !== "object") throw new Error("配置必须是对象");
  for (const key of MOTION_1D_PARAMETER_ORDER) {
    const value = config[key];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error(`${key} 必须是有限数值`);
    }
  }
  if (config.finalTimeS < 0) throw new Error("finalTimeS 必须满足 T >= 0");
}

export function parseMotion1DParameter(key: Motion1DParameterKey, raw: string): number {
  if (typeof raw !== "string" || raw.trim() === "") throw new Error(`${key} 不能为空`);
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new Error(`${key} 必须是有限数值`);
  if (key === "finalTimeS" && value < 0) throw new Error("finalTimeS 必须满足 T >= 0");
  return value;
}
