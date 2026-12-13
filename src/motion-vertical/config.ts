import type {
  MotionVerticalConfig,
  MotionVerticalLimit,
  MotionVerticalNumericParameterKey,
  MotionVerticalScene,
} from "./types.js";

export const MOTION_VERTICAL_PREVIEW_LABEL = "工程验收预览（非产品默认案例）";

/** 默认采用 V03：y0=0 m，地面=0 m，v0=20 m/s，g=10 m/s²，T=4 s。 */
export const DEFAULT_MOTION_VERTICAL_CONFIG: MotionVerticalConfig = {
  scene: "VERTICAL_UPWARD_THROW",
  initialHeightM: 0,
  groundHeightM: 0,
  gravityMS2: 10,
  initialVelocityMS: 20,
};

/** UI 提示范围；模型校验才是最终边界，范围外配置明确拒绝，不静默裁剪。 */
export const MOTION_VERTICAL_UI_LIMITS: Record<
  MotionVerticalNumericParameterKey,
  MotionVerticalLimit
> = {
  initialHeightM: { min: -10, max: 100, step: 0.1 },
  groundHeightM: { min: -10, max: 20, step: 0.1 },
  gravityMS2: { min: 0.1, max: 30, step: 0.1 },
  initialVelocityMS: { min: 0.0001, max: 50, step: 0.0001 },
};

export const MOTION_VERTICAL_NUMERIC_PARAMETER_ORDER: readonly MotionVerticalNumericParameterKey[] = [
  "initialHeightM",
  "groundHeightM",
  "gravityMS2",
  "initialVelocityMS",
];

export function createMotionVerticalConfig(
  overrides: Partial<MotionVerticalConfig> = {},
): MotionVerticalConfig {
  return { ...DEFAULT_MOTION_VERTICAL_CONFIG, ...overrides };
}

export function isMotionVerticalScene(value: unknown): value is MotionVerticalScene {
  return value === "FREE_FALL" || value === "VERTICAL_UPWARD_THROW";
}

export function validateMotionVerticalConfig(config: MotionVerticalConfig): void {
  if (!config || typeof config !== "object") throw new Error("配置必须是对象");
  if (!isMotionVerticalScene(config.scene)) throw new Error("场景类型无效");

  for (const key of MOTION_VERTICAL_NUMERIC_PARAMETER_ORDER) {
    const value = config[key];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error(`${key} 必须是有限数值`);
    }
  }
  if (config.gravityMS2 <= 0) throw new Error("g 必须严格大于 0");
  if (config.initialHeightM < config.groundHeightM) {
    throw new Error("初始高度不能低于地面高度");
  }

  if (config.scene === "FREE_FALL") {
    if (config.initialVelocityMS !== 0) throw new Error("自由落体初速度固定为 0");
    if (config.initialHeightM <= config.groundHeightM) {
      throw new Error("自由落体要求初始高度严格高于地面高度");
    }
    return;
  }

  if (config.initialVelocityMS <= 0) throw new Error("竖直上抛要求初速度严格大于 0");
}

export function parseMotionVerticalParameter(
  key: MotionVerticalNumericParameterKey,
  raw: string,
): number {
  if (typeof raw !== "string" || raw.trim() === "") throw new Error(`${key} 不能为空`);
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new Error(`${key} 必须是有限数值`);
  if (key === "gravityMS2" && value <= 0) throw new Error("g 必须严格大于 0");
  if (key === "initialVelocityMS" && value < 0) throw new Error("初速度不能为负；不支持竖直下抛");
  return value;
}
