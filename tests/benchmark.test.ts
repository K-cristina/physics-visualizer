import assert from "node:assert/strict";
import test from "node:test";
import { runModelConfigSimulation } from "../src/model/simulator.js";
import { buildSceneConfig } from "../src/problem/builder.js";
import { assembleProblemIR } from "../src/problem/parser/assemble.js";
import { targetSpecsOf } from "../src/problem/parser/catalog.js";
import type {
  AssumptionIR,
  Quantity,
  SIUnit,
  TargetIR,
} from "../src/problem/types.js";
import { solveTargets } from "../src/problem/solve.js";
import {
  assertGoldConsistency,
  assertVocabularyCoverage,
  evaluateExact,
  loadBenchmark,
} from "./benchmarkSupport.js";

const benchmark = loadBenchmark();

test("B-01 benchmark 结构、状态与题号分布", () => {
  assert.equal(benchmark.length, 32);
  assert.equal(new Set(benchmark.map((item) => item.id)).size, 32);
  const counts = benchmark.reduce<Record<string, number>>((acc, item) => {
    acc[item.status] = (acc[item.status] ?? 0) + 1;
    return acc;
  }, {});
  assert.deepEqual(counts, {
    ready_for_simulation: 26,
    missing_information: 5,
    needs_confirmation: 1,
  });
  assert.ok(benchmark.some((item) => item.id === "XTRA-01"));
  assert.ok(benchmark.some((item) => item.id === "XTRA-02"));
});

test("B-02 每题 targets/answers 一致且 exact 与 value 不冲突", () => {
  assertGoldConsistency(benchmark);
});

test("B-03 数据词汇可被 Builder 映射覆盖", () => {
  assertVocabularyCoverage(benchmark);
});

test("B-04 精确式求值支持数值式并识别符号式", () => {
  assert.ok(Math.abs((evaluateExact("2√5/5") ?? 0) - (2 * Math.sqrt(5)) / 5) < 1e-12);
  assert.ok(
    Math.abs((evaluateExact("(1+√17)/10") ?? 0) - (1 + Math.sqrt(17)) / 10) < 1e-12,
  );
  assert.ok(Math.abs((evaluateExact("-10√3/13") ?? 0) + (10 * Math.sqrt(3)) / 13) < 1e-12);
  assert.ok(Math.abs((evaluateExact("0.2π") ?? 0) - 0.2 * Math.PI) < 1e-12);
  assert.equal(evaluateExact("√(2h/g)"), undefined);
  assert.equal(evaluateExact("v0√(2h/g)"), undefined);
});

test("B-05 符号答案题保持符号，不伪造数值", () => {
  const item = benchmark.find((row) => row.id === "PRO-04");
  assert.ok(item);
  for (const answer of item.gold.answers) {
    assert.equal(typeof answer.value, "string");
    assert.equal(evaluateExact(answer.exact), undefined);
  }
});

test("B-06 PRO-01 可用基准 gold 端到端求解并对齐答案", () => {
  const item = benchmark.find((row) => row.id === "PRO-01");
  assert.ok(item);

  const givens: Quantity[] = item.gold.givens.map((given) => ({
    id: given.id,
    label: given.id,
    value: Number(given.value),
    unit: given.unit as SIUnit,
    sourceType: "explicit",
    sourceText: given.raw,
    confidence: 1,
  }));
  const targets: TargetIR[] = item.gold.targets.map((target) => {
    const spec = targetSpecsOf("projectile.horizontal_launch").find(
      (candidate) => candidate.id === target.id,
    );
    assert.ok(spec, `缺少问项词表：${target.id}`);
    return { id: spec.id, label: spec.label, unit: spec.unit as SIUnit };
  });
  const assumptions: AssumptionIR[] = [
    {
      field: "no_air_resistance",
      value: true,
      reason: "bench 题设不计空气阻力",
      sourceType: "explicit",
    },
    {
      field: "point_mass",
      value: true,
      reason: "小球按质点建模",
      sourceType: "inferred",
    },
  ];

  const ir = assembleProblemIR(
    { questionId: item.id, text: item.question },
    {
      scenarioKind: "projectile.horizontal_launch",
      givens,
      targets,
      assumptions,
      confidence: 1,
      evidence: [item.id],
      warnings: [],
      parser: "manual",
    },
  );
  assert.equal(ir.status, "ready_for_simulation");

  const config = buildSceneConfig(ir);
  const result = runModelConfigSimulation(config, { dt: 0.001 });
  const answers = solveTargets(ir, config.outputs ?? [], result);

  for (const expected of item.gold.answers) {
    const actual = answers.find((answer) => answer.id === expected.id);
    assert.ok(actual, `缺少答案 ${expected.id}`);
    const numeric =
      typeof expected.value === "number"
        ? expected.value
        : evaluateExact(expected.exact);
    assert.notEqual(numeric, undefined, `无法求值 ${expected.id}`);
    assert.ok(
      Math.abs(actual.value - (numeric as number)) < 1e-6,
      `${expected.id}: ${actual.value} != ${numeric}`,
    );
  }
});
