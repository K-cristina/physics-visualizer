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

export interface ExactFormOptions {
  /** 相对容差。默认 1e-10（纯数学值）；数值积分产物需放宽到 1e-6 */
  relativeTolerance?: number;
  /** 连分数分母上限，避免 355/113 这类无意义逼近 */
  maxDenominator?: number;
  /** 根式被开方数与系数的"整齐度"上限 */
  maxRadicand?: number;
  /**
   * 最终结果（分式/根式的系数分母）上限。
   * 宽松容差下必须收紧，否则 2.9920066 会被认成 374/125 这种无意义分式。
   */
  maxResultDenominator?: number;
}

/**
 * 数值积分产物专用预设。
 *
 * 引擎用 RK4 + 二分定位事件，但在"直线与圆相切"这类退化构型下，
 * 事件条件是二阶平坦的（残差 ~ δ²），事件时刻只能精确到 1e-6 量级。
 * 因此识别容差放宽到 1e-6，同时收紧分母与根式上限，
 * 保证只认出"整齐"的解析解（如 4√5/7），不会编造 374/125 这种逼近。
 */
export const NUMERIC_EXACT_OPTIONS: ExactFormOptions = {
  relativeTolerance: 1e-6,
  maxDenominator: 64,
  maxRadicand: 100,
  maxResultDenominator: 24,
};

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

/**
 * 若 value 是有限小数则返回其最简写法。
 *
 * 判定要求误差落在**末位的 1%** 以内，而不只是相对容差内：
 * 4 位小数的网格间距是 1e-4，若只按 1e-6 相对容差判定，
 * 11.9932 这种"恰好接近某个 4 位小数"的值会被误判为除得尽。
 * 加末位约束后，只有真正精确到末位的值才算有限小数。
 */
function asFiniteDecimal(value: number, tolerance: number): string | null {
  for (let places = 0; places <= MAX_DECIMAL_PLACES; places += 1) {
    const grid = 10 ** -places;
    const rounded = Math.round(value / grid) * grid;
    const allowed = Math.min(
      tolerance * Math.max(1, Math.abs(value)),
      0.01 * grid,
    );
    if (Math.abs(value - rounded) <= allowed) {
      let text = rounded.toFixed(places);
      if (text.includes(".")) text = text.replace(/\.?0+$/, "");
      return text === "-0" ? "0" : text;
    }
  }
  return null;
}

/**
 * 求有理逼近 p/q，返回**分母最小**的那个解（最"整齐"的写法）。
 *
 * 不用连分数：连分数只给"最佳逼近"序列，带误差的实测值会让序列在到达
 * 某个具体分母（如 40817/100）之前就跳到分母很大的收敛子，从而漏解。
 * 按分母从 1 递增直接搜索能稳定拿到最小分母解，且上限只有几百，开销可忽略。
 *
 * 注意：容差越松、"最小分母"越容易撞上伪解（如 408.17 被认成 19184/47）。
 * 因此宽松模式必须同时收紧 maxDenominator 与 maxResultDenominator。
 */
export function rationalize(
  value: number,
  maxDenominator = MAX_DENOMINATOR,
  tolerance = TOLERANCE,
): { p: number; q: number } | null {
  if (!Number.isFinite(value)) return null;

  const sign = value < 0 ? -1 : 1;
  const target = Math.abs(value);
  if (target === 0) return { p: 0, q: 1 };

  const scale = Math.max(1, target);
  for (let q = 1; q <= maxDenominator; q += 1) {
    const scaled = target * q;
    const p = Math.round(scaled);
    if (Math.abs(scaled - p) <= tolerance * scale * q) {
      return { p: sign * p, q };
    }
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
export function toExactForm(
  value: number,
  options: ExactFormOptions = {},
): ExactForm | null {
  if (!Number.isFinite(value)) return null;

  const abs = Math.abs(value);
  if (abs > 1e6) return null;

  const inner = toExactFormPositive(abs, options);
  if (!inner) return null;

  // 负号在最后统一补，避免 "-0" 和根式丢符号
  if (value < 0 && inner.text !== "0") {
    return { kind: inner.kind, text: `-${inner.text}` };
  }
  return inner;
}

function toExactFormPositive(
  value: number,
  options: ExactFormOptions,
): ExactForm | null {
  if (value === 0) return { kind: "decimal", text: "0" };

  const tolerance = options.relativeTolerance ?? TOLERANCE;
  const maxDenominator = options.maxDenominator ?? MAX_DENOMINATOR;
  const maxRadicand = options.maxRadicand ?? MAX_RADICAND;
  const maxResultDenominator = options.maxResultDenominator ?? Number.POSITIVE_INFINITY;

  // 1. 有限小数优先：0.4 应写 0.4，不写 2/5
  const decimal = asFiniteDecimal(value, tolerance);
  if (decimal !== null) return { kind: "decimal", text: decimal };

  // 2. 平方后是有理数 → value = √(p/q)，化简根式
  const squared = rationalize(value * value, maxDenominator, tolerance);
  if (squared && squared.p > 0) {
    const { outside, inside } = simplifyRadical(squared.p * squared.q);
    // 根式必须"整齐"，否则宁可退回小数
    if (inside <= maxRadicand && outside <= maxRadicand) {
      if (inside === 1) {
        // 根号开得尽，结果是分式
        const text = fractionText(outside, squared.q);
        if (Math.abs(squared.q) <= maxResultDenominator) {
          return { kind: "fraction", text };
        }
      } else {
        const divisor = gcd(outside, squared.q);
        const coeff = outside / divisor;
        const den = squared.q / divisor;
        const root = `√${inside}`;
        if (den === 1) {
          return { kind: "radical", text: coeff === 1 ? root : `${coeff}${root}` };
        }
        if (den <= maxResultDenominator) {
          const numerator = coeff === 1 ? root : `${coeff}${root}`;
          return { kind: "radical", text: `${numerator}/${den}` };
        }
      }
    }
  }

  // 3. 本身就是有理数 → 最简分式
  const rational = rationalize(value, maxDenominator, tolerance);
  if (rational) {
    const text = fractionText(rational.p, rational.q);
    const denominator = Math.abs(rational.q / gcd(rational.p, rational.q));
    if (denominator <= maxResultDenominator) {
      return { kind: "fraction", text };
    }
  }

  return null;
}
