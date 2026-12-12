import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DEFAULT_FRICTION_CONFIG } from "../src/friction/config.js";
import { generateResult } from "../src/friction/frames.js";
import { FrictionPlaybackController } from "../src/friction/playback.js";
import {
  escapeSolutionHtml,
  renderSolutionHtmlFromModel,
  renderSolutionPanel,
  renderSolutionPanelHtml,
} from "../src/friction/solutionRenderer.js";
import { buildSolutionSteps } from "../src/friction/solutionSteps.js";
import { selectTeachingViewModel } from "../src/friction/teachingViewModel.js";
import type { SolutionStepsModel } from "../src/friction/solutionSteps.js";

const result = generateResult(DEFAULT_FRICTION_CONFIG);
const tc = result.derived.criticalTime;

function solutionAt(time: number) {
  const controller = new FrictionPlaybackController(result);
  controller.seek(time);
  const snapshot = controller.snapshot();
  const vm = selectTeachingViewModel(result, snapshot);
  const model = buildSolutionSteps(vm);
  return { model, panel: renderSolutionPanel(model), html: renderSolutionHtmlFromModel(model) };
}

function titleList(html: string): string[] {
  return [...html.matchAll(/<h4 class="solution-step__title">([\s\S]*?)<\/h4>/g)].map(
    (match) => match[1],
  );
}

// ---------- SR-1~3：五步结构与文案 ----------

test("SR-1 新面板输出五个逻辑步骤，标题与顺序遵循设计 §4.1", () => {
  const { panel, html } = solutionAt(1.5);
  assert.deepEqual(
    panel.steps.map((step) => step.title),
    ["研究对象与受力分析", "静止阶段", "临界条件", "滑动阶段", "运动分析"],
  );
  assert.deepEqual(panel.steps.map((step) => step.order), [1, 2, 3, 4, 5]);
  assert.deepEqual(titleList(html), panel.steps.map((step) => step.title));
  assert.deepEqual(
    [...html.matchAll(/data-step="(\d+)"/g)].map((match) => match[1]),
    ["1", "2", "3", "4", "5"],
  );
  assert.match(html, /规范解题过程（五步）/);
  assert.ok(!/六步|E1|E2|E3|E4|E5|E6/.test(html), "不沿用旧六步编号");
});

test("SR-2 五步均含结论、关键公式与简短解释，公式数值同源", () => {
  const { model, panel, html } = solutionAt(2.5);
  for (const step of panel.steps) {
    assert.ok(step.conclusion.length > 0, `${step.title} 有结论`);
    assert.ok(step.formulas.length > 0, `${step.title} 有公式`);
    assert.ok(step.explanation.length > 0, `${step.title} 有解释`);
  }
  const sourceStep = model.steps.find((step) => step.id === "S4")!;
  for (const formula of sourceStep.formulasText) {
    assert.ok(html.includes(formula), `公式 ${formula} 与模型同源`);
  }
  assert.match(html, /F − f_k = m·a/);
  assert.match(html, /研究对象为水平面上的物体/);
  assert.match(html, /最大静摩擦力/);
  assert.match(html, /滑动摩擦力/);
  assert.match(html, /牛顿第二定律/);
  assert.ok(!/关联曲线|曲线 ID|证据|数据来源|事件语义/.test(html), "无工程列表");
});

test("SR-3 静止与滑动表述遵循考试规范，排除错误结论", () => {
  const before = solutionAt(1).html;
  const sliding = solutionAt(2.5).html;
  assert.match(before, /静摩擦力随拉力变化/);
  assert.match(before, /0 ≤ f_s ≤ 3\.92 N/);
  assert.ok(!/静摩擦力始终等于最大静摩擦力(?!。)/.test(before));
  assert.match(sliding, /方向与相对运动方向相反/);
  assert.match(sliding, /不是普遍结论/);
});

// ---------- SR-4~6：四状态突出与总结 ----------

test("SR-4 t<tc 突出步骤 2，步骤 1 保留为前置分析", () => {
  const { panel, html } = solutionAt(1);
  assert.deepEqual(panel.steps.map((step) => step.status), [
    "prerequisite", "focus", "upcoming", "upcoming", "upcoming",
  ]);
  assert.equal(panel.steps[0].statusLabel, "前置分析");
  assert.equal(panel.steps[1].statusLabel, "当前步骤");
  assert.equal((html.match(/aria-current="step"/g) ?? []).length, 1);
  assert.match(html, /data-step="2" data-status="focus"/);
  assert.match(html, /solution-step--prerequisite/);
});

test("SR-5 t=tc 突出步骤 3，阶段取临界且含双侧辅助读数", () => {
  const { panel, html } = solutionAt(tc);
  assert.deepEqual(panel.steps.map((step) => step.status), [
    "prerequisite", "established", "focus", "upcoming", "upcoming",
  ]);
  assert.match(html, /data-step="3" data-status="focus"/);
  assert.match(html, /达到即将滑动的临界状态/);
  assert.ok(panel.boundary, "临界面板含双侧读数");
  assert.equal((html.match(/aria-current="step"/g) ?? []).length, 1);
});

test("SR-6 tc<t<4 突出步骤 4/5，t=4 突出步骤 5 并显示终点总结", () => {
  const sliding = solutionAt(2.5);
  assert.deepEqual(sliding.panel.steps.map((step) => step.status), [
    "prerequisite", "established", "established", "focus", "focus",
  ]);
  assert.equal(sliding.panel.summary, null);
  assert.equal((sliding.html.match(/aria-current="step"/g) ?? []).length, 2);
  assert.equal(sliding.panel.boundary, null, "非临界不堆叠边界数值");

  const endpoint = solutionAt(4);
  assert.deepEqual(endpoint.panel.steps.map((step) => step.status), [
    "prerequisite", "established", "established", "established", "focus",
  ]);
  assert.ok(endpoint.panel.summary?.includes("6.1608"));
  assert.ok(endpoint.panel.summary?.includes("4.869072"));
  assert.match(endpoint.html, /solution-panel__summary/);
  assert.equal((endpoint.html.match(/aria-current="step"/g) ?? []).length, 1);
});

// ---------- SR-7~8：临界双侧语义 ----------

test("SR-7 临界静止侧与滑动右极限分别标注、不合并", () => {
  const { panel, html } = solutionAt(tc);
  const boundary = panel.boundary!;
  assert.equal(boundary.staticLabel, "临界静止侧");
  assert.equal(boundary.slidingLabel, "滑动侧右极限");
  assert.equal(boundary.staticFrictionText, "3.92");
  assert.equal(boundary.staticAccelerationText, "0");
  assert.equal(boundary.slidingFrictionText, "2.94");
  assert.equal(boundary.slidingAccelerationText, "0.98");

  assert.equal((html.match(/solution-boundary__side--static/g) ?? []).length, 1);
  assert.equal((html.match(/solution-boundary__side--sliding/g) ?? []).length, 1);
  assert.match(html, /临界静止侧[\s\S]*?f = 3\.92 N，a = 0 m\/s²/);
  assert.match(html, /滑动侧右极限[\s\S]*?f = 2\.94 N，a = 0\.98 m\/s²/);
  assert.notEqual(boundary.staticFrictionText, boundary.slidingFrictionText);
  assert.notEqual(boundary.staticAccelerationText, boundary.slidingAccelerationText);
  assert.match(html, /aria-label="临界边界两侧读数"/);
});

test("SR-8 边界辅助行只挂在临界步骤下，其他步骤不出现", () => {
  const { html } = solutionAt(tc);
  // 只在五个步骤级 <li> 上切分，避免公式中的 <li> 干扰匹配。
  const segments = html.split('<li class="solution-step').slice(1);
  assert.equal(segments.length, 5);
  const criticalSegment = segments.find((segment) => segment.includes('data-step="3"'));
  assert.ok(criticalSegment, "S3 步骤块存在");
  assert.match(criticalSegment!, /solution-step__boundary/);
  for (const segment of segments) {
    if (segment.includes('data-step="3"')) continue;
    assert.ok(!segment.includes("solution-step__boundary"), "其他步骤无边界行");
  }
});

// ---------- SR-9~11：HTML 安全与模块边界 ----------

test("SR-9 动态文本 escaping：恶意字符不会形成 HTML 标签", () => {
  const attack = '<script>alert("x")</script> & <img src=x onerror=alert(1)> \'';
  assert.equal(
    escapeSolutionHtml(attack),
    '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &lt;img src=x onerror=alert(1)&gt; &#39;',
  );

  const original = solutionAt(tc).model;
  // 模型的对外契约是只读的；这里仅在测试中用可变视图注入恶意文本。
  const poisoned = structuredClone(original) as unknown as {
    steps: Array<{ title: string; conclusionText: string }>;
    boundary: { staticSide: { sideLabel: string } };
    summary: string | null;
  };
  poisoned.steps[0].title = attack;
  poisoned.steps[1].conclusionText = attack;
  poisoned.boundary.staticSide.sideLabel = attack;
  poisoned.summary = attack;

  const html = renderSolutionHtmlFromModel(poisoned as unknown as SolutionStepsModel);
  assert.ok(!html.includes("<script"), "无 script 标签");
  assert.ok(!html.includes("<img"), "无 img 标签");
  assert.ok(html.includes("&lt;script&gt;"), "文本被转义");
  assert.ok(html.includes("&amp;"), "与号被转义");
  assert.ok(html.includes("&quot;"), "双引号被转义");
  assert.ok(html.includes("&#39;"), "单引号被转义");
  assert.equal(titleList(html)[0], escapeSolutionHtml(attack), "仅输出时转义");
  assert.ok(!/<(input|button|textarea|script|form)\b/i.test(html), "无交互控件");
});

test("SR-10 HTML 不含工程字段、曲线关联或冗余证据列表", () => {
  const html = solutionAt(2.5).html;
  for (const forbidden of [
    "data-source",
    "data-curve",
    "关联曲线",
    "事件语义",
    "causal-",
    "readings",
    "rightLimit",
    "staticSide",
    "current ViewModel",
    "六步",
  ]) {
    assert.ok(!html.includes(forbidden), `不包含工程字段 ${forbidden}`);
  }
  assert.ok(!/fetch\(|addEventListener|setTimeout|performance\.now/.test(html));
});

test("SR-11 渲染模块是纯函数：不改输入、无 DOM/计时器/求解依赖", () => {
  const { model, panel } = solutionAt(2.5);
  const before = JSON.stringify(model);
  assert.deepEqual(renderSolutionPanel(model), panel, "相同输入产出相同面板");
  assert.equal(renderSolutionPanelHtml(panel), renderSolutionPanelHtml(panel));
  assert.equal(JSON.stringify(model), before, "输入未被修改");

  const source = readFileSync(
    new URL("../src/friction/solutionRenderer.ts", import.meta.url),
    "utf8",
  );
  for (const [label, pattern] of [
    ["求解依赖", /from\s+"\.\/(solver|frames|playback|config|teachingViewModel)\.js"/],
    ["DOM 访问", /document\.|window\./],
    ["计时器", /setTimeout|setInterval|requestAnimationFrame|performance\.now|new Date/],
  ] as const) {
    assert.equal(pattern.test(source), false, `渲染模块不含${label}`);
  }
});

// ---------- SR-12~16：P2-004-002 LaTeX 统一渲染 ----------

test("SR-12 五步公式来自 LaTeX 源，HTML 显示 KaTeX 而非原始公式文本", () => {
  const { model, panel, html } = solutionAt(2.5);
  const latex = panel.steps.flatMap((step) => step.formulas);
  assert.equal(latex.length, 9, "五步合计 9 条公式");
  assert.ok(latex.every((item) => item.source.length > 0 && item.mode === "display"));
  assert.ok(latex.some((item) => item.source.includes(String.raw`\frac`)), "含分式");
  assert.ok(latex.some((item) => item.source.includes(String.raw`\mu_`)), "含希腊字母");
  assert.ok(latex.some((item) => item.source.includes(String.raw`\mathrm{N}`)), "含规范单位");
  assert.equal((html.match(/class="katex"/g) ?? []).length, 9, "9 条公式均经 KaTeX 排版");
  assert.ok(!/math--fallback/.test(html), "标准公式不走降级");
  for (const step of model.steps) {
    for (const item of step.formulaLatex) {
      assert.ok(
        !/\{(normalForce|fMax|fk|tc)\}/.test(item.source),
        `${item.id} 的数值占位符已填充`,
      );
      assert.equal(item.mode, "display");
    }
  }
  assert.equal(model.steps.length, 5, "五步模型完整");
  // 可读文本只存在于 aria-label / MathML annotation，不再作为可见列表正文节点。
  assert.ok(!html.includes("<li>N - mg = 0</li>"));
  assert.ok(!html.includes("<li>F − f_k = m·a</li>"));
});

test("SR-13 临界边界读数走统一公式入口，static 与 sliding 两侧独立", () => {
  const { panel, html } = solutionAt(tc);
  const boundary = panel.boundary!;
  assert.equal(boundary.staticFormula.mode, "inline");
  assert.match(boundary.staticFormula.source, /f_s = 3\.92 \\mathrm\{N\}/);
  assert.match(boundary.staticFormula.source, /a = 0 \\mathrm\{m\/s\^2\}/);
  assert.equal(boundary.slidingFormula?.mode, "inline");
  assert.match(boundary.slidingFormula!.source, /f_k = 2\.94 \\mathrm\{N\}/);
  assert.match(boundary.slidingFormula!.source, /a\(t_c\^\+\) = 0\.98/);
  const boundaryTail = html.slice(html.indexOf("solution-step__boundary"));
  const boundaryBlock = boundaryTail.slice(0, boundaryTail.indexOf("</li>"));
  assert.equal((boundaryBlock.match(/class="katex"/g) ?? []).length, 2);
  assert.match(html, /aria-label="临界边界两侧读数"/);
  assert.equal((html.match(/class="katex"/g) ?? []).length, 11, "9 条步骤公式 + 2 条边界公式");
});

test("SR-14 LaTeX 数值随 ViewModel 更新，不硬编码基准值", () => {
  const base = solutionAt(2).panel;
  const mutatedVm = {
    ...selectTeachingViewModel(result, new FrictionPlaybackController(result).snapshot()),
    readings: { ...selectTeachingViewModel(result, new FrictionPlaybackController(result).snapshot()).readings, normalForce: 12.5 },
    boundary: {
      ...selectTeachingViewModel(result, new FrictionPlaybackController(result).snapshot()).boundary,
      staticSide: { ...selectTeachingViewModel(result, new FrictionPlaybackController(result).snapshot()).boundary.staticSide, friction: 5.5 },
    },
  };
  const changed = renderSolutionPanel(buildSolutionSteps(mutatedVm));
  assert.notEqual(
    changed.steps[0].formulas[1].source,
    base.steps[0].formulas[1].source,
    "S1 支持力公式随读数更新",
  );
  assert.match(changed.steps[0].formulas[1].source, /12\.5 \\mathrm\{N\}/);
  assert.match(changed.steps[2].formulas[0].source, /5\.5 \\mathrm\{N\}/);
  assert.ok(!changed.steps[0].formulas[1].source.includes("9.8"));
});

test("SR-15 单条非法公式只降级该公式，五步结构与其余排版保持完整", () => {
  const { panel } = solutionAt(2.5);
  const poisoned = structuredClone(panel) as typeof panel;
  (poisoned.steps[0].formulas as unknown as Array<{ source: string }>)[0].source =
    String.raw`\write18{bad}`;
  const html = renderSolutionPanelHtml(poisoned);
  assert.equal((html.match(/data-step="/g) ?? []).length, 5);
  assert.equal((html.match(/math--fallback/g) ?? []).length, 1);
  assert.equal((html.match(/class="katex"/g) ?? []).length, 8, "其余 8 条公式仍正常排版");
  assert.ok(html.includes("不允许的 LaTeX 命令"));
  assert.ok(!html.includes("<script"));
});

test("SR-16 公式 HTML 不引用 CDN，也不含播放控件或求解依赖", () => {
  const { html } = solutionAt(2.5);
  assert.ok(
    !/<(script|link|img)[^>]+(src|href)="https?:/i.test(html),
    "渲染内容无外部资源引用",
  );
  assert.ok(!/cdn\.jsdelivr|unpkg\.com|cdnjs/i.test(html));
  assert.ok(!/<(script|input|button|form)\b/i.test(html));
  assert.ok(!/renderToString/.test(html));
});

