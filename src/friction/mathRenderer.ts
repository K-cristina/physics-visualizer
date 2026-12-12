import katex from "katex";
import type { MathFill, MathFormula, MathRenderResult } from "./types.js";

/**
 * 统一 LaTeX 公式渲染入口（P2-004-002）。
 *
 * 安全边界：
 * - source 只允许由案例模块编写的可信 LaTeX；本模块用白名单命令 + 字符集合校验，
 *   任何不在白名单的命令/字符都会触发安全降级，不交给 KaTeX 编译。
 * - KaTeX 关闭 trust、禁用宏注入、开启严格模式与展开上限；输出保留 MathML，
 *   并在外层节点写入 role="math" 与 aria-label 可读文本。
 * - 解析失败只返回可读降级文本，不向上传播异常、不破坏整个工作台。
 */

const MAX_SOURCE_LENGTH = 400;
const ALLOWED_COMMANDS = new Set([
  "frac",
  "dfrac",
  "sqrt",
  "mu",
  "mathrm",
  "mathbf",
  "max",
  "min",
  "cdot",
  "times",
  "le",
  "ge",
  "neq",
  "approx",
  "pi",
  "Delta",
  "alpha",
  "beta",
  "theta",
  "quad",
  "qquad",
]);
const COMMAND_PATTERN = /\\([A-Za-z]+|[,;!:])/g;
const SAFE_CHARS = /^[A-Za-z0-9\s+\-*/^_()\[\]{},.:=<>|?]*$/;

/** 校验公式源；返回 null 表示通过，否则返回可读原因。 */
export function validateFormulaSource(source: unknown): string | null {
  if (typeof source !== "string" || source.length === 0) return "公式源为空";
  if (source.length > MAX_SOURCE_LENGTH) return "公式源过长";
  if (/[^\x00-\x7F]/.test(source)) return "公式源包含非 ASCII 字符";

  const commands = [...source.matchAll(COMMAND_PATTERN)].map((match) => match[1]);
  for (const command of commands) {
    if (/^[A-Za-z]+$/.test(command) && !ALLOWED_COMMANDS.has(command)) {
      return `不允许的 LaTeX 命令 \\${command}`;
    }
  }
  if (/[$&#%`~"']/.test(source)) return "包含注入风险字符";
  const stripped = source.replace(COMMAND_PATTERN, "");
  if (stripped.includes("\\")) return "存在未白名单的转义序列";
  if (!SAFE_CHARS.test(stripped)) return "包含不允许的字符";

  let depth = 0;
  for (const char of source) {
    if (char === "{") depth += 1;
    if (char === "}") depth -= 1;
    if (depth < 0 || depth > 8) return "花括号嵌套不合法";
  }
  if (depth !== 0) return "花括号未闭合";
  return null;
}

export function isSafeFormulaSource(source: unknown): boolean {
  return validateFormulaSource(source) === null;
}

export function escapeMathHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** 数字转 LaTeX 字面量：最多 6 位小数、去尾零，拒绝非有限值。 */
export function latexNumber(value: number, fallback = "?"): string {
  if (!Number.isFinite(value)) return fallback;
  const text = Number(value.toFixed(6)).toString();
  return /^-?\d+(?:\.\d+)?$/.test(text) ? text : fallback;
}

/**
 * 只接受数值或由精确 formatter 生成的 MathFillValue；任意非数值字符串不会进入 LaTeX 源。
 * 即使 MathFillValue 来自 formatter，最终 source 仍会经过 renderFormula 的白名单校验。
 * 缺少值时填入 "?"（合法字符），由可读文本说明不可用。
 */
const FILL_KEYS = [
  "normalForce",
  "fMax",
  "fk",
  "tc",
  "fStatic",
  "aStatic",
  "fRight",
  "aRight",
] as const;

export function fillFormulaSource(
  template: string,
  values: Readonly<Record<string, MathFill>>,
): string {
  return template.replace(
    new RegExp(`\\{(${FILL_KEYS.join("|")})\\}`, "g"),
    (_match, key: string) => {
      const value = values[key];
      if (typeof value === "number") return latexNumber(value);
      if (
        value &&
        typeof value === "object" &&
        typeof value.latex === "string" &&
        typeof value.text === "string"
      ) {
        return value.latex;
      }
      return "?";
    },
  );
}

function fallbackResult(formula: MathFormula, reason: string): MathRenderResult {
  const tag = formula.mode === "display" ? "div" : "span";
  const label = formula.accessibleText || formula.id || "公式不可用";
  return {
    id: formula.id,
    mode: formula.mode,
    accessibleText: label,
    rendered: false,
    html: `<${tag} class="math math--${formula.mode} math--fallback" role="math" aria-label="${escapeMathHtml(label)}" data-fallback="${escapeMathHtml(reason)}">${escapeMathHtml(label)}</${tag}>`,
  };
}

/** 单条公式渲染；始终返回结构，不抛异常。 */
export function renderFormula(formula: MathFormula): MathRenderResult {
  const issue = validateFormulaSource(formula.source);
  if (issue) return fallbackResult(formula, issue);
  try {
    const html = katex.renderToString(formula.source, {
      displayMode: formula.mode === "display",
      throwOnError: true,
      strict: "error",
      trust: false,
      output: "htmlAndMathml",
      maxSize: 200,
      maxExpand: 100,
      macros: {},
    });
    const tag = formula.mode === "display" ? "div" : "span";
    const label = formula.accessibleText || formula.id;
    return {
      id: formula.id,
      mode: formula.mode,
      accessibleText: label,
      rendered: true,
      html: `<${tag} class="math math--${formula.mode}" role="math" aria-label="${escapeMathHtml(label)}">${html}</${tag}>`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "KaTeX 解析失败";
    return fallbackResult(formula, message.slice(0, 120));
  }
}

export function renderFormulas(
  formulas: readonly MathFormula[],
): readonly MathRenderResult[] {
  return formulas.map(renderFormula);
}
