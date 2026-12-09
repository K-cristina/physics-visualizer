/**
 * 契约用例生成器（架构底座第 7 项）
 *
 * 把"新增一个场景要补哪些测试"变成从 capability 自动派生：
 * 每个已注册场景生成一组标准契约用例，测试文件只遍历结果、不含场景字面量。
 *
 * 新增场景成本 = 写好 recipe（含 capability.sampleText）+ registerScenario 一次，
 * 契约测试零改动。SUP-1 用探针 recipe 验证这一点。
 */
import type { ScenarioCapability } from "./capability.js";
import { allCapabilities } from "./scenarios/registry.js";

/** 单个场景的一组自动生成契约用例 */
export interface ContractCase {
  /** 场景 id */
  id: string;
  capability: ScenarioCapability;
  /** 用于端到端契约检查的样例题面（来自 capability，不在测试里硬编码） */
  sampleText: string;
  /** 该场景必须通过的标准契约检查项名称 */
  checks: readonly ContractCheckName[];
}

export type ContractCheckName =
  | "catalog_and_requirements"
  | "targets_have_outputs"
  | "builder_dispatch"
  | "prompt_vocabulary"
  | "skeleton_and_unknowns"
  | "primitives_match_config";

export const ALL_CONTRACT_CHECKS: readonly ContractCheckName[] = [
  "catalog_and_requirements",
  "targets_have_outputs",
  "builder_dispatch",
  "prompt_vocabulary",
  "skeleton_and_unknowns",
  "primitives_match_config",
];

/**
 * 纯函数：按给定 capabilities 生成契约用例。
 * 新增场景只需多传一条 capability 描述，检查项自动生成——测试无需知道场景细节。
 */
export function contractCasesFor(
  capabilities: readonly ScenarioCapability[],
): ContractCase[] {
  return capabilities.map((capability) => ({
    id: capability.id,
    capability,
    sampleText: capability.sampleText,
    checks: ALL_CONTRACT_CHECKS,
  }));
}

/** 从注册表为每个场景生成完整契约用例；运行期注册的新场景自动进入。 */
export function contractCasesFromRegistry(): ContractCase[] {
  return contractCasesFor(allCapabilities());
}

/**
 * 校验一个场景的能力声明是否"契约完备"：能生成全部检查项所需的数据。
 * 这是新增场景能否被自动验收的硬条件——缺任一项就无法生成契约用例。
 */
export function contractCompleteness(capability: ScenarioCapability): string[] {
  const missing: string[] = [];
  if (!capability.sampleText?.trim()) missing.push("sampleText");
  if (capability.requiredTargets.length === 0) missing.push("requiredTargets");
  for (const target of capability.requiredTargets) {
    if (!capability.targetSpecs.some((spec) => spec.id === target)) {
      missing.push(`targetSpec:${target}`);
    }
  }
  if (capability.ruleHints.quantities.length === 0) missing.push("ruleHints.quantities");
  if (!capability.ruleHints.scenario) missing.push("ruleHints.scenario");
  return missing;
}

/** 汇总所有场景的契约完备性缺口；空数组表示每个场景都能自动生成契约测试。 */
export function allContractGaps(): Record<string, string[]> {
  const gaps: Record<string, string[]> = {};
  for (const capability of allCapabilities()) {
    const missing = contractCompleteness(capability);
    if (missing.length > 0) gaps[capability.id] = missing;
  }
  return gaps;
}
