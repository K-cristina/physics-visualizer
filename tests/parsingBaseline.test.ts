import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { ProblemSolvingCase } from "../src/problem-solving/contracts/types.js";
import {
  PARSING_BASELINE_VERSION,
  attachParsingToCase,
  extractFormulaSpans,
  extractQuantities,
  extractStructure,
  parseProblemText,
  type ParsingManifestRecord,
} from "../src/problem-solving/parsing/index.js";

function record(sampleId: string, questionText: string, overrides: Partial<ParsingManifestRecord> = {}): ParsingManifestRecord {
  return {
    sampleId,
    questionText,
    parsingEligible: true,
    source: { repository: "test/repo", commit: "abc", path: "test.md", blobSha: "sha" },
    asset: { diagramReferenced: false, inlineDiagramAvailable: false, inputKind: "transcribed_markdown" },
    exam: { module: "力学" },
    questionType: "unclassified",
    ...overrides,
  };
}

function makeCase(): ProblemSolvingCase {
  return {
    caseId: "case-parsing-test",
    schemaVersion: "1.0.0",
    createdAt: "2026-12-13T00:00:00.000Z",
    status: "received",
    input: { inputId: "input-1", studentQuestion: "测试题干", media: [] },
    stages: [{ stage: "intake", status: "completed", attempt: 1 }],
    evidence: [],
    errors: [],
  };
}

test("PBASE-01 选项编号 A/B/C/D 不混入小问编号", () => {
  const text = "下列说法正确的是（ ）  A.甲对  B.乙对  C.丙对  D.丁对";
  const structure = extractStructure(text);
  assert.deepEqual(structure.options.map((option) => option.label), ["A", "B", "C", "D"]);
  assert.equal(structure.subQuestions.length, 0);
  assert.equal(structure.options[0].text, "甲对");
  assert.ok(structure.options.every((option) => option.span && text.slice(option.span.start, option.span.end) === option.text));
});

test("PBASE-02 小问编号（1）/① 被识别，且选项归属正确", () => {
  const text = "求：(1)速度大小；(2)加速度。①补充：方向；②补充：能量";
  const structure = extractStructure(text);
  assert.deepEqual(structure.subQuestions.map((item) => item.label), ["(1)", "(2)", "①", "②"]);
  assert.equal(structure.options.length, 0);
  const text2 = "(1)以下说法正确的是（ ） A.甲 B.乙 (2)求速度";
  const structure2 = extractStructure(text2);
  assert.deepEqual(structure2.subQuestions.map((item) => item.label), ["(1)", "(2)"]);
  assert.equal(structure2.options[0].subQuestionId, "SQ-1");
});

test("PBASE-03 普通字母与选项标签不误判为单位", () => {
  const text = "AB 两点、a 滑块、b 木板、O 点与质量为 3m 的滑块";
  const quantities = extractQuantities(text, { cutoffs: [] });
  const mUnit = quantities.find((item) => item.rawText === "3" && item.unitCandidate === "m");
  assert.ok(mUnit, "应保留 3m 的单位候选而非丢弃");
  assert.equal(mUnit.unitStatus, "ambiguous");
  assert.ok(mUnit.warnings.some((warning) => warning.includes("质量符号")));
  assert.equal(quantities.filter((item) => item.unitCandidate === "A").length, 0);
  assert.equal(quantities.filter((item) => item.unitCandidate === "B").length, 0);
});

test("PBASE-04 数值覆盖整数、小数、正负号、科学计数法与 Unicode 指数", () => {
  const text = "t=-2 s，Δx=0.75 m，p=2.04×10⁵Pa，q=7.0×10⁻⁸ m²，E=3e-4 J";
  const quantities = extractQuantities(text, { cutoffs: [] });
  const raw = quantities.map((item) => item.rawText);
  assert.ok(raw.includes("-2"));
  assert.ok(raw.includes("0.75"));
  assert.ok(raw.includes("2.04×10⁵"));
  assert.ok(raw.includes("7.0×10⁻⁸"));
  assert.ok(raw.includes("3e-4"));
  const p = quantities.find((item) => item.rawText === "2.04×10⁵");
  assert.equal(p?.unitCandidate, "Pa");
  assert.ok(typeof p?.normalizedValue === "number");
  assert.ok(Math.abs(Number(p?.normalizedValue) - 2.04e5) < 1);
  assert.equal(quantities.find((item) => item.rawText === "-2")?.sign, "negative");
});

test("PBASE-05 公式 span 不过度扩张，且保留小数与上下标", () => {
  const text = "已知 sin37°=0.6、cos37°=0.8，E_p=½kΔx²，⁴₂He+⁹₄Be→X+¹₀n。";
  const formulas = extractFormulaSpans(text, { boundaries: [] }).map((item) => item.text);
  assert.ok(formulas.includes("sin37°=0.6"));
  assert.ok(formulas.includes("cos37°=0.8"));
  assert.ok(formulas.includes("E_p=½kΔx²"));
  assert.ok(formulas.includes("⁴₂He+⁹₄Be→X+¹₀n"));
  assert.ok(formulas.every((item) => !item.includes("已知") && !item.includes("、")));
});

test("PBASE-06 Unicode 偏移按 UTF-16 code unit，span 切片与原文一致", () => {
  const text = "已知 v₀=2√21 m/s 与 2.04×10⁵Pa，ΔΕ 与 ⁹₄Be 同现。";
  const prediction = parseProblemText(record("ZJ-UNICODE", text));
  const allSpans = [
    prediction.questionTextSpan,
    prediction.stem.span!,
    ...prediction.quantities.flatMap((item) => [item.span!, item.numberSpan, ...(item.unitSpan ? [item.unitSpan] : [])]),
    ...prediction.formulaSpans.map((item) => item.span!),
  ];
  for (const span of allSpans) {
    assert.equal(span.text, text.slice(span.start, span.end));
  }
  assert.ok(prediction.quantities.some((item) => item.rawText === "2√21"));
  assert.ok(prediction.warnings.some((warning) => warning.includes("ΔΕ")));
});

test("PBASE-07 每个预测字段有 span 或明确无 span 状态", () => {
  const text = "如图，求：(1)速度；(2)加速度";
  const prediction = parseProblemText(record("ZJ-SPAN", text, {
    asset: { diagramReferenced: true, inlineDiagramAvailable: true, inputKind: "transcribed_markdown" },
  }));
  const fields = [
    prediction.stem,
    ...prediction.options,
    ...prediction.quantities,
    ...prediction.formulaSpans,
    ...prediction.subQuestions,
    ...prediction.diagramReferences,
  ];
  for (const field of fields) {
    if (field.spanStatus === "unavailable") {
      assert.equal(field.span, null);
      assert.ok(field.noSpanReason);
    } else {
      assert.ok(field.span);
      assert.equal(field.span!.text, text.slice(field.span!.start, field.span!.end));
    }
  }
  assert.ok(prediction.diagramReferences.some((item) => item.source === "manifest" && item.noSpanReason === "metadata_only"));
  assert.ok(prediction.diagramReferences.some((item) => item.kind === "inline_asset" && item.noSpanReason === "inlined_diagram"));
});

test("PBASE-08 解析结果挂到现有 ProblemSolvingCase.extensions，不新建平行结构", () => {
  const base = makeCase();
  const prediction = parseProblemText(record("ZJ-CASE", "质量为 2 kg 的物体受力 5 N，求加速度。"));
  const next = attachParsingToCase(base, prediction);
  assert.equal(base.extensions, undefined, "原案例不得被修改");
  assert.equal((next.extensions?.parsingBaseline as { sampleId: string }).sampleId, "ZJ-CASE");
  assert.ok(next.evidence.some((item) => item.evidenceId === "evidence-parsing-baseline-question"));
  assert.deepEqual(next.stages, base.stages);
  assert.equal(next.status, base.status);
});

test("PBASE-09 31 题预测产物完整、sampleId 无遗漏重复、parserVersion 绑定", () => {
  const manifest = JSON.parse(readFileSync("datasets/mvp-001-gate-001/manifest.json", "utf8"));
  const predictions = readFileSync("datasets/parsing-baseline-001/predictions.jsonl", "utf8")
    .trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
  const expected = manifest.records.filter((item: ParsingManifestRecord) => item.parsingEligible).map((item: ParsingManifestRecord) => item.sampleId);
  assert.equal(predictions.length, 31);
  assert.deepEqual(predictions.map((item: { sampleId: string }) => item.sampleId).sort(), expected.sort());
  assert.equal(new Set(predictions.map((item: { sampleId: string }) => item.sampleId)).size, 31);
  assert.ok(predictions.every((item: { parserVersion: string }) => item.parserVersion === PARSING_BASELINE_VERSION));
  assert.ok(predictions.every((item: { source: { commit: string } }) => item.source.commit === "58f54c3ced6b70b23ce2056b2d3400ec2a6d8a39"));
});

test("PBASE-10 人工 gold 为空模板，未伪造标注", () => {
  const lines = readFileSync("datasets/parsing-baseline-001/gold/annotation-template.jsonl", "utf8").trim().split("\n");
  assert.equal(lines.length, 4);
  for (const line of lines) {
    const item = JSON.parse(line);
    assert.equal(item.groundTruthStatus, "not_started");
    assert.ok(item.fields.every((field: { groundTruth: unknown; reviewStatus: string }) => field.groundTruth === null && field.reviewStatus === "pending"));
  }
  assert.deepEqual(lines.map((line) => JSON.parse(line).sampleId).sort(), ["ZJPHY-002", "ZJPHY-010", "ZJPHY-C01", "ZJPHY-C02"].sort());
});

test("PBASE-11 题干原文逐字保留，不使用参考答案补全", () => {
  const text = "质量为 3m 的滑块，v₀=2√21 m/s（含全角标点）。";
  const prediction = parseProblemText(record("ZJ-RAW", text, { referenceAnswer: "答案会给额外条件 99 kg" }));
  assert.equal(prediction.questionText, text);
  assert.ok(!JSON.stringify(prediction).includes("99 kg"));
});

test("PBASE-12 图示元数据带无 span 状态，不伪造原文位置", () => {
  const prediction = parseProblemText(record("ZJ-DIAGRAM", "如图所示，求速度。", {
    asset: { diagramReferenced: true, inlineDiagramAvailable: true, inputKind: "transcribed_markdown" },
  }));
  const manifestRefs = prediction.diagramReferences.filter((item) => item.source === "manifest");
  assert.equal(manifestRefs.length, 2);
  assert.ok(manifestRefs.every((item) => item.span === null && item.spanStatus === "unavailable"));
  assert.ok(prediction.diagramReferences.some((item) => item.source === "text" && item.span !== null));
});

test("PBASE-13 attachParsingToCase 复用现有案例契约，不新增顶层字段", () => {
  const prediction = parseProblemText(record("ZJ-ATTACH", "题干文本"));
  const base = makeCase();
  const next = attachParsingToCase(base, prediction);
  assert.notEqual(next, base);
  assert.equal(next.evidence.length, 1);
  // extensions 是 ProblemSolvingCase 契约已有字段，不是新增顶层字段。
  const allowed = new Set(["caseId", "createdAt", "errors", "evidence", "extensions", "input", "schemaVersion", "stages", "status"]);
  assert.ok(Object.keys(next).every((key) => allowed.has(key)));
  assert.deepEqual((next.extensions?.parsingBaseline as { sampleId: string }).sampleId, "ZJ-ATTACH");
  assert.equal(base.extensions, undefined);
  for (const key of ["caseId", "createdAt", "status", "input", "stages"] as const) {
    assert.deepEqual(next[key], base[key]);
  }
});

test("PBASE-14 固定数据集 31/31 有预测，sampleId 无遗漏重复，span 全部可回溯", () => {
  const manifest = JSON.parse(readFileSync("datasets/mvp-001-gate-001/manifest.json", "utf8"));
  const expected = manifest.records.filter((item: ParsingManifestRecord) => item.parsingEligible).map((item: ParsingManifestRecord) => item.sampleId);
  const predictions = readFileSync("datasets/parsing-baseline-001/predictions.jsonl", "utf8")
    .trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
  assert.equal(predictions.length, 31);
  assert.deepEqual(new Set(predictions.map((item) => item.sampleId)), new Set(expected));
  assert.equal(new Set(predictions.map((item) => item.sampleId)).size, 31);
  for (const prediction of predictions) {
    assert.equal(prediction.parserVersion, PARSING_BASELINE_VERSION);
    assert.equal(prediction.spanUnit, "utf16-code-unit");
    for (const field of [...prediction.options, ...prediction.quantities, ...prediction.formulaSpans, ...prediction.subQuestions, ...prediction.diagramReferences]) {
      if (field.spanStatus === "unavailable") {
        assert.equal(field.span, null);
        assert.ok(field.noSpanReason);
      } else {
        assert.ok(field.span);
        assert.equal(field.span.text, prediction.questionText.slice(field.span.start, field.span.end));
      }
    }
  }
});
