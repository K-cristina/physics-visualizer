import assert from "node:assert/strict";
import test from "node:test";
import {
  RuleProblemParser,
  UnknownInputError,
  applyUserCorrections,
  buildSceneConfig,
  buildUnknownFields,
  hasRequiredBlanks,
  parseUnknownInputs,
} from "../src/problem/index.js";
import { runModelConfigSimulation } from "../src/model/simulator.js";
import { solveTargets } from "../src/problem/solve.js";

const parser = new RuleProblemParser();

/** 缺 g 的题面 */
const MISSING_G =
  "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8\\mathrm{m}，小球初速度 v_0=2\\mathrm{m/s}，不计空气阻力。求：（1）小球在空中运动的时间；（2）小球落地点到抛出点的水平距离；（3）小球落地瞬间的速度大小。";

/** 完整题面 */
const COMPLETE =
  "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8\\mathrm{m}，小球初速度 v_0=2\\mathrm{m/s}，不计空气阻力，g=10\\mathrm{m/s^2}。求：（1）小球在空中运动的时间；（2）小球落地点到抛出点的水平距离；（3）小球落地瞬间的速度大小。";

const missingIr = await parser.parse({ questionId: "P4-1", text: MISSING_G });
const completeIr = await parser.parse({ questionId: "P4-2", text: COMPLETE });

test("P4-1 缺参题面产出 missing_information 与 required 未知量", () => {
  assert.equal(missingIr.status, "missing_information");
  assert.equal(missingIr.unknowns.length, 1);
  assert.equal(missingIr.unknowns[0].field, "givens.g");
  assert.equal(missingIr.unknowns[0].importance, "required");
  console.log(`  [P4-1] status=${missingIr.status} 未知量=${missingIr.unknowns[0].field}`);
});

test("P4-2 补参表单字段由 unknowns 派生，带中文标签与默认单位", () => {
  const fields = buildUnknownFields(missingIr);
  assert.equal(fields.length, 1);
  assert.deepEqual(fields[0], {
    field: "givens.g",
    id: "g",
    label: "重力加速度",
    unit: "m/s^2",
    question: "请提供参数 g",
    required: true,
  });
  console.log(`  [P4-2] 字段：${fields[0].label} / ${fields[0].unit} / ${fields[0].question}`);
});

test("P4-3 完整题面没有补参字段", () => {
  assert.equal(completeIr.status, "ready_for_simulation");
  assert.deepEqual(buildUnknownFields(completeIr), []);
  console.log("  [P4-3] ready_for_simulation 时补参表单为空");
});

test("P4-4 表单空值判断：必填项未填时返回 true", () => {
  const fields = buildUnknownFields(missingIr);
  assert.equal(hasRequiredBlanks(fields, {}), true);
  assert.equal(hasRequiredBlanks(fields, { "givens.g": "  " }), true);
  assert.equal(hasRequiredBlanks(fields, { "givens.g": "10" }), false);
  console.log("  [P4-4] 空串/纯空格视为未填，填值后通过");
});

test("P4-5 用户输入解析为 UserCorrection，空值跳过", () => {
  const fields = buildUnknownFields(missingIr);
  const corrections = parseUnknownInputs(fields, { "givens.g": "10" });
  assert.equal(corrections.length, 1);
  assert.equal(corrections[0].field, "givens.g");
  assert.equal(corrections[0].value, 10);
  assert.equal(corrections[0].unit, "m/s^2");

  // 全空 → 空列表，不报错（允许只补一部分）
  assert.deepEqual(parseUnknownInputs(fields, {}), []);
  console.log("  [P4-5] 10 → {field:givens.g, value:10, unit:m/s^2}；空值跳过");
});

test("P4-6 非数字输入被拒绝并列出字段", () => {
  const fields = buildUnknownFields(missingIr);
  assert.throws(
    () => parseUnknownInputs(fields, { "givens.g": "十" }),
    (error: unknown) => {
      assert.ok(error instanceof UnknownInputError);
      assert.equal(error.fields.length, 1);
      assert.match(error.message, /重力加速度/);
      return true;
    },
  );
  console.log("  [P4-6] 非数字输入报 UnknownInputError，消息含字段中文名");
});

test("P4-7 补参后状态转为 ready_for_simulation 且写入 revisions", () => {
  const fields = buildUnknownFields(missingIr);
  const corrections = parseUnknownInputs(fields, { "givens.g": "10" });
  const fixed = applyUserCorrections(missingIr, corrections);

  assert.equal(fixed.status, "ready_for_simulation");
  assert.deepEqual(fixed.unknowns, []);
  assert.equal(fixed.givens.find((g) => g.id === "g")?.value, 10);
  assert.equal(fixed.revisions?.length, 1);
  assert.equal(fixed.revisions?.[0].field, "givens.g");
  assert.equal(fixed.revisions?.[0].source, "user");
  console.log(
    `  [P4-7] 补 g=10 后 status=${fixed.status}，revisions=${fixed.revisions?.length} 条`,
  );
});

test("P4-8 补参后的题面与原生题面算出完全相同的答案", () => {
  const fixed = applyUserCorrections(
    missingIr,
    parseUnknownInputs(buildUnknownFields(missingIr), { "givens.g": "10" }),
  );

  const answersOf = (ir: typeof fixed) => {
    const config = buildSceneConfig(ir);
    const result = runModelConfigSimulation(config, { dt: 0.001 });
    return solveTargets(ir, config.outputs ?? [], result).map((a) => `${a.value}${a.unit}`);
  };

  assert.deepEqual(answersOf(fixed), answersOf(completeIr));
  console.log(`  [P4-8] 补参与原生题面答案一致：${answersOf(fixed).join(" / ")}`);
});

test("P4-9 部分补参仍缺参时保持 missing_information", async () => {
  const ir = await parser.parse({
    questionId: "P4-9",
    text: "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8\\mathrm{m}，不计空气阻力。求：（1）小球在空中运动的时间。",
  });
  assert.equal(ir.status, "missing_information");

  const fields = buildUnknownFields(ir);
  assert.ok(fields.length >= 1);

  // 只补 g，v0 仍缺 → 仍不能求解
  const partial = applyUserCorrections(
    ir,
    parseUnknownInputs(fields, { "givens.g": "10" }),
  );
  assert.equal(partial.status, "missing_information");
  assert.ok(partial.unknowns.some((u) => u.field === "givens.v0"));
  console.log(
    `  [P4-9] 只补 g 后仍缺：${partial.unknowns.map((u) => u.field).join("、")}`,
  );
});
