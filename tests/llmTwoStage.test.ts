/**
 * LLM 两阶段解析契约：先分类场景，再只加载该 recipe 的提示词与词表。
 * 输出仍是同一个 ProblemIR，下游（Builder / 仿真 / 答案层）完全无感。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { buildSceneConfig } from "../src/problem/builder.js";
import { ProblemParseError } from "../src/problem/index.js";
import {
  LlmProblemParser,
  buildClassificationPrompt,
  buildExtractionPrompt,
  buildSystemPrompt,
} from "../src/problem/parser/llm.js";
import { solveTargets } from "../src/problem/solve.js";
import { runModelConfigSimulation } from "../src/model/simulator.js";

const TEXT =
  "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8m，小球初速度 v0=2m/s，不计空气阻力，g=10m/s²。求：（1）小球在空中运动的时间；（2）落地点到抛出点的水平距离；（3）落地瞬间的速度大小。";

const EXTRACTION = JSON.stringify({
  scenarioKind: "projectile.horizontal_launch",
  givens: [
    { id: "h", label: "桌面离地高度", value: 0.8, unit: "m", sourceText: "h=0.8m" },
    { id: "v0", label: "小球初速度", value: 2, unit: "m/s", sourceText: "v0=2m/s" },
    { id: "g", label: "重力加速度", value: 10, unit: "m/s^2", sourceText: "g=10m/s^2" },
  ],
  targets: [{ id: "flight_time" }, { id: "horizontal_range" }, { id: "impact_speed" }],
  assumptions: [{ field: "no_air_resistance", value: true, reason: "题面称不计空气阻力" }],
  confidence: 0.95,
  evidence: ["水平抛出"],
  warnings: [],
});

const CLASSIFICATION = JSON.stringify({ scenarioKind: "projectile.horizontal_launch" });

test("TS-1 分类提示词短且不含任何参数/问项词表", () => {
  const prompt = buildClassificationPrompt();
  assert.match(prompt, /场景分类器/);
  assert.match(prompt, /projectile\.horizontal_launch/);
  assert.ok(prompt.length < 800, `分类提示词 ${prompt.length} 字符，应足够短`);
  for (const field of ["桌面离地高度", "劲度系数", "flight_time", "m/s^2"]) {
    assert.equal(prompt.includes(field), false, `分类提示词不应包含 ${field}`);
  }
  console.log(`  [TS-1] 分类提示词 ${prompt.length} 字符`);
});

test("TS-2 抽取提示词只加载目标场景的词表", () => {
  const prompt = buildExtractionPrompt("projectile.horizontal_launch");
  assert.match(prompt, /本场景为 水平抛体/);
  for (const field of ["桌面离地高度", "h", "v0", "flight_time", "impact_speed"]) {
    assert.ok(prompt.includes(field), `抽取提示词应包含 ${field}`);
  }
  assert.equal(prompt.includes("spring.vertical_static_equilibrium"), false);
  assert.equal(prompt.includes("劲度系数"), false);
  assert.ok(prompt.includes("文字与图片冲突时以文字为准"));

  const legacy = buildSystemPrompt();
  assert.ok(legacy.includes("spring.vertical_static_equilibrium"), "单阶段兼容提示词仍枚举全部场景");
});

test("TS-3 两次调用按分类→定向抽取顺序进行，结果仍能直出答案", async () => {
  const systems: string[] = [];
  const parser = new LlmProblemParser({
    transport: async ({ system }) => {
      systems.push(system);
      return systems.length === 1 ? CLASSIFICATION : EXTRACTION;
    },
  });

  const ir = await parser.parse({ questionId: "TS-3", text: TEXT });
  assert.equal(systems.length, 2);
  assert.match(systems[0], /场景分类器/);
  assert.match(systems[1], /本场景为 水平抛体/);
  assert.equal(ir.status, "ready_for_simulation");
  assert.equal(ir.scenario.kind, "projectile.horizontal_launch");

  const config = buildSceneConfig(ir);
  const result = runModelConfigSimulation(config, { dt: 0.001 });
  const answers = solveTargets(ir, config.outputs ?? [], result);
  const flight = answers.find((answer) => answer.id === "flight_time");
  assert.ok(flight && Math.abs(flight.value - 0.4) < 1e-6);
  console.log(`  [TS-3] 两阶段链路 flight_time=${flight.value}`);
});

test("TS-4 分类阶段报未知场景 / 坏 JSON 时按既有错误口径失败", async () => {
  const unknown = new LlmProblemParser({
    transport: async () => JSON.stringify({ scenarioKind: "unknown.scenario" }),
  });
  await assert.rejects(
    () => unknown.parse({ questionId: "TS-4a", text: TEXT }),
    (error: unknown) =>
      error instanceof ProblemParseError && error.reason === "unsupported_scenario",
  );

  const broken = new LlmProblemParser({ transport: async () => "不是 JSON" });
  await assert.rejects(
    () => broken.parse({ questionId: "TS-4b", text: TEXT }),
    (error: unknown) => error instanceof ProblemParseError && error.reason === "parse_failed",
  );
});

test("TS-5 twoStage:false 保留单次调用的旧行为", async () => {
  let calls = 0;
  const parser = new LlmProblemParser({
    twoStage: false,
    transport: async () => {
      calls += 1;
      return EXTRACTION;
    },
  });
  const ir = await parser.parse({ questionId: "TS-5", text: TEXT });
  assert.equal(calls, 1);
  assert.equal(ir.status, "ready_for_simulation");
});
