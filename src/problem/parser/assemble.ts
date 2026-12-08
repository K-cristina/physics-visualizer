/**
 * ProblemIR 装配
 *
 * 规则解析器与 LLM 解析器只负责"从文本里抽出什么"，
 * 场景骨架（坐标系、物体、几何、约束、受力、阶段、候选事件）在这里统一拼装。
 *
 * 这样做的原因：
 *  1. 解析器可替换（规则版 / LLM 版 / 手工版），但产出的 ProblemIR 结构恒定；
 *  2. 骨架只有一处定义，新增场景时只改这里，不重复写两遍；
 *  3. 装配完统一走 assessProblemIR + validateProblemIR，两条路径的校验口径一致。
 */
import type {
  AssumptionIR,
  ParserKind,
  ProblemIR,
  Quantity,
  TargetIR,
} from "../types.js";
import { assessProblemIR, validateProblemIR } from "../validate.js";
import type { ParseRequest } from "./types.js";

/** 解析器抽出的"事实"，不含场景骨架 */
export interface ProblemExtraction {
  /** 场景类型，如 "projectile.horizontal_launch" */
  scenarioKind: string;
  givens: Quantity[];
  targets: TargetIR[];
  assumptions: AssumptionIR[];
  /** 题目显式要求的答案格式 */
  answerFormat?: { significantDigits?: number; decimalPlaces?: number };
  /** 场景判定的把握程度 */
  confidence: number;
  /** 判定依据的原题片段 */
  evidence: string[];
  warnings: string[];
  parser: ParserKind;
}

function valueOf(givens: readonly Quantity[], id: string): number | undefined {
  return givens.find((given) => given.id === id)?.value;
}

/**
 * 把解析结果装配成完整的 ProblemIR。
 * 目前只实现 projectile.horizontal_launch 的骨架，其他场景抛错（由上层映射成
 * ProblemParseError 的 unsupported_scenario）。
 */
export function assembleProblemIR(
  request: ParseRequest,
  extraction: ProblemExtraction,
): ProblemIR {
  if (extraction.scenarioKind !== "projectile.horizontal_launch") {
    throw new Error(`尚未支持的场景类型：${extraction.scenarioKind}`);
  }

  const { givens, targets, assumptions } = extraction;
  const h = valueOf(givens, "h");
  const v0 = valueOf(givens, "v0");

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
    frame: {
      units: "SI",
      originAnchor: "launch_point",
      origin: { x: 0, y: 0 },
      xAxis: "initial_velocity",
      yAxis: "up",
      gravityDirection: { x: 0, y: -1 },
      groundYExpr: "-h",
    },
    givens,
    assumptions,
    bodies: [
      {
        id: "ball_001",
        type: "ball",
        mass: null,
        initial: {
          position: { x: 0, y: 0 },
          velocity: v0 !== undefined ? { x: v0, y: 0 } : null,
          motionState: "launched",
        },
        sourceType: "inferred",
        confidence: 0.95,
      },
    ],
    geometry: [
      {
        id: "table",
        kind: "table_top",
        params: { edgeAt: "origin" },
        sourceType: "inferred",
      },
      {
        id: "ground",
        kind: "ground",
        params: { y: h !== undefined ? -h : null },
        sourceType: h !== undefined ? "explicit" : "inferred",
      },
    ],
    relations: [
      {
        id: "rel_ball_table",
        type: "lies_on",
        sourceId: "ball_001",
        targetId: "table",
        contactSide: "unilateral-outer",
        sourceType: "inferred",
        verification: "pending_physics",
      },
      {
        id: "rel_table_ground",
        type: "connected_geometry",
        sourceId: "table",
        targetId: "ground",
        sourceType: "inferred",
      },
    ],
    constraints: [
      {
        id: "constraint.ground",
        type: "surface_constraint",
        objectId: "ball_001",
        geometryId: "ground",
        sourceType: "physical_model",
      },
    ],
    forces: [
      {
        id: "force.gravity",
        type: "gravity",
        targetObject: "ball_001",
        sourceType: "physical_model",
      },
    ],
    initialConditions: [
      {
        objectId: "ball_001",
        position: { x: 0, y: 0 },
        velocity: v0 !== undefined ? { x: v0, y: 0 } : null,
        sourceType: "inferred",
      },
    ],
    motionStages: [
      {
        id: "stage.flight",
        objectId: "ball_001",
        motionType: "projectile_motion",
        regionId: "ground",
        sourceType: "inferred",
      },
    ],
    candidateEvents: [
      {
        id: "event.landing",
        type: "landing",
        objectId: "ball_001",
        sourceType: "inferred",
        verification: "pending_physics",
      },
    ],
    unknowns: [],
    targets,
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
      geometryValid: h !== undefined,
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
      geometryValid: h !== undefined,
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
