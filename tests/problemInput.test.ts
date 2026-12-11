import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { simulate } from "../src/physics/simulator.js";
import {
  ProblemInputConversionError,
  toPhysicsScene,
} from "../src/problem/toPhysicsScene.js";
import type { PhysicsProblemInput } from "../src/problem/types.js";
import { validateProblemInput } from "../src/problem/validateProblemInput.js";
import {
  buildScene,
  DEFAULT_PARAMETERS,
} from "../src/scene/sceneConfig.js";

const baselinePath = new URL(
  "./golden/PHYS-001-baseline.json",
  import.meta.url,
);

function loadFixture(name: string): PhysicsProblemInput {
  const file = new URL(`../fixtures/problems/${name}`, import.meta.url);
  return JSON.parse(readFileSync(file, "utf8")) as PhysicsProblemInput;
}

function hash(frames: unknown, events: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify({ frames, events }))
    .digest("hex");
}

test("P1-1 default input validates with explicit user sources", () => {
  const input = loadFixture("phys-001-default.json");
  const result = validateProblemInput(input);

  assert.equal(result.status, "ready");
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.defaultsApplied, []);
  assert.deepEqual(result.unsupported, []);
  assert.deepEqual(result.assumptions, input.assumptions);
  assert.ok(Object.values(result.sources).every((source) => source === "user"));
  assert.ok(result.resolved);
  assert.deepEqual(result.resolved.sources, result.sources);
});

test("P1-2 converter reuses buildScene and returns the PHYS-001 scene", () => {
  const scene = toPhysicsScene(loadFixture("phys-001-default.json"));
  const expected = buildScene();

  assert.equal(scene.id, "PHYS-001");
  assert.deepEqual(scene, expected);
});

test("P1-3 default input reaches simulate and matches the frozen Golden SHA", () => {
  const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
  const scene = toPhysicsScene(loadFixture("phys-001-default.json"));
  const result = simulate(scene, { dt: 0.001 });
  const actual = hash(result.frames, result.events);

  assert.equal(actual, baseline.integrity.sha256);
  assert.equal(result.frames.length, baseline.frames.length);
  assert.equal(result.events.length, baseline.events.length);
  console.log(`  [P1-3] sha256=${actual}`);
});

test("P1-4 missing parameters return needs_input and are not filled silently", () => {
  const input = loadFixture("phys-001-missing.json");
  const result = validateProblemInput(input);

  assert.equal(result.status, "needs_input");
  assert.ok(result.missing.includes("gravity"));
  assert.ok(result.missing.includes("radius"));
  assert.equal(result.resolved, undefined);
  assert.throws(
    () => toPhysicsScene(input),
    (error: unknown) =>
      error instanceof ProblemInputConversionError &&
      error.result.status === "needs_input",
  );
});

test("P1-5 invalid parameters are rejected structurally", () => {
  const input = loadFixture("phys-001-default.json");
  input.parameters.inclineAngleDeg = 90;
  const result = validateProblemInput(input);

  assert.equal(result.status, "invalid");
  assert.ok(
    result.issues.some(
      (issue) =>
        issue.code === "invalid_parameter" &&
        issue.field === "parameters.inclineAngleDeg",
    ),
  );
  assert.throws(
    () => toPhysicsScene(input),
    (error: unknown) =>
      error instanceof ProblemInputConversionError &&
      error.result.status === "invalid",
  );
});

test("P1-6 unsupported capabilities return a structured unsupported status", () => {
  const input = loadFixture("phys-001-unsupported.json");
  const result = validateProblemInput(input);

  assert.equal(result.status, "unsupported");
  assert.ok(result.unsupported.includes("air_resistance"));
  assert.equal(result.resolved, undefined);
  assert.throws(
    () => toPhysicsScene(input),
    (error: unknown) =>
      error instanceof ProblemInputConversionError &&
      error.result.status === "unsupported",
  );
});

test("P1-7 explicitly declared defaults are traceable", () => {
  const input = loadFixture("phys-001-default.json");
  delete input.parameters.gravity;
  input.defaults = ["gravity"];

  const result = validateProblemInput(input);
  assert.equal(result.status, "ready");
  assert.deepEqual(result.defaultsApplied, ["gravity"]);
  assert.equal(result.sources.gravity, "default");
  assert.equal(result.resolved?.parameters.gravity, DEFAULT_PARAMETERS.gravity);
  assert.deepEqual(toPhysicsScene(input), buildScene());
});
