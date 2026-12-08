import assert from "node:assert/strict";
import test from "node:test";
import { applyUserCorrections, validateProblemIR } from "../src/problem/index.js";
import { RuleProblemParser } from "../src/problem/parser/index.js";

const parser = new RuleProblemParser();
const FIXED_NOW = new Date("2026-12-08T10:00:00.000Z");

const NO_G =
  "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8m，小球初速度 v0=2m/s，不计空气阻力。求空中运动时间、水平距离和落地速度大小。";
const NO_H =
  "一小球从桌面边缘水平抛出，小球初速度 v0=2m/s，不计空气阻力，g=10m/s^2。求空中运动时间、水平距离和落地速度大小。";
const COMPLETE =
  "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8m，小球初速度 v0=2m/s，不计空气阻力，g=10m/s^2。求：（1）小球在空中运动的时间；（2）水平距离；（3）落地速度大小。";

test("P1.5-1 用户补 g 后进入 ready_for_simulation 并保留修正记录", async () => {
  const parsed = await parser.parse({ questionId: "PHYS-007", text: NO_G });
  assert.equal(parsed.status, "missing_information");

  const fixed = applyUserCorrections(
    parsed,
    [{ field: "givens.g", value: 9.8, note: "按当地重力加速度填写" }],
    FIXED_NOW,
  );

  assert.equal(fixed.status, "ready_for_simulation");
  assert.equal(fixed.givens.find((g) => g.id === "g")?.value, 9.8);
  assert.equal(fixed.givens.find((g) => g.id === "g")?.unit, "m/s^2");
  assert.equal(fixed.unknowns.length, 0);
  assert.equal(fixed.validation.parametersComplete, true);
  assert.equal(fixed.parseMeta.unresolved.length, 0);
  assert.deepEqual(fixed.revisions?.[0], {
    field: "givens.g",
    originalValue: null,
    correctedValue: 9.8,
    source: "user",
    correctedAt: "2026-12-08T10:00:00.000Z",
    note: "按当地重力加速度填写",
  });
  assert.doesNotThrow(() => validateProblemIR(fixed));
  console.log("  [P1.5-1] 补 g=9.8 后状态就绪，revisions 记录来源与时间");
});

test("P1.5-2 补 h 后联动更新地面坐标", async () => {
  const parsed = await parser.parse({ questionId: "PHYS-008", text: NO_H });
  assert.equal(parsed.geometry.find((g) => g.id === "ground")?.params.y, null);

  const fixed = applyUserCorrections(parsed, [{ field: "h", value: 1.25 }], FIXED_NOW);

  assert.equal(fixed.status, "ready_for_simulation");
  assert.equal(fixed.geometry.find((g) => g.id === "ground")?.params.y, -1.25);
  assert.equal(fixed.givens.find((g) => g.id === "h")?.value, 1.25);
  assert.doesNotThrow(() => validateProblemIR(fixed));
  console.log("  [P1.5-2] h=1.25 → ground.y=-1.25 联动生效");
});

test("P1.5-3 修正已有值保留原始识别值", async () => {
  const parsed = await parser.parse({ questionId: "PHYS-002", text: COMPLETE });
  const fixed = applyUserCorrections(parsed, [{ field: "v0", value: 3 }], FIXED_NOW);

  assert.equal(fixed.givens.find((g) => g.id === "v0")?.value, 3);
  assert.equal(fixed.revisions?.[0].originalValue, 2);
  assert.equal(fixed.revisions?.[0].correctedValue, 3);
  assert.equal(fixed.bodies[0].initial?.velocity?.x, 3);
  assert.equal(fixed.initialConditions[0].velocity?.x, 3);
  assert.doesNotThrow(() => validateProblemIR(fixed));
  console.log("  [P1.5-3] v0 2→3，原值 2 保留在 revisions");
});

test("P1.5-4 未知参数需显式提供单位", async () => {
  const parsed = await parser.parse({ questionId: "PHYS-009", text: COMPLETE });

  assert.throws(
    () => applyUserCorrections(parsed, [{ field: "mass", value: 2 }], FIXED_NOW),
    /显式提供 unit/,
  );

  const withUnit = applyUserCorrections(
    parsed,
    [{ field: "mass", value: 2, unit: "kg" }],
    FIXED_NOW,
  );
  assert.equal(withUnit.givens.find((g) => g.id === "mass")?.unit, "kg");
  assert.doesNotThrow(() => validateProblemIR(withUnit));
  console.log("  [P1.5-4] 未知参数必须给单位，给出后通过校验");
});
