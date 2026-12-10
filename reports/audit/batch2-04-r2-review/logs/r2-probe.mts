/**
 * B2-04-01-R2 Independent Review — Reviewer 自写探针（不复用执行 Agent 结论）。
 * 目的：独立验证 R2 修订后的关键设计论断是否可由当前源码/真实仿真支撑：
 *  - T14 六条几何坐标关系判据在 [CURRENT] 与 recipe-only [TARGET] 下的可表达性与真伪；
 *  - R2-02 三角数值权威（sin/cos 单位圆 + 第一象限）判据的算术正确性；
 *  - R2-03 Event ID 三层（IR id / Runtime Type / Registry ID）与 mark 扩展的真实取值；
 *  - 亲自追加 friction / applied 验证力集合行为（[CURRENT] 静默，[TARGET] 才拒绝）。
 * 只读：不改任何 src/tests/golden/benchmark/设计稿。
 */
import { RuleProblemParser } from "../../../../src/problem/parser/rule.js";
import { buildSceneConfig, ProblemBuildError } from "../../../../src/problem/builder.js";
import { runModelConfigSimulation } from "../../../../src/model/simulator.js";
import { solveTargets } from "../../../../src/problem/solve.js";
import type { ProblemIR, ForceIR } from "../../../../src/problem/types.js";
import type { ModelSceneConfig, ModelGeometryDef } from "../../../../src/model/types.js";

const TEXT =
  "物块以10 m/s的初速度沿倾角37°的粗糙斜面向上滑动，已知sin37°=0.6、cos37°=0.8，动摩擦因数μ=0.5，g取10 m/s²。求最大上滑距离并判断物块是否返回，若返回求滑回底端时的速度。";
const EPS = 1e-6;
let pass = 0, fail = 0;
function ok(id: string, cond: boolean, detail: string) {
  if (cond) pass++; else fail++;
  console.log(`${cond ? "PASS" : "FAIL"} ${id} :: ${detail}`);
}
function near(a: number, b: number, e = EPS) { return Math.abs(a - b) <= e; }
function vecEq(a: { x: number; y: number }, b: { x: number; y: number }, e = EPS) {
  return near(a.x, b.x, e) && near(a.y, b.y, e);
}
function cloneIR(v: ProblemIR): ProblemIR { return JSON.parse(JSON.stringify(v)) as ProblemIR; }
function cloneCfg(v: ModelSceneConfig): ModelSceneConfig { return JSON.parse(JSON.stringify(v)) as ModelSceneConfig; }
function build(ir: ProblemIR): ModelSceneConfig { return buildSceneConfig(ir); }
function reasonOf(ir: ProblemIR): { threw: boolean; reason: string } {
  try { build(ir); return { threw: false, reason: "NO_THROW" }; }
  catch (e) { return { threw: true, reason: e instanceof ProblemBuildError ? e.reason : (e instanceof Error ? e.constructor.name : String(e)) }; }
}

const ir0 = await new RuleProblemParser().parse({ questionId: "INC-02", text: TEXT });
const cfg0 = build(ir0);
const sim0 = runModelConfigSimulation(cfg0, { dt: 0.001 });
const gUp = cfg0.geometry.find((g) => g.id === "geometry.incline") as ModelGeometryDef;
const gRet = cfg0.geometry.find((g) => g.id === "geometry.incline_return") as ModelGeometryDef;
const tangent = gUp.tangent; // 两条几何同一切向（recipe 约定）
const answers = solveTargets(ir0, cfg0.outputs, sim0);
const maxDistance = answers.find((a) => a.id === "max_distance")!.value as number;

// TURN 帧 = 进入 slide_down_return 且 q.s=0、velocity=0 的帧（与 R1 探针同口径）
function turnIndex(sim: typeof sim0): number {
  return sim.frames.findIndex(
    (f) => f.stageId === "slide_down_return" && f.q.s === 0 && f.body.velocity.x === 0 && f.body.velocity.y === 0,
  );
}

console.log("=== 0. 基线事实（设计稿 [CURRENT]） ===");
ok("0-max-distance", near(maxDistance, 5), `max_distance=${maxDistance}`);
ok("0-gup-from-origin", vecEq(gUp.from, { x: 0, y: 0 }), `up.from=${JSON.stringify(gUp.from)}`);
ok("0-gret-from-origin-CURRENT", vecEq(gRet.from, { x: 0, y: 0 }),
  `return.from=${JSON.stringify(gRet.from)}（设计稿称当前错设为原点，导致 5m 跳变）`);
const pTurnExpected = { x: gUp.from.x - maxDistance * tangent.x, y: gUp.from.y - maxDistance * tangent.y };
ok("0-pTurn-expected", near(pTurnExpected.x, -4) && near(pTurnExpected.y, 3),
  `P_turn_expected=up.from−max_distance×tangent=${JSON.stringify(pTurnExpected)}`);

console.log("=== 1. T14 六条判据在 [CURRENT] 下逐条实测 ===");
const turnIdx = turnIndex(sim0);
const turnFrame = sim0.frames[turnIdx];
const postFrame = sim0.frames[turnIdx + 1];
// 判据 2：TURN 帧 position == 上滑末位置。依据：turnAtRest.action 不写 position（inclineEvents.ts:94-103）
ok("T14-2-turn-pos-eq-pturn-CURRENT", vecEq(turnFrame.body.position, pTurnExpected),
  `frame[turn].position=${JSON.stringify(turnFrame.body.position)} vs P_turn=${JSON.stringify(pTurnExpected)}`);
ok("T14-2-turn-q-reset", turnFrame.q.s === 0 && turnFrame.q.v === 0 &&
  turnFrame.body.velocity.x === 0 && turnFrame.body.velocity.y === 0,
  `frame[turn].q=${JSON.stringify(turnFrame.q)} velocity=${JSON.stringify(turnFrame.body.velocity)}（action 只重置 q/velocity）`);
ok("T14-2-turn-maxdist-scalar", near(turnFrame.scalars.max_distance ?? NaN, 5),
  `frame[turn].scalars.max_distance=${turnFrame.scalars.max_distance}（action 写入）`);
// 判据 3：return.from == P_turn —— [CURRENT] 应为 FAIL（这正是待 B2-04-02 修复的缺口）
const c3Current = vecEq(gRet.from, pTurnExpected);
ok("T14-3-gret-from-eq-pturn-CURRENT", !c3Current,
  `[CURRENT] return.from=${JSON.stringify(gRet.from)} ≠ P_turn=${JSON.stringify(pTurnExpected)}（设计稿判为阻断缺口，实测确认）`);
// 判据 4：返回首帧 position == return.from + tangent×q.s —— [CURRENT] 用当前 return.from
const expectedPost = {
  x: gRet.from.x + tangent.x * (postFrame.q.s ?? 0),
  y: gRet.from.y + tangent.y * (postFrame.q.s ?? 0),
};
ok("T14-4-post-frame-formula-CURRENT", vecEq(postFrame.body.position, expectedPost),
  `post.position=${JSON.stringify(postFrame.body.position)} vs return.from+tangent×q.s=${JSON.stringify(expectedPost)} q.s=${postFrame.q.s}`);
// 5m 跳变的可复现证据（相邻帧位移，本轮仅作根因证据，不作为判据）
const jump = Math.hypot(postFrame.body.position.x - turnFrame.body.position.x, postFrame.body.position.y - turnFrame.body.position.y);
ok("T14-evidence-5m-jump-CURRENT", jump > 4.9,
  `turn→post 相邻帧位移=${jump.toExponential(3)} m（根因证据，R2 已删除此判据形式）`);

console.log("=== 2. 判据 4/5 在 recipe-only [TARGET]（内存克隆改写 from/to）下逐帧实测 ===");
const c1 = cloneCfg(cfg0);
const gRet1 = c1.geometry.find((g) => g.id === "geometry.incline_return") as ModelGeometryDef;
gRet1.from = { ...pTurnExpected };
gRet1.to = { x: pTurnExpected.x + maxDistance * gRet1.tangent.x, y: pTurnExpected.y + maxDistance * gRet1.tangent.y };
const sim1 = runModelConfigSimulation(c1, { dt: 0.001 });
const tIdx1 = turnIndex(sim1);
const turn1 = sim1.frames[tIdx1];
// 判据 3（TARGET）：改后 return.from == P_turn
ok("T14-3-gret-from-eq-pturn-TARGET", vecEq(gRet1.from, pTurnExpected),
  `[TARGET] return.from=${JSON.stringify(gRet1.from)} == P_turn=${JSON.stringify(pTurnExpected)}`);
// 判据 4（TARGET）：返回首帧
const post1 = sim1.frames[tIdx1 + 1];
const exp1 = { x: gRet1.from.x + gRet1.tangent.x * (post1.q.s ?? 0), y: gRet1.from.y + gRet1.tangent.y * (post1.q.s ?? 0) };
ok("T14-4-post-frame-formula-TARGET", vecEq(post1.body.position, exp1),
  `post.position=${JSON.stringify(post1.body.position)} vs return.from+tangent×q.s=${JSON.stringify(exp1)} q.s=${post1.q.s}`);
// 判据 5（TARGET）：返回阶段每一帧持续满足 position = return.from + tangent×q.s
let bad = 0, checked = 0;
for (let k = tIdx1; k < sim1.frames.length; k++) {
  const f = sim1.frames[k];
  // 末帧已切 bottom（motion.none），位置冻结在终点，不再满足返回几何公式；仅检验仍处返回阶段的帧
  if (f.stageId !== "slide_down_return") continue;
  const ex = { x: gRet1.from.x + gRet1.tangent.x * (f.q.s ?? 0), y: gRet1.from.y + gRet1.tangent.y * (f.q.s ?? 0) };
  checked++;
  if (!vecEq(f.body.position, ex)) bad++;
}
ok("T14-5-all-return-frames-formula-TARGET", bad === 0 && checked > 100,
  `返回阶段逐帧检验 ${checked} 帧，违背 position=from+tangent×q.s 的帧数=${bad}`);
// 判据 6：终点 与 阶段切换
const last = sim1.frames[sim1.frames.length - 1];
ok("T14-6-return-to-eq-up-from", vecEq(gRet1.to, gUp.from),
  `return.to=${JSON.stringify(gRet1.to)} vs up.from=${JSON.stringify(gUp.from)}`);
ok("T14-6-last-stage-bottom", last.stageId === "bottom",
  `末帧 stageId=${last.stageId}（LINE_END.action 写 nextStageId=bottom）`);
const retEvent = sim1.events.find((e) => e.type === "LINE_END");
ok("T14-6-lineend-fired", !!retEvent,
  `LINE_END 事件触发=${!!retEvent}${retEvent ? ` stageId=${(retEvent as any).toStageId ?? (retEvent as any).stageId ?? "?"}` : ""}`);
// 连续性结果（机制有效）：TURN 帧 == 返回首帧
const contJump = Math.hypot(post1.body.position.x - turn1.body.position.x, post1.body.position.y - turn1.body.position.y);
ok("T14-target-continuity", contJump <= EPS * Math.max(1, Math.hypot(turn1.body.position.x, turn1.body.position.y)),
  `recipe-only 后 turn→post=${contJump.toExponential(3)} m（当前为 ${jump.toExponential(3)} m）`);

console.log("=== 3. R2-02 三角数值权威判据算术自检（Five rules） ===");
{
  const unit = (s: number, c: number) => Math.abs(s * s + c * c - 1) <= EPS;
  ok("R2-02-std-sample", unit(0.6, 0.8) && 0.6 > 0 && 0.8 > 0,
    "sin=0.6,cos=0.8：单位圆 OK、均>0 第一象限 OK");
  ok("R2-02-unit-circle-fail", !unit(0.5, 0.8) && !unit(0.6, 0.9),
    "sin=0.5/cos=0.8→0.89、sin=0.6/cos=0.9→1.17 均超差");
  ok("R2-02-quadrant-fail-despite-unit", unit(-0.6, 0.8) && !(-0.6 > 0),
    "sin=-0.6,cos=0.8：平方和=1 但 sin<0 非第一象限 → 必须失败（不得只看平方和）");
  const theta = 37 * Math.PI / 180;
  ok("R2-02-theta-nominal-not-compared", Math.abs(Math.sin(theta) - 0.6) > EPS,
    `sin37°=${Math.sin(theta).toFixed(6)} 与给定 0.6 差 ${Math.abs(Math.sin(theta) - 0.6).toFixed(6)} > eps（R2 冻结为不判冲突）`);
  const slope = Math.atan2(0.6, 0.8);
  ok("R2-02-slopeAngle-atan2-consistent", near(slope, 0.6435011088) && near(Math.atan2(-tangent.y, tangent.x), slope),
    `atan2(0.6,0.8)=${slope.toFixed(10)} 与内核 atan2(-t.y,t.x)=${Math.atan2(-tangent.y, tangent.x).toFixed(10)} 一致`);
}

console.log("=== 4. R2-03 Event ID 三层与 mark 扩展真实取值 ===");
{
  const evs = cfg0.events.map((e) => ({ id: e.id, type: e.type }));
  ok("R2-03-registry-ids", evs.some((e) => e.id === "event.turnAtRest" && e.type === "TURN_AT_REST") &&
    evs.some((e) => e.id === "event.lineEnd" && e.type === "LINE_END"),
    `config.events=${JSON.stringify(evs)}（registry id 为实际值，非 toModelId 派生）`);
  const lineEnd = cfg0.events.find((e) => e.type === "LINE_END") as any;
  ok("R2-03-mark-extension", lineEnd?.mark === "returns",
    `LINE_END.mark=${lineEnd?.mark}（incline.ts:557 as ModelEventDef 断言式扩展，未入公共类型）`);
  const retAns = answers.find((a) => a.id === "returns")!;
  ok("R2-03-returns-boolean", retAns.typed === true,
    `returns=${retAns.typed}（scalars.returns 经 cast:boolean 转布尔，solve.ts:153-164）`);
  const irEvents = ir0.candidateEvents.map((e) => e.id);
  ok("R2-03-ir-id-semantic-source", irEvents.length >= 1,
    `IR candidateEvents ids=${JSON.stringify(irEvents)}（语义来源，仅存 IR）`);
}

console.log("=== 5. 亲自追加 friction / applied：验证 [CURRENT] 静默（[TARGET] 才拒绝） ===");
{
  const extraFriction: ForceIR = { id: "force.reviewer.friction2", type: "friction", targetObject: "block", sourceType: "physical_model" };
  const applied: ForceIR = { id: "force.reviewer.applied", type: "external_force", targetObject: "block", sourceType: "physical_model" };
  const a = cloneIR(ir0); a.forces.push({ ...extraFriction });
  ok("reviewer-add-friction-CURRENT-silent", !reasonOf(a).threw,
    `亲自追加 friction → threw=${reasonOf(a).threw}（[CURRENT] 静默；[TARGET] DD-3 才 unsupported_force）`);
  const b = cloneIR(ir0); b.forces.push({ ...applied });
  ok("reviewer-add-applied-CURRENT-silent", !reasonOf(b).threw,
    `亲自追加 applied(external_force) → threw=${reasonOf(b).threw}（[CURRENT] 静默）`);
  const c = cloneIR(ir0); const g = c.forces.find((f) => f.type === "gravity")!; c.forces.push({ ...g, id: "force.reviewer.grav2" });
  ok("reviewer-dup-gravity-CURRENT-silent", !reasonOf(c).threw,
    `亲自追加重复 gravity → threw=${reasonOf(c).threw}（[CURRENT] 静默）`);
}

console.log(`=== SUMMARY: PASS=${pass} FAIL=${fail} ===`);
console.log("DONE");
