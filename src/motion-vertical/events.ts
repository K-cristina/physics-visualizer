import { sameTime, valueTolerance } from "./numeric.js";
import { heightAt, returnTimeS, terminalTimeS, topInfo, velocityAt } from "./solver.js";
import type { MotionVerticalConfig, MotionVerticalEvent, MotionVerticalEventType } from "./types.js";

function makeEvent(
  type: MotionVerticalEventType,
  id: string,
  config: MotionVerticalConfig,
  timeS: number,
  description: string,
  semantics: readonly string[],
): MotionVerticalEvent {
  const velocity = velocityAt(config, timeS);
  const zeroTolerance = valueTolerance(
    Math.abs(config.initialVelocityMS),
    Math.abs(config.gravityMS2 * timeS),
  );
  return {
    id,
    type,
    timeS,
    heightM: heightAt(config, timeS),
    velocityMS: Math.abs(velocity) <= zeroTolerance ? 0 : velocity,
    description,
    semantics,
  };
}

export function detectMotionVerticalEvents(config: MotionVerticalConfig): MotionVerticalEvent[] {
  const durationS = terminalTimeS(config);
  const events: MotionVerticalEvent[] = [];

  if (config.scene === "FREE_FALL") {
    events.push(
      makeEvent(
        "RELEASE",
        "MOTION005-RELEASE-1",
        config,
        0,
        "从初始高度静止释放，开始自由下落",
        ["SCENE_START", "REST_RELEASE"],
      ),
    );
    events.push(
      makeEvent(
        "GROUND_IMPACT",
        "MOTION005-GROUND-1",
        config,
        durationS,
        "到达地面，仿真终止，不模拟反弹",
        ["TERMINAL", "GROUND"],
      ),
    );
    return events;
  }

  events.push(
    makeEvent(
      "THROW",
      "MOTION005-THROW-1",
      config,
      0,
      "以向上的初速度抛出，开始上升减速",
      ["SCENE_START", "UPWARD_LAUNCH"],
    ),
  );

  const top = topInfo(config);
  if (!top) throw new Error("竖直上抛场景缺少最高点解析结果");
  events.push(
    makeEvent(
      "MAX_HEIGHT",
      "MOTION005-TOP-1",
      config,
      top.timeS,
      "到达最高点：速度为零，加速度仍为重力加速度且方向向下",
      ["VELOCITY_ZERO", "MAX_HEIGHT"],
    ),
  );

  const returned = returnTimeS(config);
  if (returned !== null && (returned < durationS || sameTime(returned, durationS, durationS))) {
    const overlapsGround = sameTime(returned, durationS, durationS);
    events.push(
      makeEvent(
        "RETURN_TO_INITIAL_HEIGHT",
        "MOTION005-RETURN-1",
        config,
        returned,
        overlapsGround
          ? "下降过程中再次经过初始高度，并与到达地面同时发生；界面合并为一个终止节点"
          : "下降过程中再次经过初始高度",
        overlapsGround
          ? ["DESCENT", "INITIAL_HEIGHT", "TERMINAL_COINCIDENCE"]
          : ["DESCENT", "INITIAL_HEIGHT"],
      ),
    );
  }

  events.push(
    makeEvent(
      "GROUND_IMPACT",
      "MOTION005-GROUND-1",
      config,
      durationS,
      "到达地面，仿真终止，不模拟反弹",
      ["TERMINAL", "GROUND"],
    ),
  );
  return events;
}
