/**
 * 架构底座第 6 项契约：兼容尾集中在 src/legacy/，内核 src/model/ 只依赖自己。
 *
 * 用静态源码扫描把依赖方向固化成回归门：任何人在内核里重新 import
 * ../physics/* 或 ../legacy/*，这条测试都会失败。
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { legacySceneToModelConfig } from "../src/legacy/adapters.js";
import {
  runModelSimulation,
  simulate,
  simulateModel,
} from "../src/legacy/simulator.js";
import { runModelConfigSimulation } from "../src/model/simulator.js";
import { buildScene } from "../src/scene/sceneConfig.js";

const SRC = fileURLToPath(new URL("../src/", import.meta.url));

function tsFilesIn(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = `${dir}${entry.name}`;
    if (entry.isDirectory()) return tsFilesIn(`${full}/`);
    return entry.name.endsWith(".ts") ? [full] : [];
  });
}

test("LEG-1 内核 src/model/ 不 import physics 或 legacy", () => {
  const offenders: string[] = [];
  for (const file of tsFilesIn(`${SRC}model/`)) {
    const source = readFileSync(file, "utf8");
    for (const line of source.split("\n")) {
      if (/from\s+["'][^"']*(?:\.\.\/)+(?:physics|legacy)\//.test(line)) {
        offenders.push(`${file}: ${line.trim()}`);
      }
    }
  }
  assert.deepEqual(offenders, [], `内核出现兼容层依赖：\n${offenders.join("\n")}`);
});

test("LEG-2 src/physics/ 已移除，兼容尾全部在 src/legacy/", () => {
  assert.throws(() => readdirSync(`${SRC}physics/`));
  const legacy = readdirSync(`${SRC}legacy/`).filter((f) => f.endsWith(".ts"));
  for (const required of ["types.ts", "integrator.ts", "adapters.ts", "simulator.ts", "index.ts"]) {
    assert.ok(legacy.includes(required), `legacy 缺少 ${required}`);
  }
});

test("LEG-3 legacy 入口与内核入口都可用，仿真结果形状一致", () => {
  const legacy = simulate(buildScene(), { dt: 0.001 });
  const legacyModel = runModelSimulation(buildScene(), { dt: 0.001 });
  const configResult = runModelConfigSimulation(
    legacySceneToModelConfig(buildScene()),
    { dt: 0.001 },
  );

  assert.ok(legacy.frames.length > 0);
  assert.ok(legacyModel.frames.length > 0);
  assert.ok(configResult.frames.length > 0);
  assert.equal(typeof simulateModel, "function");
});
