import type { ProblemSolvingCase } from "../contracts/types.js";
import { extractFormulaSpans } from "./formulas.js";
import { extractQuantities, spanOf } from "./numbers.js";
import { extractDiagramReferences, extractStructure } from "./structure.js";
import {
  PARSING_BASELINE_VERSION,
  PARSING_EVIDENCE_ID,
  type ParsingManifestRecord,
  type ParsingPrediction,
} from "./types.js";

function transcriptionWarnings(text: string): string[] {
  const warnings: string[] = [];
  if (/上题/.test(text)) warnings.push("题目依赖上文（如上题），当前文本无法独立确定条件");
  if (/ΔΕ/.test(text)) warnings.push("ΔΕ 混用希腊大写 Epsilon 与拉丁 E，保留原文不纠正");
  if (/\b[vF]\b|vF|FN|v_B|F_N/.test(text)) {
    warnings.push("检测到未统一下标的速度/力符号（如 vF、FN），span 保留原文");
  }
  if (/_{2,}|___|__/.test(text)) warnings.push("存在填空占位符，数值不可用");
  if (/（[^）]*选填[^）]*）|\(选填/.test(text)) warnings.push("存在选填项，未替代为具体数值");
  if (/\d+[⁰¹²³⁴⁵⁶⁷⁸⁹][₀₁₂₃₄₅₆₇₈₉]*[A-Za-z]/.test(text)) {
    warnings.push("核素上下标使用 Unicode 上下标字符，不作为物理量数值");
  }
  if (/图\s*\d|如图|图像|图所示/.test(text) && !text.includes("原卷")) {
    warnings.push("题干含图示线索，但文本转录不含图中数值与标注");
  }
  return warnings;
}

/** 确定性文本解析：只抽取候选字段与 span，不做物理理解、不使用参考答案。 */
export function parseProblemText(record: ParsingManifestRecord): ParsingPrediction {
  if (!record.parsingEligible) {
    throw new Error(`sample ${record.sampleId} 不是文本解析候选`);
  }
  const text = record.questionText;
  const structure = extractStructure(text);
  const boundaries = structure.markers.map((marker) => marker.start);
  const quantities = extractQuantities(text, { cutoffs: boundaries });
  const formulaSpans = extractFormulaSpans(text, { boundaries });
  const diagramReferences = extractDiagramReferences(text, record);
  const warnings = [
    ...structure.warnings,
    ...transcriptionWarnings(text),
    ...quantities.flatMap((quantity) => quantity.warnings),
  ];

  const blankQuantities = quantities.filter(
    (quantity) => quantity.normalizedValue === null && quantity.status !== "isotope_candidate",
  );
  if (blankQuantities.length > 0) {
    warnings.push(`${blankQuantities.length} 个数值候选无法规范化，保留原文字符串`);
  }

  return {
    sampleId: record.sampleId,
    parserVersion: PARSING_BASELINE_VERSION,
    spanUnit: "utf16-code-unit",
    sourceEvidenceIds: [PARSING_EVIDENCE_ID],
    questionText: text,
    questionTextSpan: spanOf(text, 0, text.length),
    stem: structure.stem,
    options: structure.options,
    quantities,
    formulaSpans,
    subQuestions: structure.subQuestions,
    diagramReferences,
    warnings: [...new Set(warnings)],
    source: {
      repository: record.source.repository,
      commit: record.source.commit,
      path: record.source.path,
      blobSha: record.source.blobSha,
    },
    asset: {
      diagramReferenced: record.asset.diagramReferenced,
      inlineDiagramAvailable: record.asset.inlineDiagramAvailable,
      inputKind: record.asset.inputKind,
    },
    exam: {
      module: typeof record.exam.module === "string" ? record.exam.module : "未分类",
      questionType: record.questionType,
    },
  };
}

/**
 * 将解析预测挂到现有 ProblemSolvingCase 的 extensions，不新增顶层字段、
 * 不替换 frictionPilotParser、不触碰 solving/verification 阶段。
 */
export function attachParsingToCase(
  problemCase: ProblemSolvingCase,
  prediction: ParsingPrediction,
): ProblemSolvingCase {
  const next = structuredClone(problemCase);
  if (!next.evidence.some((item) => item.evidenceId === PARSING_EVIDENCE_ID)) {
    next.evidence.push({
      evidenceId: PARSING_EVIDENCE_ID,
      sourceType: "user_input",
      description: "PARSING-BASELINE-001 确定性文本解析的原文证据锚点",
    });
  }
  next.extensions = {
    ...(next.extensions ?? {}),
    parsingBaseline: prediction,
  };
  return next;
}
