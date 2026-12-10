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
  // 数值按容差比较；NaN 与 NaN 视为相等。
  if (typeof baseline === "number" && typeof actual === "number") {
    state.leafCount += 1;
    if (Number.isNaN(baseline) && Number.isNaN(actual)) return;
    const absDiff = Math.abs(baseline - actual);
    if (absDiff > state.maxAbsDiff) state.maxAbsDiff = absDiff;
    if (absDiff > state.epsilon) recordDiff(state, path, baseline, actual, absDiff);
    return;
  }

  if (baseline === actual) return;

  if (typeof baseline !== typeof actual) {
    recordDiff(state, path, baseline, actual);
    return;
  }

  if (Array.isArray(baseline) && Array.isArray(actual)) {
    if (baseline.length !== actual.length) {
      recordDiff(state, `${path}.length`, baseline.length, actual.length);
      return;
    }
    for (let i = 0; i < baseline.length; i += 1) {
      compareValue(baseline[i], actual[i], `${path}[${i}]`, state);
    }
    return;
  }

  if (isRecord(baseline) && isRecord(actual)) {
    const keys = new Set([...Object.keys(baseline), ...Object.keys(actual)]);
    for (const key of keys) {
      if (!(key in baseline) || !(key in actual)) {
        recordDiff(state, `${path}.${key}`, baseline[key], actual[key]);
        continue;
      }
      compareValue(baseline[key], actual[key], `${path}.${key}`, state);
    }
    return;
  }

  // 字符串、布尔、null、undefined 等非数值标量：严格相等。
  recordDiff(state, path, baseline, actual);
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
