/**
 * 能力注册表：按实现状态与适用条件做路由，不做物理计算。
 *
 * 路由规则（对应 docs/architecture/problem-solving-architecture.md 第 6 节）：
 *   1. 未达到 solver_verified 的能力一律不参与自动求解。
 *   2. 达到 solver_verified 但未达 production_ready 的能力，只允许显式指定使用，
 *      不作为面向学生的默认能力。
 *   3. 题目条件落在 applicability 之外时拒绝，并给出可读原因。
 */

import type {
  CapabilityDefinition,
  ImplementationStatus,
  ProblemSpec,
} from "./contracts.js";

/** 允许参与确定性求解的最低状态。 */
const SOLVABLE_STATUSES: readonly ImplementationStatus[] = [
  "solver_verified",
  "composable",
  "production_ready",
];

/** 允许作为学生默认能力的最低状态。 */
const DEFAULT_STATUSES: readonly ImplementationStatus[] = ["production_ready"];

export type RegistryOutcome =
  | {
      status: "resolved";
      capability: CapabilityDefinition;
      /** true 表示该能力已达 production_ready，可作为默认推荐。 */
      eligibleAsDefault: boolean;
    }
  | { status: "unresolved"; reasonCode: string; explanation: string }
  | { status: "blocked"; reasonCode: string; explanation: string; blockingFields: string[] };

export class CapabilityRegistry {
  private readonly capabilities = new Map<string, CapabilityDefinition>();

  register(capability: CapabilityDefinition): void {
    if (this.capabilities.has(capability.capabilityId)) {
      throw new Error(`能力 ID 重复注册：${capability.capabilityId}`);
    }
    this.capabilities.set(capability.capabilityId, capability);
  }

  list(): CapabilityDefinition[] {
    return [...this.capabilities.values()];
  }

  get(capabilityId: string): CapabilityDefinition | null {
    return this.capabilities.get(capabilityId) ?? null;
  }

  /** 列出某一机制下可参与求解的能力，供“候选能力”展示。 */
  listByMechanism(mechanismId: string): CapabilityDefinition[] {
    return this.list().filter(
      (item) =>
        item.mechanismId === mechanismId && SOLVABLE_STATUSES.includes(item.implementationStatus),
    );
  }

  /**
   * 解析并校验：状态门槛 → 适用条件 → 阻断歧义。
   * 解析成功不代表求解成功；solve 仍可能返回 rejected。
   */
  resolve(spec: ProblemSpec, capabilityId?: string): RegistryOutcome {
    const candidates = capabilityId
      ? [this.get(capabilityId)].filter(
          (item): item is CapabilityDefinition => item !== null,
        )
      : this.listByMechanism(spec.mechanismId);

    if (candidates.length === 0) {
      return {
        status: "unresolved",
        reasonCode: "NO_CAPABILITY",
        explanation: `机制 ${spec.mechanismId} 下没有可参与确定性求解的能力。`,
      };
    }

    const usable = candidates.filter((item) =>
      SOLVABLE_STATUSES.includes(item.implementationStatus),
    );
    if (usable.length === 0) {
      const statuses = candidates
        .map((item) => `${item.capabilityId}(${item.implementationStatus})`)
        .join("、");
      return {
        status: "unresolved",
        reasonCode: "CAPABILITY_NOT_VERIFIED",
        explanation: `候选能力尚未达到 solver_verified，不允许进入自动求解：${statuses}`,
      };
    }

    const blocking = spec.ambiguities.filter((item) => item.blocking);
    if (blocking.length > 0) {
      return {
        status: "blocked",
        reasonCode: "BLOCKING_AMBIGUITY",
        explanation: `存在阻断型歧义，必须先与学生确认：${blocking
          .map((item) => item.description)
          .join("；")}`,
        blockingFields: blocking.map((item) => item.ambiguityId),
      };
    }

    for (const capability of usable) {
      const violations = checkApplicability(capability, spec);
      if (violations.length === 0) {
        return {
          status: "resolved",
          capability,
          eligibleAsDefault: DEFAULT_STATUSES.includes(capability.implementationStatus),
        };
      }
    }

    const detail = usable
      .map(
        (item) =>
          `${item.capabilityId}：${checkApplicability(item, spec).join("；")}`,
      )
      .join(" | ");
    return {
      status: "unresolved",
      reasonCode: "OUT_OF_APPLICABILITY",
      explanation: `没有能力满足当前题目条件。${detail}`,
    };
  }
}

/** 返回空数组表示完全满足；否则返回人类可读的违反项。 */
export function checkApplicability(
  capability: CapabilityDefinition,
  spec: ProblemSpec,
): string[] {
  const violations: string[] = [];
  for (const rule of capability.applicability) {
    const quantity = spec.quantities.find((item) => item.key === rule.key);
    if (!quantity) {
      violations.push(`缺少条件 ${rule.key}（${rule.label}）`);
      continue;
    }
    const value = quantity.value;
    if (!Number.isFinite(value)) {
      violations.push(`条件 ${rule.key} 非有限数值`);
      continue;
    }
    if (rule.equals !== undefined && Math.abs(value - rule.equals) > 1e-9) {
      violations.push(`${rule.label}，当前为 ${value}`);
      continue;
    }
    if (rule.min !== undefined && value < rule.min) {
      violations.push(`${rule.label}，当前 ${value} 小于下界 ${rule.min}`);
      continue;
    }
    if (rule.max !== undefined && value > rule.max) {
      violations.push(`${rule.label}，当前 ${value} 超过上界 ${rule.max}`);
    }
  }
  return violations;
}
