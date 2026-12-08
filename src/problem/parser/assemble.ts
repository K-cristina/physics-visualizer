/**
 * ProblemIR 装配
 *
 * 规则解析器与 LLM 解析器只负责"从文本里抽出什么"，
 * 场景骨架（坐标系、物体、几何、约束、受力、阶段、候选事件）由 ScenarioRecipe 提供。
 *
 * 这样做的原因：
 *  1. 解析器可替换（规则版 / LLM 版 / 手工版），但产出的 ProblemIR 结构恒定；
 *  2. 骨架只在注册的 recipe 里定义一次，新增场景不在这里加 if-else；
 *  3. 装配完统一走 assessProblemIR + validateProblemIR，两条路径的校验口径一致。
 */
import { requireScenarioRecipe, type ScenarioExtractionFacts } from "../scenarios/registry.js";
import { assessProblemIR, validateProblemIR } from "../validate.js";
import type { ProblemIR } from "../types.js";
import type { ParseRequest } from "./types.js";

/** 解析器抽出的"事实"，不含场景骨架 */
export interface ProblemExtraction extends ScenarioExtractionFacts {}

/**
 * 把解析结果装配成完整的 ProblemIR。
 * 场景骨架由注册表按 scenarioKind 分派；未注册的场景直接抛错。
 */
export function assembleProblemIR(
  request: ParseRequest,
  extraction: ProblemExtraction,
): ProblemIR {
  const recipe = requireScenarioRecipe(extraction.scenarioKind);
  const { geometryValid, ...skeleton } = recipe.assemble({ request, extraction });
  const { givens, targets, assumptions } = extraction;

  const draft: ProblemIR = {
    schemaVersion: "1.0",
    sceneId: `scene_${request.questionId}`,
    questionId: request.questionId,
    status: "parsing",
    source: {
      kind: "gaokao_text",
      // 纯图片输入时 text 为空，但契约要求非空；用占位符说明来源。
      // images 是 source 的预留字段，模型与页面都按 data URL 传入。
      text: request.text.trim() || "[题面截图]",
      ...(request.images && request.images.length > 0
        ? { images: [...request.images] }
        : {}),
    },
    scenario: {
      kind: extraction.scenarioKind,
      confidence: extraction.confidence,
      evidence: extraction.evidence,
    },
    ...skeleton,
    givens,
    assumptions,
    targets,
    unknowns: [],
    outputSpec: {
      showEventCoordinates: true,
      accelerationMode: "magnitude",
      showVectorArrows: true,
      precision: 6,
      ...(extraction.answerFormat
        ? { answerFormat: { ...extraction.answerFormat, source: "explicit" as const } }
        : {}),
    },
    validation: {
      schemaValid: true,
      parametersComplete: false,
      geometryValid,
      constraintsValid: true,
      issues: [],
    },
    parseMeta: {
      parser: extraction.parser,
      confidence: extraction.confidence,
      unresolved: [],
      warnings: extraction.warnings,
    },
  };

  const assessment = assessProblemIR(draft);
  const result: ProblemIR = {
    ...draft,
    status: assessment.status,
    unknowns: assessment.unknowns,
    validation: {
      schemaValid: true,
      parametersComplete: assessment.status === "ready_for_simulation",
      geometryValid,
      constraintsValid: true,
      issues: assessment.issues,
    },
    parseMeta: {
      ...draft.parseMeta,
      unresolved: assessment.issues,
    },
  };

  validateProblemIR(result);
  return result;
}
