/**
 * ScenarioCapability —— 场景能力清单（架构底座第 1 项）
 *
 * 一个场景"能做什么、需要什么、用到哪些原语"只在这里声明一次，
 * 与 recipe 放在一起。目录、完整性校验、LLM 提示词、契约测试全部从它派生。
 *
 * 设计约定：
 *  1. TS 联合类型（SIUnit / GeometryIR.kind / ModelForceDef.kind 等）仍是
 *     "已验证核心"，不为了扩展场景而整体放宽；
 *  2. 超出核心联合的种类走 extensions，由本清单显式声明、运行时校验放行，
 *     类型层收紧留给后续阶段，避免一次性破坏全链路类型安全；
 *  3. primitives / outputSources / rendererKinds 是"声明"，契约测试负责核对
 *     它们与 recipe.build()/outputs() 实际产出一致，防止清单与实现漂移。
 */
import type { ModelOutputDef } from "../model/types.js";
import type { SIUnit } from "./types.js";

export interface TargetSpec {
  id: string;
  label: string;
  unit: SIUnit;
  /** 规则版识别问项用的正则；LLM 版只用 id/label/unit */
  pattern: RegExp;
}

export interface QuantityHint {
  id: string;
  label: string;
  symbol?: string;
  /** 规则版从题面抽取该量的正则 */
  pattern: RegExp;
  fallbackUnit: SIUnit;
}

/** 本场景使用的模型层原语 id/kind（构建 Config 时实际出现的值） */
export interface CapabilityPrimitives {
  readonly geometries: readonly string[];
  readonly constraints: readonly string[];
  readonly forces: readonly string[];
  readonly motions: readonly string[];
  readonly events: readonly string[];
}

/**
 * 超出 TS 核心联合的扩展种类。
 * 目前三个内置场景均为空；机制先立住，后续新增单位/几何/力时只改 recipe。
 */
export interface CapabilityExtensions {
  readonly units: readonly string[];
  readonly geometryKinds: readonly string[];
  readonly constraintTypes: readonly string[];
  readonly forceTypes: readonly string[];
  readonly eventTypes: readonly string[];
  readonly bodyTypes: readonly string[];
  readonly motionIds: readonly string[];
  readonly outputSourceKinds: readonly string[];
  readonly rendererKinds: readonly string[];
}

export const EMPTY_EXTENSIONS: CapabilityExtensions = {
  units: [],
  geometryKinds: [],
  constraintTypes: [],
  forceTypes: [],
  eventTypes: [],
  bodyTypes: [],
  motionIds: [],
  outputSourceKinds: [],
  rendererKinds: [],
};

/** 一个场景的完整能力声明 */
export interface ScenarioCapability {
  readonly id: string;
  /** 提示词里给模型看的自然语言名称 */
  readonly description: string;
  readonly requiredGivens: readonly string[];
  readonly requiredTargets: readonly string[];
  readonly requiredAssumptions: readonly string[];
  readonly ruleHints: {
    readonly scenario: RegExp;
    readonly quantities: readonly QuantityHint[];
  };
  readonly targetSpecs: readonly TargetSpec[];
  readonly primitives: CapabilityPrimitives;
  /** recipe.outputs() 允许的取值词汇 */
  readonly outputSources: readonly ModelOutputDef["source"]["kind"][];
  /** 渲染层需要能画出的几何 kind（对应 ModelGeometryDef.kind） */
  readonly rendererKinds: readonly string[];
  readonly extensions: CapabilityExtensions;
  /**
   * 一条能被本场景规则解析、且达到 ready_for_simulation 的样例题面。
   * 契约测试从它自动生成端到端检查；新增场景必须提供，测试代码零改动。
   */
  readonly sampleText: string;
}

type CapabilityInput = {
  id: string;
  description: string;
  requiredGivens: readonly string[];
  requiredTargets: readonly string[];
  requiredAssumptions: readonly string[];
  ruleHints: { scenario: RegExp; quantities: readonly QuantityHint[] };
  targetSpecs: readonly TargetSpec[];
  primitives?: Partial<CapabilityPrimitives>;
  outputSources?: readonly ModelOutputDef["source"]["kind"][];
  rendererKinds?: readonly string[];
  extensions?: Partial<CapabilityExtensions>;
  sampleText: string;
};

/** recipe 里声明能力用的构造函数：未写的维度补空，避免样板重复 */
export function defineCapability(input: CapabilityInput): ScenarioCapability {
  return {
    id: input.id,
    description: input.description,
    requiredGivens: [...input.requiredGivens],
    requiredTargets: [...input.requiredTargets],
    requiredAssumptions: [...input.requiredAssumptions],
    ruleHints: {
      scenario: input.ruleHints.scenario,
      quantities: [...input.ruleHints.quantities],
    },
    targetSpecs: [...input.targetSpecs],
    primitives: {
      geometries: [...(input.primitives?.geometries ?? [])],
      constraints: [...(input.primitives?.constraints ?? [])],
      forces: [...(input.primitives?.forces ?? [])],
      motions: [...(input.primitives?.motions ?? [])],
      events: [...(input.primitives?.events ?? [])],
    },
    outputSources: [...(input.outputSources ?? [])],
    rendererKinds: [...(input.rendererKinds ?? [])],
    extensions: {
      units: [...(input.extensions?.units ?? [])],
      geometryKinds: [...(input.extensions?.geometryKinds ?? [])],
      constraintTypes: [...(input.extensions?.constraintTypes ?? [])],
      forceTypes: [...(input.extensions?.forceTypes ?? [])],
      eventTypes: [...(input.extensions?.eventTypes ?? [])],
      bodyTypes: [...(input.extensions?.bodyTypes ?? [])],
      motionIds: [...(input.extensions?.motionIds ?? [])],
      outputSourceKinds: [...(input.extensions?.outputSourceKinds ?? [])],
      rendererKinds: [...(input.extensions?.rendererKinds ?? [])],
    },
    sampleText: input.sampleText,
  };
}

/** 合并多个场景的扩展种类；纯函数，便于契约测试不污染全局注册表 */
export function mergeCapabilityExtensions(
  capabilities: readonly ScenarioCapability[],
): CapabilityExtensions {
  const union = (pick: (cap: ScenarioCapability) => readonly string[]): string[] => [
    ...new Set(capabilities.flatMap(pick)),
  ];
  return {
    units: union((cap) => cap.extensions.units),
    geometryKinds: union((cap) => cap.extensions.geometryKinds),
    constraintTypes: union((cap) => cap.extensions.constraintTypes),
    forceTypes: union((cap) => cap.extensions.forceTypes),
    eventTypes: union((cap) => cap.extensions.eventTypes),
    bodyTypes: union((cap) => cap.extensions.bodyTypes),
    motionIds: union((cap) => cap.extensions.motionIds),
    outputSourceKinds: union((cap) => cap.extensions.outputSourceKinds),
    rendererKinds: union((cap) => cap.extensions.rendererKinds),
  };
}
