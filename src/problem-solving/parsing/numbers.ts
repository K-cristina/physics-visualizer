import type {
  QuantityPrediction,
  SourceSpan,
  SpannedField,
} from "./types.js";

export function noSpan(reason: NonNullable<SpannedField["noSpanReason"]>): SpannedField {
  return { span: null, spanStatus: "unavailable", noSpanReason: reason };
}

export function spanOf(text: string, start: number, end: number): SourceSpan {
  return { start, end, text: text.slice(start, end) };
}

/**
 * 受控单位词表。长单位在前，保证 m/s² 不会被 m 截断。
 * 单字母单位只在紧跟数值位置时启用，避免把普通字母识别成单位。
 */
const UNITS = [
  "m/s²",
  "m/s^2",
  "m·s⁻²",
  "N/m",
  "N·m",
  "Ω·m",
  "cm³",
  "cm²",
  "m³",
  "m²",
  "THz",
  "Hz",
  "eV",
  "kg",
  "km",
  "cm",
  "mm",
  "Pa",
  "kW",
  "mA",
  "keV",
  "MeV",
  "GeV",
  "°",
  "%",
  "m/s",
  "N",
  "J",
  "W",
  "V",
  "A",
  "K",
  "s",
  "m",
  "g",
  "Ω",
] as const;

// 数值：整数/小数/正负号/科学计数法（含 Unicode 上标指数）。
// 只接受以数字开头的十进制写法：题干里 ".6" 这种省略形式不存在，
// 而选项标签 "A.0" 的点号会被 \.\d+ 误吃成 ".0"。
const NUMBER_SOURCE =
  String.raw`[+-]?\d+(?:\.\d+)?(?:[×xX]\s*10\s*[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]*)?(?:[eE][+-]?\d+)?`;
// 根式数值：2√21。
const RADICAL_SOURCE = String.raw`[+-]?\d+(?:\.\d+)?\s*√\s*\d+(?:\.\d+)?`;
// 题目文本中的分数符号。
const FRACTION_SOURCE = "[½⅓⅔¼¾⅛⅜⅝⅞]";

interface RawMatch {
  start: number;
  end: number;
  raw: string;
  kind: "number" | "radical" | "fraction";
}

function collectMatches(text: string): RawMatch[] {
  const found: RawMatch[] = [];
  const patterns: Array<[RegExp, RawMatch["kind"]]> = [
    [new RegExp(RADICAL_SOURCE, "g"), "radical"],
    [new RegExp(NUMBER_SOURCE, "g"), "number"],
    [new RegExp(FRACTION_SOURCE, "g"), "fraction"],
  ];
  for (const [pattern, kind] of patterns) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      found.push({
        start: match.index,
        end: match.index + match[0].length,
        raw: match[0],
        kind,
      });
    }
  }
  found.sort((left, right) => left.start - right.start || right.end - left.end);
  // 丢弃被更长匹配完全覆盖的短匹配（如 2√21 中的 2 和 21）。
  const kept: RawMatch[] = [];
  for (const item of found) {
    if (kept.some((prior) => prior.start <= item.start && item.end <= prior.end)) continue;
    kept.push(item);
  }
  return kept;
}

/** 把 Unicode 上标科学计数法转成 Number 可解析的字符串。 */
function normalizeNumeric(raw: string): number | string | null {
  const superscriptMap: Record<string, string> = {
    "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4",
    "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9",
    "⁻": "-",
  };
  let converted = raw.replace(/\s+/g, "");
  converted = converted.replace(/[×xX]10([⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+)/g, (_all, sup: string) => {
    const digits = [...sup].map((char) => superscriptMap[char] ?? "").join("");
    return `e${digits}`;
  });
  converted = converted.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (char) => superscriptMap[char] ?? char);
  const value = Number(converted);
  return Number.isFinite(value) ? value : raw;
}

function signOf(raw: string): QuantityPrediction["sign"] {
  if (raw.startsWith("-")) return "negative";
  if (raw.startsWith("+")) return "positive";
  return "implicit_positive";
}

function findUnit(
  text: string,
  from: number,
  cutoffs: number[],
): { unit: string; span: SourceSpan } | null {
  // 数值与单位之间最多允许一个空格；不允许跨越选项/小问边界。
  let cursor = from;
  if (text[cursor] === " ") cursor += 1;
  const nextBoundary = Math.min(
    text.length,
    ...cutoffs.filter((value) => value >= from),
  );
  for (const unit of UNITS) {
    if (text.startsWith(unit, cursor)) {
      const end = cursor + unit.length;
      if (end <= nextBoundary) return { unit, span: spanOf(text, cursor, end) };
    }
  }
  return null;
}

function isIsotopeCandidate(text: string, start: number): boolean {
  const prefix = text.slice(Math.max(0, start - 6), start);
  return /钚|铀|镭|衰变|质量数|原子序数/.test(prefix);
}

function isFigureNumber(text: string, start: number): boolean {
  const prefix = text.slice(Math.max(0, start - 3), start);
  return /(?:图|表|第)\s*$/.test(prefix);
}

export interface NumberExtractionOptions {
  /** 选项标签起始位置：单位匹配不得跨越。 */
  cutoffs: number[];
}

export function extractQuantities(
  text: string,
  options: NumberExtractionOptions,
): QuantityPrediction[] {
  const result: QuantityPrediction[] = [];
  const matches = collectMatches(text);

  for (const [index, item] of matches.entries()) {
    const warnings: string[] = [];
    const numberSpan = spanOf(text, item.start, item.end);
    let status: QuantityPrediction["status"] = "extracted";
    let unitStatus: QuantityPrediction["unitStatus"] = "unavailable";
    let unitCandidate: string | null = null;
    let unitSpan: SourceSpan | null = null;

    if (item.kind !== "fraction") {
      const unitMatch = findUnit(text, item.end, options.cutoffs);
      if (unitMatch) {
        unitCandidate = unitMatch.unit;
        unitSpan = unitMatch.span;
        unitStatus = "candidate";
        // “质量为3m”里的 m 既可能是米也可能是质量符号，保留歧义。
        const before = text.slice(Math.max(0, item.start - 6), item.start);
        if (unitMatch.unit === "m" && /质量为\s*$|质量为\s*约\s*$/.test(before)) {
          unitStatus = "ambiguous";
          status = "ambiguous";
          warnings.push("单位 m 与质量符号 m 存在歧义，未确认是米");
        }
      }
    }

    if (item.kind === "radical") status = status === "extracted" ? "ambiguous" : status;
    if (item.kind === "radical") warnings.push("根式数值保留原文字符串，未折算为小数");
    if (item.kind === "fraction") warnings.push("分数符号转成小数候选，保留原文 span");

    if (isIsotopeCandidate(text, item.start)) {
      status = "isotope_candidate";
      warnings.push("数值位于核素/衰变语境，可能是质量数而非物理量");
    }
    if (isFigureNumber(text, item.start)) {
      if (status === "extracted") status = "ambiguous";
      warnings.push("数值可能属于图号或题号，未作为物理量确认");
    }

    const normalizedValue =
      item.kind === "radical"
        ? item.raw.replace(/\s+/g, "")
        : item.kind === "fraction"
          ? ({ "½": 0.5, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 0.25, "¾": 0.75, "⅛": 0.125, "⅜": 0.375, "⅝": 0.625, "⅞": 0.875 } as Record<string, number>)[item.raw] ?? null
          : normalizeNumeric(item.raw);

    result.push({
      quantityId: `Q${String(index + 1).padStart(2, "0")}`,
      rawText: item.raw,
      normalizedValue,
      sign: signOf(item.raw),
      numberSpan,
      unitCandidate,
      unitSpan,
      unitStatus,
      status,
      warnings,
      span: spanOf(text, item.start, unitSpan?.end ?? item.end),
      spanStatus: "present",
    });
  }

  return result;
}
