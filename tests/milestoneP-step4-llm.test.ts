import assert from "node:assert/strict";
import test from "node:test";
import {
  LlmProblemParser,
  ParserChain,
  ProblemParseError,
  RuleProblemParser,
  buildSystemPrompt,
  extractJsonObject,
  toExtraction,
} from "../src/problem/index.js";
import { buildSceneConfig } from "../src/problem/builder.js";
import { solveTargets } from "../src/problem/solve.js";
import { runModelConfigSimulation } from "../src/model/simulator.js";

const TEXT =
  "一小球从桌面边缘水平抛出，桌面离地高度 h=0.8\\mathrm{m}，小球初速度 v_0=2\\mathrm{m/s}，不计空气阻力，g=10\\mathrm{m/s^2}。求：（1）小球在空中运动的时间；（2）小球落地点到抛出点的水平距离；（3）小球落地瞬间的速度大小。";

/** 一份合规的模型输出（用 cm 原文，检验单位换算） */
const GOOD_PAYLOAD = {
  scenarioKind: "projectile.horizontal_launch",
  givens: [
    { id: "h", label: "桌面离地高度", value: 0.8, unit: "m", rawValue: 80, rawUnit: "cm", sourceText: "h=0.8m" },
    { id: "v0", label: "小球初速度", value: 2, unit: "m/s", sourceText: "v0=2m/s" },
    { id: "g", label: "重力加速度", value: 10, unit: "m/s^2", sourceText: "g=10m/s^2" },
  ],
  targets: [{ id: "flight_time" }, { id: "horizontal_range" }, { id: "impact_speed" }],
  assumptions: [{ field: "no_air_resistance", value: true, reason: "题面称不计空气阻力" }],
  confidence: 0.95,
  evidence: ["水平抛出"],
  warnings: [],
};

function parserReturning(content: unknown): LlmProblemParser {
  return new LlmProblemParser({
    transport: async () => (typeof content === "string" ? content : JSON.stringify(content)),
  });
}

test("P4-10 抠 JSON：容忍代码围栏、前后解释文字与嵌套花括号", () => {
  const plain = extractJsonObject('{"a":1}');
  assert.deepEqual(plain, { a: 1 });

  const fenced = extractJsonObject('```json\n{"a":2}\n```');
  assert.deepEqual(fenced, { a: 2 });

  const chatty = extractJsonObject('好的，结果如下：\n{"a":{"b":3}}\n希望有帮助');
  assert.deepEqual(chatty, { a: { b: 3 } });

  // 字符串里出现花括号不能破坏配对
  const tricky = extractJsonObject('{"text":"含 } 和 { 的字符串"}');
  assert.deepEqual(tricky, { text: "含 } 和 { 的字符串" });

  console.log("  [P4-10] 围栏/闲聊/嵌套/字符串内花括号均能正确抠出 JSON");
});

test("P4-11 模型输出非法 JSON 或缺少 JSON 时报 parse_failed", () => {
  assert.throws(
    () => extractJsonObject("抱歉，我无法完成"),
    (e: unknown) => e instanceof ProblemParseError && e.reason === "parse_failed",
  );
  assert.throws(
    () => extractJsonObject('{"a":1'),
    (e: unknown) => e instanceof ProblemParseError && e.reason === "parse_failed",
  );
  console.log("  [P4-11] 无 JSON / JSON 不完整 → parse_failed");
});

test("P4-12 LLM 解析产出与规则版一致的 ProblemIR", async () => {
  const llm = parserReturning(GOOD_PAYLOAD);
  const fromLlm = await llm.parse({ questionId: "P4-12", text: TEXT });
  const fromRule = await new RuleProblemParser().parse({ questionId: "P4-12", text: TEXT });

  assert.equal(fromLlm.status, "ready_for_simulation");
  assert.equal(fromLlm.scenario.kind, fromRule.scenario.kind);
  assert.deepEqual(
    fromLlm.givens.map((g) => `${g.id}=${g.value}${g.unit}`),
    fromRule.givens.map((g) => `${g.id}=${g.value}${g.unit}`),
  );
  assert.deepEqual(
    fromLlm.targets.map((t) => t.id),
    fromRule.targets.map((t) => t.id),
  );
  assert.equal(fromLlm.parseMeta.parser, "llm");

  console.log(
    `  [P4-12] LLM 版 status=${fromLlm.status}，参数 ${fromLlm.givens.length} 个，问项 ${fromLlm.targets.length} 个，与规则版一致`,
  );
});

test("P4-13 原文单位走确定性换算：80cm → 0.8m，且保留 rawValue", async () => {
  const ir = await parserReturning(GOOD_PAYLOAD).parse({ questionId: "P4-13", text: TEXT });
  const h = ir.givens.find((g) => g.id === "h")!;

  assert.equal(h.value, 0.8);
  assert.equal(h.unit, "m");
  assert.equal(h.rawValue, 80);
  assert.equal(h.rawUnit, "cm");
  console.log(`  [P4-13] h: rawValue=${h.rawValue}${h.rawUnit} → value=${h.value}${h.unit}`);
});

test("P4-14 LLM 结果能直接跑出与规则版相同的答案", async () => {
  const ir = await parserReturning(GOOD_PAYLOAD).parse({ questionId: "P4-14", text: TEXT });

  const answersOf = (input: typeof ir) => {
    const config = buildSceneConfig(input);
    const result = runModelConfigSimulation(config, { dt: 0.001 });
    return solveTargets(input, config.outputs ?? [], result).map(
      (a) => `${a.id}=${a.value.toFixed(6)}${a.unit}`,
    );
  };

  const fromRule = await new RuleProblemParser().parse({ questionId: "P4-14", text: TEXT });
  assert.deepEqual(answersOf(ir), answersOf(fromRule));
  console.log(`  [P4-14] 答案一致：${answersOf(ir).join(" / ")}`);
});

test("P4-15 不支持的场景报 unsupported_scenario", async () => {
  await assert.rejects(
    () =>
      parserReturning({
        ...GOOD_PAYLOAD,
        scenarioKind: "incline.not_registered",
      }).parse({ questionId: "P4-15", text: TEXT }),
    (e: unknown) => e instanceof ProblemParseError && e.reason === "unsupported_scenario",
  );
  console.log("  [P4-15] 未知场景 → unsupported_scenario");
});

test("P4-16 模型编造问项 id 时报 parse_failed（不让下游拿到不认识的 target）", async () => {
  await assert.rejects(
    () =>
      parserReturning({
        ...GOOD_PAYLOAD,
        targets: [{ id: "max_height" }],
      }).parse({ questionId: "P4-16", text: TEXT }),
    (e: unknown) => e instanceof ProblemParseError && e.reason === "parse_failed",
  );
  console.log("  [P4-16] 词表外的 target id → parse_failed");
});

test("P4-17 模型没抽到已知量时报 no_parameters", async () => {
  await assert.rejects(
    () => parserReturning({ ...GOOD_PAYLOAD, givens: [] }).parse({ questionId: "P4-17", text: TEXT }),
    (e: unknown) => e instanceof ProblemParseError && e.reason === "no_parameters",
  );
  console.log("  [P4-17] givens 为空 → no_parameters");
});

test("P4-18 模型漏抽 g 时不兜默认值，仍走 missing_information", async () => {
  const ir = await parserReturning({
    ...GOOD_PAYLOAD,
    givens: GOOD_PAYLOAD.givens.filter((g) => g.id !== "g"),
  }).parse({ questionId: "P4-18", text: TEXT });

  assert.equal(ir.status, "missing_information");
  assert.ok(ir.unknowns.some((u) => u.field === "givens.g"));
  console.log(`  [P4-18] 漏抽 g → status=${ir.status}，未知量=${ir.unknowns.map((u) => u.field).join("、")}`);
});

test("P4-19 回退链：AI 失败自动落到规则版，并记录尝试原因", async () => {
  const chain = new ParserChain([
    parserReturning("抱歉，我无法完成"),
    new RuleProblemParser(),
  ]);
  const outcome = await chain.parseWithReport({ questionId: "P4-19", text: TEXT });

  assert.equal(outcome.used, "rule");
  assert.equal(outcome.ir.parseMeta.parser, "rule");
  assert.equal(outcome.attempts.length, 2);
  assert.equal(outcome.attempts[0].ok, false);
  assert.equal(outcome.attempts[0].reason, "parse_failed");
  assert.equal(outcome.attempts[1].ok, true);
  console.log(
    `  [P4-19] 尝试序列：${outcome.attempts.map((a) => `${a.parser}:${a.ok ? "ok" : a.reason}`).join(" → ")}`,
  );
});

test("P4-20 回退链：AI 成功时不触发规则版", async () => {
  let ruleCalls = 0;
  const rule = new RuleProblemParser();
  const countingRule = {
    kind: "rule" as const,
    parse: (request: Parameters<typeof rule.parse>[0]) => {
      ruleCalls += 1;
      return rule.parse(request);
    },
  };

  const chain = new ParserChain([parserReturning(GOOD_PAYLOAD), countingRule]);
  const outcome = await chain.parseWithReport({ questionId: "P4-20", text: TEXT });

  assert.equal(outcome.used, "llm");
  assert.equal(ruleCalls, 0);
  assert.equal(outcome.attempts.length, 1);
  console.log("  [P4-20] AI 成功，规则版未被调用");
});

test("P4-21 全链失败时报 parse_failed 并汇总原因", async () => {
  const chain = new ParserChain([
    parserReturning("无 JSON"),
    new RuleProblemParser(),
  ]);
  await assert.rejects(
    () => chain.parse({ questionId: "P4-21", text: "与抛体无关的题面" }),
    (e: unknown) => e instanceof ProblemParseError && e.reason === "parse_failed",
  );
  console.log("  [P4-21] 两个解析器都失败 → parse_failed");
});

test("P4-22 系统提示词包含场景、必抽已知量与问项词表", () => {
  const prompt = buildSystemPrompt();
  assert.match(prompt, /projectile\.horizontal_launch/);
  for (const id of ["h", "v0", "g"]) assert.match(prompt, new RegExp(`\\b${id}\\b`));
  for (const id of ["flight_time", "horizontal_range", "impact_speed"]) {
    assert.match(prompt, new RegExp(id));
  }
  // 必须明确要求"不要猜默认值"
  assert.match(prompt, /不要猜默认值/);
  console.log(`  [P4-22] 提示词 ${prompt.length} 字符，含场景/已知量/问项词表`);
});

test("P4-23 toExtraction 对非法 confidence 做夹紧，缺省问项进 warnings", () => {
  const extraction = toExtraction(
    { ...GOOD_PAYLOAD, confidence: 7, targets: [] },
    TEXT,
  );
  assert.equal(extraction.confidence, 1);
  assert.ok(extraction.warnings.some((w) => w.includes("问项")));
  console.log(`  [P4-23] confidence 7 → ${extraction.confidence}；warnings=${extraction.warnings.join("、")}`);
});
