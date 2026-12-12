import { isFiniteNumber } from "./numeric.js";
import {
  MOTION_PURSUIT_CASE_ID,
  MOTION_PURSUIT_SCHEMA_VERSION,
  type MotionPursuitConfig,
  type MotionPursuitParameterKey,
  type MotionPursuitParameterRange,
  type MotionPursuitParameterRanges,
} from "./types.js";

/**
 * 工程验收预览配置取 MOT-003-STD-001 / TEST-03，便于验证相遇与距离极小。
 * 明确不是产品默认错题或默认展示时长；产品负责人尚未确认这些决策。
 */
export const MOTION_PURSUIT_PREVIEW_LABEL = "工程验收预览（非产品默认案例）";

export const DEFAULT_MOTION_PURSUIT_RANGES: MotionPursuitParameterRanges = {
  positionM: { min: -20, max: 20, step: 0.1, default: 0 },
  velocityMS: { min: -10, max: 10, step: 0.1, default: 0 },
  accelerationMS2: { min: -5, max: 5, step: 0.1, default: 0 },
  initialTimeS: { min: -2, max: 2, step: 0.1, default: 0 },
  finalTimeS: { min: 1, max: 10, step: 0.1, default: 4 },
};

const BODY_DEFAULTS = {
  A: { positionM: 0, velocityMS: 3, accelerationMS2: 0 },
  B: { positionM: 10, velocityMS: -1, accelerationMS2: 0 },
} as const;

export function createMotionPursuitConfig(
  overrides: Partial<{
    initialTimeS: number;
    finalTimeS: number;
    sampleIntervalS: number;
    bodyA: { positionM: number; velocityMS: number; accelerationMS2: number };
    bodyB: { positionM: number; velocityMS: number; accelerationMS2: number };
    ranges: MotionPursuitParameterRanges;
  }> = {},
): MotionPursuitConfig {
  const config: MotionPursuitConfig = {
    caseId: MOTION_PURSUIT_CASE_ID,
    schemaVersion: MOTION_PURSUIT_SCHEMA_VERSION,
    initialTimeS: overrides.initialTimeS ?? 0,
    finalTimeS: overrides.finalTimeS ?? 4,
    sampleIntervalS: overrides.sampleIntervalS ?? 0.1,
    bodies: {
      A: { ...BODY_DEFAULTS.A, ...overrides.bodyA },
      B: { ...BODY_DEFAULTS.B, ...overrides.bodyB },
    },
    ranges: overrides.ranges ?? structuredCloneRangeDefaults(),
  };
  validateMotionPursuitConfig(config);
  return config;
}

function structuredCloneRangeDefaults(): MotionPursuitParameterRanges {
  return {
    positionM: { ...DEFAULT_MOTION_PURSUIT_RANGES.positionM },
    velocityMS: { ...DEFAULT_MOTION_PURSUIT_RANGES.velocityMS },
    accelerationMS2: { ...DEFAULT_MOTION_PURSUIT_RANGES.accelerationMS2 },
    initialTimeS: { ...DEFAULT_MOTION_PURSUIT_RANGES.initialTimeS },
    finalTimeS: { ...DEFAULT_MOTION_PURSUIT_RANGES.finalTimeS },
  };
}

function assertRange(name: string, range: MotionPursuitParameterRange): void {
  if (
    !isFiniteNumber(range.min) ||
    !isFiniteNumber(range.max) ||
    !isFiniteNumber(range.step) ||
    !isFiniteNumber(range.default)
  ) {
    throw new Error(`${name} 范围必须为有限数`);
  }
  if (range.max <= range.min || range.step <= 0) {
    throw new Error(`${name} 范围必须满足 max>min 且 step>0`);
  }
  if (range.default < range.min || range.default > range.max) {
    throw new Error(`${name} 默认值必须在范围内`);
  }
}

function assertWithin(name: string, value: number, range: MotionPursuitParameterRange): void {
  if (!isFiniteNumber(value)) throw new Error(`${name} 必须为有限数`);
  if (value < range.min || value > range.max) {
    throw new Error(`${name} 超出允许范围 [${range.min}, ${range.max}]`);
  }
}

export function validateMotionPursuitConfig(config: MotionPursuitConfig): void {
  if (config.caseId !== MOTION_PURSUIT_CASE_ID) throw new Error("案例 ID 不匹配");
  if (config.schemaVersion !== MOTION_PURSUIT_SCHEMA_VERSION) throw new Error("案例 Schema 版本不匹配");
  if (!isFiniteNumber(config.initialTimeS) || !isFiniteNumber(config.finalTimeS)) {
    throw new Error("仿真时间必须为有限数");
  }
  if (config.finalTimeS <= config.initialTimeS) {
    throw new Error("必须满足 t1>t0");
  }
  if (!isFiniteNumber(config.sampleIntervalS) || config.sampleIntervalS <= 0) {
    throw new Error("采样间隔必须为正有限数");
  }

  const ranges = config.ranges;
  assertRange("位置", ranges.positionM);
  assertRange("速度", ranges.velocityMS);
  assertRange("加速度", ranges.accelerationMS2);
  assertRange("初始时间", ranges.initialTimeS);
  assertRange("终止时间", ranges.finalTimeS);

  for (const id of ["A", "B"] as const) {
    const body = config.bodies[id];
    assertWithin(`物体 ${id} 初始位置`, body.positionM, ranges.positionM);
    assertWithin(`物体 ${id} 初速度`, body.velocityMS, ranges.velocityMS);
    assertWithin(`物体 ${id} 加速度`, body.accelerationMS2, ranges.accelerationMS2);
  }
  assertWithin("初始时间", config.initialTimeS, ranges.initialTimeS);
  assertWithin("终止时间", config.finalTimeS, ranges.finalTimeS);
}

export function getParameterValue(config: MotionPursuitConfig, key: MotionPursuitParameterKey): number {
  switch (key) {
    case "xA0":
      return config.bodies.A.positionM;
    case "vA0":
      return config.bodies.A.velocityMS;
    case "aA":
      return config.bodies.A.accelerationMS2;
    case "xB0":
      return config.bodies.B.positionM;
    case "vB0":
      return config.bodies.B.velocityMS;
    case "aB":
      return config.bodies.B.accelerationMS2;
    case "t0":
      return config.initialTimeS;
    case "t1":
      return config.finalTimeS;
  }
}

export function withParameterValue(
  config: MotionPursuitConfig,
  key: MotionPursuitParameterKey,
  value: number,
): MotionPursuitConfig {
  const next: MotionPursuitConfig = {
    ...config,
    bodies: {
      A: { ...config.bodies.A },
      B: { ...config.bodies.B },
    },
    ranges: {
      positionM: { ...config.ranges.positionM },
      velocityMS: { ...config.ranges.velocityMS },
      accelerationMS2: { ...config.ranges.accelerationMS2 },
      initialTimeS: { ...config.ranges.initialTimeS },
      finalTimeS: { ...config.ranges.finalTimeS },
    },
  };
  switch (key) {
    case "xA0":
      next.bodies.A.positionM = value;
      break;
    case "vA0":
      next.bodies.A.velocityMS = value;
      break;
    case "aA":
      next.bodies.A.accelerationMS2 = value;
      break;
    case "xB0":
      next.bodies.B.positionM = value;
      break;
    case "vB0":
      next.bodies.B.velocityMS = value;
      break;
    case "aB":
      next.bodies.B.accelerationMS2 = value;
      break;
    case "t0":
      next.initialTimeS = value;
      break;
    case "t1":
      next.finalTimeS = value;
      break;
  }
  return next;
}
