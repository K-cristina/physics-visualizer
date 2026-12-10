import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildScene } from "../src/scene/sceneConfig.js";
import {
  runModelSimulation,
  simulate,
} from "../src/legacy/simulator.js";
import {
  legacySceneToModelConfig,
  modelStateToLegacyState,
} from "../src/legacy/adapters.js";
import { createMotionRegistry } from "../src/model/motions.js";
import {
  compareNumeric,
  describeNumericResult,
  goldenEpsilon,
} from "./goldenCompare.js";

const baselinePath = new URL(
  "./golden/PHYS-001-baseline.json",
  import.meta.url,
);

function hash(frames: unknown, events: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify({ frames, events }))
    .digest("hex");
}

test("E7-1 模型驱动主循环与冻结基线在数值容差内一致", () => {
  const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
  const result = simulate(buildScene(), { dt: 0.001 });
  const actual = hash(result.frames, result.events);
  const shaMatch = actual === baseline.integrity.sha256;
  const epsilon = goldenEpsilon(baseline.tolerances);

  assert.equal(result.frames.length, baseline.frames.length, "帧数漂移");
  assert.equal(result.events.length, baseline.events.length, "事件数漂移");

  const framesCmp = compareNumeric(baseline.frames, result.frames, epsilon);
  const eventsCmp = compareNumeric(baseline.events, result.events, epsilon);
  assert.equal(framesCmp.equal, true, `帧数值漂移：${JSON.stringify(framesCmp.diffs)}`);
  assert.equal(eventsCmp.equal, true, `事件数值漂移：${JSON.stringify(eventsCmp.diffs)}`);

  // Canonical SHA 留痕但不参与断言。
  console.log(`  [E7-1] sha256=${actual} baselineSha=${baseline.integrity.sha256} shaMatch=${shaMatch}`);
  console.log(`  [E7-1] ${describeNumericResult("frames", framesCmp, epsilon)}`);
  console.log(`  [E7-1] ${describeNumericResult("events", eventsCmp, epsilon)}`);
});

test("E7-2 stageGraph 决定阶段到运动模型的路由", () => {
  const scene = buildScene();
  const config = legacySceneToModelConfig(scene);
  const motions = createMotionRegistry(config);

  assert.deepEqual(
    config.stageGraph.map((stage) => `${stage.id}:${stage.motionId}`),
    [
      "incline:motion.incline",
      "circular:motion.circular",
      "projectile:motion.projectile",
      "landed:motion.none",
      "settled:motion.none",
    ],
  );
  assert.equal(motions.forStage("incline").id, "motion.incline");
  assert.equal(motions.forStage("circular").id, "motion.circular");
  assert.equal(motions.forStage("projectile").id, "motion.projectile");

  const modelResult = runModelSimulation(scene, { dt: 0.001 });
  const legacyFrames = modelResult.frames.map(modelStateToLegacyState);
  const expected = simulate(scene, { dt: 0.001 });
  assert.equal(hash(legacyFrames, modelResult.events), hash(expected.frames, expected.events));

  console.log("  [E7-2] 5 个阶段均由 stageGraph 路由到运动模型");
});
