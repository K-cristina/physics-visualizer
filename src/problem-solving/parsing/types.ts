/**
 * PARSING-BASELINE-001 文本解析基线契约。
 *
 * 本文件只描述「题目文本 → 候选字段 + span」的评测结构，不是新的
 * ProblemSolvingCase 顶层契约；案例仍复用 contracts/types.ts。
 */

/** 全项目统一 span 口径：UTF-16 code unit，左闭右开。 */
export type SpanUnit = "utf16-code-unit";

export interface SourceSpan {
  start: number;
  end: number;
  /** 必须与原文 slice(start, end) 完全一致，用于机器自检。 */
  text: string;
}

export type SpanStatus = "present" | "unavailable";

export type NoSpanReason =
  | "not_present_in_text"
  | "metadata_only"
  | "inlined_diagram"
  | "option_text_span_only"
  | "empty_field";

export interface SpannedField {
  span: SourceSpan | null;
  spanStatus: SpanStatus;
  noSpanReason?: NoSpanReason;
}

export type QuantityStatus = "extracted" | "blank" | "ambiguous" | "isotope_candidate";

export interface QuantityPrediction extends SpannedField {
  quantityId: string;
  /** 数值原始字符串，含正负号、科学计数法、根式或分数；不做不可逆清洗。 */
  rawText: string;
  /** 规范化候选：有限数为 number；根式/分数等保留可读字符串；无法规范化为 null。 */
  normalizedValue: number | string | null;
  sign: "positive" | "negative" | "implicit_positive" | "unavailable";
  /** 数值自身的 span（不含单位），用于独立核验数值。 */
  numberSpan: SourceSpan;
  unitCandidate: string | null;
  unitSpan: SourceSpan | null;
  unitStatus: "candidate" | "ambiguous" | "unavailable";
  status: QuantityStatus;
  warnings: string[];
}

export interface OptionPrediction extends SpannedField {
  optionId: string;
  label: string;
  text: string;
  /** 所属小问；无小问时为 null。 */
  subQuestionId: string | null;
}

export type FormulaMethod = "equation" | "reaction" | "inequality" | "radical" | "candidate";

export interface FormulaSpanPrediction extends SpannedField {
  formulaId: string;
  text: string;
  method: FormulaMethod;
  /** 右侧为空或占位符时记 true，避免被误当完整等式。 */
  incomplete: boolean;
}

export interface SubQuestionPrediction extends SpannedField {
  subQuestionId: string;
  label: string;
  text: string;
}

export type DiagramSource = "text" | "manifest";

export interface DiagramReferencePrediction extends SpannedField {
  referenceId: string;
  text: string;
  source: DiagramSource;
  kind: "text_hint" | "manifest_flag" | "inline_asset";
}

export interface ParsingPrediction {
  sampleId: string;
  parserVersion: string;
  spanUnit: SpanUnit;
  sourceEvidenceIds: string[];
  questionText: string;
  questionTextSpan: SourceSpan;
  stem: { text: string } & SpannedField;
  options: OptionPrediction[];
  quantities: QuantityPrediction[];
  formulaSpans: FormulaSpanPrediction[];
  subQuestions: SubQuestionPrediction[];
  diagramReferences: DiagramReferencePrediction[];
  warnings: string[];
  /** 来源元数据原样透传，不参与规则与阈值。 */
  source: {
    repository: string;
    commit: string;
    path: string;
    blobSha: string;
  };
  asset: {
    diagramReferenced: boolean;
    inlineDiagramAvailable: boolean;
    inputKind: string;
  };
  exam: {
    module: string;
    questionType: string;
  };
}

export interface ParsingManifestRecord {
  sampleId: string;
  questionText: string;
  referenceAnswer?: string;
  source: { repository: string; commit: string; path: string; blobSha: string };
  asset: {
    diagramReferenced: boolean;
    inlineDiagramAvailable: boolean;
    inputKind: string;
  };
  exam: { module: string; questionType?: string };
  questionType: string;
  parsingEligible: boolean;
}

export const PARSING_BASELINE_VERSION = "deterministic-text-v0.1.0";
export const PARSING_EVIDENCE_ID = "evidence-parsing-baseline-question";
