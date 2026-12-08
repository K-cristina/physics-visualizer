/**
 * 题面 → IR → Config → 仿真 → 答案 全链路
 *
 * 用 benchmark 里的原题文本验证 SPR-01 与 CON-01 已真正接入解析链路，
 * 而不是只能在测试里手写 ModelSceneConfig。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { runModelConfigSimulation } from "../src/model/simulator.js";
import { buildSceneConfig } from "../src/problem/builder.js";
import { RuleProblemParser } from "../src/problem/parser/rule.js";
import { solveTargets, type TargetAnswer } from "../src/problem/solve.js";

const parser = new RuleProblemParser();

const SPR_TEXT =
  "劲度系数200 N/m的竖直轻弹簧下端挂质量2 kg的物体，物体静止时g取10 m/s²。求弹簧伸长量。";
const CON_TEXT =
  "质量2 kg的物块A放在光滑水平桌面上，通过轻绳跨过定滑轮与质量1 kg的悬挂物块B相连，g取10 m/s²。求系统加速度和绳中张力。";

function answersOf(ir: Awaited<ReturnType<typeof parser.parse>>): TargetAnswer[] {
  const config = buildSceneConfig(ir);
  const result = runModelConfigSimulation(config, { dt: 0.001 });
  return solveTargets(ir, config.outputs ?? [], result);
}

test("E2E-1 SPR-01 题面直出弹簧伸长量 0.1 m", async () => {
  const ir = await parser.parse({ questionId: "E2E-SPR-01", text: SPR_TEXT });
  assert.equal(ir.scenario.kind, "spring.vertical_static_equilibrium");
  assert.equal(ir.status, "ready_for_simulation");
  assert.deepEqual(
    ir.givens.map((given) => given.id).sort(),
    ["g", "k", "m"],
  );

  const answers = answersOf(ir);
  assert.equal(answers.length, 1);
  assert.ok(Math.abs(answers[0].value - 0.1) < 1e-9, `伸长量=${answers[0].value}`);
  console.log(`  [E2E-SPR-01] ${answers[0].label} = ${answers[0].value} ${answers[0].unit}`);
});

test("E2E-2 CON-01 题面直出加速度 10/3 与张力 20/3", async () => {
  const ir = await parser.parse({ questionId: "E2E-CON-01", text: CON_TEXT });
  assert.equal(ir.scenario.kind, "connection.fixed_pulley_horizontal_hanging");
  assert.equal(ir.status, "ready_for_simulation");
  assert.deepEqual(
    ir.givens.map((given) => given.id).sort(),
    ["g", "m_A", "m_B"],
  );

  const answers = answersOf(ir);
  const byId = new Map(answers.map((answer) => [answer.id, answer.value]));
  assert.ok(Math.abs(byId.get("acceleration")! - 10 / 3) < 1e-9, `a=${byId.get("acceleration")}`);
  assert.ok(Math.abs(byId.get("tension")! - 20 / 3) < 1e-9, `T=${byId.get("tension")}`);
  console.log(
    `  [E2E-CON-01] a=${byId.get("acceleration")} T=${byId.get("tension")}`,
  );
});

test("E2E-3 三个已注册场景共用一条目录与提示词", async () => {
  const projectile = await parser.parse({
    questionId: "E2E-PRO",
    text: "小球水平抛出，桌面离地高度 h=0.8m，小球初速度 v0=2m/s，不计空气阻力，g=10m/s²。求空中运动时间、水平距离和落地瞬间速度。",
  });
  assert.equal(projectile.scenario.kind, "projectile.horizontal_launch");
  assert.equal(projectile.status, "ready_for_simulation");
  const answers = answersOf(projectile);
  assert.ok(Math.abs(answers[0].value - 0.4) < 1e-6);
});
