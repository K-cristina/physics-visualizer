/**
 * 受控精确值模型（P2-004-003）。
 *
 * 边界：
 * - 只描述 explicit parameter / symbolic derivation / analytic reading 的精确值；
 * - approximate 明确标记来源，不把浮点近似伪装成精确分数或根式；
 * - radical 仅支持整数平方根的受控化简，不做通用 CAS；
 * - 所有有理数规范化为互质分子与正分母。
 */
export type ExactSource =
  | "parameter"
  | "derived-symbolic"
  | "analytic-reading"
  | "solver-approximate"
  | "test-sample";

export interface Rational {
  readonly numerator: bigint;
  readonly denominator: bigint;
}

export type ExactValue =
  | { readonly kind: "integer"; readonly value: bigint; readonly source: ExactSource }
  | { readonly kind: "rational"; readonly rational: Rational; readonly source: ExactSource }
  | {
      readonly kind: "radical";
      readonly coefficient: Rational;
      readonly radicand: bigint;
      readonly source: ExactSource;
    }
  | {
      readonly kind: "decimal";
      readonly rational: Rational;
      readonly decimalPlaces: number;
      readonly source: ExactSource;
    }
  | {
      readonly kind: "approximate";
      readonly value: number;
      readonly decimalPlaces: number;
      readonly source: ExactSource;
    };

const MAX_EXACT_DECIMAL_PLACES = 6;

function toBigInt(value: bigint | number): bigint {
  if (typeof value === "bigint") return value;
  if (!Number.isSafeInteger(value)) {
    throw new Error("整数参数超出安全整数范围");
  }
  return BigInt(value);
}

function absolute(value: bigint): bigint {
  return value < 0n ? -value : value;
}

function gcd(a: bigint, b: bigint): bigint {
  let x = absolute(a);
  let y = absolute(b);
  while (y !== 0n) {
    const remainder = x % y;
    x = y;
    y = remainder;
  }
  return x === 0n ? 1n : x;
}

export function makeRational(
  numerator: bigint | number,
  denominator: bigint | number = 1,
): Rational {
  const n = toBigInt(numerator);
  const d = toBigInt(denominator);
  if (d === 0n) throw new Error("分母不能为零");
  const sign = d < 0n ? -1n : 1n;
  const divisor = gcd(n, d);
  return {
    numerator: (n / divisor) * sign,
    denominator: absolute(d / divisor),
  };
}

function rationalAdd(a: Rational, b: Rational): Rational {
  return makeRational(
    a.numerator * b.denominator + b.numerator * a.denominator,
    a.denominator * b.denominator,
  );
}

function rationalSubtract(a: Rational, b: Rational): Rational {
  return makeRational(
    a.numerator * b.denominator - b.numerator * a.denominator,
    a.denominator * b.denominator,
  );
}

function rationalMultiply(a: Rational, b: Rational): Rational {
  return makeRational(a.numerator * b.numerator, a.denominator * b.denominator);
}

function rationalDivide(a: Rational, b: Rational): Rational {
  if (b.numerator === 0n) throw new Error("精确值除法不允许零除数");
  return makeRational(a.numerator * b.denominator, a.denominator * b.numerator);
}

/** 分母只含 2/5 因子时为有限十进制；返回达到精确表示所需的小数位。 */
export function finiteDecimalPlaces(value: Rational): number | null {
  let denominator = value.denominator;
  let twos = 0;
  let fives = 0;
  while (denominator % 2n === 0n) {
    denominator /= 2n;
    twos += 1;
  }
  while (denominator % 5n === 0n) {
    denominator /= 5n;
    fives += 1;
  }
  if (denominator !== 1n) return null;
  return Math.max(twos, fives);
}

export function rationalToDecimal(value: Rational, places: number): string {
  const scale = 10n ** BigInt(places);
  if (scale % value.denominator !== 0n) {
    throw new Error("该有理数不能用指定小数位精确表示");
  }
  const scaled = (value.numerator * scale) / value.denominator;
  const sign = scaled < 0n ? "-" : "";
  const digits = absolute(scaled).toString().padStart(places + 1, "0");
  if (places === 0) return `${sign}${digits}`;
  const integerPart = digits.slice(0, -places);
  const fractionPart = digits.slice(-places);
  return `${sign}${integerPart}.${fractionPart}`;
}

export function trimTrailingZeros(text: string): string {
  if (!text.includes(".")) return text === "-0" ? "0" : text;
  const trimmed = text.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  return trimmed === "-0" ? "0" : trimmed;
}

function rationalFromDecimalText(text: string): Rational {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) throw new Error(`无法解析十进制字面量 ${text}`);
  const sign = match[1] === "-" ? -1n : 1n;
  const integer = BigInt(match[2]);
  const fraction = match[3] ?? "";
  const denominator = 10n ** BigInt(fraction.length);
  const numerator = integer * denominator + BigInt(fraction || "0");
  return makeRational(sign * numerator, denominator);
}

/** 由已知有限十进制输入构造精确值；places 是来源精度上界，不是补零输出精度。 */
export function exactDecimal(
  value: number,
  places: number,
  source: ExactSource,
): ExactValue {
  if (!Number.isFinite(value)) throw new Error("精确有限小数必须是有限数");
  if (!Number.isInteger(places) || places < 0 || places > MAX_EXACT_DECIMAL_PLACES) {
    throw new Error("精确小数位必须在 0–6 之间");
  }
  const text = value.toFixed(places);
  if (Math.abs(Number(text) - value) > 1e-12) {
    throw new Error("输入值与声明的来源精度不一致");
  }
  return {
    kind: "decimal",
    rational: rationalFromDecimalText(text),
    decimalPlaces: places,
    source,
  };
}

export function exactInteger(value: number | bigint, source: ExactSource): ExactValue {
  return { kind: "integer", value: toBigInt(value), source };
}

/** 由受控有理数构造精确值：可整除为有限小数时优先显示小数，否则保留最简分数。 */
export function exactFromRational(
  value: Rational,
  source: ExactSource,
  maxPlaces = MAX_EXACT_DECIMAL_PLACES,
): ExactValue {
  const normalized = makeRational(value.numerator, value.denominator);
  if (normalized.denominator === 1n) {
    return { kind: "integer", value: normalized.numerator, source };
  }
  const places = finiteDecimalPlaces(normalized);
  if (places !== null && places <= maxPlaces) {
    return { kind: "decimal", rational: normalized, decimalPlaces: places, source };
  }
  return { kind: "rational", rational: normalized, source };
}

/** 近似值必须显式标记；仅用于 solver 读数等无法证明精确形式的数据。 */
export function approximate(
  value: number,
  decimalPlaces: number,
  source: ExactSource = "solver-approximate",
): ExactValue {
  if (!Number.isFinite(value)) throw new Error("近似值必须是有限数");
  return { kind: "approximate", value, decimalPlaces, source };
}

export function exactToRational(value: ExactValue): Rational {
  switch (value.kind) {
    case "integer":
      return makeRational(value.value, 1n);
    case "rational":
    case "decimal":
      return makeRational(value.rational.numerator, value.rational.denominator);
    case "approximate":
      throw new Error("近似值不参与精确算术");
    case "radical":
      throw new Error("受控根式不参与四则精确算术");
  }
}

export function exactAdd(
  a: ExactValue,
  b: ExactValue,
  source: ExactSource = "derived-symbolic",
): ExactValue {
  return exactFromRational(rationalAdd(exactToRational(a), exactToRational(b)), source);
}

export function exactSubtract(
  a: ExactValue,
  b: ExactValue,
  source: ExactSource = "derived-symbolic",
): ExactValue {
  return exactFromRational(rationalSubtract(exactToRational(a), exactToRational(b)), source);
}

export function exactMultiply(
  a: ExactValue,
  b: ExactValue,
  source: ExactSource = "derived-symbolic",
): ExactValue {
  return exactFromRational(rationalMultiply(exactToRational(a), exactToRational(b)), source);
}

export function exactDivide(
  a: ExactValue,
  b: ExactValue,
  source: ExactSource = "derived-symbolic",
): ExactValue {
  return exactFromRational(rationalDivide(exactToRational(a), exactToRational(b)), source);
}

/**
 * 受控平方根构造：只把 radicand 的完全平方因子提取到系数，不解析任意表达式。
 * radicand 必须是正整数；coefficient/divisor 为有理数。
 */
export function exactRadical(
  radicand: bigint | number,
  coefficient: Rational,
  divisor: Rational,
  source: ExactSource,
): ExactValue {
  let remaining = toBigInt(radicand);
  if (remaining <= 0n) throw new Error("受控根式的被开方数必须为正整数");
  let outside = 1n;
  for (let factor = 2n; factor * factor <= remaining; factor += 1n) {
    while (remaining % (factor * factor) === 0n) {
      outside *= factor;
      remaining /= factor * factor;
    }
  }
  if (remaining === 1n) {
    return exactFromRational(
      rationalDivide(rationalMultiply(coefficient, makeRational(outside, 1n)), divisor),
      source,
    );
  }
  const combined = rationalDivide(
    rationalMultiply(coefficient, makeRational(outside, 1n)),
    divisor,
  );
  return { kind: "radical", coefficient: combined, radicand: remaining, source };
}

export function exactToNumber(value: ExactValue): number {
  switch (value.kind) {
    case "integer":
      return Number(value.value);
    case "rational":
    case "decimal":
      return Number(value.rational.numerator) / Number(value.rational.denominator);
    case "radical":
      return (
        (Number(value.coefficient.numerator) / Number(value.coefficient.denominator)) *
        Math.sqrt(Number(value.radicand))
      );
    case "approximate":
      return value.value;
  }
}

export function isApproximate(value: ExactValue): boolean {
  return value.kind === "approximate";
}
