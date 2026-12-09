/**
 * 场景注册表 —— 解析层与模型层之间的唯一场景事实源
 *
 * 一个场景的全部知识只注册一次：
 *   - ScenarioCapability：必抽量/必答问项/必备假设、规则线索、原语清单、
 *     答案取值词汇、渲染原语与扩展种类（唯一事实源）
 *   - ProblemIR 场景骨架（坐标系、物体、几何、约束、受力、阶段、候选事件）
 *   - ProblemIR → ModelSceneConfig 的构建函数与答案取值映射
 *
 * catalog / validate / assemble / rule / llm / builder 全部从 capability 派生，
 * 新增场景只需 registerScenario(recipe)，不再改六个地方。
 */
import type { ModelOutputDef, ModelSceneConfig } from "../../model/types.js";
import {
  mergeCapabilityExtensions,
  type CapabilityExtensions,
  type QuantityHint,
  type ScenarioCapability,
  type TargetSpec,
} from "../capability.js";
import type { ParseRequest } from "../parser/types.js";
import type { ParserKind, ProblemIR } from "../types.js";

export type { CapabilityExtensions, QuantityHint, ScenarioCapability, TargetSpec } from "../capability.js";

/** 解析器抽出的"事实"，场景骨架由 recipe 统一装配 */
export interface ScenarioExtractionFacts {
  scenarioKind: string;
  givens: ProblemIR["givens"];
  targets: ProblemIR["targets"];
  assumptions: ProblemIR["assumptions"];
  answerFormat?: { significantDigits?: number; decimalPlaces?: number };
  confidence: number;
  evidence: string[];
  warnings: string[];
  parser: ParserKind;
}

export interface ScenarioAssemblyInput {
  request: ParseRequest;
  extraction: ScenarioExtractionFacts;
}

/** 一个场景的 ProblemIR 骨架；assembleProblemIR 负责补齐公共字段与校验 */
export interface ScenarioSkeleton {
  frame: ProblemIR["frame"];
  bodies: ProblemIR["bodies"];
  geometry: ProblemIR["geometry"];
  relations: ProblemIR["relations"];
  constraints: ProblemIR["constraints"];
  forces: ProblemIR["forces"];
  initialConditions: ProblemIR["initialConditions"];
  motionStages: ProblemIR["motionStages"];
  candidateEvents: ProblemIR["candidateEvents"];
  /** 写入 validation.geometryValid：几何声明是否已能确定 */
  geometryValid: boolean;
}

export interface ScenarioRecipe {
  /** 与 capability.id、ir.scenario.kind 完全一致 */
  id: string;
  /** 场景能力清单：所有场景知识的唯一声明处 */
  capability: ScenarioCapability;
  assemble(input: ScenarioAssemblyInput): ScenarioSkeleton;
  build(ir: ProblemIR): ModelSceneConfig;
  outputs(ir: ProblemIR): ModelOutputDef[];
}

const RECIPES = new Map<string, ScenarioRecipe>();

export function registerScenario(recipe: ScenarioRecipe): void {
  if (RECIPES.has(recipe.id)) {
    throw new Error(`场景 ${recipe.id} 已注册，不能重复注册`);
  }
  if (recipe.capability.id !== recipe.id) {
    throw new Error(`场景 ${recipe.id} 的 capability.id 不一致：${recipe.capability.id}`);
  }
  const specIds = new Set(recipe.capability.targetSpecs.map((spec) => spec.id));
  for (const targetId of recipe.capability.requiredTargets) {
    if (!specIds.has(targetId)) {
      throw new Error(`场景 ${recipe.id} 的必答问项 ${targetId} 没有对应的 targetSpec`);
    }
  }
  RECIPES.set(recipe.id, recipe);
}

export function getScenarioRecipe(id: string): ScenarioRecipe | undefined {
  return RECIPES.get(id);
}

export function requireScenarioRecipe(id: string): ScenarioRecipe {
  const recipe = RECIPES.get(id);
  if (!recipe) {
    throw new Error(
      `未注册场景 ${id}，已注册：${supportedScenarioIds().join("、") || "（空）"}`,
    );
  }
  return recipe;
}

export function supportedScenarioIds(): string[] {
  return [...RECIPES.keys()];
}

export function allCapabilities(): ScenarioCapability[] {
  return [...RECIPES.values()].map((recipe) => recipe.capability);
}

/** 汇总所有场景声明的扩展种类，供运行时校验放行 */
export function capabilityExtensions(): CapabilityExtensions {
  return mergeCapabilityExtensions(allCapabilities());
}

export function allTargetSpecs(): TargetSpec[] {
  return allCapabilities().flatMap((capability) => [...capability.targetSpecs]);
}

export function allQuantityHints(): QuantityHint[] {
  return allCapabilities().flatMap((capability) => [...capability.ruleHints.quantities]);
}

// 内置场景在此一次性注册；recipe 对 registry 只有类型依赖，不构成运行期循环。
import { projectileRecipe } from "./projectile.js";
import { springRecipe } from "./spring.js";
import { connectionRecipe } from "./connection.js";
import { smoothInclineRecipe, frictionInclineRecipe, appliedInclineRecipe } from "./incline.js";
registerScenario(projectileRecipe);
registerScenario(springRecipe);
registerScenario(connectionRecipe);
registerScenario(smoothInclineRecipe);
registerScenario(frictionInclineRecipe);
registerScenario(appliedInclineRecipe);
