import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DEFAULT_FRICTION_CONFIG } from "../src/friction/config.js";
import { buildExactFrictionCase, caseDisplayValues } from "../src/friction/exactFrictionCase.js";
import { approximate, exactDecimal, exactFromRational, exactRadical, makeRational } from "../src/friction/exactValue.js";
import { generateResult } from "../src/friction/frames.js";
import { fillFormulaSource, renderFormula } from "../src/friction/mathRenderer.js";
import {
  exactMatchesSolver,
  formatExactLatex,
  formatExactNumber,
  formatExactText,
  toMathFill,
} from "../src/friction/numericFormatter.js";
import { FrictionPlaybackController } from "../src/friction/playback.js";
import { selectTeachingViewModel } from "../src/friction/teachingViewModel.js";
import type { FrictionTeachingViewModel } from "../src/friction/types.js";

const result = generateResult(DEFAULT_FRICTION_CONFIG);
const tc = result.derived.criticalTime;

function at(time: number): FrictionTeachingViewModel {
  const controller = new FrictionPlaybackController(result);
  controller.seek(time);
  return selectTeachingViewModel(result, controller.snapshot());
}

// ---------- NF-1~3：通用 formatter（明确标注为单元测试样例） ----------

test("NF-1 整数、有限小数、最简分数、受控根式与近似值文本格式正确", () => {
  assert.equal(formatExactNumber(exactDecimal(9.8, 6, "test-sample")), "9.8");
  assert.equal(formatExactNumber(exactFromRational(makeRational(4n, 12n), "test-sample")), "1/3");
  assert.equal(
    formatExactNumber(exactRadical(18n, makeRational(1n), makeRational(1n), "test-sample")),
    "3√2",
  );
  assert.equal(formatExactNumber(approximate(3.229643, 3)), "≈ 3.23");
  assert.equal(formatExactText(exactDecimal(9.8, 6, "test-sample"), "m/s²"), "9.8 m/s²");
});

test("NF-2 LaTeX 输出与规范单位进入 P2-004-002 renderer", () => {
  assert.equal(formatExactLatex(exactFromRational(makeRational(2n, 6n), "test-sample")), "\\frac{1}{3}");
  assert.equal(
    formatExactLatex(exactRadical(8n, makeRational(1n), makeRational(1n), "test-sample"), "m"),
    "2\\sqrt{2} \\mathrm{m}",
  );
  assert.equal(
    formatExactLatex(approximate(6.16084, 4), "m/s"),
    "\\approx 6.1608 \\mathrm{m/s}",
  );
  assert.equal(
    formatExactLatex(exactDecimal(9.8, 6, "test-sample"), "m/s²"),
    "9.8 \\mathrm{m/s^2}",
  );
});

test("NF-3 formatter 产出的 MathFillValue 可安全插值，恶意字符串仍被 renderer 拒绝", () => {
  const fill = toMathFill(exactFromRational(makeRational(1n, 3n), "test-sample"));
  const source = fillFormulaSource(String.raw`x = {normalForce} \mathrm{m}`, {
    normalForce: fill,
  });
  assert.equal(source, String.raw`x = \frac{1}{3} \mathrm{m}`);
  assert.equal(renderFormula({ id: "nf-3", source, mode: "inline", accessibleText: fill.text }).rendered, true);

  const malicious = fillFormulaSource(String.raw`x = {normalForce}`, {
    normalForce: { latex: String.raw`\write18{bad}`, text: "attack" },
  });
  const result = renderFormula({
    id: "nf-3-unsafe",
    source: malicious,
    mode: "inline",
    accessibleText: "attack",
  });
  assert.equal(result.rendered, false);
  assert.match(result.html, /math--fallback/);
  assert.ok(!result.html.includes("class=\"katex\""));
});

// ---------- NF-4~6：PHYS-FRICTION-001 精确来源与 solver 一致性 ----------

test("NF-4 案例关键精确读数与 solver 基准一致", () => {
  const vm = at(4);
  const exactCase = buildExactFrictionCase(vm);
  const pairs: Array<[unknown, number, string]> = [
    [exactCase.normalForce, vm.readings.normalForce, "N"],
    [exactCase.maxStaticFriction, vm.boundary.staticSide.friction, "f_s,max"],
    [exactCase.kineticFriction, vm.boundary.rightLimit?.friction ?? NaN, "f_k"],
    [exactCase.criticalTime, tc, "tc"],
    [exactCase.rightAcceleration, vm.boundary.rightLimit?.acceleration ?? NaN, "a(tc+)"],
    [exactCase.endpointVelocity, vm.readings.velocity, "v(4)"],
    [exactCase.endpointPosition, vm.readings.position, "x(4)"],
  ];
  for (const [value, solverValue, label] of pairs) {
    assert.ok(exactMatchesSolver(value as never, solverValue), `${label} 与 solver 一致`);
  }
  assert.equal(formatExactText(exactCase.criticalTime), "1.96");
  assert.equal(formatExactText(exactCase.endpointVelocity, "m/s"), "6.1608 m/s");
  assert.equal(formatExactText(exactCase.endpointPosition, "m"), "4.869072 m");
});

test("NF-5 B/C 展示在解析点使用 exact，其余 solver 读数有近似标记", () => {
  const exactCaseAt = (time: number) => buildExactFrictionCase(at(time));

  const criticalDisplay = caseDisplayValues(at(tc), exactCaseAt(tc));
  assert.equal(formatExactText(criticalDisplay.time), "1.96");
  assert.equal(formatExactText(criticalDisplay.appliedForce), "3.92");
  assert.equal(formatExactText(criticalDisplay.staticFriction), "3.92");
  assert.equal(formatExactText(criticalDisplay.slidingFriction), "2.94");
  assert.equal(formatExactText(criticalDisplay.slidingAcceleration), "0.98");
  assert.ok(!formatExactText(criticalDisplay.appliedForce).includes("≈"));

  const slidingDisplay = caseDisplayValues(at(2.5), exactCaseAt(2.5));
  assert.match(formatExactText(slidingDisplay.time), /^≈ /);
  assert.match(formatExactText(slidingDisplay.velocity), /^≈ /);
  assert.equal(formatExactText(slidingDisplay.friction), "2.94");

  const endpointDisplay = caseDisplayValues(at(4), exactCaseAt(4));
  assert.equal(formatExactText(endpointDisplay.velocity), "6.1608");
  assert.equal(formatExactText(endpointDisplay.position), "4.869072");
  assert.equal(formatExactText(endpointDisplay.appliedForce), "8");
});

test("NF-6 精确表达来源可追溯到参数，非硬编码基线", () => {
  const vm = at(2.5);
  const mutated = {
    ...vm,
    parameters: { ...vm.parameters, gravity: 12.5 },
  };
  const changed = buildExactFrictionCase(mutated);
  assert.equal(formatExactText(changed.normalForce), "12.5");
  assert.equal(formatExactText(changed.maxStaticFriction), "5");
  assert.equal(formatExactText(changed.kineticFriction), "3.75");
  assert.equal(formatExactText(changed.criticalTime), "2.5");

  const source = readFileSync(
    new URL("../src/friction/exactFrictionCase.ts", import.meta.url),
    "utf8",
  );
  assert.equal(/guess|continuedFraction|toFraction/i.test(source), false, "不实现浮点猜分数");
  assert.match(source, /buildExactFrictionCase/, "来源映射入口明确");
});
