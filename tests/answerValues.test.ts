/**
 * 答案值类型化契约：number / boolean / symbolic / vector + formatter registry。
 * 数值答案的 value 仍是 number，既有算式与 golden 消费点不变。
 */
import assert from "node:assert/strict";
import test from "node:test";
import type { ModelOutputDef, ModelSimulationResult } from "../src/model/types.js";
import {
  answerValueKind,
  castAnswerValue,
  isSymbolicValue,
  isVectorValue,
} from "../src/problem/answerValue.js";
import {
  formatterFor,
  registerAnswerFormatter,
  registeredAnswerValueKinds,
} from "../src/problem/answerFormatters.js";
import { formatAnswers, type AnswerFormat } from "../src/problem/answerFormat.js";
import { solveTargets } from "../src/problem/solve.js";
import type { ProblemIR } from "../src/problem/types.js";

const FORMAT: AnswerFormat = {
  significantDigits: 2,
  source: "inferred",
  note: "测试格式",
};

test("AV-1 答案值种类可判别，cast 由输出声明显式给出", () => {
  assert.equal(answerValueKind(10 / 3), "number");
  assert.equal(answerValueKind(false), "boolean");
  assert.equal(answerValueKind({ text: "√(2h/g)" }), "symbolic");
  assert.equal(answerValueKind({ x: 3, y: 4 }), "vector");
  assert.ok(isSymbolicValue({ text: "x" }));
  assert.ok(isVectorValue({ x: 1, y: 2 }));

  assert.equal(castAnswerValue(1, "boolean"), true);
  assert.equal(castAnswerValue(0, "boolean"), false);
  assert.deepEqual(castAnswerValue(0.4, "symbolic", "√(2h/g)"), {
    text: "√(2h/g)",
    meaning: "由仿真值 0.4 标注",
  });
  assert.deepEqual(castAnswerValue(5, "vector"), { x: 5, y: 0 });
  assert.equal(castAnswerValue(0.4, undefined), 0.4);
});

test("AV-2 formatter registry 覆盖四种值且拒绝重复注册", () => {
  assert.deepEqual(registeredAnswerValueKinds().sort(), [
    "boolean",
    "number",
    "symbolic",
    "vector",
  ]);
  for (const kind of ["number", "boolean", "symbolic", "vector"] as const) {
    assert.ok(formatterFor(kind), `${kind} 必须有 formatter`);
  }
  assert.throws(
    () =>
      registerAnswerFormatter({
        kind: "number",
        format: () => {
          throw new Error("不应被调用");
        },
      }),
    /已注册/,
  );
});

test("AV-3 formatAnswers 按值类型分派，数值答案保留精确形式", () => {
  const formatted = formatAnswers(
    [
      { id: "n", label: "加速度", value: 10 / 3, unit: "m/s^2", basis: "末帧" },
      { id: "b", label: "相对滑动", value: 1, unit: "boolean", basis: "末帧", typed: true },
      {
        id: "s",
        label: "飞行时间",
        value: 0.4,
        unit: "s",
        basis: "末帧",
        typed: { text: "√(2h/g)" },
      },
      { id: "v", label: "速度", value: 5, unit: "m/s", basis: "末帧", typed: { x: 3, y: 4 } },
    ],
    FORMAT,
  );
  const text = new Map(formatted.map((item) => [item.id, item.formatted.text]));
  assert.equal(text.get("n"), "= 10/3 m/s^2");
  assert.equal(text.get("b"), "= 是");
  assert.equal(text.get("s"), "= √(2h/g) s");
  assert.equal(text.get("v"), "= (3, 4) m/s");
});

test("AV-4 solveTargets 按输出声明产出布尔与符号答案并正确展示", () => {
  const body = {
    id: "probe",
    mass: 1,
    position: { x: 0, y: 0 },
    velocity: { x: 0, y: 0 },
    acceleration: { x: 0, y: 0 },
  };
  const result: ModelSimulationResult = {
    frames: [
      {
        time: 0,
        body,
        stageId: "s",
        q: { t: 0.4 },
        activeConstraints: [],
        forces: {},
        scalars: { staticOk: 0 },
      },
    ],
    events: [],
    meta: { dt: 0.001, duration: 0, solver: "test", tolerance: {} },
  };
  const outputs: ModelOutputDef[] = [
    {
      id: "slip",
      label: "是否相对滑动",
      unit: "boolean",
      source: { kind: "scalar", key: "staticOk", cast: "boolean" },
    },
    {
      id: "formula",
      label: "飞行时间",
      unit: "s",
      source: { kind: "state_q", key: "t", cast: "symbolic", symbolic: "√(2h/g)" },
    },
  ];
  const ir = {
    frame: { origin: { x: 0, y: 0 } },
    targets: [
      { id: "slip", label: "是否相对滑动", unit: "boolean" },
      { id: "formula", label: "飞行时间", unit: "s" },
    ],
  } as ProblemIR;

  const answers = solveTargets(ir, outputs, result);
  assert.equal(answers[0].typed, false);
  assert.equal(answers[0].value, 0, "数值兼容字段仍保留原始仿真值");
  assert.deepEqual(answers[1].typed, { text: "√(2h/g)", meaning: "由仿真值 0.4 标注" });

  const formatted = formatAnswers(answers, FORMAT);
  assert.equal(formatted[0].formatted.text, "= 否");
  assert.equal(formatted[1].formatted.text, "= √(2h/g) s");
});
