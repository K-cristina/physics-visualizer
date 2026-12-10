import assert from "node:assert/strict";
import test from "node:test";
import { compareNumeric, goldenEpsilon } from "./goldenCompare.js";

const EPSILON = 1e-6;

test("C-01 两个数值完全相等时通过", () => {
  const result = compareNumeric(2.5, 2.5, EPSILON);
  assert.equal(result.equal, true);
  assert.equal(result.diffCount, 0);
  assert.equal(result.maxAbsDiff, 0);
});

test("C-02 浮点误差小于 epsilon 时通过", () => {
  const result = compareNumeric(1, 1 + 1e-9, EPSILON);
  assert.equal(result.equal, true);
  assert.equal(result.diffCount, 0);
  assert.ok(result.maxAbsDiff > 0 && result.maxAbsDiff < EPSILON);
});

test("C-03 浮点误差超过 epsilon 时失败", () => {
  const result = compareNumeric(1, 1 + 1e-3, EPSILON);
  assert.equal(result.equal, false);
  assert.equal(result.diffCount, 1);
  assert.equal(result.diffs[0]?.path, "$");
  assert.ok(typeof result.diffs[0]?.absDiff === "number");
});

test("C-04 NaN 与有限数值不相等，NaN 与 NaN 也不相等", () => {
  const vsFinite = compareNumeric(Number.NaN, 1, EPSILON);
  assert.equal(vsFinite.equal, false);
  assert.equal(vsFinite.diffCount, 1);

  const vsNaN = compareNumeric(Number.NaN, Number.NaN, EPSILON);
  assert.equal(vsNaN.equal, false);
  assert.equal(vsNaN.diffCount, 1);

  const nested = compareNumeric(
    { position: { x: Number.NaN } },
    { position: { x: Number.NaN } },
    EPSILON,
  );
  assert.equal(nested.equal, false);
  assert.equal(nested.diffs[0]?.path, "$.position.x");
});

test("C-05 Infinity 与 -Infinity 不相等，Infinity 与有限数值不相等", () => {
  assert.equal(compareNumeric(Infinity, -Infinity, EPSILON).equal, false);
  assert.equal(compareNumeric(Infinity, 1e308, EPSILON).equal, false);
  assert.equal(compareNumeric(-Infinity, -1e308, EPSILON).equal, false);
  assert.equal(compareNumeric(Infinity, Infinity, EPSILON).equal, true);
  assert.equal(compareNumeric(-Infinity, -Infinity, EPSILON).equal, true);
});

test("C-06 null 与 undefined 不相等", () => {
  const result = compareNumeric(null, undefined, EPSILON);
  assert.equal(result.equal, false);
  assert.equal(result.diffCount, 1);
  assert.equal(compareNumeric(null, null, EPSILON).equal, true);
  assert.equal(compareNumeric(undefined, undefined, EPSILON).equal, true);
});

test("C-07 对象字段缺失必须失败", () => {
  const missingInActual = compareNumeric({ a: 1, b: 2 }, { a: 1 }, EPSILON);
  assert.equal(missingInActual.equal, false);
  assert.ok(missingInActual.diffs.some((d) => d.path === "$.b"));

  const missingInBaseline = compareNumeric({ a: 1 }, { a: 1, b: 2 }, EPSILON);
  assert.equal(missingInBaseline.equal, false);
  assert.ok(missingInBaseline.diffs.some((d) => d.path === "$.b"));
});

test("C-08 数组长度不同必须失败", () => {
  const result = compareNumeric([1, 2], [1, 2, 3], EPSILON);
  assert.equal(result.equal, false);
  assert.ok(result.diffs.some((d) => d.path === "$.length"));
});

test("C-09 数组顺序不同必须失败", () => {
  const result = compareNumeric([1, 2], [2, 1], EPSILON);
  assert.equal(result.equal, false);
  assert.equal(result.diffCount, 2);
  assert.deepEqual(
    result.diffs.map((d) => d.path).sort(),
    ["$[0]", "$[1]"],
  );
});

test("C-10 嵌套结构递归比较：容差内通过，越界失败并给出路径", () => {
  const baseline = {
    frames: [
      { position: { x: 1, y: 2 }, velocity: { x: 0.5, y: -0.5 } },
      { position: { x: 3, y: 4 }, velocity: { x: 0.25, y: -0.25 } },
    ],
    events: [{ type: "LANDING", time: 0.4 }],
  };
  const withinEpsilon = {
    frames: [
      { position: { x: 1 + 1e-9, y: 2 }, velocity: { x: 0.5, y: -0.5 - 1e-10 } },
      { position: { x: 3, y: 4 }, velocity: { x: 0.25, y: -0.25 } },
    ],
    events: [{ type: "LANDING", time: 0.4 }],
  };
  const pass = compareNumeric(baseline, withinEpsilon, EPSILON);
  assert.equal(pass.equal, true);
  assert.equal(pass.diffCount, 0);

  const outOfTolerance = structuredClone(baseline) as typeof baseline;
  outOfTolerance.frames[1].position.y = 4 + 1e-2;
  const fail = compareNumeric(baseline, outOfTolerance, EPSILON);
  assert.equal(fail.equal, false);
  assert.ok(fail.diffs.some((d) => d.path === "$.frames[1].position.y"));
});

test("C-11 epsilon 来源保持 1e-6，不因补充任务被放宽", () => {
  assert.equal(goldenEpsilon(undefined), 1e-6);
  assert.equal(goldenEpsilon({ goldenNumericEpsilon: 1e-6 }), 1e-6);
  assert.equal(goldenEpsilon({ goldenNumericEpsilon: Number.NaN }), 1e-6);
  assert.equal(goldenEpsilon({ goldenNumericEpsilon: -1 }), 1e-6);
});
