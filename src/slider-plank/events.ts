import { deriveSliderPlank } from "./solver.js";
import type { SliderPlankConfig, SliderPlankEvent } from "./types.js";
import { SLIDER_PLANK_CASE_ID } from "./types.js";

/**
 * v0=0 时初始已共速，不生成滑动事件，也不产生虚假 FIRST_COMMON_VELOCITY。
 */
export function locateFirstCommonVelocity(
  config: SliderPlankConfig,
): SliderPlankEvent | null {
  const derived = deriveSliderPlank(config);
  if (config.initialBlockVelocityMS === 0) return null;
  return {
    id: `${SLIDER_PLANK_CASE_ID}:FIRST_COMMON_VELOCITY`,
    type: "FIRST_COMMON_VELOCITY",
    timeS: derived.commonTimeS,
    velocityMS: derived.commonVelocityMS,
    relativeDisplacementM: derived.relativeDisplacementM,
  };
}
