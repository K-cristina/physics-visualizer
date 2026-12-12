import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  escapeMathHtml,
  fillFormulaSource,
  isSafeFormulaSource,
  latexNumber,
  renderFormula,
  renderFormulas,
  validateFormulaSource,
} from "../src/friction/mathRenderer.js";
import type { MathFormula } from "../src/friction/types.js";

function formula(
  source: string,
  mode: "inline" | "display" = "inline",
  accessibleText = "可读公式",
  id = "test-formula",
): MathFormula {
  return { id, source, mode, accessibleText };
}

// ---------- MR-1~2：源白名单与安全校验 ----------

test("MR-1 公式源白名单：合法 LaTeX 通过，注入/未知命令被拒绝", () => {
  const safe = [
    String.raw`N = mg = 9.8 \mathrm{N}`,
    String.raw`0 \le f_s \le f_{s,\max}`,
    String.raw`a = \frac{F - f_k}{m}`,
    String.raw`\mu_s \cdot N`,
    String.raw`x = \sqrt{2} \mathrm{m}`,
  ];
  for (const source of safe) {
    assert.equal(validateFormulaSource(source), null, `${source} 应通过校验`);
    assert.equal(isSafeFormulaSource(source), true);
  }
  const unsafe: Array<[string, RegExp]> = [
    [String.raw`\write18{rm -rf}`, /不允许的 LaTeX 命令/],
    ["$\\frac{1}{2}$", /注入风险字符/],
    ["公式 = 1", /非 ASCII/],
    [String.raw`\frac{1}{2`, /花括号未闭合/],
    ["#fake", /注入风险字符/],
    ["100% done", /注入风险字符/],
    ["`cat /etc/passwd`", /注入风险字符/],
    ["a".repeat(401), /公式源过长/],
    ["", /公式源为空/],
  ];
  for (const [source, pattern] of unsafe) {
    const reason = validateFormulaSource(source);
    assert.ok(reason, `${source} 应被拒绝`);
    assert.match(reason!, pattern);
    assert.equal(isSafeFormulaSource(source), false);
  }
});

test("MR-2 数值插值只接受 ViewModel 数值，非数值输入不会进入 LaTeX", () => {
  assert.equal(latexNumber(3.9200000001), "3.92");
  assert.equal(latexNumber(0), "0");
  assert.equal(latexNumber(Number.NaN), "?");
  assert.equal(
    fillFormulaSource(String.raw`N = mg = {normalForce} \mathrm{N}`, { normalForce: 12.5 }),
    String.raw`N = mg = 12.5 \mathrm{N}`,
  );
  // \mathrm{N} 的 {N} 不是占位符，不能被误替换。
  const filled = fillFormulaSource(String.raw`N = {normalForce} \mathrm{N}`, {
    normalForce: 9.8,
  });
  assert.equal(filled.includes(String.raw`\mathrm{N}`), true);
  assert.equal(
    fillFormulaSource(String.raw`f_k = {fk} \mathrm{N}`, { fk: "evil" as unknown as number }),
    String.raw`f_k = ? \mathrm{N}`,
  );
  assert.equal(isSafeFormulaSource(filled), true);
});

// ---------- MR-3~5：inline/display 与特性渲染 ----------

test("MR-3 inline 与 display 模式均输出 KaTeX + MathML + 可访问标签", () => {
  const inline = renderFormula(formula(String.raw`f_s = F`, "inline", "静摩擦力等于拉力", "inline-1"));
  const display = renderFormula(
    formula(String.raw`a = \frac{F - f_k}{m}`, "display", "牛顿第二定律", "display-1"),
  );
  for (const result of [inline, display]) {
    assert.equal(result.rendered, true);
    assert.match(result.html, /class="katex"/);
    assert.match(result.html, /<math/);
    assert.match(result.html, /role="math"/);
    assert.match(result.html, /aria-label="/);
  }
  assert.match(inline.html, /^<span class="math math--inline"/);
  assert.match(display.html, /^<div class="math math--display"/);
  assert.match(display.html, /display="block"/);
  assert.ok(inline.html.includes("静摩擦力等于拉力"));
  assert.ok(display.html.includes("牛顿第二定律"));
});

test("MR-4 分式、上下标、希腊字母、根式与规范单位均可排版", () => {
  const cases: Array<[string, RegExp]> = [
    [String.raw`\frac{1}{2}`, /\\frac\{1\}\{2\}/],
    [String.raw`t_c^2 + f_{s,\max}`, /\\max/],
    [String.raw`\mu_s \cdot \mu_k`, /\\mu_s/],
    [String.raw`\sqrt{2}`, /\\sqrt\{2\}/],
    [String.raw`9.8 \mathrm{m/s^2}`, /\\mathrm\{m\/s\^2\}/],
  ];
  for (const [source, pattern] of cases) {
    const result = renderFormula(formula(source, "display", "演示公式"));
    assert.equal(result.rendered, true, `${source} 应排版成功`);
    assert.match(result.html, /class="katex"/);
    // KaTeX 在 MathML annotation 中保留原始 LaTeX 源，可据此断言特性已被解析。
    assert.match(result.html, pattern);
  }
});

test("MR-5 非法公式与 KaTeX 解析失败均走安全降级，不抛异常", () => {
  const unsafe = renderFormula(
    formula(String.raw`\write18{bad}`, "inline", "危险公式 <b>不可见</b>", "unsafe-1"),
  );
  assert.equal(unsafe.rendered, false);
  assert.match(unsafe.html, /math--fallback/);
  assert.match(unsafe.html, /不允许的 LaTeX 命令/);
  assert.ok(!unsafe.html.includes("class=\"katex\""));
  assert.ok(unsafe.html.includes("&lt;b&gt;不可见&lt;/b&gt;"));

  const parseError = renderFormula(formula(String.raw`\frac`, "display", "分式不可用", "parse-1"));
  assert.equal(parseError.rendered, false);
  assert.match(parseError.html, /math--fallback/);
  assert.ok(parseError.html.includes("分式不可用"));
  assert.doesNotThrow(() => renderFormulas([
    formula(String.raw`\frac{1}{2}`),
    formula(String.raw`\unknown{x}`),
  ]));
});

// ---------- MR-6~8：动态文本安全、依赖与纯函数性 ----------

test("MR-6 动态文本作为可访问文本时被转义，不会形成标签或属性注入", () => {
  const attack = '<img src=x onerror="alert(1)"> & \'quoted\'';
  assert.equal(
    escapeMathHtml(attack),
    '&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &#39;quoted&#39;',
  );
  const result = renderFormula(formula("f=1", "inline", attack, "a11y-1"));
  assert.ok(!result.html.includes("<img"));
  assert.ok(!result.html.includes("onerror=\"alert"));
  assert.ok(result.html.includes("&lt;img"));
  assert.ok(result.html.includes("&quot;"));
});

test("MR-7 KaTeX 是生产依赖，页面只引用本地构建产物", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
    dependencies?: Record<string, string>;
  };
  assert.equal(pkg.dependencies?.katex, "0.19.1", "版本已被精确锁定");
  const html = readFileSync(new URL("../friction.html", import.meta.url), "utf8");
  assert.match(html, /"katex":\s*"\.\/dist\/vendor\/katex\/katex\.js"/);
  assert.match(html, /href="\.\/dist\/vendor\/katex\/katex\.min\.css"/);
  assert.ok(!/https?:\/\/[^\s"]*katex/i.test(html), "无 KaTeX CDN 运行时依赖");
  const copyScript = readFileSync(new URL("../scripts/copy-katex-assets.mjs", import.meta.url), "utf8");
  assert.match(copyScript, /target:\s*"katex\.js"/, "构建脚本必须生成 .js 兼容别名");
});

test("MR-8 公式渲染是纯函数，不含 DOM 访问或计时器", () => {
  const formulas = [
    formula(String.raw`f_s = F`, "inline", "静摩擦"),
    formula(String.raw`a = \frac{F}{m}`, "display", "加速度"),
  ];
  const before = JSON.stringify(formulas);
  const first = renderFormulas(formulas);
  const second = renderFormulas(formulas);
  assert.deepEqual(first, second);
  assert.equal(JSON.stringify(formulas), before);
  assert.ok(first.every((item) => item.rendered));
});
