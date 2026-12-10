/**
 * B2-03 — INC-01（incline.block_slide）ProblemIR → ModelSceneConfig 数据契约测试。
 *
 * 验证 INC-01 真正消费 ProblemIR 声明（geometry/body/force/candidateEvent/target），
 * 而非"校验后硬编码"。T1~T8 对应任务卡 §5；容差固定引用实现导出的
 * INCLINE_SLIDE_EPSILON，不另写一份。
 */
import assert from "node:assert/strict";
import test from "node:test";
import type { ModelSceneConfig } from "../src/model/types.js";
import { runModelConfigSimulation } from "../src/model/simulator.js";
import { buildSceneConfig, ProblemBuildError } from "../src/problem/builder.js";
import { RuleProblemParser } from "../src/problem/parser/rule.js";
import type { ProblemIR } from "../src/problem/types.js";
import {
  INCLINE_SLIDE_EPSILON,
  smoothInclineRecipe,
} from "../src/problem/scenarios/incline.js";

const INC01_TEXT =
  "一物块从倾角30°的光滑斜面顶端由静止释放，斜面长2 m，重力加速度g取10 m/s²。求物块的加速度、滑到底端的时间和到达底端时的速度大小。";

async function parseInc01(): Promise<ProblemIR> {
  const ir = await new RuleProblemParser().parse({ questionId: "INC-01", text: INC01_TEXT });
  assert.equal(ir.status, "ready_for_simulation", "INC-01 题面应解析完整");
  assert.equal(ir.scenario.kind, "incline.block_slide");
  return ir;
}

function clone(ir: ProblemIR): ProblemIR {
  return JSON.parse(JSON.stringify(ir)) as ProblemIR;
}

function build(ir: ProblemIR): ModelSceneConfig {
  return buildSceneConfig(ir);
}

function assertThrowsReason(ir: ProblemIR, reason: ProblemBuildError["reason"], label: string): void {
  assert.throws(
    () => build(ir),
    (error: unknown) => error instanceof ProblemBuildError && error.reason === reason,
    `${label} 应抛 ProblemBuildError(reason=${reason})`,
  );
}

test("T1 INC-01 正常数据映射：IR 声明真正进入 Config", async () => {
  const ir = await parseInc01();
  const config = build(ir);

  // Geometry：kind/id 来自 IR，数值来自 givens。
  assert.equal(config.geometry.length, 1);
  const geom = config.geometry[0];
  assert.equal(geom.kind, "line");
  const irGeometry = ir.geometry.find((g) => g.kind === "incline");
  assert.ok(irGeometry);
  assert.equal(geom.id, `geometry.${irGeometry.id}`);
  assert.equal(geom.kind, "line");
  if (geom.kind !== "line") return;
  const thetaDeg = 30;
  assert.equal(typeof geom.slopeAngle, "number", "line 几何应提供 slopeAngle");
  assert.ok(Math.abs((geom.slopeAngle as number) - thetaDeg * Math.PI / 180) < INCLINE_SLIDE_EPSILON);
  const length = Math.hypot(geom.to.x - geom.from.x, geom.to.y - geom.from.y);
  assert.ok(Math.abs(length - 2) < INCLINE_SLIDE_EPSILON);

  // Bodies / initial.body 使用同一 IR 初值与 id。
  const irBody = ir.bodies.find((b) => b.type === "block");
  assert.ok(irBody);
  assert.equal(config.bodies.length, 1);
  assert.equal(config.bodies[0].id, irBody.id);
  assert.deepEqual(config.bodies[0].position, irBody.initial?.position);
  assert.deepEqual(config.bodies[0].velocity, irBody.initial?.velocity);
  assert.deepEqual(config.initial.body, config.bodies[0]);
  assert.equal(config.bodies[0].mass, 1); // 具名派生默认

  // Gravity：id/type 来自 IR，stageGraph.forceIds 引用映射后的 id。
  const irForce = ir.forces.find((f) => f.type === "gravity");
  assert.ok(irForce);
  assert.equal(config.forces.length, 1);
  assert.equal(config.forces[0].id, `force.${irForce.id.replace(/^force\./, "")}`);
  assert.equal(config.forces[0].kind, "gravity");
  assert.ok(config.stageGraph[0].forceIds.includes(config.forces[0].id));

  // LINE_END 事件：几何与阶段引用完整。
  assert.equal(config.events.length, 1);
  const lineEnd = config.events[0];
  assert.equal(lineEnd.type, "LINE_END");
  assert.equal(lineEnd.geometryId, geom.id);
  assert.ok(config.stageGraph.some((stage) => stage.id === lineEnd.fromStages[0]));
  assert.ok(config.stageGraph.some((stage) => stage.id === lineEnd.nextStageId));

  // outputs 单一来源；constraints 明确不映射。
  assert.deepEqual(config.outputs, smoothInclineRecipe.outputs(ir));
  assert.deepEqual(config.constraints, []);
});

test("T2 Geometry ID 变化：config/stageGraph/event 引用同步变化", async () => {
  const ir = clone(await parseInc01());
  ir.geometry.find((g) => g.kind === "incline")!.id = "incline-custom";
  const config = build(ir);
  const geomId = "geometry.incline-custom";
  assert.equal(config.geometry[0].id, geomId);
  assert.ok(config.stageGraph.some((stage) => stage.geometryId === geomId));
  assert.equal(config.events[0].geometryId, geomId);
});

test("T3 Force ID 变化：config force.id 与 stageGraph.forceIds 同步变化", async () => {
  const ir = clone(await parseInc01());
  ir.forces.find((f) => f.type === "gravity")!.id = "gravity-custom";
  const config = build(ir);
  const forceId = "force.gravity-custom";
  assert.equal(config.forces[0].id, forceId);
  assert.ok(config.stageGraph[0].forceIds.includes(forceId));
});

test("T4 Geometry 数值/单位冲突：显式抛 invalid_geometry", async () => {
  // angle 与 givens.theta 不一致
  const angleIr = clone(await parseInc01());
  angleIr.geometry.find((g) => g.kind === "incline")!.params.angle = 31;
  assertThrowsReason(angleIr, "invalid_geometry", "angle 冲突");

  // length 与 givens.L 不一致
  const lengthIr = clone(await parseInc01());
  lengthIr.geometry.find((g) => g.kind === "incline")!.params.length = 3;
  assertThrowsReason(lengthIr, "invalid_geometry", "length 冲突");

  // angleUnit 非 degree
  const unitIr = clone(await parseInc01());
  unitIr.geometry.find((g) => g.kind === "incline")!.params.angleUnit = "rad";
  assertThrowsReason(unitIr, "invalid_geometry", "angleUnit 冲突");
});

test("T5 必需字段缺失：无静默 fallback", async () => {
  // 缺 incline geometry
  const noGeom = clone(await parseInc01());
  noGeom.geometry = noGeom.geometry.filter((g) => g.kind !== "incline");
  assertThrowsReason(noGeom, "invalid_geometry", "缺 incline geometry");

  // 缺 gravity force
  const noForce = clone(await parseInc01());
  noForce.forces = noForce.forces.filter((f) => f.type !== "gravity");
  assertThrowsReason(noForce, "unsupported_force", "缺 gravity force");

  // 缺 reach_position 候选事件
  const noEvent = clone(await parseInc01());
  noEvent.candidateEvents = noEvent.candidateEvents.filter((e) => e.type !== "reach_position");
  assertThrowsReason(noEvent, "unsupported_event", "缺 reach_position");

  // 缺 body.initial.position
  const noPos = clone(await parseInc01());
  noPos.bodies.find((b) => b.type === "block")!.initial!.position = null;
  assertThrowsReason(noPos, "missing_parameter", "缺 position");

  // 缺 body.initial.velocity
  const noVel = clone(await parseInc01());
  noVel.bodies.find((b) => b.type === "block")!.initial!.velocity = null;
  assertThrowsReason(noVel, "missing_parameter", "缺 velocity");
});

test("T6 事件候选异常：不静默构建无终止事件的 Config", async () => {
  const base = await parseInc01();

  // reach_position 不存在（仅 release）
  const absent = clone(base);
  absent.candidateEvents = absent.candidateEvents.filter((e) => e.type === "release");
  assertThrowsReason(absent, "unsupported_event", "reach_position 不存在");

  // reach_position 重复
  const dup = clone(base);
  dup.candidateEvents.push({ ...dup.candidateEvents.find((e) => e.type === "reach_position")! });
  assertThrowsReason(dup, "unsupported_event", "reach_position 重复");

  // 仅有 release（同上，显式再验一次映射不产生 Config）
  assert.throws(
    () => build(absent),
    (error: unknown) => error instanceof ProblemBuildError,
    "仅有 release 不得产出可用 Config",
  );

  // 混入不支持的候选事件
  const mixed = clone(base);
  mixed.candidateEvents.push({
    id: "event.landing",
    type: "landing",
    objectId: "block",
    sourceType: "inferred",
    verification: "pending_physics",
  });
  assertThrowsReason(mixed, "unsupported_event", "混入不支持候选事件");
});

test("T7 Outputs 一致性：recipe.outputs 唯一来源 & 严格 target", async () => {
  const ir = await parseInc01();
  assert.deepEqual(smoothInclineRecipe.outputs(ir), build(ir).outputs);

  // 未知 target：两处都显式失败
  const unknown = clone(ir);
  unknown.targets.push({ id: "bogus", label: "未知", unit: "m" });
  assert.throws(() => smoothInclineRecipe.outputs(unknown), (e: unknown) => e instanceof ProblemBuildError && e.reason === "unsupported_target");
  assertThrowsReason(unknown, "unsupported_target", "未知 target");

  // 重复 target id
  const dup = clone(ir);
  dup.targets.push({ ...dup.targets[0] });
  assert.throws(() => smoothInclineRecipe.outputs(dup), (e: unknown) => e instanceof ProblemBuildError && e.reason === "unsupported_target");
  assertThrowsReason(dup, "unsupported_target", "重复 target id");

  // targets 顺序变化：输出顺序跟随 targets，且两处一致
  const reordered = clone(ir);
  reordered.targets = [...reordered.targets].reverse();
  const config = build(reordered);
  assert.deepEqual(config.outputs?.map((o) => o.id), reordered.targets.map((t) => t.id));
  assert.deepEqual(config.outputs, smoothInclineRecipe.outputs(reordered));
});

test("T8 完整引用关系：stage/force/event/geometry/terminal 全部可达", async () => {
  const config = build(await parseInc01());
  const stageIds = new Set(config.stageGraph.map((s) => s.id));
  const forceIds = new Set(config.forces.map((f) => f.id));
  const geometryIds = new Set(config.geometry.map((g) => g.id));
  const eventIds = new Set(config.events.map((e) => e.id));

  assert.ok(stageIds.has(config.initial.stageId), "initial.stageId 必须存在于 stageGraph");
  for (const stage of config.stageGraph) {
    for (const id of stage.forceIds) assert.ok(forceIds.has(id), `forceId ${id} 不存在`);
    for (const id of stage.eventIds) assert.ok(eventIds.has(id), `eventId ${id} 不存在`);
    if (stage.geometryId) assert.ok(geometryIds.has(stage.geometryId), `geometryId ${stage.geometryId} 不存在`);
  }
  for (const event of config.events) {
    if (event.geometryId) assert.ok(geometryIds.has(event.geometryId));
    if (event.nextStageId) assert.ok(stageIds.has(event.nextStageId));
  }

  // terminal 阶段可从 initial.stageId 经事件 nextStageId 到达。
  const terminal = config.stageGraph.find((s) => s.terminal === true);
  assert.ok(terminal, "必须存在 terminal 阶段");
  const reachable = new Set<string>([config.initial.stageId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const event of config.events) {
      for (const from of event.fromStages) {
        if (reachable.has(from) && event.nextStageId && !reachable.has(event.nextStageId)) {
          reachable.add(event.nextStageId);
          changed = true;
        }
      }
    }
  }
  assert.ok(reachable.has(terminal.id), "terminal 阶段必须可达");
});

// ---------------------------------------------------------------------------
// B2-03-CLOSE-01：关闭独立复核 D-03（几何起点）与 F-01（力集合严格校验）。
// 以下 T9~T14 只新增，不删改 T1~T8 的有效断言。
// ---------------------------------------------------------------------------

test("T9 非原点初始位置：Config 三处一致 + 几何 to=from+length×tangent + 仿真首帧落回 IR 位置", async () => {
  const ir = clone(await parseInc01());
  const block = ir.bodies.find((b) => b.type === "block")!;
  block.initial!.position = { x: 5, y: 7 };

  const config = build(ir);
  // 三处位置权威一致：bodies[0] / initial.body / geometry.from
  assert.deepEqual(config.bodies[0].position, { x: 5, y: 7 });
  assert.deepEqual(config.initial.body.position, { x: 5, y: 7 });
  assert.equal(config.geometry.length, 1);
  const geom = config.geometry[0];
  assert.equal(geom.kind, "line", "INC-01 几何应为 line");
  if (geom.kind !== "line") return;
  assert.deepEqual(geom.from, { x: 5, y: 7 });

  // to = from + length × tangent（length=2，tangent 由 30° 派生）
  const length = Math.hypot(geom.to.x - geom.from.x, geom.to.y - geom.from.y);
  assert.ok(Math.abs(length - 2) < INCLINE_SLIDE_EPSILON, `几何长度应为 2，实际 ${length}`);
  const thetaRad = 30 * Math.PI / 180;
  const tangent = { x: Math.cos(thetaRad), y: -Math.sin(thetaRad) };
  assert.ok(Math.abs(geom.tangent.x - tangent.x) < INCLINE_SLIDE_EPSILON);
  assert.ok(Math.abs(geom.tangent.y - tangent.y) < INCLINE_SLIDE_EPSILON);
  assert.ok(Math.abs(geom.to.x - (5 + 2 * tangent.x)) < INCLINE_SLIDE_EPSILON);
  assert.ok(Math.abs(geom.to.y - (7 + 2 * tangent.y)) < INCLINE_SLIDE_EPSILON);

  // 实际仿真首帧：调用仓库真实仿真入口，不伪造 frame。
  const result = runModelConfigSimulation(config, { dt: 0.001 });
  assert.ok(result.frames.length > 0, "仿真必须产出帧");
  const first = result.frames[0].body.position;
  assert.ok(
    Math.abs(first.x - 5) < INCLINE_SLIDE_EPSILON && Math.abs(first.y - 7) < INCLINE_SLIDE_EPSILON,
    `仿真首帧物块位置应为 {x:5,y:7}，实际 ${JSON.stringify(first)}`,
  );
});

test("T10 非零切向初速度：q.v=2，bodies[0].velocity 保留 IR 原始速度", async () => {
  const ir = clone(await parseInc01());
  const v0 = { x: 2 * Math.cos(Math.PI / 6), y: -2 * Math.sin(Math.PI / 6) };
  ir.bodies.find((b) => b.type === "block")!.initial!.velocity = { ...v0 };

  const config = build(ir);
  assert.ok(Math.abs(config.initial.q.v - 2) < INCLINE_SLIDE_EPSILON, `q.v 应为切向投影 2，实际 ${config.initial.q.v}`);
  assert.equal(config.initial.q.s, 0, "q.s 应为 0");
  // 原始速度必须原样保留，不得替换为投影速度 (v,0) 或切向向量。
  assert.ok(Math.abs(config.bodies[0].velocity.x - v0.x) < INCLINE_SLIDE_EPSILON);
  assert.ok(Math.abs(config.bodies[0].velocity.y - v0.y) < INCLINE_SLIDE_EPSILON);
  assert.deepEqual(config.initial.body.velocity, config.bodies[0].velocity);
});

test("T11 法向初速度拒绝：纯法向与超容差小法向分量均抛 invalid_geometry", async () => {
  // 纯法向速度 normal=(sin30, cos30)
  const pure = clone(await parseInc01());
  pure.bodies.find((b) => b.type === "block")!.initial!.velocity = {
    x: Math.sin(Math.PI / 6),
    y: Math.cos(Math.PI / 6),
  };
  assertThrowsReason(pure, "invalid_geometry", "纯法向初速度");

  // 大于容差的法向分量（1e-3 ≫ 1e-9）：切向 1，法向沿 normal 加 1e-3
  const small = clone(await parseInc01());
  const n = { x: Math.sin(Math.PI / 6), y: Math.cos(Math.PI / 6) };
  const eps = 1e-3;
  small.bodies.find((b) => b.type === "block")!.initial!.velocity = {
    x: 1 * Math.cos(Math.PI / 6) + eps * n.x,
    y: -1 * Math.sin(Math.PI / 6) + eps * n.y,
  };
  assertThrowsReason(small, "invalid_geometry", "超容差小法向分量");
});

test("T12 额外摩擦力拒绝：gravity + friction 抛 unsupported_force", async () => {
  const ir = clone(await parseInc01());
  ir.forces.push({
    id: "force.friction.extra",
    type: "friction",
    targetObject: "block",
    sourceType: "physical_model",
  });
  assertThrowsReason(ir, "unsupported_force", "gravity + friction");
});

test("T13 额外外力拒绝：gravity + external_force(applied) 抛 unsupported_force", async () => {
  const ir = clone(await parseInc01());
  ir.forces.push({
    id: "force.applied.extra",
    type: "external_force",
    targetObject: "block",
    sourceType: "physical_model",
  });
  assertThrowsReason(ir, "unsupported_force", "gravity + external_force(applied)");
});

test("T14 重复 gravity 拒绝：两个 gravity 抛 unsupported_force", async () => {
  const ir = clone(await parseInc01());
  const gravity = ir.forces.find((f) => f.type === "gravity")!;
  ir.forces.push({ ...gravity, id: "force.gravity.duplicate" });
  assertThrowsReason(ir, "unsupported_force", "重复 gravity");
});
