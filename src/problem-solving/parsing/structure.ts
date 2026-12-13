import { noSpan, spanOf } from "./numbers.js";
import type {
  DiagramReferencePrediction,
  OptionPrediction,
  ParsingManifestRecord,
  SpannedField,
  SubQuestionPrediction,
} from "./types.js";

interface Marker {
  start: number;
  end: number;
  label: string;
  kind: "option" | "subquestion";
}

/** 选项标签只在行首/空格/括号后识别，避免把变量名 A、B 误判为选项。 */
const OPTION_LABEL = /(^|[\s（(])([A-D])([.．、:：])(?=\s*\S)/g;
/** 小问标签：全角/半角括号数字，或带圈序号；不接受 A/B/C/D 选项编号。 */
const SUBQUESTION_LABEL = /(^|[\s（(，,。:：；;、])([(（]\s*\d{1,2}\s*[)）]|[①②③④⑤⑥⑦⑧⑨⑩])(?=\s*\S)/g;

function collectMarkers(text: string): Marker[] {
  const markers: Marker[] = [];

  OPTION_LABEL.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = OPTION_LABEL.exec(text)) !== null) {
    const labelStart = match.index + match[1].length;
    markers.push({
      start: labelStart,
      end: labelStart + match[2].length + match[3].length,
      label: match[2],
      kind: "option",
    });
  }

  SUBQUESTION_LABEL.lastIndex = 0;
  while ((match = SUBQUESTION_LABEL.exec(text)) !== null) {
    const labelStart = match.index + match[1].length;
    markers.push({
      start: labelStart,
      end: labelStart + match[2].length,
      label: match[2],
      kind: "subquestion",
    });
  }

  markers.sort((left, right) => left.start - right.start);
  return markers.filter((marker, index, all) =>
    index === 0 || marker.start !== all[index - 1].start,
  );
}

function segmentEnd(markerIndex: number, markers: Marker[], textLength: number): number {
  return markerIndex + 1 < markers.length ? markers[markerIndex + 1].start : textLength;
}

function trimSegmentSpan(
  text: string,
  start: number,
  end: number,
): { start: number; end: number } {
  let from = start;
  let to = end;
  while (from < to && /\s/.test(text[from])) from += 1;
  while (to > from && /\s/.test(text[to - 1])) to -= 1;
  return { start: from, end: to };
}

function emptyField(reason: SpannedField["noSpanReason"]): SpannedField {
  return noSpan(reason ?? "empty_field");
}

export interface StructureResult {
  stem: { text: string } & SpannedField;
  options: OptionPrediction[];
  subQuestions: SubQuestionPrediction[];
  markers: Marker[];
  warnings: string[];
}

export function extractStructure(text: string): StructureResult {
  const markers = collectMarkers(text);
  const warnings: string[] = [];
  const options: OptionPrediction[] = [];
  const subQuestions: SubQuestionPrediction[] = [];
  const subQuestionIds: string[] = [];

  markers.forEach((marker, index) => {
    if (marker.kind === "subquestion") {
      subQuestionIds.push(`SQ-${subQuestionIds.length + 1}`);
    }
  });

  let subquestionCursor = 0;
  let lastSubQuestionId: string | null = null;
  markers.forEach((marker, index) => {
    const next = segmentEnd(index, markers, text.length);
    const trimmed = trimSegmentSpan(text, marker.end, next);

    if (marker.kind === "subquestion") {
      const id = `SQ-${subquestionCursor + 1}`;
      subquestionCursor += 1;
      lastSubQuestionId = id;
      if (trimmed.end <= trimmed.start) {
        subQuestions.push({
          subQuestionId: id,
          label: marker.label,
          text: "",
          ...emptyField("empty_field"),
        });
        warnings.push(`小问 ${marker.label} 后无正文`);
        return;
      }
      subQuestions.push({
        subQuestionId: id,
        label: marker.label,
        text: text.slice(trimmed.start, trimmed.end),
        span: spanOf(text, trimmed.start, trimmed.end),
        spanStatus: "present",
      });
      return;
    }

    if (trimmed.end <= trimmed.start) {
      options.push({
        optionId: `OPT-${marker.label}`,
        label: marker.label,
        text: "",
        subQuestionId: lastSubQuestionId,
        ...emptyField("empty_field"),
      });
      warnings.push(`选项 ${marker.label} 后无文本`);
      return;
    }
    options.push({
      optionId: `OPT-${marker.label}`,
      label: marker.label,
      text: text.slice(trimmed.start, trimmed.end),
      subQuestionId: lastSubQuestionId,
      span: spanOf(text, trimmed.start, trimmed.end),
      spanStatus: "present",
    });
  });

  // 识别到 A/B/C/D 但缺失部分标签时给出提示，不自动补齐。
  const labels = options.map((option) => option.label);
  if (labels.length > 0 && new Set(labels).size !== labels.length) {
    warnings.push("检测到重复选项标签，保留原文边界不做合并");
  }

  const firstMarkerStart = markers.length > 0 ? markers[0].start : text.length;
  const stemTrimmed = trimSegmentSpan(text, 0, firstMarkerStart);
  const stem =
    stemTrimmed.end > stemTrimmed.start
      ? {
          text: text.slice(stemTrimmed.start, stemTrimmed.end),
          span: spanOf(text, stemTrimmed.start, stemTrimmed.end),
          spanStatus: "present" as const,
        }
      : { text: "", ...emptyField("empty_field") };

  return { stem, options, subQuestions, markers, warnings };
}

const DIAGRAM_HINTS = [
  "如图所示",
  "如下图",
  "图中",
  "图线",
  "图像",
  "图象",
  "表格",
  "虚线框",
  "光路图",
  "电路图",
  "示意图",
  "原理图",
  "指针位置如图",
  "轮廓",
  "原卷图示",
  "如图",
] as const;

export function extractDiagramReferences(
  text: string,
  record: ParsingManifestRecord,
): DiagramReferencePrediction[] {
  const result: DiagramReferencePrediction[] = [];
  const occupied: Array<[number, number]> = [];

  for (const hint of DIAGRAM_HINTS) {
    let from = 0;
    while (from <= text.length - hint.length) {
      const index = text.indexOf(hint, from);
      if (index < 0) break;
      from = index + hint.length;
      if (occupied.some(([start, end]) => index < end && index + hint.length > start)) continue;
      occupied.push([index, index + hint.length]);
      result.push({
        referenceId: `DR-${result.length + 1}`,
        text: hint,
        source: "text",
        kind: "text_hint",
        span: spanOf(text, index, index + hint.length),
        spanStatus: "present",
      });
    }
  }
  result.sort((left, right) => (left.span?.start ?? 0) - (right.span?.start ?? 0));
  result.forEach((item, index) => {
    item.referenceId = `DR-${index + 1}`;
  });

  if (record.asset.diagramReferenced) {
    result.push({
      referenceId: `DR-${result.length + 1}`,
      text: "manifest.diagramReferenced=true",
      source: "manifest",
      kind: "manifest_flag",
      ...noSpan("metadata_only"),
    });
  }
  if (record.asset.inlineDiagramAvailable) {
    result.push({
      referenceId: `DR-${result.length + 1}`,
      text: "manifest.inlineDiagramAvailable=true（题库作者绘制，非官方原卷图）",
      source: "manifest",
      kind: "inline_asset",
      ...noSpan("inlined_diagram"),
    });
  }

  return result;
}
