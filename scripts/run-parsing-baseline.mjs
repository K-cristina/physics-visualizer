import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseProblemText } from "../src/problem-solving/parsing/textParser.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const manifestPath = resolve(root, "datasets/mvp-001-gate-001/manifest.json");
const outputPath = resolve(root, "datasets/parsing-baseline-001/predictions.jsonl");
const goldDir = resolve(root, "datasets/parsing-baseline-001/gold");
const goldPath = resolve(goldDir, "annotation-template.jsonl");

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const records = manifest.records.filter((record) => record.parsingEligible === true);

if (records.length !== 31) {
  throw new Error(`期望 31 条解析候选，实际 ${records.length} 条`);
}

const sampleIds = records.map((record) => record.sampleId);
if (new Set(sampleIds).size !== sampleIds.length) {
  throw new Error("manifest 中 sampleId 重复");
}

/** 自检：所有 span 必须精确对应原文切片，UTF-16 code unit 口径。 */
function assertSpans(prediction) {
  const text = prediction.questionText;
  const check = (field, span, spanStatus) => {
    if (spanStatus === "unavailable") {
      if (span !== null) throw new Error(`${prediction.sampleId} ${field} 无 span 状态却带 span`);
      return;
    }
    if (!span) throw new Error(`${prediction.sampleId} ${field} 缺少 span`);
    if (span.start < 0 || span.end > text.length || span.start >= span.end) {
      throw new Error(`${prediction.sampleId} ${field} span 越界`);
    }
    if (span.text !== text.slice(span.start, span.end)) {
      throw new Error(`${prediction.sampleId} ${field} span 与 UTF-16 切片不一致`);
    }
  };
  check("questionTextSpan", prediction.questionTextSpan, "present");
  check("stem", prediction.stem.span, prediction.stem.spanStatus);
  for (const item of [
    ...prediction.options,
    ...prediction.quantities,
    ...prediction.formulaSpans,
    ...prediction.subQuestions,
    ...prediction.diagramReferences,
  ]) {
    check(item.quantityId ?? item.optionId ?? item.formulaId ?? item.subQuestionId ?? item.referenceId,
      item.span, item.spanStatus);
    if (item.numberSpan) check(`${item.quantityId}.numberSpan`, item.numberSpan, "present");
    if (item.unitSpan) check(`${item.quantityId}.unitSpan`, item.unitSpan, "present");
  }
}

const predictions = records.map((record) => {
  const prediction = parseProblemText(record);
  assertSpans(prediction);
  return prediction;
});

mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(
  outputPath,
  predictions.map((prediction) => JSON.stringify(prediction)).join("\n") + "\n",
  "utf8",
);

/**
 * 4 题人工核验空模板：所有 groundTruth 为 null、reviewStatus 为 pending。
 * 严禁根据模型预测或参考答案回填，准确率只能由人工完成标注后计算。
 */
const GOLD_SAMPLES = ["ZJPHY-002", "ZJPHY-010", "ZJPHY-C01", "ZJPHY-C02"];
const goldRecords = GOLD_SAMPLES.map((sampleId) => {
  const record = records.find((item) => item.sampleId === sampleId);
  if (!record) throw new Error(`缺少人工核验样本 ${sampleId}`);
  return {
    schemaVersion: "parsing-baseline-001/gold-template/1",
    sampleId,
    groundTruthStatus: "not_started",
    reviewer: null,
    reviewedAt: null,
    warning: "空模板：groundTruth 全部为 null，需人工仅依据原始题干填写；不得由预测或参考答案回填。",
    source: record.source,
    questionText: record.questionText,
    fields: [
      { fieldPath: "stem", fieldType: "text", groundTruth: null, criticality: "P2", reviewStatus: "pending" },
      { fieldPath: "options[]", fieldType: "option", groundTruth: null, criticality: "P1", reviewStatus: "pending" },
      { fieldPath: "quantities[].rawText", fieldType: "number", groundTruth: null, criticality: "P0", reviewStatus: "pending" },
      { fieldPath: "quantities[].sign", fieldType: "sign", groundTruth: null, criticality: "P0", reviewStatus: "pending" },
      { fieldPath: "quantities[].unitCandidate", fieldType: "unit", groundTruth: null, criticality: "P0", reviewStatus: "pending" },
      { fieldPath: "quantities[].symbol", fieldType: "symbol", groundTruth: null, criticality: "P0", reviewStatus: "pending" },
      { fieldPath: "formulaSpans[]", fieldType: "formula", groundTruth: null, criticality: "P1", reviewStatus: "pending" },
      { fieldPath: "subQuestions[]", fieldType: "subquestion_boundary", groundTruth: null, criticality: "P1", reviewStatus: "pending" },
      { fieldPath: "diagramReferences[]", fieldType: "diagram_label", groundTruth: null, criticality: "P1", reviewStatus: "pending" },
    ],
  };
});

mkdirSync(goldDir, { recursive: true });
writeFileSync(goldPath, goldRecords.map((item) => JSON.stringify(item)).join("\n") + "\n", "utf8");

console.log(`parsing-baseline: ${predictions.length}/31 预测写入 ${outputPath}`);
console.log(`gold 空模板: ${goldRecords.length} 题写入 ${goldPath}（全部 groundTruth=null）`);
