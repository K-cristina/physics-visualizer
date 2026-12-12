import assert from "node:assert/strict";
import test from "node:test";
import {
  approximate,
  exactAdd,
  exactDecimal,
  exactDivide,
  exactFromRational,
  exactInteger,
  exactMultiply,
  exactRadical,
  exactSubtract,
  exactToNumber,
  finiteDecimalPlaces,
  isApproximate,
  makeRational,
  rationalToDecimal,
  trimTrailingZeros,
} from "../src/friction/exactValue.js";

test("EV-1 有理数统一规范化为互质分子与正分母", () => {
  assert.deepEqual(makeRational(4n, -6n), { numerator: -2n, denominator: 3n });
  assert.deepEqual(makeRational(-6n, -9n), { numerator: 2n, denominator: 3n });
  assert.deepEqual(makeRational(0n, 7n), { numerator: 0n, denominator: 1n });
  assert.throws(() => makeRational(1n, 0n), /分母不能为零/);
});

test("EV-2 有限小数来源保留精确十进制，1/3 保留为最简分数", () => {
  const decimal = exactDecimal(9.8, 6, "parameter");
  assert.equal(decimal.kind, "decimal");
  if (decimal.kind !== "decimal") return;
  assert.equal(decimal.rational.numerator, 49n);
  assert.equal(decimal.rational.denominator, 5n);
  assert.equal(trimTrailingZeros(rationalToDecimal(decimal.rational, decimal.decimalPlaces)), "9.8");

  const third = exactFromRational(makeRational(2n, 6n), "test-sample");
  assert.equal(third.kind, "rational");
  if (third.kind !== "rational") return;
  assert.deepEqual(third.rational, { numerator: 1n, denominator: 3n });
  assert.equal(finiteDecimalPlaces(third.rational), null);
});

test("EV-3 受控精确算术由参数派生，不从浮点猜值", () => {
  const mass = exactInteger(1, "parameter");
  const gravity = exactDecimal(9.8, 6, "parameter");
  const muS = exactDecimal(0.4, 6, "parameter");
  const muK = exactDecimal(0.3, 6, "parameter");
  const k = exactInteger(2, "parameter");

  const normal = exactMultiply(mass, gravity);
  const fMax = exactMultiply(normal, muS);
  const fk = exactMultiply(normal, muK);
  const tc = exactDivide(fMax, k);
  const aRight = exactDivide(exactSubtract(fMax, fk), mass);

  assert.equal(exactToNumber(normal), 9.8);
  assert.equal(exactToNumber(fMax), 3.92);
  assert.equal(exactToNumber(fk), 2.94);
  assert.equal(exactToNumber(tc), 1.96);
  assert.equal(exactToNumber(aRight), 0.98);
  assert.equal(exactToNumber(exactAdd(fMax, exactDecimal(-3.92, 6, "test-sample"))), 0);
});

test("EV-4 受控根式仅提取完全平方因子，不进入通用 CAS", () => {
  const sqrt2 = exactRadical(2n, makeRational(1n), makeRational(1n), "test-sample");
  assert.equal(sqrt2.kind, "radical");
  if (sqrt2.kind !== "radical") return;
  assert.equal(sqrt2.radicand, 2n);
  assert.deepEqual(sqrt2.coefficient, { numerator: 1n, denominator: 1n });

  const sqrt8 = exactRadical(8n, makeRational(1n), makeRational(1n), "test-sample");
  assert.equal(sqrt8.kind, "radical");
  if (sqrt8.kind !== "radical") return;
  assert.equal(sqrt8.radicand, 2n);
  assert.deepEqual(sqrt8.coefficient, { numerator: 2n, denominator: 1n });

  assert.equal(exactRadical(4n, makeRational(1n), makeRational(1n), "test-sample").kind, "integer");
  assert.throws(
    () => exactRadical(-2n, makeRational(1n), makeRational(1n), "test-sample"),
    /必须为正整数/,
  );
});

test("EV-5 approximate 与 exact 明确区分，且不参与精确算术", () => {
  const approx = approximate(3.229643, 3);
  assert.equal(approx.kind, "approximate");
  assert.equal(isApproximate(approx), true);
  assert.equal(isApproximate(exactDecimal(3.2, 1, "test-sample")), false);
  assert.throws(
    () => exactAdd(approx, exactInteger(1, "test-sample")),
    /近似值不参与精确算术/,
  );
  assert.throws(
    () => exactDivide(exactInteger(1, "test-sample"), exactInteger(0, "test-sample")),
    /零除数/,
  );
});

test("EV-6 精确值构造不修改输入，重复调用结果稳定", () => {
  const inputs = [9.8, 0.4, 0.3, 2] as const;
  const snapshot = [...inputs];
  const first = inputs.map((value) => exactDecimal(value, 6, "parameter"));
  const second = inputs.map((value) => exactDecimal(value, 6, "parameter"));
  assert.deepEqual(first, second);
  assert.deepEqual(inputs, snapshot);
});
