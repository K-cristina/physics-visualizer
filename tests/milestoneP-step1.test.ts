import assert from "node:assert/strict";
import test from "node:test";
import { isProblemIR, validateProblemIR } from "../src/problem/index.js";
import {
  ProblemParseError,
  RuleProblemParser,
  type ProblemParser,
} from "../src/problem/parser/index.js";

const parser = new RuleProblemParser();

const GAOKAO_TEXT =
  "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8\\mathrm{m}，小球初速度 v_0=2\\mathrm{m/s}，不计空气阻力，g=10\\mathrm{m/s^2}。求：（1）小球在空中运动的时间；（2）小球落地点到抛出点的水平距离；（3）小球落地瞬间的速度大小。";

test("P1-1 真实高考题文本解析为完整 ProblemIR", async () => {
  const ir = await parser.parse({ questionId: "PHYS-002", text: GAOKAO_TEXT });

  assert.equal(ir.schemaVersion, "1.0");
  assert.equal(ir.questionId, "PHYS-002");
  assert.equal(ir.sceneId, "scene_PHYS-002");
  assert.equal(ir.scenario.kind, "projectile.horizontal_launch");
  assert.equal(ir.status, "ready_for_simulation");
  assert.deepEqual(
    ir.givens.map((g) => [g.id, g.value, g.unit]),
    [
      ["h", 0.8, "m"],
      ["v0", 2, "m/s"],
      ["g", 10, "m/s^2"],
    ],
  );
  assert.deepEqual(
    ir.targets.map((t) => t.id),
    ["flight_time", "horizontal_range", "impact_speed"],
  );
  assert.equal(ir.frame.originAnchor, "launch_point");
  assert.deepEqual(ir.frame.gravityDirection, { x: 0, y: -1 });
  assert.equal(ir.bodies[0].initial?.velocity?.x, 2);
  assert.equal(ir.geometry.find((g) => g.id === "ground")?.params.y, -0.8);
  assert.doesNotThrow(() => validateProblemIR(ir));
  assert.equal(isProblemIR(ir), true);
  console.log(`  [P1-1] ${ir.givens.length} 参数 / ${ir.targets.length} 问项 / ${ir.status}`);
});

test("P1-2 纯文本单位与 cm 换算保留原始值", async () => {
  const text =
    "一小球从桌面边缘水平抛出，桌面离地高度 h=80cm，小球初速度 v0=200cm/s，不计空气阻力，g=10m/s2。求空中运动时间、水平距离和落地速度大小。";
  const ir = await parser.parse({ questionId: "PHYS-003", text });

  const h = ir.givens.find((g) => g.id === "h");
  const v0 = ir.givens.find((g) => g.id === "v0");
  assert.equal(h?.value, 0.8);
  assert.equal(h?.unit, "m");
  assert.equal(h?.rawValue, 80);
  assert.equal(h?.rawUnit, "cm");
  assert.equal(v0?.value, 2);
  assert.equal(v0?.unit, "m/s");
  assert.equal(v0?.rawUnit, "cm/s");
  assert.equal(ir.status, "ready_for_simulation");
  console.log(`  [P1-2] h: 80cm → 0.8m, v0: 200cm/s → 2m/s`);
});

test("P1-3 缺少 g 时产出 missing_information 与 required unknown", async () => {
  const text =
    "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8m，小球初速度 v0=2m/s，不计空气阻力。求空中运动时间、水平距离和落地速度大小。";
  const ir = await parser.parse({ questionId: "PHYS-004", text });

  assert.equal(ir.status, "missing_information");
  assert.ok(
    ir.unknowns.some((u) => u.field === "givens.g" && u.importance === "required"),
  );
  assert.equal(ir.validation.parametersComplete, false);
  assert.ok(ir.parseMeta.unresolved.includes("givens.g: missing_parameter"));
  assert.doesNotThrow(() => validateProblemIR(ir));
  console.log(`  [P1-3] 缺 g → ${ir.status}, unknowns=${ir.unknowns.length}`);
});

test("P1-4 非水平抛体场景明确拒绝", async () => {
  await assert.rejects(
    () => parser.parse({ questionId: "PHYS-005", text: "一小球竖直上抛，初速度 10m/s。" }),
    (error: unknown) =>
      error instanceof ProblemParseError &&
      error.reason === "unsupported_scenario",
  );
  console.log("  [P1-4] 非支持场景正确拒绝");
});

test("P1-5 题面为空时拒绝", async () => {
  await assert.rejects(
    () => parser.parse({ questionId: "PHYS-006", text: "   " }),
    (error: unknown) =>
      error instanceof ProblemParseError && error.reason === "invalid_text",
  );
  console.log("  [P1-5] 空题面正确拒绝");
});

test("P1-6 规则版实现统一 ProblemParser 接口且保留原文依据", async () => {
  const asInterface: ProblemParser = parser;
  assert.equal(asInterface.kind, "rule");

  const ir = await asInterface.parse({ questionId: "PHYS-002", text: GAOKAO_TEXT });
  const h = ir.givens.find((g) => g.id === "h");
  assert.equal(h?.sourceType, "explicit");
  assert.ok(h?.sourceText?.includes("h=0.8"));
  assert.ok(h?.span && h.span[1] > h.span[0]);
  assert.equal(h?.confidence, 1);
  assert.ok(ir.scenario.evidence.length > 0);
  assert.equal(ir.candidateEvents[0].verification, "pending_physics");
  console.log(`  [P1-6] 原文 span=${h?.span?.join("-")} 证据=${ir.scenario.evidence.length}`);
});
