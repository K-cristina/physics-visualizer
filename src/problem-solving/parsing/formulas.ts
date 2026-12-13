import { spanOf } from "./numbers.js";
import type { FormulaMethod, FormulaSpanPrediction } from "./types.js";

interface FormulaAnchor {
  index: number;
  symbol: string;
  method: FormulaMethod;
}

const ANCHORS = [
  { symbol: "=", method: "equation" as FormulaMethod },
  { symbol: "→", method: "reaction" as FormulaMethod },
  { symbol: "≈", method: "equation" as FormulaMethod },
  { symbol: "∝", method: "equation" as FormulaMethod },
  { symbol: ">", method: "inequality" as FormulaMethod },
  { symbol: "<", method: "inequality" as FormulaMethod },
];

/** 允许出现在数学候选片段内的字符；中文语境字符一律不扩张。 */
const TOKEN = /[A-Za-z0-9₀₁₂₃₄₅₆₇₈₉⁺⁻⁰¹²³⁴⁵⁶⁷⁸⁹⁰√ⁿᵃᵇᵉᵏᵛᵢᵣᵗᵤₓᵧΔδθλμπρσφωΩΕΑΒΓΘΛΞΠΣΦΨΦεηικνοστυχψαβγτ∝≈≤≥≠<>+\-*/^_()[\]{}|·:．.,%×÷=→←↔½⅓⅔¼¾°]/;

function isToken(char: string | undefined): boolean {
  if (char === undefined) return false;
  return TOKEN.test(char);
}

function expand(
  text: string,
  anchor: number,
  direction: -1 | 1,
): { start: number; end: number } {
  let cursor = anchor;
  if (direction === 1) {
    cursor = anchor + 1;
    while (cursor < text.length && isToken(text[cursor])) cursor += 1;
    return { start: anchor + 1, end: cursor };
  }
  cursor = anchor - 1;
  while (cursor >= 0 && isToken(text[cursor])) cursor -= 1;
  return { start: cursor + 1, end: anchor };
}

function trimSpan(text: string, start: number, end: number): { start: number; end: number } {
  let from = start;
  let to = end;
  while (from < to && /\s/.test(text[from])) from += 1;
  while (to > from && /\s/.test(text[to - 1])) to -= 1;
  return { start: from, end: to };
}

/** 避免把普通单词中的比较符号（如 HTML 尖括号）当成公式。 */
function isAnchorValid(text: string, anchor: FormulaAnchor): boolean {
  if (anchor.symbol === ">" || anchor.symbol === "<") {
    const left = text[anchor.index - 1];
    const right = text[anchor.index + 1];
    return isToken(left) && isToken(right);
  }
  return true;
}

export interface FormulaExtractionOptions {
  /** 选项/小问标签起点，公式 span 不得跨越。 */
  boundaries: number[];
}

export function extractFormulaSpans(
  text: string,
  options: FormulaExtractionOptions,
): FormulaSpanPrediction[] {
  const anchors: FormulaAnchor[] = [];
  for (const { symbol, method } of ANCHORS) {
    let from = 0;
    while (from < text.length) {
      const index = text.indexOf(symbol, from);
      if (index < 0) break;
      from = index + symbol.length;
      const anchor = { index, symbol, method };
      if (isAnchorValid(text, anchor)) anchors.push(anchor);
    }
  }
  anchors.sort((left, right) => left.index - right.index);

  const candidates: Array<{
    start: number;
    end: number;
    method: FormulaMethod;
    hasBlank: boolean;
  }> = [];

  for (const anchor of anchors) {
    const left = expand(text, anchor.index, -1);
    const right = expand(text, anchor.index, 1);
    const joined = trimSpan(text, left.start, right.end);
    if (joined.start >= joined.end) continue;

    // 不得跨越选项/小问边界。
    if (options.boundaries.some((boundary) => boundary > joined.start && boundary < joined.end)) {
      continue;
    }
    // 左右至少一侧有 token；单个 '<' '>' 已由 isAnchorValid 过滤。
    if (left.start === left.end && right.start === right.end) continue;

    const raw = text.slice(joined.start, joined.end);
    const hasBlank = /_\s*_|__/.test(raw);
    const last = candidates[candidates.length - 1];
    if (last && joined.start <= last.end) {
      // 相邻锚点合并（如 sin37°=0.6、cos37°=0.8 中的等号分别独立，不合并）。
      if (joined.start === last.end && /[=→≈∝<>]/.test(text[joined.start - 1])) continue;
      last.end = Math.max(last.end, joined.end);
      last.hasBlank = last.hasBlank || hasBlank;
      continue;
    }
    candidates.push({ start: joined.start, end: joined.end, method: anchor.method, hasBlank });
  }

  return candidates.map((candidate, index) => {
    const raw = text.slice(candidate.start, candidate.end);
    return {
      formulaId: `F-${String(index + 1).padStart(2, "0")}`,
      text: raw,
      method: candidate.method,
      incomplete: candidate.hasBlank,
      span: spanOf(text, candidate.start, candidate.end),
      spanStatus: "present" as const,
    };
  });
}
