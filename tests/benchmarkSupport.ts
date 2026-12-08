import { readFileSync } from "node:fs";

export interface BenchmarkAnswer {
  id: string;
  value: number | string | boolean | null;
  unit: string;
  exact?: string;
  note?: string;
}

export interface BenchmarkItem {
  id: string;
  category: string;
  tags: string[];
  inputMode?: string;
  imageNote?: string;
  question: string;
  gold: {
    scenarioKind: string;
    objects: Array<{ id: string; type: string; [key: string]: unknown }>;
    givens: Array<{ id: string; value: number | string; unit: string; raw?: string }>;
    units: Array<{ id: string; raw: string; siValue: number | string; siUnit: string }>;
    geometry: Array<{ id: string; type: string; params?: Record<string, unknown> }>;
    constraints: Array<{
      id: string;
      type: string;
      objectId?: string;
      geometryId?: string;
      side?: string;
      [key: string]: unknown;
    }>;
    forces?: Array<{ id?: string; type?: string; [key: string]: unknown }>;
    stages?: Array<{ id?: string; type?: string; [key: string]: unknown }>;
    events?: Array<{ id?: string; type?: string; [key: string]: unknown }>;
    targets: Array<{ id: string; unit: string }>;
    answers: BenchmarkAnswer[];
    diagnosticAnswers?: BenchmarkAnswer[];
    unknowns: Array<{ field: string; importance: string; reason?: string }>;
  };
  checks: Array<{ metric: string; expected?: unknown; [key: string]: unknown }>;
  status: string;
}

const BENCHMARK_PATH = new URL(
  "./benchmark/PhysicsSceneParser-Benchmark-V1.0.jsonl",
  import.meta.url,
);

export function loadBenchmark(): BenchmarkItem[] {
  return readFileSync(BENCHMARK_PATH, "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as BenchmarkItem);
}

/** 把常见精确式字符串转成数值；符号式（含变量）返回 undefined。 */
export function evaluateExact(exact: string | undefined): number | undefined {
  if (!exact) return undefined;
  const text = exact.replace(/\s+/g, "");
  const patterns: Array<[RegExp, (m: RegExpMatchArray) => number]> = [
    [/^(-?\d+(?:\.\d+)?)$/, (m) => Number(m[1])],
    [/^(-?\d+(?:\.\d+)?)√(\d+)$/, (m) => Number(m[1]) * Math.sqrt(Number(m[2]))],
    [
      /^(-?\d+(?:\.\d+)?)√(\d+)\/(\d+(?:\.\d+)?)$/,
      (m) => (Number(m[1]) * Math.sqrt(Number(m[2]))) / Number(m[3]),
    ],
    [/^(-?\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/, (m) => Number(m[1]) / Number(m[2])],
    [
      /^\((-?\d+(?:\.\d+)?)\+√(\d+)\)\/(\d+(?:\.\d+)?)$/,
      (m) => (Number(m[1]) + Math.sqrt(Number(m[2]))) / Number(m[3]),
    ],
    [/^(\d+(?:\.\d+)?|\.\d+)π$/, (m) => Number(m[1]) * Math.PI],
  ];

  for (const [pattern, evaluate] of patterns) {
    const match = text.match(pattern);
    if (match) return evaluate(match);
  }
  return undefined;
}

export function assertGoldConsistency(items: readonly BenchmarkItem[]): void {
  const problems: string[] = [];
  for (const item of items) {
    const gold = item.gold;
    const targetIds = gold.targets.map((target) => target.id).sort();
    const answerIds = gold.answers.map((answer) => answer.id).sort();
    if (targetIds.join(",") !== answerIds.join(",")) {
      problems.push(
        `${item.id}: targets/answers 不一致 (${targetIds.join(",")} vs ${answerIds.join(",")})`,
      );
    }

    for (const answer of [...gold.answers, ...(gold.diagnosticAnswers ?? [])]) {
      if (item.status === "ready_for_simulation" && answer.value === null) {
        problems.push(`${item.id}: ready 场景答案 ${answer.id} 为 null`);
      }
      if (item.status !== "ready_for_simulation" && answer.value !== null) {
        problems.push(`${item.id}: 非 ready 场景答案 ${answer.id} 不应有值`);
      }
      if (typeof answer.value !== "number") continue;
      const exact = evaluateExact(answer.exact);
      if (exact !== undefined && Math.abs(exact - answer.value) > 1e-6) {
        problems.push(
          `${item.id}: ${answer.id} exact=${answer.exact} (${exact}) 与 value=${answer.value} 不一致`,
        );
      }
    }
  }
  if (problems.length > 0) {
    throw new Error(`Benchmark 一致性检查失败：\n${problems.join("\n")}`);
  }
}

export const SIDE_MAP: Record<string, string> = {
  above: "unilateral-outer",
  below: "unilateral-outer",
  inner: "unilateral-inner",
  outer: "unilateral-outer",
};

export const FORCE_TYPE_MAP: Record<string, string> = {
  gravity: "gravity",
  normal: "normal_force",
  normal_force: "normal_force",
  friction: "friction",
  tension: "tension",
  applied_force: "external_force",
  spring_force: "spring_force",
  air_resistance: "air_resistance",
  centripetal: "centripetal",
};

export const EVENT_TYPE_MAP: Record<string, string | undefined> = {
  release: "release",
  reach_position: "reach_position",
  landing: "landing",
  turning_point: "turning_point",
  detach: "detachment",
  collision: "collision",
  enter_track: "enter_track",
  steady_state: undefined,
  critical_condition: undefined,
  equilibrium_crossing: undefined,
  relative_rest: undefined,
  contact: undefined,
};

export const ANSWER_UNIT_MAP: Record<string, string> = {
  m: "m",
  s: "s",
  kg: "kg",
  "m/s": "m/s",
  "m/s^2": "m/s^2",
  N: "N",
  J: "J",
  rad: "rad",
  "rad/s": "rad/s",
  degree: "degree",
  dimensionless: "dimensionless",
  boolean: "boolean",
  "N/m": "N/m",
};

export function assertVocabularyCoverage(items: readonly BenchmarkItem[]): void {
  const missing: string[] = [];
  const collect = (kind: string, values: Iterable<string>, map: Record<string, unknown>): void => {
    for (const value of values) {
      if (!(value in map)) missing.push(`${kind}:${value}`);
    }
  };

  collect(
    "side",
    items.flatMap((item) =>
      item.gold.constraints
        .map((constraint) => constraint.side)
        .filter((side): side is string => side !== undefined),
    ),
    SIDE_MAP,
  );
  collect(
    "force",
    items.flatMap((item) =>
      (item.gold.forces ?? [])
        .map((force) => force.type)
        .filter((type): type is string => type !== undefined),
    ),
    FORCE_TYPE_MAP,
  );
  for (const item of items) {
    for (const event of item.gold.events ?? []) {
      const type = event.type;
      if (type !== undefined && !(type in EVENT_TYPE_MAP)) missing.push(`event:${type}`);
    }
  }
  collect(
    "unit",
    items.flatMap((item) => [
      ...item.gold.answers.map((answer) => answer.unit),
      ...(item.gold.diagnosticAnswers ?? []).map((answer) => answer.unit),
    ]),
    ANSWER_UNIT_MAP,
  );

  if (missing.length > 0) {
    throw new Error(`Benchmark 词汇映射缺失：${[...new Set(missing)].join(", ")}`);
  }
}
