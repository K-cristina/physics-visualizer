/**
 * 批次 A：斜面族三道题的题面→IR→Config→仿真→答案端到端验收。
 * 标准答案直接读 benchmark（不硬编码），验证生成契约之外的真实物理正确性。
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runModelConfigSimulation } from "../src/model/simulator.js";
import { buildSceneConfig } from "../src/problem/builder.js";
import { RuleProblemParser } from "../src/problem/parser/rule.js";
import { solveTargets } from "../src/problem/solve.js";
import type { TargetAnswer } from "../src/problem/solve.js";
import type { ProblemIR } from "../src/problem/types.js";
import { getScenarioRecipe } from "../src/problem/scenarios/registry.js";

interface BenchRow {
  id: string;
  question: string;
  status: string;
  gold: {
    scenarioKind: string;
    targets: Array<{ id: string; unit: string }>;
    answers: Array<{ id: string; value: number | boolean; unit: string }>;
  };
}

const BENCH_PATH = new URL(
  "./benchmark/PhysicsSceneParser-Benchmark-V1.0.jsonl",
  import.meta.url,
);
const ROWS = readFileSync(BENCH_PATH, "utf8")
  .split("\n")
  .filter((line) => line.trim())
  .map((line) => JSON.parse(line) as BenchRow);

async function runCase(id: string): Promise<{
  ir: ProblemIR;
  answers: TargetAnswer[];
  recipeId: string;
}> {
  const row = ROWS.find((item) => item.id === id);
  assert.ok(row, `benchmark 缺少 ${id}`);
  assert.equal(row.status, "ready_for_simulation");
  const ir = await new RuleProblemParser().parse({ questionId: id, text: row.question });
  assert.equal(ir.status, "ready_for_simulation", `${id} 题面未解析完整`);
  assert.equal(ir.scenario.kind, row.gold.scenarioKind, `${id} 场景识别错误`);
  assert.ok(getScenarioRecipe(ir.scenario.kind), `${id} 场景未注册`);

  const config = buildSceneConfig(ir);
  const result = runModelConfigSimulation(config, { dt: 0.001 });
  return {
    ir,
    answers: solveTargets(ir, config.outputs ?? [], result),
    recipeId: ir.scenario.kind,
  };
}

function assertAnswers(id: string, answers: TargetAnswer[]): void {
  const row = ROWS.find((item) => item.id === id)!;
  for (const expected of row.gold.answers) {
    const actual = answers.find((answer) => answer.id === expected.id);
    assert.ok(actual, `${id} 缺少答案 ${expected.id}`);
    if (typeof expected.value === "boolean") {
      assert.equal(actual.typed, expected.value, `${id} ${expected.id} 布尔值不符`);
    } else {
      assert.ok(
        Math.abs(actual.value - expected.value) < 1e-6,
        `${id} ${expected.id} 漂移：${actual.value} != ${expected.value}`,
      );
    }
    assert.equal(actual.unit, expected.unit);
  }
}

test("INC-E2E-1 光滑斜面下滑：a=5、t=2√5/5、v=2√5", async () => {
  const { ir, answers, recipeId } = await runCase("INC-01");
  assert.equal(recipeId, "incline.block_slide");
  assertAnswers("INC-01", answers);
  assert.equal(ir.targets.length, 3);
  // 精确形式：2√5/5 ≈ 0.894427191，2√5 ≈ 4.472135955
  const slideTime = answers.find((answer) => answer.id === "slide_time")!;
  assert.ok(Math.abs(slideTime.value - (2 * Math.sqrt(5)) / 5) < 1e-6);
  console.log(
    `  [INC-01] ${answers.map((a) => `${a.id}=${a.value}`).join(" ")}`,
  );
});

test("INC-E2E-2 粗糙斜面摩擦换向：max=5、returns=true、v=2√5", async () => {
  const { answers, recipeId } = await runCase("INC-02");
  assert.equal(recipeId, "incline.block_slide_with_friction_reversal");
  assertAnswers("INC-02", answers);
  const returns = answers.find((answer) => answer.id === "returns");
  assert.equal(returns?.typed, true, "returns 应为类型化布尔 true");
  assert.equal(returns?.unit, "boolean");
  console.log(
    `  [INC-02] ${answers.map((a) => `${a.id}=${JSON.stringify(a.typed)}`).join(" ")}`,
  );
});

test("INC-E2E-3 受外力斜面：a=5（沿斜面向上）", async () => {
  const { answers, recipeId } = await runCase("INC-03");
  assert.equal(recipeId, "incline.block_slide_with_applied_force");
  assertAnswers("INC-03", answers);
  console.log(`  [INC-03] ${answers.map((a) => `${a.id}=${a.value}`).join(" ")}`);
});

test("INC-E2E-4 三条 recipe 的能力声明与真实产出一致", async () => {
  for (const id of ["INC-01", "INC-02", "INC-03"]) {
    const { ir } = await runCase(id);
    const capability = getScenarioRecipe(ir.scenario.kind)!.capability;
    assert.ok(capability.sampleText.length > 0);
    const config = buildSceneConfig(ir);
    // 与 SC-6 同口径：逐项比对（含重复），declared 来自 capability 声明。
    const actualForceKinds = config.forces.map((force) => force.kind).sort();
    const declared = [...capability.primitives.forces].sort();
    assert.deepEqual(actualForceKinds, declared, `${id} 力原语声明不符`);
  }
});
