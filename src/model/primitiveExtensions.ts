/**
 * 能力清单声明的扩展原语与内核注册表之间的校验桥。
 *
 * 内核不依赖 problem 层类型：这里只接受结构化声明（duck typing）。
 * 新增场景在 capability.extensions 里声明要用的 motion / force / constraint / event，
 * 启动处 import 对应原语文件完成注册后，checkPrimitiveExtensions() 应返回空数组。
 */
import { registeredConstraintKinds } from "./constraints.js";
import { registeredEventIds } from "./events.js";
import { registeredForceKinds } from "./forces.js";
import { registeredMotionIds } from "./motions.js";

export interface PrimitiveExtensionClaims {
  readonly motionIds?: readonly string[];
  readonly forceKinds?: readonly string[];
  readonly constraintKinds?: readonly string[];
  readonly eventIds?: readonly string[];
}

export interface PrimitiveExtensionIssue {
  kind: keyof PrimitiveExtensionClaims;
  id: string;
}

export function checkPrimitiveExtensions(
  claims: PrimitiveExtensionClaims,
): PrimitiveExtensionIssue[] {
  const available = {
    motionIds: new Set(registeredMotionIds()),
    forceKinds: new Set(registeredForceKinds()),
    constraintKinds: new Set(registeredConstraintKinds()),
    eventIds: new Set(registeredEventIds()),
  } as const;

  const issues: PrimitiveExtensionIssue[] = [];
  for (const key of Object.keys(available) as (keyof typeof available)[]) {
    for (const id of claims[key] ?? []) {
      if (!available[key].has(id)) issues.push({ kind: key, id });
    }
  }
  return issues;
}
