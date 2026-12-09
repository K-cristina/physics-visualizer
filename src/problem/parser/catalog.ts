/**
 * 场景与问项目录
 *
 * 这里不再保存场景知识，全部从 ScenarioCapability 派生。
 * 规则解析器用 pattern 匹配问项，LLM 解析器用同一份 id/label/unit 构造提示词，
 * 两边共用一份词表，避免"模型编出下游不认识的 target id"。
 */
import {
  getScenarioRecipe,
  supportedScenarioIds,
  type TargetSpec,
} from "../scenarios/registry.js";

export type { TargetSpec } from "../capability.js";

export const SUPPORTED_SCENARIOS: readonly string[] = supportedScenarioIds();
export type SupportedScenario = string;

export const TARGET_CATALOG: Record<string, TargetSpec[]> = Object.fromEntries(
  supportedScenarioIds().map((id) => [
    id,
    [...(getScenarioRecipe(id)?.capability.targetSpecs ?? [])],
  ]),
);

/** 某场景要求必须给出的已知量 / 问项 / 假设（唯一事实来源在 capability） */
export function requirementOf(scenario: string): {
  givens: string[];
  targets: string[];
  assumptions: string[];
} {
  const capability = getScenarioRecipe(scenario)?.capability;
  return capability
    ? {
        givens: [...capability.requiredGivens],
        targets: [...capability.requiredTargets],
        assumptions: [...capability.requiredAssumptions],
      }
    : { givens: [], targets: [], assumptions: [] };
}

export function targetSpecsOf(scenario: string): TargetSpec[] {
  return TARGET_CATALOG[scenario] ?? [];
}
