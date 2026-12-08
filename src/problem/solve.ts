/**
 * 模拟结果 → 题目问项答案
 *
 * 只做取值与单位标注，不做物理推断：事件坐标、时间、速度大小全部来自引擎帧/事件。
 * 加速度按 outputSpec 输出绝对值 |a|（文档要求），不输出矢量分量。
 */
import type { ModelOutputDef, ModelSimulationResult } from "../model/types.js";
import type { ProblemIR } from "./types.js";

export interface TargetAnswer {
  id: string;
  label: string;
  value: number;
  unit: string;
  /** 取值依据，便于页面标注与复核 */
  basis: string;
}

export class ProblemSolveError extends Error {
  constructor(
    message: string,
    public readonly reason: "missing_event" | "unsupported_target",
  ) {
    super(message);
    this.name = "ProblemSolveError";
  }
}

function eventOf(
  result: ModelSimulationResult,
  eventType: string,
  order: "first" | "last" = "first",
) {
  const matched = result.events.filter((event) => event.type === eventType);
  if (matched.length === 0) {
    throw new ProblemSolveError(`模拟结果中没有 ${eventType} 事件`, "missing_event");
  }
  return order === "last" ? matched[matched.length - 1] : matched[0];
}

function answerOf(
  output: ModelOutputDef,
  result: ModelSimulationResult,
  origin: { x: number; y: number },
): TargetAnswer {
  const source = output.source;
  switch (source.kind) {
    case "event_time": {
      const event = eventOf(result, source.eventType, source.order);
      return {
        id: output.id,
        label: output.label,
        value: event.time,
        unit: output.unit,
        basis: `${source.eventType}@t=${event.time}`,
      };
    }
    case "event_position": {
      const event = eventOf(result, source.eventType);
      const value =
        source.component === "x"
          ? event.position.x
          : source.component === "y"
            ? event.position.y
            : event.position.x - origin.x;
      return {
        id: output.id,
        label: output.label,
        value,
        unit: output.unit,
        basis: `${source.eventType}@(${event.position.x}, ${event.position.y})`,
      };
    }
    case "event_speed": {
      const event = eventOf(result, source.eventType);
      const value = Math.hypot(event.velocity.x, event.velocity.y);
      return {
        id: output.id,
        label: output.label,
        value,
        unit: output.unit,
        basis: `${source.eventType}@v=(${event.velocity.x}, ${event.velocity.y})`,
      };
    }
    case "event_acceleration_magnitude": {
      const event = eventOf(result, source.eventType);
      const frame = result.frames.find((item) => item.time === event.time);
      const acceleration = frame?.body.acceleration;
      if (!acceleration) {
        throw new ProblemSolveError("缺少该时刻加速度，无法输出 |a|", "missing_event");
      }
      return {
        id: output.id,
        label: output.label,
        value: Math.hypot(acceleration.x, acceleration.y),
        unit: output.unit,
        basis: `|a| at ${source.eventType}`,
      };
    }
  }
}

/** 把模拟结果映射成题目问项答案，顺序与 targets 一致 */
export function solveTargets(
  ir: ProblemIR,
  outputs: readonly ModelOutputDef[],
  result: ModelSimulationResult,
): TargetAnswer[] {
  const origin = ir.frame.origin ?? { x: 0, y: 0 };
  return ir.targets.map((target) => {
    const output = outputs.find((item) => item.id === target.id);
    if (!output) {
      throw new ProblemSolveError(`目标 ${target.id} 没有对应的输出映射`, "unsupported_target");
    }
    return answerOf(output, result, origin);
  });
}
