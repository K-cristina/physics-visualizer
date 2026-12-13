import assert from "node:assert/strict";
import test from "node:test";
import { createSliderPlankConfig } from "../src/slider-plank/config.js";
import { deriveSliderPlank } from "../src/slider-plank/solver.js";
import { buildProblemSpec, createRegistry, renderExplorerHtml, runExplorer } from "../src/explorer/spike.js";
import type { PhotoIntake } from "../src/explorer/spike.js";
import { CapabilityRegistry } from "../src/explorer/registry.js";
import { buildSliderPlankCapability } from "../src/explorer/capabilities/sliderPlankFirstCommon.js";
import { buildTwoBodyTimelineTemplate } from "../src/explorer/templates/twoBodyTimeline.js";
import type { CapabilityDefinition, ProblemSpec } from "../src/explorer/contracts.js";

const near = (actual: number, expected: number, tolerance = 1e-6): void => {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${actual} ≈ ${expected} (±${tolerance})`,
  );
};

function makeIntake(overrides: Partial<Record<string, number>> = {}): PhotoIntake {
  const value = (key: string, fallback: number): number => overrides[key] ?? fallback;
  return {
    intakeId: "WQ-SPIKE-01",
    statementText:
      "质量 1 kg 的滑块以 5 m/s 的初速度滑上静止在光滑水平面上、质量 2 kg 的木板，滑块与木板间动摩擦因数 0.3，求两者首次达到共同速度的时刻与共同速度。",
    mechanismId: "MECH-03",
    quantities: [
      {
        key: "blockMassKg",
        symbol: "m",
        value: value("blockMassKg", 1),
        unit: "kg",
        evidence: { evidenceId: "EV-1", sourceType: "ocr", description: "题干标注滑块质量 1 kg" },
      },
      {
        key: "plankMassKg",
        symbol: "M",
        value: value("plankMassKg", 2),
        unit: "kg",
        evidence: { evidenceId: "EV-2", sourceType: "ocr", description: "题干标注木板质量 2 kg" },
      },
      {
        key: "kineticFrictionCoefficient",
        symbol: "\\mu",
        value: value("kineticFrictionCoefficient", 0.3),
        unit: "",
        evidence: { evidenceId: "EV-3", sourceType: "formula_recognition", description: "题干给出动摩擦因数 0.3" },
      },
      {
        key: "gravityMS2",
        symbol: "g",
        value: value("gravityMS2", 9.8),
        unit: "m/s^2",
        evidence: { evidenceId: "EV-4", sourceType: "model_inference", description: "未标注，取 9.8 m/s²" },
      },
      {
        key: "initialBlockVelocityMS",
        symbol: "v_0",
        value: value("initialBlockVelocityMS", 5),
        unit: "m/s",
        evidence: { evidenceId: "EV-5", sourceType: "ocr", description: "题干标注初速度 5 m/s" },
      },
      {
        key: "initialPlankVelocityMS",
        symbol: "v_{20}",
        value: value("initialPlankVelocityMS", 0),
        unit: "m/s",
        evidence: { evidenceId: "EV-6", sourceType: "diagram_interpretation", description: "木板初始静止" },
      },
    ],
    targets: [
      { key: "commonTimeS", symbol: "t_c", unit: "s", description: "首次共速时刻" },
      { key: "commonVelocityMS", symbol: "v", unit: "m/s", description: "共同速度" },
    ],
    assumptions: [{ key: "groundSmooth", label: "木板与地面间光滑", confirmed: true }],
    ambiguities: [],
    createdAt: "2026-12-13T06:30:00Z",
  };
}

test("PR-01 照片输入被归一化为带证据的 ProblemSpec", () => {
  const spec = buildProblemSpec(makeIntake());
  assert.equal(spec.schemaVersion, "1.0.0");
  assert.equal(spec.mechanismId, "MECH-03");
  assert.equal(spec.quantities.length, 6);
  assert.ok(spec.evidence.every((item) => item.evidenceId.startsWith("EV-")));
  const mass = spec.quantities.find((item) => item.key === "blockMassKg");
  assert.ok(mass);
  assert.equal(mass.status, "confirmed");
  assert.deepEqual(mass.evidenceIds, ["EV-1"]);
});

test("PR-02 低置信度识别结果必须标记为待确认，不得静默进入求解", () => {
  const intake = makeIntake();
  intake.quantities[2].confidence = 0.42;
  const spec = buildProblemSpec(intake);
  const mu = spec.quantities.find((item) => item.key === "kineticFrictionCoefficient");
  assert.ok(mu);
  assert.equal(mu.status, "needs_confirmation");
});

test("PR-03 注册表能为 MECH-03 解析出滑块—木板能力，并标记其未达 production_ready", () => {
  const spec = buildProblemSpec(makeIntake());
  const resolved = createRegistry().resolve(spec);
  assert.equal(resolved.status, "resolved");
  if (resolved.status !== "resolved") return;
  assert.equal(resolved.capability.capabilityId, "CAP-MECH03-TWO-BODY-COMMON-VELOCITY-001");
  assert.equal(resolved.capability.implementationStatus, "solver_verified");
  assert.equal(resolved.eligibleAsDefault, false);
  assert.equal(resolved.capability.independentReviewRef, null);
});

test("PR-04 新架构直接调用现有 Solver：结果与 deriveSliderPlank 逐项一致", () => {
  const spec = buildProblemSpec(makeIntake());
  const run = runExplorer(spec);
  assert.equal(run.outcome.status, "rendered");
  if (run.outcome.status !== "rendered") return;

  const direct = deriveSliderPlank(createSliderPlankConfig(5));
  const pick = (key: string): number =>
    run.outcome.status === "rendered"
      ? (run.outcome.result.derived.find((item) => item.key === key)?.value ?? Number.NaN)
      : Number.NaN;

  near(pick("frictionForceN"), direct.frictionForceN);
  near(pick("commonTimeS"), direct.commonTimeS);
  near(pick("commonVelocityMS"), direct.commonVelocityMS);
  near(pick("relativeDisplacementM"), direct.relativeDisplacementM);
  near(pick("energyDissipatedJ"), direct.energyDissipatedJ);
  near(run.outcome.result.durationS, direct.commonTimeS);
});

test("PR-05 守恒不变量由现有 checkConservation 提供并通过", () => {
  const run = runExplorer(buildProblemSpec(makeIntake()));
  assert.equal(run.outcome.status, "rendered");
  if (run.outcome.status !== "rendered") return;
  const invariants = run.outcome.result.invariants;
  assert.equal(invariants.length, 2);
  assert.ok(invariants.every((item) => item.passed));
});

test("PR-06 模板产出唯一 ViewModel：t=0 与共速时刻读数与解析解一致", () => {
  const spec = buildProblemSpec(makeIntake());
  const direct = deriveSliderPlank(createSliderPlankConfig(5));

  const atZero = runExplorer(spec, 0);
  assert.equal(atZero.outcome.status, "rendered");
  if (atZero.outcome.status !== "rendered") return;
  const v1 = atZero.outcome.vm.readouts.find((item) => item.key === "blockVelocity");
  assert.ok(v1);
  assert.equal(v1.valueText, "5");
  assert.equal(atZero.outcome.vm.currentEvents.length, 0);

  const atCommon = runExplorer(spec, direct.commonTimeS);
  assert.equal(atCommon.outcome.status, "rendered");
  if (atCommon.outcome.status !== "rendered") return;
  assert.equal(atCommon.outcome.vm.currentEvents.length, 1);
  assert.equal(atCommon.outcome.vm.currentEvents[0].type, "FIRST_COMMON_VELOCITY");
  const relV = atCommon.outcome.vm.readouts.find((item) => item.key === "relativeVelocity");
  assert.ok(relV);
  near(Number(relV.valueText), 0, 1e-3);
  assert.match(atCommon.outcome.vm.phaseLabel, /共同速度/);
});

test("PR-07 模板不依赖具体案例类型：同一模板可绑定另一能力的结果", () => {
  const template = buildTwoBodyTimelineTemplate();
  assert.deepEqual(template.capabilityIds, []);
  const run = runExplorer(buildProblemSpec(makeIntake()));
  assert.equal(run.outcome.status, "rendered");
  if (run.outcome.status !== "rendered") return;
  const vm = template.buildViewModel(run.outcome.result, { timeS: 1, playing: true, speed: 2 });
  assert.equal(vm.templateId, template.templateId);
  assert.equal(vm.charts.length, 2);
  assert.equal(vm.solutionSteps.length, 5);
  assert.equal(vm.speed, 2);
});

test("PR-08 未达 solver_verified 的能力被状态门槛拒绝", () => {
  const registry = new CapabilityRegistry();
  const base = buildSliderPlankCapability();
  const draft: CapabilityDefinition = {
    ...base,
    capabilityId: "CAP-DRAFT-ONLY",
    implementationStatus: "solver_implemented",
  };
  registry.register(draft);
  const spec = buildProblemSpec(makeIntake());
  const resolved = registry.resolve(spec, "CAP-DRAFT-ONLY");
  assert.equal(resolved.status, "unresolved");
  if (resolved.status !== "unresolved") return;
  assert.equal(resolved.reasonCode, "CAPABILITY_NOT_VERIFIED");
});

test("PR-09 超出参数锁死范围时拒绝，并说明真实适用边界", () => {
  const spec = buildProblemSpec(makeIntake({ blockMassKg: 2 }));
  const resolved = createRegistry().resolve(spec);
  assert.equal(resolved.status, "unresolved");
  if (resolved.status !== "unresolved") return;
  assert.equal(resolved.reasonCode, "OUT_OF_APPLICABILITY");
  assert.match(resolved.explanation, /滑块质量固定为 1 kg/);
});

test("PR-10 阻断型歧义必须先确认，不得进入确定性求解", () => {
  const intake = makeIntake();
  intake.ambiguities = [
    { ambiguityId: "AMB-1", description: "木板是否固定在地面", blocking: true },
  ];
  const run = runExplorer(buildProblemSpec(intake));
  assert.equal(run.outcome.status, "refused");
  if (run.outcome.status !== "refused") return;
  assert.equal(run.outcome.reasonCode, "BLOCKING_AMBIGUITY");
  assert.deepEqual(run.outcome.blockingFields, ["AMB-1"]);
});

test("PR-11 HTML 交付不含 NaN/Infinity，且携带能力与模板标识", () => {
  const run = runExplorer(buildProblemSpec(makeIntake()), 0);
  assert.equal(run.outcome.status, "rendered");
  if (run.outcome.status !== "rendered") return;
  const html = renderExplorerHtml(run.outcome.vm);
  assert.doesNotMatch(html, /NaN|Infinity/);
  assert.match(html, /CAP-MECH03-TWO-BODY-COMMON-VELOCITY-001/);
  assert.match(html, /TPL-TWO-BODY-TIMELINE-001/);
  assert.match(html, /规范解题/);
});

test("PR-12 能力声明必须如实反映参数锁死与未审查状态", () => {
  const capability = buildSliderPlankCapability();
  assert.equal(capability.applicability.length, 6);
  assert.ok(capability.excludedConditions.length >= 4);
  assert.equal(capability.independentReviewRef, null);
  assert.notEqual(capability.implementationStatus, "production_ready");
  const fixed = capability.applicability.filter((rule) => rule.equals !== undefined);
  assert.equal(fixed.length, 5);
});

test("PR-13 求解全程不修改现有 Solver 行为：同一 config 直接调用结果不变", () => {
  const config = createSliderPlankConfig(5);
  const before = deriveSliderPlank(config);
  const run = runExplorer(buildProblemSpec(makeIntake()));
  assert.equal(run.outcome.status, "rendered");
  const after = deriveSliderPlank(config);
  assert.deepEqual(before, after);
  assert.equal(config.blockMassKg, 1);
});

test("PR-14 规格缺项时给出稳定错误码与可读原因", () => {
  const intake = makeIntake();
  intake.quantities = intake.quantities.filter(
    (item) => item.key !== "initialBlockVelocityMS",
  );
  const run = runExplorer(buildProblemSpec(intake));
  assert.equal(run.outcome.status, "refused");
  if (run.outcome.status !== "refused") return;
  assert.ok(["MISSING_QUANTITY", "OUT_OF_APPLICABILITY"].includes(run.outcome.reasonCode));
  assert.match(run.outcome.explanation, /initialBlockVelocityMS/);
});

test("PR-15 ProblemSpec 保持原题文本不被识别结果覆盖", () => {
  const intake = makeIntake();
  const spec: ProblemSpec = buildProblemSpec(intake);
  assert.equal(spec.statementText, intake.statementText);
  assert.match(spec.statementText, /5 m\/s/);
});
