/**
 * Golden 数值比较工具（Batch 0 漂移处置方案 B）。
 *
 * 背景：Canonical SHA 对 JSON.stringify 后的字节逐位敏感。PHYS-001 基线在
 * macOS 生成，当前环境为 Windows / Node v22；圆弧阶段的 Math.cos/sin/atan2
 * 与 RK4 迭代在不同 libm/V8 实现上产生 1~128 ULP 差异（最大绝对误差
 * 3.55e-15），导致 SHA 漂移但物理结果一致。
 *
 * 本工具按字段递归做数值容差比较，容差取基线自带的
 * tolerances.goldenNumericEpsilon。Canonical SHA 仍由调用方计算并记录，
 * 但不作为 pass/fail 条件。
 *
 * 非有限值与特殊值的显式规则（B0-REVIEW-01, 2026-12-10）：
 * - NaN 与任何值都不相等，包括 NaN 与 NaN：Golden 数据中出现 NaN 一律视为缺陷，
 *   不允许因为两侧同时为 NaN 而放行。
 * - Infinity 只与同符号的 Infinity 相等；Infinity 与 -Infinity、Infinity 与
 *   有限数值均不相等。
 * - null 与 undefined 不相等；它们只与自身相等。
 * - 对象缺失字段、数组长度变化、数组顺序变化均判为差异。
 * - 只有两个有限数值才参与 epsilon 容差比较，epsilon 不做任何放宽。
 */

export interface GoldenTolerances {
  goldenNumericEpsilon?: number;
}

export interface NumericDiff {
  path: string;
  baseline: unknown;
  actual: unknown;
  absDiff?: number;
}

export interface NumericCompareResult {
  equal: boolean;
  leafCount: number;
  diffCount: number;
  maxAbsDiff: number;
  diffs: NumericDiff[];
}

interface CompareState {
  epsilon: number;
  leafCount: number;
  diffCount: number;
  maxAbsDiff: number;
  diffs: NumericDiff[];
  maxDiffs: number;
}

const DEFAULT_EPSILON = 1e-6;

/** 从基线 tolerances 读取数值容差；缺失或非法时回退到 1e-6。 */
export function goldenEpsilon(tolerances: GoldenTolerances | undefined): number {
  const value = tolerances?.goldenNumericEpsilon;
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : DEFAULT_EPSILON;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function recordDiff(
  state: CompareState,
  path: string,
  baseline: unknown,
  actual: unknown,
  absDiff?: number,
): void {
  state.diffCount += 1;
  if (state.diffs.length < state.maxDiffs) {
    state.diffs.push({ path, baseline, actual, ...(absDiff === undefined ? {} : { absDiff }) });
  }
}

function compareValue(
  baseline: unknown,
  actual: unknown,
  path: string,
  state: CompareState,
): void {
  const baselineIsNumber = typeof baseline === "number";
  const actualIsNumber = typeof actual === "number";

  // 数值（或一侧为数值）走专属分支，避免 === 提前放行 NaN。
  if (baselineIsNumber || actualIsNumber) {
    state.leafCount += 1;
    if (!baselineIsNumber || !actualIsNumber) {
      recordDiff(state, path, baseline, actual);
      return;
    }
    // 显式规则：NaN 与任何值都不相等，包括 NaN 与 NaN。
    if (Number.isNaN(baseline) || Number.isNaN(actual)) {
      recordDiff(state, path, baseline, actual);
      return;
    }
    // Infinity 只与同符号 Infinity 相等；不与有限数值或其他符号相等。
    if (!Number.isFinite(baseline) || !Number.isFinite(actual)) {
      if (baseline !== actual) recordDiff(state, path, baseline, actual);
      return;
    }
    const absDiff = Math.abs(baseline - actual);
    if (absDiff > state.maxAbsDiff) state.maxAbsDiff = absDiff;
    if (absDiff > state.epsilon) recordDiff(state, path, baseline, actual, absDiff);
    return;
  }

  // null / undefined 严格区分：null !== undefined。
  if (
    baseline === null ||
    actual === null ||
    baseline === undefined ||
    actual === undefined
  ) {
    state.leafCount += 1;
    if (baseline !== actual) recordDiff(state, path, baseline, actual);
    return;
  }

  if (Array.isArray(baseline) || Array.isArray(actual)) {
    if (!Array.isArray(baseline) || !Array.isArray(actual)) {
      state.leafCount += 1;
      recordDiff(state, path, baseline, actual);
      return;
    }
    if (baseline.length !== actual.length) {
      recordDiff(state, `${path}.length`, baseline.length, actual.length);
      return;
    }
    for (let i = 0; i < baseline.length; i += 1) {
      compareValue(baseline[i], actual[i], `${path}[${i}]`, state);
    }
    return;
  }

  if (isRecord(baseline) || isRecord(actual)) {
    if (!isRecord(baseline) || !isRecord(actual)) {
      state.leafCount += 1;
      recordDiff(state, path, baseline, actual);
      return;
    }
    const keys = new Set([...Object.keys(baseline), ...Object.keys(actual)]);
    for (const key of keys) {
      if (!(key in baseline) || !(key in actual)) {
        state.leafCount += 1;
        recordDiff(state, `${path}.${key}`, baseline[key], actual[key]);
        continue;
      }
      compareValue(baseline[key], actual[key], `${path}.${key}`, state);
    }
    return;
  }

  // 字符串、布尔、bigint 等其他标量：严格相等。
  state.leafCount += 1;
  if (baseline !== actual) recordDiff(state, path, baseline, actual);
}

/**
 * 递归比较两个 Golden 结构。返回结构化结果，调用方据此断言并输出证据。
 */
export function compareNumeric(
  baseline: unknown,
  actual: unknown,
  epsilon: number,
  options: { maxDiffs?: number } = {},
): NumericCompareResult {
  const state: CompareState = {
    epsilon,
    leafCount: 0,
    diffCount: 0,
    maxAbsDiff: 0,
    diffs: [],
    maxDiffs: options.maxDiffs ?? 20,
  };
  compareValue(baseline, actual, "$", state);
  return {
    equal: state.diffCount === 0,
    leafCount: state.leafCount,
    diffCount: state.diffCount,
    maxAbsDiff: state.maxAbsDiff,
    diffs: state.diffs,
  };
}

/** 生成单行比较摘要，供测试日志留痕。 */
export function describeNumericResult(
  label: string,
  result: NumericCompareResult,
  epsilon: number,
): string {
  return (
    `${label} numericCompare: equal=${result.equal} ` +
    `leaves=${result.leafCount} diffs=${result.diffCount} ` +
    `maxAbsDiff=${result.maxAbsDiff.toExponential(6)} ` +
    `epsilon=${epsilon.toExponential(6)}`
  );
}
