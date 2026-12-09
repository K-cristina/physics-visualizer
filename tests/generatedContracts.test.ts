/**
 * 架构底座第 7 项：契约测试由 capability 自动生成。
 *
 * 验收指标 = "新增场景成本"：新增一个场景只需写好 recipe（含 capability
 * 的必抽量/问项/样例题面）并 registerScenario，测试文件零改动即可被全套
 * 契约覆盖。GEN-3 用一条全新 capability 描述证明生成器自动产出检查项。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { buildSceneConfig } from "../src/problem/builder.js";
import type { QuantityHint } from "../src/problem/capability.js";
import { defineCapability } from "../src/problem/capability.js";
import {
  ALL_CONTRACT_CHECKS,
  allContractGaps,
  contractCasesFor,
  contractCasesFromRegistry,
  contractCompleteness,
} from "../src/problem/index.js";
import { RuleProblemParser } from "../src/problem/parser/rule.js";
import { allCapabilities } from "../src/problem/scenarios/registry.js";
import { runModelConfigSimulation } from "../src/model/simulator.js";

test("GEN-1 注册表每个场景自动生成一组完整契约用例", () => {
  const cases = contractCasesFromRegistry();
  const ids = allCapabilities().map((capability) => capability.id);
  assert.deepEqual(cases.map((item) => item.id), ids);

  for (const item of cases) {
    assert.deepEqual([...item.checks], [...ALL_CONTRACT_CHECKS]);
    assert.ok(item.sampleText.length > 0, `${item.id} 缺少样例题面`);
    assert.equal(
      item.sampleText,
      item.capability.sampleText,
      `${item.id} 样例题面未从 capability 派生`,
    );
  }
  console.log(`  [GEN-1] ${cases.length} 个场景 × ${ALL_CONTRACT_CHECKS.length} 项契约自动生成`);
});

test("GEN-2 内置场景契约完备：没有无法自动生成测试的缺口", () => {
  assert.deepEqual(allContractGaps(), {});
  for (const capability of allCapabilities()) {
    assert.deepEqual(contractCompleteness(capability), []);
  }
});

test("GEN-3 新增场景成本：一条新 capability 描述即自动产出全套契约，测试零改动", () => {
  // 模拟"新增一个场景"：只有 capability 声明，无任何测试文件改动。
  const probe = defineCapability({
    id: "test.generated_probe",
    description: "生成契约探针",
    requiredGivens: ["h"],
    requiredTargets: ["flight_time"],
    requiredAssumptions: [],
    ruleHints: {
      scenario: /__never__/,
      quantities: [
        { id: "h", label: "高度", pattern: /h\s*=/, fallbackUnit: "m" },
      ] satisfies QuantityHint[],
    },
    targetSpecs: [
      { id: "flight_time", label: "飞行时间", unit: "s", pattern: /飞行时间/ },
    ],
    sampleText: "探针题面 h=1m",
  });

  const generated = contractCasesFor([...allCapabilities(), probe]);
  const probeCase = generated.find((item) => item.id === probe.id);
  assert.ok(probeCase, "新场景应自动进入契约用例集合");
  assert.deepEqual([...probeCase!.checks], [...ALL_CONTRACT_CHECKS]);

  // 缺样例题面时，完备性检查必须精确报出缺口（新增场景的硬约束）。
  const incomplete = defineCapability({ ...probe, id: "test.incomplete", sampleText: "" });
  assert.deepEqual(contractCompleteness(incomplete), ["sampleText"]);
  console.log("  [GEN-3] 新场景零测试改动自动纳入；缺样例题面被完备性门拦下");
});

test("GEN-4 自动生成的样例题面都能走通解析→构建→仿真", async () => {
  const parser = new RuleProblemParser();
  for (const item of contractCasesFromRegistry()) {
    const ir = await parser.parse({
      questionId: `GEN-4-${item.id}`,
      text: item.sampleText,
    });
    assert.equal(
      ir.status,
      "ready_for_simulation",
      `${item.id} 的 capability.sampleText 未能解析完整`,
    );
    const config = buildSceneConfig(ir);
    const result = runModelConfigSimulation(config, { dt: 0.001 });
    assert.ok(result.frames.length > 0, `${item.id} 仿真无帧`);
  }
  console.log("  [GEN-4] 所有 capability 样例题面端到端可用");
});
