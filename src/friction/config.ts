import type { FrictionThresholdConfig } from "./types.js";

/** P0 临时基准参数。所有参数集中于此，不允许散落在计算/渲染/UI 中。 */
export const DEFAULT_FRICTION_CONFIG: FrictionThresholdConfig = {
  mass: 1,
  gravity: 9.8,
  staticFrictionCoefficient: 0.4,
  kineticFrictionCoefficient: 0.3,
  forceGrowthRate: 2,
  initialPosition: 0,
  initialVelocity: 0,
  startTime: 0,
  // PHYS-FRICTION-001 标准窗口固定为 0–4 s（P1 Teaching Design v0.1 已确认决策）。
  endTime: 4,
  sampleInterval: 1 / 60,
};

/**
 * 参数合法性校验。覆盖规格 9.5 的全部异常输入。
 * 抛错而非静默修正，调用方可用 try/catch 转为 invalid 状态。
 */
export function validateFrictionConfig(config: FrictionThresholdConfig): void {
  const finite = (value: number): boolean => Number.isFinite(value);

  if (!finite(config.mass) || config.mass <= 0) {
    throw new Error("质量必须为正的有限数");
  }
  if (!finite(config.gravity) || config.gravity <= 0) {
    throw new Error("重力加速度必须为正的有限数");
  }
  if (
    !finite(config.staticFrictionCoefficient) ||
    config.staticFrictionCoefficient < 0
  ) {
    throw new Error("静摩擦因数不能为负");
  }
  if (
    !finite(config.kineticFrictionCoefficient) ||
    config.kineticFrictionCoefficient < 0
  ) {
    throw new Error("动摩擦因数不能为负");
  }
  if (config.kineticFrictionCoefficient > config.staticFrictionCoefficient) {
    throw new Error("本案例采用经典简化模型，要求 μs > μk ≥ 0");
  }
  if (config.kineticFrictionCoefficient === config.staticFrictionCoefficient) {
    throw new Error("本案例要求 μs > μk；相等时无摩擦力跳变，不属于本案例");
  }
  if (!finite(config.forceGrowthRate) || config.forceGrowthRate <= 0) {
    throw new Error("拉力增长率必须为正的有限数");
  }
  if (!finite(config.initialPosition) || config.initialPosition !== 0) {
    throw new Error("本案例固定初始位置为 0 m");
  }
  if (!finite(config.initialVelocity) || config.initialVelocity !== 0) {
    throw new Error("本案例固定初始速度为 0 m/s");
  }
  // P0 固定 startTime = 0：拉取力 F(t)=k·t 与解析解均以时间原点 0 为基准，
  // 不支持非零起始时间；显式拒绝，避免中途静默按 0 处理。
  if (!finite(config.startTime) || config.startTime !== 0) {
    throw new Error("本案例固定起始时间为 0 s");
  }
  if (!finite(config.endTime)) {
    throw new Error("仿真结束时间必须是有限数");
  }
  if (config.endTime <= config.startTime) {
    throw new Error("仿真结束时间必须大于开始时间");
  }
  if (!finite(config.sampleInterval) || config.sampleInterval <= 0) {
    throw new Error("采样间隔必须为正的有限数");
  }
  if (config.sampleInterval > config.endTime - config.startTime) {
    throw new Error("采样间隔不能大于仿真时长");
  }
}
