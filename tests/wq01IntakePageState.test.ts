import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  INITIAL_INTAKE_UI_STATE,
  reduceIntakeUiState,
} from "../src/problem-solving/intake/intakePageState.js";
import {
  mapWrongQuestionIntakeToCase,
  type WrongQuestionIntake,
} from "../src/problem-solving/intake/wrongQuestionIntake.js";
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

const intake: WrongQuestionIntake = {
  inputId: "state-input",
  questionText: canonicalQuestion,
  confusionText: "不理解临界时刻",
};

const confirmation: FrictionPilotConfirmation = {
  values: {
    mass: 1,
    gravity: 9.8,
    staticFrictionCoefficient: 0.4,
    kineticFrictionCoefficient: 0.3,
    forceGrowthRate: 2,
    forceDirection: "right",
    surface: "horizontal_rough",
  },
  assumptions: {
    initialPosition: true,
    initialVelocity: true,
    startTime: true,
    endTime: true,
    sampleInterval: true,
  },
};

function analyzedState(confirm?: FrictionPilotConfirmation) {
  const mapped = mapWrongQuestionIntakeToCase(intake);
  assert.equal(mapped.ok, true);
  if (!mapped.ok) throw new Error("fixture must be valid");
  const understanding = parseFrictionPilot(mapped.value, confirm);
  const preview = buildFrictionAdapterPreview(understanding);
  return reduceIntakeUiState(INITIAL_INTAKE_UI_STATE, {
    type: "ANALYSIS_RESULT",
    intake,
    confirmation: confirm,
    value: understanding.case,
    understanding,
    preview,
  });
}

test("WQ-UI-01 initial state is empty", () => {
  assert.equal(INITIAL_INTAKE_UI_STATE.state, "empty");
});

test("WQ-UI-02 blank input produces invalid_input with field issues", () => {
  const invalid = reduceIntakeUiState(INITIAL_INTAKE_UI_STATE, {
    type: "SUBMIT_INVALID",
    intake: { ...intake, questionText: "" },
    issues: [{ code: "REQUIRED_TEXT_BLANK", field: "questionText", message: "不能为空" }],
  });
  assert.equal(invalid.state, "invalid_input");
  assert.equal(invalid.issues[0].field, "questionText");
});

test("WQ-UI-03 submit produces analyzing before any analysis result", () => {
  const analyzing = reduceIntakeUiState(INITIAL_INTAKE_UI_STATE, {
    type: "SUBMIT_START",
    intake,
  });
  assert.equal(analyzing.state, "analyzing");
  assert.deepEqual(analyzing.preview, undefined);
});

test("WQ-UI-04 unconfirmed analysis produces needs_confirmation", () => {
  const state = analyzedState();
  assert.equal(state.state, "needs_confirmation");
  assert.ok(state.preview?.blockingFields.length);
  assert.ok(state.understanding);
});

test("WQ-UI-05 fully confirmed analysis produces supported_preview", () => {
  const state = analyzedState(confirmation);
  assert.equal(state.state, "supported_preview");
  assert.ok(state.preview?.config);
  assert.deepEqual(state.preview?.blockingFields, []);
});

test("WQ-UI-06 unsupported analysis produces unsupported state", () => {
  const unsupportedIntake: WrongQuestionIntake = {
    ...intake,
    questionText: "物块沿斜面运动，质量为 1 kg。",
  };
  const mapped = mapWrongQuestionIntakeToCase(unsupportedIntake);
  assert.equal(mapped.ok, true);
  if (!mapped.ok) return;
  const understanding = parseFrictionPilot(mapped.value);
  const preview = buildFrictionAdapterPreview(understanding);
  const state = reduceIntakeUiState(INITIAL_INTAKE_UI_STATE, {
    type: "ANALYSIS_RESULT",
    intake: unsupportedIntake,
    value: understanding.case,
    understanding,
    preview,
  });
  assert.equal(state.state, "unsupported");
  assert.equal(state.preview?.reasonCode, "SURFACE_UNSUPPORTED");
});

test("WQ-UI-07 failure and reset states are reachable", () => {
  const failed = reduceIntakeUiState(INITIAL_INTAKE_UI_STATE, {
    type: "FAIL",
    message: "本地解析发生异常",
  });
  assert.equal(failed.state, "failed");
  assert.equal(failed.message, "本地解析发生异常");

  const reset = reduceIntakeUiState(failed, { type: "RESET" });
  assert.deepEqual(reset, INITIAL_INTAKE_UI_STATE);
});

test("WQ-UI-08 editing invalidates prior parse, confirmation and preview", () => {
  const supported = analyzedState(confirmation);
  const editing = reduceIntakeUiState(supported, {
    type: "EDIT",
    field: "questionText",
  });
  assert.equal(editing.state, "editing");
  assert.equal(editing.understanding, undefined);
  assert.equal(editing.preview, undefined);
  assert.equal(editing.confirmation, undefined);
  assert.match(editing.message, /questionText/);
});

test("WQ-UI-09 page uses real synchronous events, not loading timers", () => {
  const source = fs.readFileSync(
    path.join(root, "src/problem-solving/intake/intakePage.ts"),
    "utf8",
  );
  assert.equal(/setTimeout\s*\(/.test(source), false);
  assert.equal(/setInterval\s*\(/.test(source), false);
  assert.equal(/requestAnimationFrame\s*\(/.test(source), false);
});
