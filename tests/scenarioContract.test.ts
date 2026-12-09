/**
 * 场景注册表契约测试
 *
 * 防止"一份场景知识散落六处"回潮：目录、需求、提示词、装配、构建都必须
 * 从同一个 ScenarioCapability 派生；能力清单声明的原语/取值/渲染词汇
 * 必须与 recipe 真实产出的 Config 一致。新增场景自动进入这些检查。
 */
import assert from "node:assert/strict";
import test from "node:test";
import type { ModelSceneConfig } from "../src/model/types.js";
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
  allCapabilities,
  allQuantityHints,
  getScenarioRecipe,
  supportedScenarioIds,
} from "../src/problem/scenarios/registry.js";
import type { ProblemIR } from "../src/problem/types.js";

const TEXT =
  "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8m，小球初速度 v_0=2m/s，不计空气阻力，g=10m/s^2。求：（1）小球在空中运动的时间；（2）落地点到抛出点的水平距离；（3）落地瞬间的速度大小。";

/** 输出取值词汇从能力清单汇总，不再手工维护第二份集合 */
const SUPPORTED_OUTPUT_KINDS = new Set(
  allCapabilities().flatMap((capability) => [...capability.outputSources]),
);

const SAMPLE_TEXTS: Record<string, string> = {
  "projectile.horizontal_launch": TEXT,
  spring:
    "劲度系数200 N/m的竖直轻弹簧下端挂质量2 kg的物体，物体静止时g取10 m/s²。求弹簧伸长量。",
  connection:
    "质量2 kg的物块A放在光滑水平桌面上，通过轻绳跨过定滑轮与质量1 kg的悬挂物块B相连，g取10 m/s²。求系统加速度和绳中张力。",
};

function sampleTextOf(id: string): string | undefined {
  if (SAMPLE_TEXTS[id]) return SAMPLE_TEXTS[id];
  const prefix = id.split(".")[0];
  return SAMPLE_TEXTS[prefix];
}

function sorted(values: readonly string[]): string[] {
  return [...values].sort();
}

test("SC-1 目录与需求从 capability 派生，不再保存第二份场景清单", () => {
  const ids = supportedScenarioIds();
  assert.deepEqual([...SUPPORTED_SCENARIOS], ids);

  for (const id of ids) {
    const capability = getScenarioRecipe(id)?.capability;
    assert.ok(capability, `${id} 必须能从注册表取回 capability`);
    assert.deepEqual(requirementOf(id), {
      givens: capability.requiredGivens,
      targets: capability.requiredTargets,
      assumptions: capability.requiredAssumptions,
    });
    assert.deepEqual(targetSpecsOf(id), capability.targetSpecs);
  }

  assert.deepEqual(requirementOf("not.registered"), {
    givens: [],
    targets: [],
    assumptions: [],
  });
  assert.deepEqual(targetSpecsOf("not.registered"), []);
  console.log(`  [SC-1] 注册表场景：${ids.join("、")}`);
});

test("SC-2 问项与答案取值逐一对齐，且取值词汇来自 capability", async () => {
  const ir = await new RuleProblemParser().parse({ questionId: "SC-2", text: TEXT });
  assert.equal(ir.status, "ready_for_simulation");

  for (const id of supportedScenarioIds()) {
    const capability = getScenarioRecipe(id)!.capability;
    const targets = capability.requiredTargets.map((targetId) => {
      const spec = capability.targetSpecs.find((item) => item.id === targetId)!;
      return { id: targetId, label: spec.label, unit: spec.unit };
    });
    const scenarioIr = { ...ir, scenario: { ...ir.scenario, kind: id }, targets } as ProblemIR;
    const outputs = getScenarioRecipe(id)!.outputs(scenarioIr);
    for (const targetId of capability.requiredTargets) {
      const output = outputs.find((item) => item.id === targetId);
      assert.ok(output, `${id}/${targetId} 必须有输出映射`);
      assert.ok(
        SUPPORTED_OUTPUT_KINDS.has(output.source.kind),
        `${id}/${targetId} 的取值词汇 ${output.source.kind} 不在 capability 汇总集合内`,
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

test("SC-4 LLM 提示词从 capability 生成，包含场景、已知量、问项与假设词表", () => {
  const prompt = buildSystemPrompt();
  for (const capability of allCapabilities()) {
    assert.match(prompt, new RegExp(capability.id.replaceAll(".", "\\.")));
    for (const field of capability.requiredGivens) {
      assert.match(prompt, new RegExp(`\\b${field}\\b`));
    }
    for (const targetId of capability.requiredTargets) {
      assert.match(prompt, new RegExp(targetId));
    }
  }
  for (const hint of allQuantityHints()) {
    assert.match(prompt, new RegExp(`\\b${hint.id}\\b`));
  }
  assert.match(prompt, /不要猜默认值/);
  console.log(`  [SC-4] 提示词 ${prompt.length} 字符，词表来自 capability`);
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

test("SC-6 capability 声明的原语、取值与渲染词汇与真实 Config 一致", async () => {
  const parser = new RuleProblemParser();
  for (const id of supportedScenarioIds()) {
    const text = sampleTextOf(id);
    assert.ok(text, `${id} 需要一条样例题面用于能力清单契约测试`);
    const ir = await parser.parse({ questionId: `SC-6-${id}`, text: text! });
    const config: ModelSceneConfig = buildSceneConfig(ir);
    const capability = getScenarioRecipe(id)!.capability;
    const actual = {
      geometries: config.geometry.map((item) => item.kind),
      constraints: config.constraints.map((item) => item.kind),
      forces: config.forces.map((item) => item.kind),
      motions: config.stageGraph.map((stage) => stage.motionId),
      events: config.events.map((event) => event.type),
    };

    for (const key of Object.keys(actual) as (keyof typeof actual)[]) {
      assert.deepEqual(
        sorted(capability.primitives[key]),
        sorted(actual[key]),
        `${id} 的 ${key} 声明与 Config 产出不一致`,
      );
    }
    assert.deepEqual(
      sorted(capability.rendererKinds),
      sorted(actual.geometries),
      `${id} 的 rendererKinds 声明与 Config 几何不一致`,
    );
    assert.deepEqual(
      sorted(capability.outputSources),
      sorted((config.outputs ?? []).map((output) => output.source.kind)),
      `${id} 的 outputSources 声明与 outputs() 产出不一致`,
    );
  }
  console.log("  [SC-6] 能力清单声明与真实 Config/outputs 逐项核对通过");
});
