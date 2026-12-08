/**
 * 精确形式识别
 *
 * 高考物理要求：除得尽的用小数，除不尽的用最简分式或最简根式，
 * 不要算成小数。例如：
 *   √20  → 2√5
 *   10/3 → 10/3（不写 3.3）
 *   0.4  → 0.4（除得尽，保留小数）
 *
 * 判定顺序：有限小数 → 有理数的平方根（化简根式）→ 有理分式 → 无法精确表达。
 */

export type ExactKind = "decimal" | "fraction" | "radical";

export interface ExactForm {
  kind: ExactKind;
  /** 用于显示的文本，如 "0.4"、"10/3"、"2√5"、"-√3/2" */
  text: string;
}

/**
 * 有限小数最多接受的小数位。
 * 超过 4 位基本是浮点截断，不是真实的"除得尽"，应继续尝试根式/分式。
 */
const MAX_DECIMAL_PLACES = 4;
/** 分式分母上限，避免出现 355/113 这类无意义逼近 */
const MAX_DENOMINATOR = 400;
/** 根式必须足够"整齐"：被开方数与系数上限 */
const MAX_RADICAND = 1000;
/** 相对容差 */
const TOLERANCE = 1e-10;

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y > 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

/** 若 value 是有限小数则返回其最简写法 */
function asFiniteDecimal(value: number): string | null {
  for (let places = 0; places <= MAX_DECIMAL_PLACES; places += 1) {
    const scaled = value * 10 ** places;
    const rounded = Math.round(scaled);
    if (Math.abs(scaled - rounded) <= TOLERANCE * Math.max(1, Math.abs(scaled))) {
      let text = (rounded / 10 ** places).toFixed(places);
      if (text.includes(".")) text = text.replace(/\.?0+$/, "");
      return text === "-0" ? "0" : text;
    }
  }
  return null;
}

/**
 * 连分数求有理逼近 p/q。
 * 找不到（如 √20 这类无理数）返回 null。
 */
export function rationalize(
  value: number,
  maxDenominator = MAX_DENOMINATOR,
): { p: number; q: number } | null {
  if (!Number.isFinite(value)) return null;

  const sign = value < 0 ? -1 : 1;
  const target = Math.abs(value);
  if (target === 0) return { p: 0, q: 1 };

  let h0 = 0;
  let h1 = 1;
  let k0 = 1;
  let k1 = 0;
  let v = target;

  for (let i = 0; i < 64; i += 1) {
    const a = Math.floor(v);
    const h2 = a * h1 + h0;
    const k2 = a * k1 + k0;

    h0 = h1;
    h1 = h2;
    k0 = k1;
    k1 = k2;

    if (k1 > maxDenominator) return null;
    if (Math.abs(h1 / k1 - target) <= TOLERANCE * Math.max(1, target)) {
      return { p: sign * h1, q: k1 };
    }

    const frac = v - a;
    if (frac < 1e-13) break;
    v = 1 / frac;
  }

  return null;
}

/** 把 n 分解成 k²·m，m 无平方因子 */
export function simplifyRadical(n: number): { outside: number; inside: number } {
  let outside = 1;
  let inside = Math.abs(Math.round(n));
  for (let i = 2; i * i <= inside; i += 1) {
    while (inside % (i * i) === 0) {
      inside /= i * i;
      outside *= i;
    }
  }
  return { outside, inside };
}

function fractionText(p: number, q: number): string {
  const divisor = gcd(p, q);
  const num = p / divisor;
  const den = q / divisor;
  if (den === 1) return `${num}`;
  return `${num}/${den}`;
}

/**
 * 识别 value 的精确形式。
 * 只处理"整齐"的数：范围限制在 1e-6 ~ 1e6，避免把测量噪声当成根式。
 */
export function toExactForm(value: number): ExactForm | null {
  if (!Number.isFinite(value)) return null;

  const abs = Math.abs(value);
  if (abs > 1e6) return null;

  const inner = toExactFormPositive(abs);
  if (!inner) return null;

  // 负号在最后统一补，避免 "-0" 和根式丢符号
  if (value < 0 && inner.text !== "0") {
    return { kind: inner.kind, text: `-${inner.text}` };
  }
  return inner;
}

function toExactFormPositive(value: number): ExactForm | null {
  if (value === 0) return { kind: "decimal", text: "0" };

  // 1. 有限小数优先：0.4 应写 0.4，不写 2/5
  const decimal = asFiniteDecimal(value);
  if (decimal !== null) return { kind: "decimal", text: decimal };

  // 2. 平方后是有理数 → value = √(p/q)，化简根式
  const squared = rationalize(value * value);
  if (squared && squared.p > 0) {
    const { outside, inside } = simplifyRadical(squared.p * squared.q);
    // 根式必须"整齐"，否则宁可退回小数
    if (inside <= MAX_RADICAND && outside <= MAX_RADICAND) {
      if (inside === 1) {
        // 根号开得尽，结果是分式
        return { kind: "fraction", text: fractionText(outside, squared.q) };
      }
      const divisor = gcd(outside, squared.q);
      const coeff = outside / divisor;
      const den = squared.q / divisor;
      const root = `√${inside}`;
      if (den === 1) {
        return { kind: "radical", text: coeff === 1 ? root : `${coeff}${root}` };
      }
      const numerator = coeff === 1 ? root : `${coeff}${root}`;
      return { kind: "radical", text: `${numerator}/${den}` };
    }
  }

  // 3. 本身就是有理数 → 最简分式
  const rational = rationalize(value);
  if (rational) {
    return { kind: "fraction", text: fractionText(rational.p, rational.q) };
  }

  return null;
}
