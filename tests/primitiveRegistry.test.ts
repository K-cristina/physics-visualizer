/**
 * 内核原语注册契约：新增原语只需独立文件 + 启动处一次 import。
 *
 * fixture 在文件顶部 import，四个 register* 调用模拟启动处注册；
 * 本测试不修改 forces / constraints / motions / events 任何内核文件。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { registeredConstraintKinds } from "../src/model/constraints.js";
import { createEventRegistry, registeredEventIds } from "../src/model/events.js";
import { registeredForceKinds } from "../src/model/forces.js";
import { registeredMotionIds } from "../src/model/motions.js";
import { checkPrimitiveExtensions } from "../src/model/primitiveExtensions.js";
import { runModelConfigSimulation } from "../src/model/simulator.js";
import type { ModelEventDef } from "../src/model/types.js";
import {
  TEST_CONSTRAINT_KIND,
  TEST_EVENT_ID,
  TEST_FORCE_KIND,
  TEST_MOTION_ID,
  testScene,
} from "./fixtures/extensionPrimitives.js";

const CORE_MOTIONS = [
  "motion.incline",
  "motion.linear",
  "motion.spring",
  "motion.free_axis",
  "motion.rope_link",
  "motion.contact_pair",
  "motion.wedge_pair",
  "motion.circular",
  "motion.projectile",
  "motion.none",
];
const CORE_FORCES = ["gravity", "normal", "friction", "applied", "spring", "tension"];
const CORE_CONSTRAINTS = ["line", "circle", "ground", "spring", "rope", "contact"];

test("REG-1 内置原语集合完整，默认事件集合仍是 5 个旧事件", () => {
  for (const id of CORE_MOTIONS) {
    assert.ok(registeredMotionIds().includes(id), `内置运动模型 ${id} 必须保留`);
  }
  for (const kind of CORE_FORCES) {
    assert.ok(registeredForceKinds().includes(kind), `内置力 ${kind} 必须保留`);
  }
  for (const kind of CORE_CONSTRAINTS) {
    assert.ok(registeredConstraintKinds().includes(kind), `内置约束 ${kind} 必须保留`);
  }
  assert.equal(createEventRegistry().all().length, 5);
  for (const id of [
    "event.enterCircular",
    "event.landing",
    "event.springEquilibrium",
    "event.collision",
  ]) {
    assert.ok(registeredEventIds().includes(id), `内置事件 ${id} 必须保留`);
  }
  console.log(
    `  [REG-1] motion=${registeredMotionIds().length} force=${registeredForceKinds().length} constraint=${registeredConstraintKinds().length} event=${registeredEventIds().length}`,
  );
});

test("REG-2 扩展原语由独立文件注册，重复注册被拒绝", async () => {
  assert.ok(registeredMotionIds().includes(TEST_MOTION_ID));
  assert.ok(registeredForceKinds().includes(TEST_FORCE_KIND));
  assert.ok(registeredConstraintKinds().includes(TEST_CONSTRAINT_KIND));
  assert.ok(registeredEventIds().includes(TEST_EVENT_ID));

  const { registerMotionModel } = await import("../src/model/motions.js");
  const { testUniformMotion } = await import("./fixtures/extensionPrimitives.js");
  assert.throws(() => registerMotionModel(testUniformMotion), /已注册/);
  assert.equal(createEventRegistry().all().length, 5, "扩展事件不得污染默认集合");
});

test("REG-3 扩展运动模型经全局注册表进入主循环并产出正确位移", () => {
  const result = runModelConfigSimulation(testScene(), { dt: 0.001, maxDuration: 0.05 });
  const last = result.frames[result.frames.length - 1];
  assert.ok(Math.abs(last.body.position.x - 0.05) < 1e-6, `x=${last.body.position.x}`);
  assert.equal(result.events.length, 1, "扩展事件应终止仿真");
  console.log(`  [REG-3] 扩展运动模型末帧 x=${last.body.position.x}`);
});

test("REG-4 能力清单声明的扩展能被校验桥核对", () => {
  const declared = {
    motionIds: [TEST_MOTION_ID],
    forceKinds: [TEST_FORCE_KIND],
    constraintKinds: [TEST_CONSTRAINT_KIND],
    eventIds: [TEST_EVENT_ID],
  };
  assert.deepEqual(checkPrimitiveExtensions(declared), []);
  assert.deepEqual(checkPrimitiveExtensions({ motionIds: ["motion.not_registered"] }), [
    { kind: "motionIds", id: "motion.not_registered" },
  ]);
});

test("REG-5 扩展事件可以被 Config 按 id 解析", () => {
  const def: ModelEventDef = {
    id: TEST_EVENT_ID,
    type: "TEST_REACH",
    priority: 5,
    fromStages: ["uniform"],
  };
  const registry = createEventRegistry([def]);
  assert.equal(registry.get(TEST_EVENT_ID)?.type, "TEST_REACH");
  assert.equal(registry.forStage("uniform").length, 1);
});
