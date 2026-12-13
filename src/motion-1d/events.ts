import { nearlyZero } from "./numeric.js";
import { hasInteriorReversal, positionAt, stopTimeInClosedInterval, velocityAt } from "./solver.js";
import type { Motion1DEvent, Motion1DConfig } from "./types.js";

export function detectMotion1DEvents(config: Motion1DConfig): Motion1DEvent[] {
  const stopTimeS = stopTimeInClosedInterval(config);
  if (stopTimeS === null) return [];
  if (!hasInteriorReversal(config, stopTimeS)) return [];

  const velocity = velocityAt(config, stopTimeS);
  return [
    {
      id: "MOTION1D-REVERSAL-1",
      type: "DIRECTION_REVERSAL",
      timeS: stopTimeS,
      positionM: positionAt(config, stopTimeS),
      velocityMS: nearlyZero(velocity, Math.max(1, Math.abs(velocity))) ? 0 : velocity,
      description: "速度过零，运动方向发生反转",
      semantics: ["VELOCITY_ZERO", "DIRECTION_REVERSAL"],
    },
  ];
}
