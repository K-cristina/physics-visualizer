/**
 * B2-03-CLOSE-01 Independent Review — Reviewer 自写 IR 扰动探针。
 * 不依赖执行 Agent 的测试或其证据结论：直接调用生产代码
 * RuleProblemParser + buildSceneConfig + runModelConfigSimulation，
 * 由 Reviewer 亲自构造 friction / applied / 重复 gravity 等 IR 扰动，
 * 实测 D-03（位置链）与 F-01（力链）的真实行为。只读，不改业务代码/测试。
 */
import { RuleProblemParser } from "../../../../src/problem/parser/rule.js";
import { buildSceneConfig, ProblemBuildError } from "../../../../src/problem/builder.js";
import { runModelConfigSimulation } from "../../../../src/model/simulator.js";
import { smoothInclineRecipe } from "../../../../src/problem/scenarios/incline.js";
import type { ProblemIR, ForceIR } from "../../../../src/problem/types.js";
import type { ModelSceneConfig } from "../../../../src/model/types.js";

const TEXT =
  "一物块从倾角30°的光滑斜面顶端由静止释放，斜面长2 m，重力加速度g取10 m/s²。求物块的加速度、滑到底端的时间和到达底端时的速度大小。";

function clone(v: unknown): ProblemIR {
  return JSON.parse(JSON.stringify(v)) as ProblemIR;
}
async function base(): Promise<ProblemIR> {
  return new RuleProblemParser().parse({ questionId: "INC-01", text: TEXT });
}
function build(ir: ProblemIR): ModelSceneConfig {
  return buildSceneConfig(ir);
}
const EPS = 1e-6;
let pass = 0;
let fail = 0;
function ok(id: string, cond: boolean, detail: string) {
  if (cond) pass++; else fail++;
  console.log(`${cond ? "PASS" : "FAIL"} ${id} :: ${detail}`);
}
function near(a: number, b: number, eps = EPS): boolean {
  return Math.abs(a - b) < eps;
}
function throwsReason(ir: ProblemIR, reason: string): { ok: boolean; got: string; msg: string } {
  try {
    build(ir);
    return { ok: false, got: "NO_THROW", msg: "构建未抛错（力被静默接受）" };
  } catch (e) {
    if (e instanceof ProblemBuildError) return { ok: e.reason === reason, got: e.reason, msg: e.message };
    return { ok: false, got: e instanceof Error ? e.constructor.name : String(e), msg: String(e) };
  }
}

// Reviewer 亲自按 src/problem/types.ts 的真实 ForceIR 字段构造额外力。
const frictionForce: ForceIR = {
  id: "force.reviewer.friction",
  type: "friction",
  targetObject: "block",
  sourceType: "physical_model",
};
const appliedForce: ForceIR = {
  id: "force.reviewer.applied",
  type: "external_force",
  targetObject: "block",
  sourceType: "physical_model",
};

console.log("=== BASELINE: 正常 INC-01 应允许，恰好一个 gravity ===");
{
  const ir = await base();
  const c = build(ir);
  ok("BASE-force-count", ir.forces.length === 1 && ir.forces[0].type === "gravity" && c.forces.length === 1,
    `IR forces=${JSON.stringify(ir.forces.map((f) => f.type))}, config.forces=${c.forces.length}`);
}

console.log("=== D-03 位置链：IR position=(5,7) → config.body/initial/geometry.from → 仿真 frame[0] ===");
{
  const ir = clone(await base());
  ir.bodies.find((b) => b.type === "block")!.initial!.position = { x: 5, y: 7 };
  const c = build(ir);
  const g = c.geometry[0];
  if (g.kind !== "line") { ok("D03-geometry-kind", false, "geometry 不是 line"); }
  else {
    const bodyPos = c.bodies[0].position;
    const initPos = c.initial.body.position;
    const from = g.from;
    const chainOk = near(bodyPos.x, 5) && near(bodyPos.y, 7) && near(initPos.x, 5) && near(initPos.y, 7) && near(from.x, 5) && near(from.y, 7);
    ok("D03-position-chain", chainOk,
      `body=${JSON.stringify(bodyPos)} initial.body=${JSON.stringify(initPos)} geom.from=${JSON.stringify(from)}`);
    const theta = Math.PI / 6;
    const tx = Math.cos(theta), ty = -Math.sin(theta);
    const toOk = near(g.to.x, 5 + 2 * tx) && near(g.to.y, 7 + 2 * ty);
    ok("D03-geometry-to", toOk, `geom.to=${JSON.stringify(g.to)} 期望=(${5 + 2 * tx},${7 + 2 * ty})`);

    // 实测仿真首帧，不伪造。
    const result = runModelConfigSimulation(c, { dt: 0.001 });
    const f0 = result.frames[0];
    const frameOk = f0 && near(f0.body.position.x, 5) && near(f0.body.position.y, 7);
    ok("D03-sim-frame0", !!frameOk, `frame[0].body.position=${JSON.stringify(f0 ? f0.body.position : null)}`);
  }
}

console.log("=== D-03 位置在角度扰动下仍为权威：theta 45° + position=(5,7) ===");
{
  const ir = clone(await base());
  ir.givens.find((g) => g.id === "theta")!.value = 45;
  ir.geometry.find((g) => g.kind === "incline")!.params.angle = 45;
  ir.bodies.find((b) => b.type === "block")!.initial!.position = { x: 5, y: 7 };
  const c = build(ir);
  const g = c.geometry[0];
  if (g.kind !== "line") { ok("D03-theta45", false, "geometry 不是 line"); }
  else {
    const fromOk = near(g.from.x, 5) && near(g.from.y, 7);
    const theta = Math.PI / 4;
    const toOk = near(g.to.x, 5 + 2 * Math.cos(theta)) && near(g.to.y, 7 - 2 * Math.sin(theta));
    ok("D03-theta45", fromOk && toOk, `from=${JSON.stringify(g.from)} to=${JSON.stringify(g.to)} slope=${g.slopeAngle.toFixed(6)}`);
  }
}

console.log("=== F-01 力链（Reviewer 亲自追加）：gravity + friction 必须拒绝 ===");
{
  const ir = clone(await base());
  ir.forces.push({ ...frictionForce });
  const r = throwsReason(ir, "unsupported_force");
  ok("F01-friction", r.ok, `reason=${r.got} msg=${r.msg}`);
}

console.log("=== F-01 力链（Reviewer 亲自追加）：gravity + applied(external_force) 必须拒绝 ===");
{
  const ir = clone(await base());
  ir.forces.push({ ...appliedForce });
  const r = throwsReason(ir, "unsupported_force");
  ok("F01-applied", r.ok, `reason=${r.got} msg=${r.msg}`);
}

console.log("=== F-01 力链：重复 gravity 必须拒绝 ===");
{
  const ir = clone(await base());
  const g = ir.forces.find((f) => f.type === "gravity")!;
  ir.forces.push({ ...g, id: "force.reviewer.gravity.dup" });
  const r = throwsReason(ir, "unsupported_force");
  ok("F01-dup-gravity", r.ok, `reason=${r.got} msg=${r.msg}`);
}

console.log("=== F-01 力链：缺失 gravity 必须拒绝 ===");
{
  const ir = clone(await base());
  ir.forces = ir.forces.filter((f) => f.type !== "gravity");
  const r = throwsReason(ir, "unsupported_force");
  ok("F01-no-gravity", r.ok, `reason=${r.got} msg=${r.msg}`);
}

console.log("=== F-01 反假阳性：追加 friction 后 outputs 不得悄悄只输出 gravity ===");
{
  const ir = clone(await base());
  ir.forces.push({ ...frictionForce });
  // 语义：blocked=true 表示构建被 ProblemBuildError(unsupported_force) 正确阻断。
  // 若静默构建成功则 blocked=false（即发生静默丢弃，应判失败）。
  let blocked = false;
  try { build(ir); blocked = false; } catch (e) { blocked = e instanceof ProblemBuildError && e.reason === "unsupported_force"; }
  ok("F01-no-silent-drop", blocked, `构建是否被正确阻断: ${blocked}`);
}

console.log("=== 初速契约：切向 2 m/s → q.v=2 且原始 velocity 未被替换 ===");
{
  const ir = clone(await base());
  const v0 = { x: 2 * Math.cos(Math.PI / 6), y: -2 * Math.sin(Math.PI / 6) };
  ir.bodies.find((b) => b.type === "block")!.initial!.velocity = { ...v0 };
  const c = build(ir);
  const v = c.bodies[0].velocity;
  ok("V-tangent", near(c.initial.q.v, 2) && near(v.x, v0.x) && near(v.y, v0.y),
    `q.v=${c.initial.q.v.toFixed(6)} velocity=(${v.x.toFixed(6)},${v.y.toFixed(6)})`);
}

console.log("=== 初速契约：纯法向 + 超容差小法向分量必须拒绝 ===");
{
  const pure = clone(await base());
  pure.bodies.find((b) => b.type === "block")!.initial!.velocity = { x: Math.sin(Math.PI / 6), y: Math.cos(Math.PI / 6) };
  const rp = throwsReason(pure, "invalid_geometry");
  ok("V-pure-normal", rp.ok, `reason=${rp.got} msg=${rp.msg}`);

  const small = clone(await base());
  const n = { x: Math.sin(Math.PI / 6), y: Math.cos(Math.PI / 6) };
  const eps = 1e-3;
  small.bodies.find((b) => b.type === "block")!.initial!.velocity = {
    x: Math.cos(Math.PI / 6) + eps * n.x,
    y: -Math.sin(Math.PI / 6) + eps * n.y,
  };
  const rs = throwsReason(small, "invalid_geometry");
  ok("V-small-normal", rs.ok, `reason=${rs.got} msg=${rs.msg}`);
}

console.log("=== outputs 单一来源未被破坏 ===");
{
  const ir = await base();
  const c = build(ir);
  ok("OUT-single-source", JSON.stringify(c.outputs) === JSON.stringify(smoothInclineRecipe.outputs(ir)),
    `build.outputs=${JSON.stringify(c.outputs.map((o) => o.id))}`);
}

console.log(`=== SUMMARY: PASS=${pass} FAIL=${fail} ===`);
console.log("DONE");
