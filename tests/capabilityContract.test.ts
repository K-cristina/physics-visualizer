/**
 * 能力清单机制契约测试
 *
 * 目标：证明"TS 联合 = 已验证核心，extensions = 扩展种类"不是口号——
 * 新增单位/几何/力/事件只在 recipe 的 extensions 里声明，运行时校验即放行，
 * 不需要改 problem/types.ts 的联合类型。
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  defineCapability,
  mergeCapabilityExtensions,
  type ScenarioCapability,
} from "../src/problem/capability.js";
import { RuleProblemParser } from "../src/problem/parser/rule.js";
import { registerScenario } from "../src/problem/scenarios/registry.js";
import {
  isProblemIR,
  validateProblemIR,
} from "../src/problem/validate.js";
import type {
  CandidateEventIR,
  ForceIR,
  GeometryIR,
  ProblemIR,
  SIUnit,
} from "../src/problem/types.js";

const BASE = {
  id: "test.capability_probe",
  description: "能力扩展探针（仅测试注册）",
  requiredGivens: [],
  requiredTargets: [],
  requiredAssumptions: [],
  ruleHints: { scenario: /__never__/, quantities: [] },
  targetSpecs: [],
  sampleText: "探针样例题面",
};

test("CAP-1 defineCapability 补齐所有维度且复制数组，防止清单被外部改动", () => {
  const givens = ["h"];
  const capability = defineCapability({ ...BASE, requiredGivens: givens });
  givens.push("v0");

  assert.deepEqual(capability.requiredGivens, ["h"]);
  assert.deepEqual(capability.primitives.geometries, []);
  assert.deepEqual(capability.outputSources, []);
  assert.deepEqual(capability.rendererKinds, []);
  assert.deepEqual(capability.extensions.units, []);
  assert.deepEqual(capability.extensions.rendererKinds, []);
});

test("CAP-2 多场景 extensions 合并去重，不污染原始清单", () => {
  const a = defineCapability({
    ...BASE,
    id: "test.a",
    extensions: { units: ["Hz", "V"], forceTypes: ["electric"] },
  });
  const b = defineCapability({
    ...BASE,
    id: "test.b",
    extensions: { units: ["V", "T"], rendererKinds: ["wavefront"] },
  });
  const merged = mergeCapabilityExtensions([a, b]);

  assert.deepEqual(merged.units.slice().sort(), ["Hz", "T", "V"]);
  assert.deepEqual(merged.forceTypes, ["electric"]);
  assert.deepEqual(merged.rendererKinds, ["wavefront"]);
  assert.deepEqual(a.extensions.units, ["Hz", "V"]);
});

test("CAP-3 recipe 声明的 extensions 会放行运行时校验，核心联合不必放宽", async () => {
  const probe: ScenarioCapability = defineCapability({
    ...BASE,
    extensions: {
      units: ["Hz"],
      geometryKinds: ["wavefront"],
      forceTypes: ["electric"],
      eventTypes: ["resonance"],
    },
  });
  registerScenario({
    id: probe.id,
    capability: probe,
    assemble: () => {
      throw new Error("探针场景不参与装配");
    },
    build: () => {
      throw new Error("探针场景不参与构建");
    },
    outputs: () => [],
  });

  const ir = await new RuleProblemParser().parse({
    questionId: "CAP-3",
    text: "小球水平抛出，桌面离地高度 h=0.8m，小球初速度 v0=2m/s，不计空气阻力，g=10m/s²。求空中运动时间、水平距离和落地瞬间速度。",
  });
  const extended = structuredClone(ir) as ProblemIR;
  extended.givens[0].unit = "Hz" as SIUnit;
  extended.geometry[0].kind = "wavefront" as GeometryIR["kind"];
  extended.forces[0].type = "electric" as ForceIR["type"];
  extended.candidateEvents[0].type = "resonance" as CandidateEventIR["type"];

  assert.equal(isProblemIR(extended), true, "extensions 声明的种类应通过运行时校验");
  // 结构错误仍应被拒绝：扩展只放行声明的种类，不是免检通道。
  assert.throws(() => validateProblemIR({ ...extended, givens: [] }));
});
