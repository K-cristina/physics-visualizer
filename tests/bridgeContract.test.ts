/**
 * IR → ModelSceneConfig 词汇桥契约测试
 *
 * 验证封闭词表完整、benchmark 词汇已并入正式桥、Builder 真的消费 IR 声明，
 * 以及无法翻译的声明会被显式拒绝而不是静默丢弃。
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  BENCHMARK_EVENT_TYPE_MAP,
  BENCHMARK_FORCE_TYPE_MAP,
  BENCHMARK_SIDE_MAP,
  CONSTRAINT_KIND_MAP,
  EVENT_TYPE_MAP,
  FORCE_KIND_MAP,
  GEOMETRY_KIND_MAP,
  IR_CONSTRAINT_KINDS,
  IR_EVENT_KINDS,
  IR_FORCE_KINDS,
  IR_GEOMETRY_KINDS,
  inspectBridge,
  toModelId,
} from "../src/problem/bridge.js";
import { ProblemBuildError, buildSceneConfig } from "../src/problem/builder.js";
import { RuleProblemParser } from "../src/problem/parser/rule.js";
import {
  SIDE_MAP as BENCH_SIDE_MAP,
  EVENT_TYPE_MAP as BENCH_EVENT_TYPE_MAP,
  FORCE_TYPE_MAP as BENCH_FORCE_TYPE_MAP,
} from "./benchmarkSupport.js";

const TEXT =
  "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8m，小球初速度 v_0=2m/s，不计空气阻力，g=10m/s^2。求：（1）小球在空中运动的时间；（2）落地点到抛出点的水平距离；（3）落地瞬间的速度大小。";

function hasOwn(map: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(map, key);
}

test("BR-1 IR 封闭词表在桥中都有明确映射或明确不支持", () => {
  for (const kind of IR_GEOMETRY_KINDS) {
    assert.ok(hasOwn(GEOMETRY_KIND_MAP, kind), `geometry:${kind} 缺少映射`);
  }
  for (const kind of IR_CONSTRAINT_KINDS) {
    assert.ok(hasOwn(CONSTRAINT_KIND_MAP, kind), `constraint:${kind} 缺少映射`);
  }
  for (const kind of IR_FORCE_KINDS) {
    assert.ok(hasOwn(FORCE_KIND_MAP, kind), `force:${kind} 缺少映射`);
  }
  for (const kind of IR_EVENT_KINDS) {
    assert.ok(hasOwn(EVENT_TYPE_MAP, kind), `event:${kind} 缺少映射`);
  }
  assert.equal(toModelId("geometry", "ground"), "geometry.ground");
  assert.equal(toModelId("force", "force.gravity"), "force.gravity");
});

test("BR-2 benchmark 词汇映射已并入正式桥，且落点都在 IR 词表内", () => {
  assert.equal(BENCH_SIDE_MAP, BENCHMARK_SIDE_MAP);
  assert.equal(BENCH_FORCE_TYPE_MAP, BENCHMARK_FORCE_TYPE_MAP);
  assert.equal(BENCH_EVENT_TYPE_MAP, BENCHMARK_EVENT_TYPE_MAP);

  for (const [bench, irType] of Object.entries(BENCHMARK_FORCE_TYPE_MAP)) {
    // centripetal 是 benchmark 的诊断词汇，ProblemIR 暂不建模
    if (irType === "centripetal") continue;
    assert.ok(
      IR_FORCE_KINDS.includes(irType as (typeof IR_FORCE_KINDS)[number]),
      `${bench} → ${irType} 不在 IR 受力词表内`,
    );
  }
  for (const [bench, irType] of Object.entries(BENCHMARK_EVENT_TYPE_MAP)) {
    if (irType === undefined) continue;
    assert.ok(
      IR_EVENT_KINDS.includes(irType as (typeof IR_EVENT_KINDS)[number]),
      `${bench} → ${irType} 不在 IR 事件词表内`,
    );
  }
  for (const side of Object.values(BENCHMARK_SIDE_MAP)) {
    assert.ok(["unilateral-inner", "unilateral-outer", "bilateral"].includes(side));
  }
});

test("BR-3 Builder 从 IR 声明取 id 与 kind，不再写死 geometry.ground", async () => {
  const ir = await new RuleProblemParser().parse({ questionId: "BR-3", text: TEXT });
  const ground = ir.geometry.find((item) => item.kind === "ground")!;
  ground.id = "floor";
  ir.constraints.find((item) => item.geometryId === "ground")!.geometryId = "floor";
  ir.forces[0].id = "force.g";
  ir.candidateEvents[0].id = "event.hit";

  const config = buildSceneConfig(ir);
  assert.equal(config.geometry[0].id, "geometry.floor");
  assert.equal(config.constraints[0].geometryId, "geometry.floor");
  assert.equal(config.forces[0].id, "force.g");
  assert.equal(config.stageGraph[0].forceIds[0], "force.g");
  assert.equal(config.events[0].id, "event.hit");
  assert.equal(config.outputs?.[0].source.eventType, "LANDING");
  console.log("  [BR-3] IR 改名后 Config 同步变化，Builder 已消费 IR 声明");
});

test("BR-4 无法翻译的 IR 声明被显式拒绝，不静默丢弃", async () => {
  const ir = await new RuleProblemParser().parse({ questionId: "BR-4", text: TEXT });
  ir.geometry.push({
    id: "air_region",
    kind: "projectile_region",
    params: {},
    sourceType: "inferred",
  });
  const report = inspectBridge(ir);
  assert.equal(report.ok, false);
  assert.ok(report.issues.some((issue) => issue.includes("geometry.air_region")));
  assert.throws(
    () => buildSceneConfig(ir),
    (error: unknown) => error instanceof ProblemBuildError && error.reason === "invalid_geometry",
  );
});
