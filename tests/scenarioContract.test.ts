/**
 * 场景注册表契约测试
 *
 * 防止"一份场景知识散落六处"回潮：目录、需求、提示词、装配、构建都必须
 * 从同一个 ScenarioRecipe 派生，且 outputs 的取值词汇能被答案层消费。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { ProblemBuildError, buildSceneConfig } from "../src/problem/builder.js";
import { assembleProblemIR } from "../src/problem/parser/assemble.js";
import {
  SUPPORTED_SCENARIOS,
  requirementOf,
  targetSpecsOf,
} from "../src/problem/parser/catalog.js";
import { buildSystemPrompt } from "../src/problem/parser/llm.js";
import { RuleProblemParser } from "../src/problem/parser/rule.js";
import {
  allQuantityHints,
  getScenarioRecipe,
  supportedScenarioIds,
} from "../src/problem/scenarios/registry.js";
import type { ProblemIR } from "../src/problem/types.js";

const TEXT =
  "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8m，小球初速度 v_0=2m/s，不计空气阻力，g=10m/s^2。求：（1）小球在空中运动的时间；（2）落地点到抛出点的水平距离；（3）落地瞬间的速度大小。";

const SUPPORTED_OUTPUT_KINDS = new Set([
  "event_time",
  "event_position",
  "event_speed",
  "event_acceleration_magnitude",
  "state_q",
  "scalar",
  "body_state",
]);

test("SC-1 目录与需求从注册表派生，不再保存第二份场景清单", () => {
  const ids = supportedScenarioIds();
  assert.deepEqual([...SUPPORTED_SCENARIOS], ids);

  for (const id of ids) {
    const recipe = getScenarioRecipe(id);
    assert.ok(recipe, `${id} 必须能从注册表取回`);
    assert.deepEqual(requirementOf(id), {
      givens: recipe.requiredGivens,
      targets: recipe.requiredTargets,
      assumptions: recipe.requiredAssumptions,
    });
    assert.deepEqual(targetSpecsOf(id), recipe.targetSpecs);
  }

  assert.deepEqual(requirementOf("not.registered"), {
    givens: [],
    targets: [],
    assumptions: [],
  });
  assert.deepEqual(targetSpecsOf("not.registered"), []);
  console.log(`  [SC-1] 注册表场景：${ids.join("、")}`);
});

test("SC-2 问项与答案取值逐一对齐，且取值词汇在可消费集合内", async () => {
  const ir = await new RuleProblemParser().parse({ questionId: "SC-2", text: TEXT });
  assert.equal(ir.status, "ready_for_simulation");

  for (const id of supportedScenarioIds()) {
    const recipe = getScenarioRecipe(id)!;
    const targets = recipe.requiredTargets.map((targetId) => {
      const spec = recipe.targetSpecs.find((item) => item.id === targetId)!;
      return { id: targetId, label: spec.label, unit: spec.unit };
    });
    const scenarioIr = { ...ir, scenario: { ...ir.scenario, kind: id }, targets } as ProblemIR;
    const outputs = recipe.outputs(scenarioIr);
    for (const targetId of recipe.requiredTargets) {
      const output = outputs.find((item) => item.id === targetId);
      assert.ok(output, `${id}/${targetId} 必须有输出映射`);
      assert.ok(
        SUPPORTED_OUTPUT_KINDS.has(output.source.kind),
        `${id}/${targetId} 的取值词汇 ${output.source.kind} 不在答案层可消费集合内`,
      );
    }
  }
  console.log("  [SC-2] 必答问项都有可消费的 ModelOutputSource");
});

test("SC-3 Builder 只做注册分派；用途与行为保持一致", async () => {
  const ir = await new RuleProblemParser().parse({ questionId: "SC-3", text: TEXT });
  const viaBuilder = buildSceneConfig(ir);
  const viaRecipe = getScenarioRecipe(ir.scenario.kind)!.build(ir);
  assert.deepEqual(viaBuilder, viaRecipe);

  const fake = { ...ir, scenario: { ...ir.scenario, kind: "not.registered" } } as ProblemIR;
  assert.throws(
    () => buildSceneConfig(fake),
    (error: unknown) => error instanceof ProblemBuildError && error.reason === "unsupported_scenario",
  );
  console.log("  [SC-3] buildSceneConfig → recipe.build；未注册场景报 unsupported_scenario");
});

test("SC-4 LLM 提示词从注册表生成，包含场景、已知量、问项与假设词表", () => {
  const prompt = buildSystemPrompt();
  for (const id of supportedScenarioIds()) {
    assert.match(prompt, new RegExp(id.replaceAll(".", "\\.")));
    const recipe = getScenarioRecipe(id)!;
    for (const field of recipe.requiredGivens) {
      assert.match(prompt, new RegExp(`\\b${field}\\b`));
    }
    for (const targetId of recipe.requiredTargets) {
      assert.match(prompt, new RegExp(targetId));
    }
  }
  for (const hint of allQuantityHints()) {
    assert.match(prompt, new RegExp(`\\b${hint.id}\\b`));
  }
  assert.match(prompt, /不要猜默认值/);
  console.log(`  [SC-4] 提示词 ${prompt.length} 字符，词表来自注册表`);
});

test("SC-5 场景骨架来自 recipe：缺参仍由统一评估产出 unknowns", () => {
  const recipe = getScenarioRecipe("projectile.horizontal_launch")!;
  const partial: Parameters<typeof assembleProblemIR>[1] = {
    scenarioKind: recipe.id,
    givens: [
      {
        id: "h",
        label: "桌面离地高度",
        value: 0.8,
        unit: "m",
        sourceType: "explicit",
        confidence: 1,
      },
    ],
    targets: [{ id: "flight_time", label: "飞行时间", unit: "s" }],
    assumptions: [],
    confidence: 0.5,
    evidence: [],
    warnings: [],
    parser: "rule",
  };
  const ir = assembleProblemIR({ questionId: "SC-5", text: TEXT }, partial);

  assert.equal(ir.status, "missing_information");
  assert.ok(ir.validation.parametersComplete === false);
  for (const id of ["v0", "g"]) {
    assert.ok(
      ir.unknowns.some((unknown) => unknown.field === `givens.${id}`),
      `缺少的 ${id} 应进入 unknowns`,
    );
  }
  const skeleton = recipe.assemble({
    request: { questionId: "SC-5", text: TEXT },
    extraction: partial,
  });
  assert.deepEqual(ir.frame, skeleton.frame);
  assert.deepEqual(ir.geometry, skeleton.geometry);
  console.log("  [SC-5] 骨架来自 recipe，缺参评估仍走统一口径");
});
