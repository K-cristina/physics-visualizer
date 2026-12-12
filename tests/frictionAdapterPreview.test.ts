import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { validateFrictionConfig } from "../src/friction/config.js";
import { mapWrongQuestionIntakeToCase } from "../src/problem-solving/intake/wrongQuestionIntake.js";
import {
  parseFrictionPilot,
  type FrictionPilotConfirmation,
} from "../src/problem-solving/understanding/frictionPilotParser.js";
import { buildFrictionAdapterPreview } from "../src/problem-solving/solving/frictionAdapterPreview.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const canonicalQuestion =
  "A 1.0 kg block is initially at rest on a rough horizontal surface. " +
  "The coefficients of maximum static friction and kinetic friction are 0.40 and 0.30. " +
  "A horizontal force directed to the right increases uniformly according to F(t)=2t N. " +
  "Take g=9.8 m/s², x(0)=0 and v(0)=0. Determine the motion during 0–4 s.";

const allAssumptions = {
  initialPosition: true,
  initialVelocity: true,
  startTime: true,
  endTime: true,
  sampleInterval: true,
} as const;

function confirmation(
  overrides: Partial<NonNullable<FrictionPilotConfirmation["values"]>> = {},
  assumptions: FrictionPilotConfirmation["assumptions"] = { ...allAssumptions },
): FrictionPilotConfirmation {
  return {
    values: {
      mass: 1,
      gravity: 9.8,
      staticFrictionCoefficient: 0.4,
      kineticFrictionCoefficient: 0.3,
      forceGrowthRate: 2,
      forceDirection: "right",
      surface: "horizontal_rough",
      ...overrides,
    },
    assumptions,
  };
}

function previewFor(
  overrides: Partial<NonNullable<FrictionPilotConfirmation["values"]>> = {},
  assumptions: FrictionPilotConfirmation["assumptions"] = { ...allAssumptions },
) {
  const intakeCase = mapWrongQuestionIntakeToCase({
    inputId: "adapter-input",
    questionText: canonicalQuestion,
    confusionText: "不理解临界时刻",
  });
  assert.equal(intakeCase.ok, true);
  if (!intakeCase.ok) throw new Error("test fixture must be valid");
  const understanding = parseFrictionPilot(intakeCase.value, confirmation(overrides, assumptions));
  return buildFrictionAdapterPreview(understanding);
}

test("WQ-ADAPTER-01 supported case returns the exact FrictionThresholdConfig shape", () => {
  const preview = previewFor();
  assert.equal(preview.status, "supported");
  assert.equal(preview.reasonCode, undefined);
  assert.deepEqual(preview.config, {
    mass: 1,
    gravity: 9.8,
    staticFrictionCoefficient: 0.4,
    kineticFrictionCoefficient: 0.3,
    forceGrowthRate: 2,
    initialPosition: 0,
    initialVelocity: 0,
    startTime: 0,
    endTime: 4,
    sampleInterval: 1 / 60,
  });
  assert.doesNotThrow(() => validateFrictionConfig(preview.config!));
});

test("WQ-ADAPTER-02 unconfirmed fields never produce config", () => {
  const intakeCase = mapWrongQuestionIntakeToCase({
    inputId: "adapter-unconfirmed",
    questionText: canonicalQuestion,
    confusionText: "不理解临界时刻",
  });
  assert.equal(intakeCase.ok, true);
  if (!intakeCase.ok) return;
  const understanding = parseFrictionPilot(intakeCase.value);
  const preview = buildFrictionAdapterPreview(understanding);
  assert.equal(preview.status, "needs_confirmation");
  assert.equal(preview.config, undefined);
  assert.ok(preview.blockingFields.length > 0);
});

test("WQ-ADAPTER-03 unconfirmed fixed assumptions never produce config", () => {
  const preview = previewFor({}, { ...allAssumptions, endTime: false });
  assert.equal(preview.status, "needs_confirmation");
  assert.equal(preview.config, undefined);
  assert.ok(preview.blockingFields.includes("assumption.endTime"));
});

test("WQ-ADAPTER-04 coefficient equality and inversion are unsupported", () => {
  for (const [staticValue, kineticValue] of [[0.3, 0.3], [0.2, 0.3]] as const) {
    const preview = previewFor({
      staticFrictionCoefficient: staticValue,
      kineticFrictionCoefficient: kineticValue,
    });
    assert.equal(preview.status, "unsupported");
    assert.equal(preview.reasonCode, "COEFFICIENT_ORDER_UNSUPPORTED");
    assert.equal(preview.config, undefined);
  }
});

test("WQ-ADAPTER-05 kinetic coefficient zero is accepted", () => {
  const preview = previewFor({ kineticFrictionCoefficient: 0 });
  assert.equal(preview.status, "supported");
  assert.equal(preview.config?.kineticFrictionCoefficient, 0);
  assert.doesNotThrow(() => validateFrictionConfig(preview.config!));
});

test("WQ-ADAPTER-06 critical time boundaries follow strict tc < 4s", () => {
  const justBelow = previewFor({ gravity: 10, staticFrictionCoefficient: 0.79 });
  assert.equal(justBelow.status, "supported");
  assert.equal(justBelow.config?.endTime, 4);

  const exactlyFour = previewFor({ gravity: 10, staticFrictionCoefficient: 0.8 });
  assert.equal(exactlyFour.status, "unsupported");
  assert.equal(exactlyFour.reasonCode, "CRITICAL_TIME_OUT_OF_WINDOW");
  assert.equal(exactlyFour.config, undefined);

  const aboveFour = previewFor({ gravity: 10, staticFrictionCoefficient: 0.9 });
  assert.equal(aboveFour.status, "unsupported");
  assert.equal(aboveFour.reasonCode, "CRITICAL_TIME_OUT_OF_WINDOW");
  assert.equal(aboveFour.config, undefined);
});

test("WQ-ADAPTER-07 unsupported parser reasons pass through without config", () => {
  const intakeCase = mapWrongQuestionIntakeToCase({
    inputId: "adapter-incline",
    questionText: "物块沿斜面运动，质量为 1 kg。",
    confusionText: "不理解",
  });
  assert.equal(intakeCase.ok, true);
  if (!intakeCase.ok) return;
  const understanding = parseFrictionPilot(intakeCase.value);
  const preview = buildFrictionAdapterPreview(understanding);
  assert.equal(preview.status, "unsupported");
  assert.equal(preview.reasonCode, "SURFACE_UNSUPPORTED");
  assert.equal(preview.config, undefined);
});

function listTypeScriptFiles(directory: string): string[] {
  const output: string[] = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) output.push(...listTypeScriptFiles(fullPath));
    else if (entry.name.endsWith(".ts")) output.push(fullPath);
  }
  return output;
}

test("WQ-ADAPTER-08 WQ-01 source never imports or invokes solver functions", () => {
  // MVP-A's frictionSolverClosure is the authorized solver boundary; WQ-01
  // intake/parser/preview modules remain solver-free.
  const files = listTypeScriptFiles(path.join(root, "src/problem-solving")).filter(
    (file) => !file.endsWith("frictionSolverClosure.ts"),
  );
  assert.ok(files.length >= 5);
  const forbiddenCall = /\b(generateResult|stateAt|slipRightState|generateFrames|deriveFriction|pullForce|stageAt)\s*\(/;
  const forbiddenImport = /from\s+["'][^"']*friction\/(solver|frames)\.js["']/;
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    assert.equal(forbiddenCall.test(source), false, `${file} invokes a forbidden solver function`);
    assert.equal(forbiddenImport.test(source), false, `${file} imports a forbidden solver module`);
  }
});
