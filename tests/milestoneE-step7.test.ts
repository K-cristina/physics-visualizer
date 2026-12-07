import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildScene } from "../src/scene/sceneConfig.js";
import { simulate } from "../src/physics/simulator.js";
import {
  legacySceneToModelConfig,
  modelStateToLegacyState,
} from "../src/model/adapters.js";
import { createMotionRegistry } from "../src/model/motions.js";
import { runModelSimulation } from "../src/model/simulator.js";

const baselinePath = new URL(
  "./golden/PHYS-001-baseline.json",
  import.meta.url,
);

function hash(frames: unknown, events: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify({ frames, events }))
    .digest("hex");
}

test("E7-1 模型驱动主循环与冻结基线逐字节一致", () => {
  const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
  const result = simulate(buildScene(), { dt: 0.001 });
  const actual = hash(result.frames, result.events);

  assert.equal(actual, baseline.integrity.sha256);
  console.log(`  [E7-1] sha256=${actual}`);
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
