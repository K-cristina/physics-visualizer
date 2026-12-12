import type { SliderPlankConfig } from "./types.js";

export const SLIDER_PLANK_DEFAULT_INITIAL_VELOCITY = 5;

/** 固定参数集中定义；UI 只允许修改初速度。 */
export function createSliderPlankConfig(
  initialBlockVelocity: number = SLIDER_PLANK_DEFAULT_INITIAL_VELOCITY,
): SliderPlankConfig {
  return {
    blockMassKg: 1,
    plankMassKg: 2,
    kineticFrictionCoefficient: 0.3,
    gravityMS2: 9.8,
    initialBlockVelocityMS: initialBlockVelocity,
    initialBlockPositionM: 0,
    initialPlankPositionM: 0,
    initialPlankVelocityMS: 0,
    startTimeS: 0,
    sampleIntervalS: 1 / 60,
  };
}

export function validateSliderPlankConfig(config: SliderPlankConfig): void {
  const same = (value: number, expected: number, label: string): void => {
    if (!Number.isFinite(value) || Math.abs(value - expected) > 1e-9) {
      throw new Error(`${label}固定为 ${expected}，当前为 ${value}`);
    }
  };
  same(config.blockMassKg, 1, "滑块质量 m");
  same(config.plankMassKg, 2, "木板质量 M");
  same(config.kineticFrictionCoefficient, 0.3, "动摩擦因数 μk");
  same(config.gravityMS2, 9.8, "重力加速度 g");
  same(config.initialBlockPositionM, 0, "滑块初始位置");
  same(config.initialPlankPositionM, 0, "木板初始位置");
  same(config.initialPlankVelocityMS, 0, "木板初速度");
  same(config.startTimeS, 0, "起始时间");

  const v0 = config.initialBlockVelocityMS;
  if (!Number.isFinite(v0) || v0 < 0 || v0 > 10) {
    throw new Error("滑块初速度必须在 0–10 m/s 范围内");
  }
  const steps = v0 / 0.1;
  if (Math.abs(steps - Math.round(steps)) > 1e-7) {
    throw new Error("滑块初速度步长必须为 0.1 m/s");
  }
  if (!Number.isFinite(config.sampleIntervalS) || config.sampleIntervalS <= 0) {
    throw new Error("采样间隔必须为正有限数");
  }
}
