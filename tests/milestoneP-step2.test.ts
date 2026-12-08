import assert from "node:assert/strict";
import test from "node:test";
import { runModelConfigSimulation } from "../src/model/simulator.js";
import {
  ProblemBuildError,
  RuleProblemParser,
  applyUserCorrections,
  buildSceneConfig,
  solveTargets,
} from "../src/problem/index.js";

const parser = new RuleProblemParser();

const GAOKAO_TEXT =
  "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8\\mathrm{m}，小球初速度 v_0=2\\mathrm{m/s}，不计空气阻力，g=10\\mathrm{m/s^2}。求：（1）小球在空中运动的时间；（2）小球落地点到抛出点的水平距离；（3）小球落地瞬间的速度大小。";

const EPS = 1e-9;

async function solvedScene() {
  const ir = await parser.parse({ questionId: "PHYS-002", text: GAOKAO_TEXT });
  const config = buildSceneConfig(ir);
  const result = runModelConfigSimulation(config, { dt: 0.001 });
  return { ir, config, result };
}

test("P2-1 ProblemIR 构建出可执行的 ModelSceneConfig", async () => {
  const ir = await parser.parse({ questionId: "PHYS-002", text: GAOKAO_TEXT });
  const config = buildSceneConfig(ir);

  assert.equal(config.id, "scene_PHYS-002");
  assert.equal(config.units, "SI");
  assert.equal(config.environment.gravity, 10);
  assert.equal(config.environment.groundY, -0.8);
  assert.deepEqual(config.initial.body.position, { x: 0, y: 0 });
  assert.deepEqual(config.initial.body.velocity, { x: 2, y: 0 });
  assert.equal(config.initial.stageId, "projectile");
  assert.deepEqual(config.geometry, [{ kind: "ground", id: "geometry.ground", y: -0.8 }]);
  assert.deepEqual(
    config.stageGraph.map((stage) => stage.id),
    ["projectile", "landed"],
  );
  assert.deepEqual(
    config.outputs?.map((item) => item.id),
    ["flight_time", "horizontal_range", "impact_speed"],
  );
  console.log(
    `  [P2-1] stages=${config.stageGraph.length} geometry=${config.geometry.length} outputs=${config.outputs?.length}`,
  );
});

test("P2-2 引擎结果与解析解一致：t=0.4s / x=0.8m / |v|=√20", async () => {
  const { result } = await solvedScene();

  assert.equal(result.events.length, 1);
  const landing = result.events[0];
  assert.equal(landing.type, "LANDING");
  assert.ok(Math.abs(landing.time - 0.4) < 1e-6, `t=${landing.time}`);
  assert.ok(Math.abs(landing.position.x - 0.8) < 1e-6, `x=${landing.position.x}`);
  assert.ok(Math.abs(landing.position.y - -0.8) < 1e-9, `y=${landing.position.y}`);
  const speed = Math.hypot(landing.velocity.x, landing.velocity.y);
  assert.ok(Math.abs(speed - Math.sqrt(20)) < 1e-6, `|v|=${speed}`);
  assert.ok(Math.abs(landing.velocity.y - -4) < 1e-6, `vy=${landing.velocity.y}`);
  console.log(
    `  [P2-2] t=${landing.time.toFixed(6)} x=${landing.position.x.toFixed(6)} |v|=${speed.toFixed(9)}`,
  );
});

test("P2-3 问项答案由模拟结果映射，加速度取绝对值", async () => {
  const { ir, config, result } = await solvedScene();
  const answers = solveTargets(ir, config.outputs ?? [], result);

  assert.deepEqual(
    answers.map((item) => item.id),
    ["flight_time", "horizontal_range", "impact_speed"],
  );
  const [t, x, v] = answers;
  assert.ok(Math.abs(t.value - 0.4) < 1e-6);
  assert.equal(t.unit, "s");
  assert.ok(Math.abs(x.value - 0.8) < 1e-6);
  assert.equal(x.unit, "m");
  assert.ok(Math.abs(v.value - Math.sqrt(20)) < 1e-6);
  assert.equal(v.unit, "m/s");

  for (const answer of answers) {
    assert.ok(answer.basis.length > 0);
  }
  console.log(
    `  [P2-3] ${answers.map((a) => `${a.id}=${a.value.toFixed(4)}${a.unit}`).join(" ")}`,
  );
});

test("P2-4 缺参数时不构建，抛 missing_parameter", async () => {
  const text =
    "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8m，小球初速度 v0=2m/s，不计空气阻力。求空中运动时间、水平距离和落地速度大小。";
  const ir = await parser.parse({ questionId: "PHYS-004", text });
  assert.equal(ir.status, "missing_information");

  assert.throws(
    () => buildSceneConfig(ir),
    (error: unknown) =>
      error instanceof ProblemBuildError && error.reason === "missing_parameter",
  );
  console.log("  [P2-4] 缺 g 时拒绝构建");
});

test("P2-5 用户补参后可正常构建并求解", async () => {
  const text =
    "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8m，小球初速度 v0=2m/s，不计空气阻力。求空中运动时间、水平距离和落地速度大小。";
  const parsed = await parser.parse({ questionId: "PHYS-004", text });
  const ir = applyUserCorrections(parsed, [{ field: "givens.g", value: 10, unit: "m/s^2" }]);
  assert.equal(ir.status, "ready_for_simulation");

  const config = buildSceneConfig(ir);
  const result = runModelConfigSimulation(config, { dt: 0.001 });
  const answers = solveTargets(ir, config.outputs ?? [], result);

  assert.ok(Math.abs(answers[0].value - 0.4) < 1e-6);
  assert.ok(Math.abs(answers[1].value - 0.8) < 1e-6);
  console.log(
    `  [P2-5] 补 g=10 后 t=${answers[0].value.toFixed(6)}s x=${answers[1].value.toFixed(6)}m`,
  );
});

test("P2-6 非水平抛体场景拒绝构建", () => {
  const fake = {
    sceneId: "scene_x",
    scenario: { kind: "incline_slide" },
    givens: [],
    geometry: [],
    bodies: [],
    targets: [],
    frame: { originAnchor: "x", origin: { x: 0, y: 0 }, xAxis: "x", yAxis: "y", gravityDirection: { x: 0, y: -1 } },
  } as unknown as Parameters<typeof buildSceneConfig>[0];

  assert.throws(
    () => buildSceneConfig(fake),
    (error: unknown) =>
      error instanceof ProblemBuildError && error.reason === "unsupported_scenario",
  );
  console.log("  [P2-6] 非支持场景拒绝构建");
});

test("P2-7 单位换算后构建的配置与解析解一致", async () => {
  const text =
    "一小球从桌面边缘水平抛出，桌面离地高度 h=80cm，小球初速度 v0=200cm/s，不计空气阻力，g=10m/s2。求空中运动时间、水平距离和落地速度大小。";
  const ir = await parser.parse({ questionId: "PHYS-003", text });
  const config = buildSceneConfig(ir);

  assert.equal(config.environment.groundY, -0.8);
  assert.equal(config.environment.gravity, 10);
  assert.deepEqual(config.initial.body.velocity, { x: 2, y: 0 });

  const result = runModelConfigSimulation(config, { dt: 0.001 });
  const landing = result.events[0];
  assert.ok(Math.abs(landing.time - 0.4) < 1e-6);
  assert.ok(Math.abs(landing.position.x - 0.8) < 1e-6);
  console.log(`  [P2-7] cm 换算后 t=${landing.time.toFixed(6)}s`);
});
