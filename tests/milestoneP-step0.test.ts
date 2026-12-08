import assert from "node:assert/strict";
import test from "node:test";
import {
  assessProblemIR,
  isProblemIR,
  ProblemIRValidationError,
  validateProblemIR,
  type ProblemIR,
} from "../src/problem/index.js";

const validIR: ProblemIR = {
  schemaVersion: "1.0",
  sceneId: "scene_002",
  questionId: "PHYS-002",
  status: "ready_for_simulation",
  source: {
    kind: "gaokao_text",
    text: "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8m，小球初速度 v0=2m/s，不计空气阻力，g=10m/s^2。求：（1）空中运动时间；（2）水平距离；（3）落地速度大小。",
  },
  scenario: {
    kind: "projectile.horizontal_launch",
    confidence: 1,
    evidence: ["从桌面边缘水平抛出", "不计空气阻力"],
  },
  frame: {
    units: "SI",
    originAnchor: "launch_point",
    origin: { x: 0, y: 0 },
    xAxis: "initial_velocity",
    yAxis: "up",
    gravityDirection: { x: 0, y: -1 },
    groundYExpr: "-h",
  },
  givens: [
    {
      id: "h",
      symbol: "h",
      label: "桌面离地高度",
      value: 0.8,
      unit: "m",
      rawValue: 0.8,
      rawUnit: "m",
      sourceType: "explicit",
      sourceText: "h=0.8m",
      span: [20, 27],
      confidence: 1,
    },
    {
      id: "v0",
      label: "小球初速度",
      value: 2,
      unit: "m/s",
      sourceType: "explicit",
      sourceText: "v0=2m/s",
      confidence: 1,
    },
    {
      id: "g",
      label: "重力加速度",
      value: 10,
      unit: "m/s^2",
      sourceType: "explicit",
      sourceText: "g=10m/s^2",
      confidence: 1,
    },
  ],
  assumptions: [
    {
      field: "point_mass",
      value: true,
      reason: "小球视为质点",
      sourceType: "inferred",
    },
    {
      field: "no_air_resistance",
      value: true,
      reason: "题目明确说明不计空气阻力",
      sourceType: "explicit",
    },
  ],
  bodies: [
    {
      id: "ball_001",
      type: "ball",
      mass: null,
      initial: {
        position: { x: 0, y: 0 },
        velocity: { x: 2, y: 0 },
      },
      sourceType: "explicit",
      confidence: 1,
    },
  ],
  geometry: [
    { id: "table", kind: "table_top", params: { edgeAt: "origin" }, sourceType: "inferred" },
    { id: "ground", kind: "ground", params: { y: -0.8 }, sourceType: "explicit" },
  ],
  relations: [
    {
      id: "rel_ball_table",
      type: "lies_on",
      sourceId: "ball_001",
      targetId: "table",
      contactSide: "unilateral-outer",
      sourceType: "inferred",
      verification: "pending_physics",
    },
    {
      id: "rel_table_ground",
      type: "connected_geometry",
      sourceId: "table",
      targetId: "ground",
      sourceType: "inferred",
    },
  ],
  constraints: [
    {
      id: "constraint.ground",
      type: "surface_constraint",
      objectId: "ball_001",
      geometryId: "ground",
      sourceType: "physical_model",
    },
  ],
  forces: [
    {
      id: "force.gravity",
      type: "gravity",
      targetObject: "ball_001",
      sourceType: "physical_model",
    },
  ],
  initialConditions: [
    {
      objectId: "ball_001",
      position: { x: 0, y: 0 },
      velocity: { x: 2, y: 0 },
      sourceType: "explicit",
    },
  ],
  motionStages: [
    {
      id: "stage.flight",
      objectId: "ball_001",
      motionType: "projectile_motion",
      regionId: "ground",
      sourceType: "inferred",
    },
  ],
  candidateEvents: [
    {
      id: "event.landing",
      type: "landing",
      objectId: "ball_001",
      sourceType: "inferred",
      verification: "pending_physics",
    },
  ],
  unknowns: [],
  targets: [
    { id: "flight_time", label: "空中运动时间", unit: "s" },
    { id: "horizontal_range", label: "水平距离", unit: "m" },
    { id: "impact_speed", label: "落地速度大小", unit: "m/s" },
  ],
  outputSpec: {
    showEventCoordinates: true,
    accelerationMode: "magnitude",
    showVectorArrows: true,
    precision: 6,
  },
  validation: {
    schemaValid: true,
    parametersComplete: true,
    geometryValid: true,
    constraintsValid: true,
    issues: [],
  },
  parseMeta: {
    parser: "rule",
    confidence: 1,
    unresolved: [],
    warnings: [],
  },
};

test("P0-1 高考题解析结果通过参数契约校验", () => {
  assert.doesNotThrow(() => validateProblemIR(validIR));
  assert.equal(isProblemIR(validIR), true);
  assert.equal(assessProblemIR(validIR).status, "ready_for_simulation");
  console.log(
    `  [P0-1] scenario=${validIR.scenario.kind} givens=${validIR.givens.map((g) => g.id).join("/")}`,
  );
});

test("P0-2 缺少场景必需量 h 时进入 missing_information 而非抛异常", () => {
  const invalid = structuredClone(validIR);
  invalid.givens = invalid.givens.filter((given) => given.id !== "h");
  assert.doesNotThrow(() => validateProblemIR(invalid));

  const assessment = assessProblemIR(invalid);
  assert.equal(assessment.status, "missing_information");
  assert.ok(
    assessment.unknowns.some((u) => u.field === "givens.h" && u.importance === "required"),
  );
  console.log("  [P0-2] 缺少 h 正确转为 required unknown");
});

test("P0-3 accelerationMode 非 magnitude 时拒绝", () => {
  const invalid = structuredClone(validIR) as unknown as {
    outputSpec: { accelerationMode: string };
  };
  invalid.outputSpec.accelerationMode = "vector";
  assert.throws(
    () => validateProblemIR(invalid),
    (error: unknown) =>
      error instanceof ProblemIRValidationError &&
      error.issues.some((issue) => issue.includes("magnitude")),
  );
  console.log("  [P0-3] 加速度显示模式正确拒绝");
});

test("P0-4 置信度越界时拒绝", () => {
  const invalid = structuredClone(validIR);
  invalid.scenario.confidence = 1.5;
  assert.throws(
    () => validateProblemIR(invalid),
    (error: unknown) =>
      error instanceof ProblemIRValidationError &&
      error.issues.some((issue) => issue.includes("confidence")),
  );
  console.log("  [P0-4] 越界置信度正确拒绝");
});

test("P0-5 LLM 解析器输出使用同一契约", () => {
  const llmIR = structuredClone(validIR);
  llmIR.parseMeta.parser = "llm";
  llmIR.parseMeta.confidence = 0.97;
  assert.doesNotThrow(() => validateProblemIR(llmIR));
  assert.equal(isProblemIR(llmIR), true);
  console.log("  [P0-5] LLM parseMeta 通过同一校验");
});

test("P05-1 关系的 contacts side 与引擎对齐，非法引用被拒绝", () => {
  assert.doesNotThrow(() => validateProblemIR(validIR));
  assert.equal(validIR.relations[0].contactSide, "unilateral-outer");

  const badSide = structuredClone(validIR) as unknown as {
    relations: Array<{ contactSide: string }>;
  };
  badSide.relations[0].contactSide = "outer";
  assert.throws(
    () => validateProblemIR(badSide),
    (error: unknown) =>
      error instanceof ProblemIRValidationError &&
      error.issues.some((issue) => issue.includes("contactSide")),
  );

  const badRef = structuredClone(validIR);
  badRef.relations[0].sourceId = "missing_object";
  assert.throws(
    () => validateProblemIR(badRef),
    (error: unknown) =>
      error instanceof ProblemIRValidationError &&
      error.issues.some((issue) => issue.includes("不存在的对象")),
  );
  console.log("  [P05-1] 关系 side 与引用校验通过");
});

test("P05-2 ready_for_simulation 不能带 required 未知量", () => {
  const bad = structuredClone(validIR);
  bad.unknowns = [
    {
      field: "geometry.circular.center",
      reason: "missing_geometry",
      importance: "required",
      questionToUser: "请确认圆心位置",
    },
  ];
  assert.throws(
    () => validateProblemIR(bad),
    (error: unknown) =>
      error instanceof ProblemIRValidationError &&
      error.issues.some((issue) => issue.includes("ready_for_simulation")),
  );

  bad.status = "missing_information";
  assert.doesNotThrow(() => validateProblemIR(bad));
  assert.equal(assessProblemIR(bad).status, "missing_information");
  console.log("  [P05-2] 状态与未知量一致性通过");
});

test("P05-3 单位原值双保留与图片区域可追溯", () => {
  const ir = structuredClone(validIR);
  ir.givens[0].rawValue = 80;
  ir.givens[0].rawUnit = "cm";
  ir.givens[0].value = 0.8;
  ir.givens[0].sourceRegion = { page: 1, bbox: [0.1, 0.2, 0.3, 0.25] };
  assert.doesNotThrow(() => validateProblemIR(ir));
  assert.equal(ir.givens[0].rawUnit, "cm");
  assert.equal(ir.givens[0].unit, "m");

  const badBbox = structuredClone(ir);
  badBbox.givens[0].sourceRegion = {
    page: 1,
    bbox: [0.1, 0.2, 0.3] as unknown as readonly [number, number, number, number],
  };
  assert.throws(
    () => validateProblemIR(badBbox),
    (error: unknown) =>
      error instanceof ProblemIRValidationError &&
      error.issues.some((issue) => issue.includes("bbox")),
  );
  console.log("  [P05-3] 原值/标准值与 bbox 校验通过");
});

test("P05-4 候选事件必须是 pending_physics", () => {
  const bad = structuredClone(validIR) as unknown as {
    candidateEvents: Array<{ verification: string }>;
  };
  bad.candidateEvents[0].verification = "confirmed";
  assert.throws(
    () => validateProblemIR(bad),
    (error: unknown) =>
      error instanceof ProblemIRValidationError &&
      error.issues.some((issue) => issue.includes("pending_physics")),
  );
  console.log("  [P05-4] 候选事件验证状态正确拒绝");
});

test("P05-5 绳连接关系可表达但不伪装成已支持", () => {
  const ropeIR = structuredClone(validIR);
  ropeIR.relations.push({
    id: "rel_rope",
    type: "connected_by_rope",
    sourceId: "ball_001",
    targetId: "table",
    sourceType: "inferred",
  });
  ropeIR.parseMeta.warnings.push("引擎暂不支持 rope_constraint，仅保留契约表达");
  assert.doesNotThrow(() => validateProblemIR(ropeIR));
  assert.equal(ropeIR.relations.at(-1)?.type, "connected_by_rope");
  assert.ok(ropeIR.parseMeta.warnings.length > 0);
  console.log("  [P05-5] rope 关系预留且不声称引擎支持");
});
