/**
 * B2-03 Independent Review - 独立输入扰动探针（不是执行 Agent 的测试）。
 * 直接用生产代码 RuleProblemParser + buildSceneConfig 构造受控 IR 扰动，
 * 覆盖任务卡 §6 M-01~M-07 与 13 项异常输入。只读，不改任何业务代码/测试。
 */
import { RuleProblemParser } from "../../../../src/problem/parser/rule.js";
import { buildSceneConfig } from "../../../../src/problem/builder.js";
import { smoothInclineRecipe } from "../../../../src/problem/scenarios/incline.js";
import { ProblemBuildError } from "../../../../src/problem/buildError.js";
import type { ProblemIR } from "../../../../src/problem/types.js";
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
const EPS = 1e-9;
function ok(id: string, cond: boolean, detail: string) {
  console.log(`${cond ? "PASS" : "FAIL"} ${id} :: ${detail}`);
}
function throwsReason(ir: ProblemIR, reason: string): { ok: boolean; got: string; msg: string } {
  try {
    build(ir);
    return { ok: false, got: "NO_THROW", msg: "" };
  } catch (e) {
    if (e instanceof ProblemBuildError) return { ok: e.reason === reason, got: e.reason, msg: e.message };
    return { ok: false, got: e instanceof Error ? e.constructor.name : String(e), msg: String(e) };
  }
}

console.log("=== M-01 geometry.id 改名 → Config geometry ID 与所有关联引用同步变化 ===");
{
  const ir = clone(await base());
  ir.geometry.find((g) => g.kind === "incline")!.id = "incline-custom";
  const c = build(ir);
  const id = "geometry.incline-custom";
  const stages = c.stageGraph.filter((s) => s.geometryId === id).length;
  const events = c.events.filter((e) => e.geometryId === id).length;
  ok("M-01", c.geometry[0].id === id && stages === 1 && events === 1,
    `geom.id=${c.geometry[0].id}, stageRefs=${stages}, eventRefs=${events}`);
}

console.log("=== M-02 gravity force.id 改名 → Config force ID 与 stageGraph.forceIds 同步变化 ===");
{
  const ir = clone(await base());
  ir.forces.find((f) => f.type === "gravity")!.id = "gravity-custom";
  const c = build(ir);
  const id = "force.gravity-custom";
  ok("M-02", c.forces[0].id === id && c.stageGraph[0].forceIds.includes(id),
    `force.id=${c.forces[0].id}, stageRefs=${JSON.stringify(c.stageGraph[0].forceIds)}`);
}

console.log("=== M-03 theta 30→45 → slopeAngle/tangent/normal 正确变化 ===");
{
  const ir = clone(await base());
  ir.givens.find((g) => g.id === "theta")!.value = 45;
  ir.geometry.find((g) => g.kind === "incline")!.params.angle = 45; // params 是 givens 派生视图，同步
  const c = build(ir);
  const g = c.geometry[0];
  if (g.kind !== "line") { ok("M-03", false, "geom not line"); }
  else {
    const a = Math.PI / 4;
    const slopeOk = Math.abs(g.slopeAngle - a) < EPS;
    const tanOk = Math.abs(g.tangent.x - Math.cos(a)) < EPS && Math.abs(g.tangent.y + Math.sin(a)) < EPS;
    const normOk = Math.abs(g.normal.x - Math.sin(a)) < EPS && Math.abs(g.normal.y - Math.cos(a)) < EPS;
    ok("M-03", slopeOk && tanOk && normOk,
      `slope=${g.slopeAngle.toFixed(6)} tangent=(${g.tangent.x.toFixed(4)},${g.tangent.y.toFixed(4)}) normal=(${g.normal.x.toFixed(4)},${g.normal.y.toFixed(4)})`);
  }
}

console.log("=== M-04 L 2→3 → 几何长度和终点正确变化 ===");
{
  const ir = clone(await base());
  ir.givens.find((g) => g.id === "L")!.value = 3;
  ir.geometry.find((g) => g.kind === "incline")!.params.length = 3;
  const c = build(ir);
  const g = c.geometry[0];
  if (g.kind !== "line") { ok("M-04", false, "geom not line"); }
  else {
    const len = Math.hypot(g.to.x - g.from.x, g.to.y - g.from.y);
    ok("M-04", Math.abs(len - 3) < EPS, `length=${len.toFixed(6)} to=(${g.to.x.toFixed(4)},${g.to.y.toFixed(4)})`);
  }
}

console.log("=== M-05 body.initial.position 改变 → Config 初始位置与 IR 保持一致（并观察几何起点）===");
{
  const ir = clone(await base());
  const body = ir.bodies.find((b) => b.type === "block")!;
  body.initial!.position = { x: 5, y: 7 };
  const c = build(ir);
  const posMatch = c.bodies[0].position.x === 5 && c.bodies[0].position.y === 7;
  const initMatch = c.initial.body.position.x === 5 && c.initial.body.position.y === 7;
  const g = c.geometry[0];
  const from = g.kind === "line" ? g.from : null;
  console.log(`INFO M-05: config.body.position=${JSON.stringify(c.bodies[0].position)}, geom.from=${JSON.stringify(from)}, q=${JSON.stringify(c.initial.q)}`);
  ok("M-05-config", posMatch && initMatch, `config/bodies+initial.position 跟随 IR: ${posMatch && initMatch}`);
  // 任务卡更严格预期：几何起点应与 initial.position 一致
  const startMatch = from && Math.abs(from.x - 5) < EPS && Math.abs(from.y - 7) < EPS;
  ok("M-05-geom-start", !!startMatch, `几何起点 ${JSON.stringify(from)} 是否 == IR position (5,7): ${!!startMatch}`);
}

console.log("=== M-06 body.initial.velocity 改变 → Config 初速度与 initial.q.v 保持一致 ===");
{
  const ir = clone(await base());
  const body = ir.bodies.find((b) => b.type === "block")!;
  // 沿 tangent=(cos30,-sin30) 给 2 m/s，法向分量为 0
  body.initial!.velocity = { x: 2 * Math.cos(Math.PI / 6), y: -2 * Math.sin(Math.PI / 6) };
  const c = build(ir);
  const v = c.bodies[0].velocity;
  const qv = c.initial.q.v;
  const velocityMatch = Math.abs(v.x - 2 * Math.cos(Math.PI / 6)) < EPS && Math.abs(v.y + 2 * Math.sin(Math.PI / 6)) < EPS;
  ok("M-06", velocityMatch && Math.abs(qv - 2) < 1e-9,
    `config.velocity=(${v.x.toFixed(4)},${v.y.toFixed(4)}), initial.q.v=${qv.toFixed(6)}（应为切向投影 2）`);
}

console.log("=== M-07 targets 顺序改变 → outputs 顺序同步改变 ===");
{
  const ir = clone(await base());
  ir.targets = [...ir.targets].reverse();
  const c = build(ir);
  const ids = c.outputs.map((o) => o.id);
  const expected = ir.targets.map((t) => t.id);
  ok("M-07", JSON.stringify(ids) === JSON.stringify(expected) && JSON.stringify(c.outputs) === JSON.stringify(smoothInclineRecipe.outputs(ir)),
    `outputs=${JSON.stringify(ids)} expected=${JSON.stringify(expected)}`);
}

console.log("=== 异常输入 1: angle 与 givens.theta 不一致 ===");
{
  const ir = clone(await base());
  ir.geometry.find((g) => g.kind === "incline")!.params.angle = 31;
  const r = throwsReason(ir, "invalid_geometry");
  ok("E-01", r.ok, `reason=${r.got} msg=${r.msg}`);
}
console.log("=== 异常输入 2: length 与 givens.L 不一致 ===");
{
  const ir = clone(await base());
  ir.geometry.find((g) => g.kind === "incline")!.params.length = 3;
  const r = throwsReason(ir, "invalid_geometry");
  ok("E-02", r.ok, `reason=${r.got} msg=${r.msg}`);
}
console.log("=== 异常输入 3: angleUnit 非 degree ===");
{
  const ir = clone(await base());
  (ir.geometry.find((g) => g.kind === "incline")!.params as any).angleUnit = "rad";
  const r = throwsReason(ir, "invalid_geometry");
  ok("E-03", r.ok, `reason=${r.got} msg=${r.msg}`);
}
console.log("=== 异常输入 4: 缺少 incline geometry ===");
{
  const ir = clone(await base());
  ir.geometry = ir.geometry.filter((g) => g.kind !== "incline");
  const r = throwsReason(ir, "invalid_geometry");
  ok("E-04", r.ok, `reason=${r.got} msg=${r.msg}`);
}
console.log("=== 异常输入 5: 缺少 gravity force ===");
{
  const ir = clone(await base());
  ir.forces = ir.forces.filter((f) => f.type !== "gravity");
  const r = throwsReason(ir, "unsupported_force");
  ok("E-05", r.ok, `reason=${r.got} msg=${r.msg}`);
}
console.log("=== 异常输入 6: 缺少 reach_position ===");
{
  const ir = clone(await base());
  ir.candidateEvents = ir.candidateEvents.filter((e) => e.type !== "reach_position");
  const r = throwsReason(ir, "unsupported_event");
  ok("E-06", r.ok, `reason=${r.got} msg=${r.msg}`);
}
console.log("=== 异常输入 7: reach_position 重复 ===");
{
  const ir = clone(await base());
  ir.candidateEvents.push({ ...ir.candidateEvents.find((e) => e.type === "reach_position")! });
  const r = throwsReason(ir, "unsupported_event");
  ok("E-07", r.ok, `reason=${r.got} msg=${r.msg}`);
}
console.log("=== 异常输入 8: body.initial.position 缺失 ===");
{
  const ir = clone(await base());
  ir.bodies.find((b) => b.type === "block")!.initial!.position = null as any;
  const r = throwsReason(ir, "missing_parameter");
  ok("E-08", r.ok, `reason=${r.got} msg=${r.msg}`);
}
console.log("=== 异常输入 9: body.initial.velocity 缺失 ===");
{
  const ir = clone(await base());
  ir.bodies.find((b) => b.type === "block")!.initial!.velocity = null as any;
  const r = throwsReason(ir, "missing_parameter");
  ok("E-09", r.ok, `reason=${r.got} msg=${r.msg}`);
}
console.log("=== 异常输入 10: 初速度带不允许的法向分量 ===");
{
  const ir = clone(await base());
  // 纯法向速度 normal=(sin30,cos30)
  ir.bodies.find((b) => b.type === "block")!.initial!.velocity = { x: Math.sin(Math.PI / 6), y: Math.cos(Math.PI / 6) };
  const r = throwsReason(ir, "invalid_geometry");
  ok("E-10", r.ok, `reason=${r.got} msg=${r.msg}`);
}
console.log("=== 异常输入 11: 未知 target ===");
{
  const ir = clone(await base());
  ir.targets.push({ id: "bogus", label: "未知", unit: "m" });
  const r = throwsReason(ir, "unsupported_target");
  ok("E-11", r.ok, `reason=${r.got} msg=${r.msg}`);
}
console.log("=== 异常输入 12: 重复 target ID ===");
{
  const ir = clone(await base());
  ir.targets.push({ ...ir.targets[0] });
  const r = throwsReason(ir, "unsupported_target");
  ok("E-12", r.ok, `reason=${r.got} msg=${r.msg}`);
}
console.log("=== 异常输入 13: 混入不支持的候选事件（引用关系不完整）===");
{
  const ir = clone(await base());
  ir.candidateEvents.push({ id: "event.landing", type: "landing" as any, objectId: "block", sourceType: "inferred", verification: "pending_physics" });
  const r = throwsReason(ir, "unsupported_event");
  ok("E-13", r.ok, `reason=${r.got} msg=${r.msg}`);
}
console.log("=== 补充: release 是初始语义，不产生额外事件 ===");
{
  const c = build(await base());
  ok("EXTRA-release", c.events.length === 1 && c.events[0].type === "LINE_END", `events=${c.events.length} type=${c.events[0].type}`);
}
console.log("=== 补充: outputs 单一来源（build === recipe.outputs）===");
{
  const ir = await base();
  const c = build(ir);
  ok("EXTRA-outputs", JSON.stringify(c.outputs) === JSON.stringify(smoothInclineRecipe.outputs(ir)), "build.outputs 与 recipe.outputs 一致");
}
console.log("DONE");
