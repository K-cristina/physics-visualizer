/**
 * 场景与问项目录（唯一事实来源）
 *
 * 规则解析器用 pattern 匹配问项，LLM 解析器用同一份 id/label/unit 构造提示词，
 * 两边共用一份词表，避免"模型编出下游不认识的 target id"。
 */
import type { SIUnit } from "../types.js";
import { SCENARIO_REQUIREMENTS } from "../validate.js";

export interface TargetSpec {
  id: string;
  label: string;
  unit: SIUnit;
  /** 规则版识别问项用的正则；LLM 版不用 */
  pattern: RegExp;
}

export const SUPPORTED_SCENARIOS = ["projectile.horizontal_launch"] as const;
export type SupportedScenario = (typeof SUPPORTED_SCENARIOS)[number];

export const TARGET_CATALOG: Record<SupportedScenario, TargetSpec[]> = {
  "projectile.horizontal_launch": [
    {
      id: "flight_time",
      label: "小球在空中运动的时间",
      unit: "s",
      pattern: /在空中(?:运动)?(?:的)?时间|空中运动时间|飞行时间|运动的时间/,
    },
    {
      id: "horizontal_range",
      label: "落地点到抛出点的水平距离",
      unit: "m",
      pattern: /水平距离|落地点到抛出点/,
    },
    {
      id: "impact_speed",
      label: "落地瞬间的速度大小",
      unit: "m/s",
      pattern: /落地(?:瞬间)?(?:的)?速度|落地时(?:的)?速度/,
    },
  ],
};

/** 某场景要求必须给出的已知量 / 问项 / 假设（唯一事实来源在 validate.ts） */
export function requirementOf(scenario: string): {
  givens: string[];
  targets: string[];
  assumptions: string[];
} {
  return (
    SCENARIO_REQUIREMENTS[scenario] ?? { givens: [], targets: [], assumptions: [] }
  );
}

export function targetSpecsOf(scenario: string): TargetSpec[] {
  return TARGET_CATALOG[scenario as SupportedScenario] ?? [];
}
