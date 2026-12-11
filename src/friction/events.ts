import { deriveFriction } from "./solver.js";
import type {
  FrictionThresholdConfig,
  FrictionThresholdEvent,
} from "./types.js";
import { FRICTION_CASE_ID } from "./types.js";

/**
 * 解析定位 SLIP_START 事件（规格 5.4 / 6.2）。
 * tc = μs·m·g / k，不通过遍历帧寻找首次越界来近似。
 */
export function locateSlipStart(
  config: FrictionThresholdConfig,
): FrictionThresholdEvent {
  const derived = deriveFriction(config);
  return {
    id: `${FRICTION_CASE_ID}:SLIP_START`,
    type: "SLIP_START",
    time: derived.criticalTime,
    thresholdForce: config.forceGrowthRate * derived.criticalTime,
    maxStaticFriction: derived.maxStaticFriction,
    kineticFriction: derived.kineticFriction,
  };
}
