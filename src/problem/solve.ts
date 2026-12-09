/**
 * 模拟结果 → 题目问项答案
 *
 * 只做取值与单位标注，不做物理推断：事件坐标、时间、速度大小全部来自引擎帧/事件。
 * 加速度按 outputSpec 输出绝对值 |a|（文档要求），不输出矢量分量。
 *
 * 取值词汇分两类：
 *  1. 事件直接量：event_time / event_position / event_speed / event_acceleration_magnitude；
 *  2. 状态字段量：scalar / state_q / body_state，默认取末帧，
 *     指定 eventType 时取该事件所在帧（事件 action 写入的标量也能取到）。
 */
import type {
  ModelOutputDef,
  ModelPhysicsState,
  ModelSimulationResult,
} from "../model/types.js";
import type { ProblemIR } from "./types.js";
import { castAnswerValue, type AnswerValue } from "./answerValue.js";

export interface TargetAnswer {
  id: string;
  label: string;
  value: number;
  unit: string;
  /** 取值依据，便于页面标注与复核 */
  basis: string;
  /** 类型化答案值：数值、布尔、符号或矢量；缺省时按 value(number) 处理 */
  typed?: AnswerValue;
}

export class ProblemSolveError extends Error {
  constructor(
    message: string,
    public readonly reason: "missing_event" | "missing_value" | "unsupported_target",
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

/** 取末帧或事件帧；事件帧里的 q / scalars 已包含事件 action 的补丁 */
function frameOf(
  result: ModelSimulationResult,
  eventType?: string,
  order?: "first" | "last",
): { frame: ModelPhysicsState; basis: string } {
  if (!eventType) {
    const frame = result.frames[result.frames.length - 1];
    if (!frame) throw new ProblemSolveError("模拟结果中没有仿真帧", "missing_event");
    return { frame, basis: "末帧" };
  }
  const event = eventOf(result, eventType, order);
  const frame = result.frames.find((item) => item.time === event.time);
  if (!frame) {
    throw new ProblemSolveError(`缺少 ${eventType} 时刻的仿真帧`, "missing_event");
  }
  return { frame, basis: `${eventType}@t=${event.time}` };
}

function valueOf(map: Record<string, number>, key: string, where: string): number {
  const value = map[key];
  if (value === undefined || !Number.isFinite(value)) {
    throw new ProblemSolveError(`${where} 中没有有限数值 ${key}`, "missing_value");
  }
  return value;
}


/** 统一构造答案：cast 只在输出声明里出现，不做隐式猜测。 */
function makeAnswer(
  output: ModelOutputDef,
  value: number,
  unit: string,
  basis: string,
  cast?: "boolean" | "symbolic",
  symbolic?: string,
): TargetAnswer {
  return {
    id: output.id,
    label: output.label,
    value,
    unit,
    basis,
    typed: cast ? castAnswerValue(value, cast, symbolic) : value,
  };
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
      return makeAnswer(output, event.time, output.unit, `${source.eventType}@t=${event.time}`);
    }
    case "event_position": {
      const event = eventOf(result, source.eventType);
      const value =
        source.component === "x"
          ? event.position.x
          : source.component === "y"
            ? event.position.y
            : event.position.x - origin.x;
      return makeAnswer(
        output,
        value,
        output.unit,
        `${source.eventType}@(${event.position.x}, ${event.position.y})`,
      );
    }
    case "event_speed": {
      const event = eventOf(result, source.eventType);
      const value = Math.hypot(event.velocity.x, event.velocity.y);
      return makeAnswer(
        output,
        value,
        output.unit,
        `${source.eventType}@v=(${event.velocity.x}, ${event.velocity.y})`,
      );
    }
    case "event_acceleration_magnitude": {
      const { frame, basis } = frameOf(result, source.eventType);
      const acceleration = frame.body.acceleration;
      return makeAnswer(output, Math.hypot(acceleration.x, acceleration.y), output.unit, `|a| at ${basis}`);
    }
    case "state_q": {
      const { frame, basis } = frameOf(result, source.eventType, source.order);
      const value = valueOf(frame.q, source.key, `${basis} q`);
      return makeAnswer(
        output,
        value,
        output.unit,
        `${basis} q.${source.key}=${value}`,
        source.cast,
        source.symbolic,
      );
    }
    case "scalar": {
      const { frame, basis } = frameOf(result, source.eventType, source.order);
      const value = valueOf(frame.scalars, source.key, `${basis} scalars`);
      return makeAnswer(
        output,
        value,
        output.unit,
        `${basis} scalars.${source.key}=${value}`,
        source.cast,
        source.symbolic,
      );
    }
    case "body_state": {
      const { frame, basis } = frameOf(result, source.eventType, source.order);
      const body =
        frame.bodies?.[source.bodyId] ??
        (frame.body.id === source.bodyId ? frame.body : undefined);
      if (!body) {
        throw new ProblemSolveError(`${basis} 中没有物体 ${source.bodyId}`, "missing_value");
      }
      const vector = body[source.field];
      const component = source.component ?? "magnitude";
      const value =
        component === "x"
          ? vector.x
          : component === "y"
            ? vector.y
            : Math.hypot(vector.x, vector.y);
      return makeAnswer(
        output,
        value,
        output.unit,
        `${basis} ${source.bodyId}.${source.field}.${component}=${value}`,
      );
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
