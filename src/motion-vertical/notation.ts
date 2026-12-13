import { renderFormula } from "../friction/mathRenderer.js";
import type { MathFormula } from "../friction/types.js";
import { sameTime } from "./numeric.js";
import type {
  MotionVerticalEvent,
  MotionVerticalEventType,
  MotionVerticalPhase,
  MotionVerticalScene,
} from "./types.js";

export function sig(value: number, digits = 3): string {
  if (!Number.isFinite(value)) return "?";
  if (Object.is(value, -0) || value === 0) return "0";
  const text = value.toPrecision(digits);
  return /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(text) ? text : "?";
}

export function math(
  id: string,
  source: string,
  accessibleText: string,
  mode: "inline" | "display" = "inline",
): MathFormula {
  return { id, source, mode, accessibleText };
}

export function mathHtml(formula: MathFormula): string {
  return renderFormula(formula).html;
}

export function quantity(
  id: string,
  symbol: string,
  readableSymbol: string,
  value: number,
  unit: string,
  readableUnit: string,
  relation: "=" | "\\approx" = "\\approx",
): string {
  const text = sig(value);
  const relationText = relation === "\\approx" ? "≈" : "=";
  return mathHtml(
    math(
      id,
      `${symbol} ${relation} ${text}${unit ? `\\,${unit}` : ""}`,
      `${readableSymbol} ${relationText} ${text} ${readableUnit}`.trim(),
    ),
  );
}

export const SYMBOLS = {
  time: "t",
  height: "y",
  velocity: "v",
  acceleration: "a",
  gravity: "g",
  initialHeight: "y_0",
  groundHeight: "y_{\\mathrm{ground}}",
  initialVelocity: "v_0",
  topTime: "t_{\\mathrm{top}}",
  topHeight: "y_{\\mathrm{top}}",
  returnTime: "t_{\\mathrm{return}}",
  duration: "T",
  displacement: "\\Delta y",
} as const;

export const READABLE_SYMBOLS = {
  time: "t",
  height: "y",
  velocity: "v",
  acceleration: "a",
  gravity: "g",
  initialHeight: "y₀",
  groundHeight: "y_ground",
  initialVelocity: "v₀",
  topTime: "t_top",
  topHeight: "y_top",
  returnTime: "t_return",
  duration: "T",
  displacement: "Δy",
} as const;

export const UNITS = {
  second: "\\mathrm{s}",
  meter: "\\mathrm{m}",
  meterPerSecond: "\\mathrm{m/s}",
  meterPerSecondSquared: "\\mathrm{m/s^2}",
} as const;

export const SCENE_LABELS: Record<MotionVerticalScene, string> = {
  FREE_FALL: "自由落体",
  VERTICAL_UPWARD_THROW: "竖直上抛",
};

export const EVENT_LABELS: Record<MotionVerticalEventType, string> = {
  RELEASE: "释放",
  THROW: "抛出",
  MAX_HEIGHT: "最高点",
  RETURN_TO_INITIAL_HEIGHT: "返回初始高度",
  GROUND_IMPACT: "到达地面",
};

export const PHASE_LABELS: Record<MotionVerticalPhase, string> = {
  RELEASE_INSTANT: "释放瞬间",
  FREE_FALL_DESCENT: "下落加速",
  UPWARD_DECELERATION: "上升减速",
  TOP_INSTANT_REST: "瞬时静止，加速度向下",
  DOWNWARD_ACCELERATION: "下落加速",
  GROUND_REACHED: "已到达地面，仿真终止",
};

export function directionLabel(direction: -1 | 0 | 1): string {
  if (direction > 0) return "向上";
  if (direction < 0) return "向下";
  return "无运动方向";
}

export function singleEventText(event: MotionVerticalEvent): string {
  return `${EVENT_LABELS[event.type]}：t≈${sig(event.timeS)} s，y≈${sig(event.heightM)} m`;
}

/** UI 合并 RETURN 与 GROUND 重合的终止节点，但领域事件仍保留两个语义。 */
export function eventSummaryText(events: readonly MotionVerticalEvent[]): string {
  const returned = events.find((event) => event.type === "RETURN_TO_INITIAL_HEIGHT");
  const ground = events.find((event) => event.type === "GROUND_IMPACT");
  if (
    returned &&
    ground &&
    sameTime(returned.timeS, ground.timeS, returned.timeS, ground.timeS)
  ) {
    const merged = [
      "返回初始高度并到达地面",
      `t≈${sig(ground.timeS)} s`,
      `y≈${sig(ground.heightM)} m`,
      "同一终止节点",
    ].join("，");
    const others = events
      .filter(
        (event) =>
          event.type !== "RETURN_TO_INITIAL_HEIGHT" && event.type !== "GROUND_IMPACT",
      )
      .map(singleEventText);
    return [...others, merged].join("；");
  }
  return events.map(singleEventText).join("；");
}
