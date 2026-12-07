import assert from "node:assert/strict";
import test from "node:test";
import { buildScene } from "../src/scene/sceneConfig.js";
import { simulate } from "../src/physics/simulator.js";
import {
  buildStaticDrawPlan,
  buildViewTransform,
} from "../src/render/staticScene.js";
import { snapshotFrame } from "../src/render/frameInterpolation.js";
import {
  DEFAULT_LAYERS,
  buildArrows,
} from "../src/render/dynamicScene.js";
import { PlaybackController } from "../src/render/playback.js";
import {
  DEFAULT_RENDER_CONFIG,
  defaultStaticLabels,
} from "../src/render/renderConfig.js";

const canvas = { width: 900, height: 560 };

test("E8-1 静态标签由场景几何派生", () => {
  const scene = buildScene();
  const plan = buildStaticDrawPlan(scene, canvas);
  const expected = ["Pi (-3.464, 2)", "P0 (0, 0)", "C (1, 1.732)"];

  assert.deepEqual(plan.labels.map((label) => label.text), expected);
  assert.deepEqual(Object.values(defaultStaticLabels(scene)), expected);

  console.log(`  [E8-1] ${plan.labels.map((label) => label.text).join(" | ")}`);
});

test("E8-2 箭头样式来自配置", () => {
  const scene = buildScene();
  const result = simulate(scene, { dt: 0.001 });
  const frame = snapshotFrame(result.frames[100]);
  const view = buildViewTransform(scene, canvas);

  const arrows = buildArrows(view, frame, DEFAULT_LAYERS);
  assert.deepEqual(
    arrows.map((arrow) => arrow.label),
    ["v", "a", "mg", "N"],
  );
  assert.equal(arrows[0].color, "#3370ff");
  assert.equal(arrows[2].color, "#f53f3f");
  assert.equal(arrows[3].color, "#00b42a");

  const customConfig = {
    ...DEFAULT_RENDER_CONFIG,
    arrowStyles: {
      ...DEFAULT_RENDER_CONFIG.arrowStyles,
      velocity: { scale: 1, color: "#123456", label: "V" },
    },
  };
  const custom = buildArrows(view, frame, DEFAULT_LAYERS, customConfig);
  assert.equal(custom[0].label, "V");
  assert.equal(custom[0].color, "#123456");
  assert.notEqual(custom[0].to.x - custom[0].from.x, arrows[0].to.x - arrows[0].from.x);

  console.log(`  [E8-2] 默认 ${arrows.length} 个箭头；自定义速度箭头 label=${custom[0].label}`);
});

test("E8-3 倍速白名单来自配置", () => {
  const scene = buildScene();
  const result = simulate(scene, { dt: 0.001 });

  const custom = new PlaybackController(result, [1, 4]);
  custom.setSpeed(4);
  assert.equal(custom.snapshot().speed, 4);
  assert.throws(() => custom.setSpeed(2), /1、4/);

  const fallback = new PlaybackController(result);
  assert.throws(() => fallback.setSpeed(3), /0.5、1、2/);

  console.log("  [E8-3] 自定义倍速 [1,4] 与默认 [0.5,1,2] 均按配置生效");
});
