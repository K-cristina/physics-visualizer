/**
 * 场景注册表 —— 解析层与模型层之间的唯一场景事实源
 *
 * 一个场景的全部知识只在这里注册一次：
 *   - 必抽已知量 / 必答问项 / 必备假设（供完整性评估与 LLM 提示词）
 *   - 规则版识别线索（场景判据、参数正则、问项词表）
 *   - ProblemIR 场景骨架（坐标系、物体、几何、约束、受力、阶段、候选事件）
 *   - ProblemIR → ModelSceneConfig 的构建函数与答案取值映射
 *
 * catalog / validate / assemble / rule / llm / builder 全部从这里派生，
 * 新增场景只需 registerScenario(recipe)，不再改六个地方。
 */
import type { ModelOutputDef, ModelSceneConfig } from "../../model/types.js";
import type { ParseRequest } from "../parser/types.js";
import type { ParserKind, ProblemIR, Quantity, SIUnit, TargetIR } from "../types.js";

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

/** 解析器抽出的"事实"，场景骨架由 recipe 统一装配 */
export interface ScenarioExtractionFacts {
  scenarioKind: string;
  givens: Quantity[];
  targets: TargetIR[];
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
  /** 与 ir.scenario.kind 完全一致 */
  id: string;
  /** 提示词里给模型看的自然语言名称 */
  description: string;
  requiredGivens: string[];
  requiredTargets: string[];
  requiredAssumptions: string[];
  ruleHints: {
    scenario: RegExp;
    quantities: QuantityHint[];
  };
  targetSpecs: TargetSpec[];
  assemble(input: ScenarioAssemblyInput): ScenarioSkeleton;
  build(ir: ProblemIR): ModelSceneConfig;
  outputs(ir: ProblemIR): ModelOutputDef[];
}

const RECIPES = new Map<string, ScenarioRecipe>();

export function registerScenario(recipe: ScenarioRecipe): void {
  if (RECIPES.has(recipe.id)) {
    throw new Error(`场景 ${recipe.id} 已注册，不能重复注册`);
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

export function allTargetSpecs(): TargetSpec[] {
  return [...RECIPES.values()].flatMap((recipe) => recipe.targetSpecs);
}

export function allQuantityHints(): QuantityHint[] {
  return [...RECIPES.values()].flatMap((recipe) => recipe.ruleHints.quantities);
}

// 内置场景在此一次性注册；recipe 对 registry 只有类型依赖，不构成运行期循环。
import { projectileRecipe } from "./projectile.js";
import { springRecipe } from "./spring.js";
import { connectionRecipe } from "./connection.js";
registerScenario(projectileRecipe);
registerScenario(springRecipe);
registerScenario(connectionRecipe);
