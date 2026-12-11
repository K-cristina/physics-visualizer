import { DEFAULT_PARAMETERS } from "../scene/sceneConfig.js";
import type { Vector2 } from "../scene/types.js";
import {
  PHYSICS_PROBLEM_PARAMETER_NAMES,
  PHYSICS_PROBLEM_INPUT_SCHEMA_VERSION,
  REQUIRED_PROBLEM_ASSUMPTIONS,
  type PhysicsProblemInput,
  type PhysicsProblemParameterName,
  type PhysicsProblemParameters,
  type ProblemAssumption,
  type ProblemInputIssue,
  type ProblemInputStatus,
  type ProblemInputValidationResult,
  type ResolvedProblemInput,
  type UnsupportedConcept,
} from "./types.js";

type DefaultValues = {
  [K in PhysicsProblemParameterName]: PhysicsProblemParameters[K];
};

const DEFAULT_VALUES: DefaultValues = {
  gravity: DEFAULT_PARAMETERS.gravity,
  mass: DEFAULT_PARAMETERS.mass,
  inclineLength: DEFAULT_PARAMETERS.inclineLength,
  inclineAngleDeg: DEFAULT_PARAMETERS.inclineAngleDeg,
  friction: DEFAULT_PARAMETERS.friction,
  radius: DEFAULT_PARAMETERS.radius,
  center: { x: DEFAULT_PARAMETERS.centerX, y: DEFAULT_PARAMETERS.centerY },
  startAngleDeg: DEFAULT_PARAMETERS.startAngleDeg,
  endAngleDeg: DEFAULT_PARAMETERS.endAngleDeg,
  direction: DEFAULT_PARAMETERS.direction,
  airResistance: DEFAULT_PARAMETERS.airResistance,
  groundY: DEFAULT_PARAMETERS.groundY,
  initialSpeed: DEFAULT_PARAMETERS.initialSpeed,
  displayEndAngleDeg: DEFAULT_PARAMETERS.displayEndAngleDeg,
};

const KNOWN_ASSUMPTIONS = new Set<string>(REQUIRED_PROBLEM_ASSUMPTIONS);

const UNSUPPORTED_CONCEPTS: Record<UnsupportedConcept, string> = {
  air_resistance: "当前引擎保留 airResistance 字段，但没有实现空气阻力模型",
  spring: "当前引擎未实现弹簧模型",
  tension: "当前引擎未实现拉力模型",
  drag: "当前引擎未实现阻力模型",
  multi_body: "PHYS-001 只支持单物体",
  general_collision: "当前引擎未实现一般碰撞求解",
  natural_language: "本契约不接受自然语言输入；LLM 解析不在范围内",
  unsupported_scene: "PhysicsProblemInput v1 只支持 PHYS-001",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOwn(object: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isVector2(value: unknown): value is Vector2 {
  return (
    isRecord(value) &&
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y)
  );
}

function isDirection(value: unknown): value is 1 | -1 {
  return value === 1 || value === -1;
}

function isValidParameter(name: PhysicsProblemParameterName, value: unknown): boolean {
  switch (name) {
    case "gravity":
      return isFiniteNumber(value) && value > 0;
    case "mass":
      return isFiniteNumber(value) && value > 0;
    case "inclineLength":
      return isFiniteNumber(value) && value > 0;
    case "inclineAngleDeg":
      return isFiniteNumber(value) && value > 0 && value < 90;
    case "friction":
      return isFiniteNumber(value) && value >= 0;
    case "radius":
      return isFiniteNumber(value) && value > 0;
    case "center":
      return isVector2(value);
    case "startAngleDeg":
    case "endAngleDeg":
    case "displayEndAngleDeg":
      return isFiniteNumber(value);
    case "direction":
      return isDirection(value);
    case "airResistance":
      return typeof value === "boolean";
    case "groundY":
      return isFiniteNumber(value);
    case "initialSpeed":
      return isFiniteNumber(value) && value >= 0;
  }
}

function constraintFor(name: PhysicsProblemParameterName): string {
  switch (name) {
    case "gravity":
    case "mass":
    case "inclineLength":
    case "radius":
      return "大于 0 的有限数";
    case "inclineAngleDeg":
      return "大于 0 且小于 90 的有限数（单位：度）";
    case "friction":
      return "大于等于 0 的有限数";
    case "center":
      return "含有限 x/y 的世界坐标（单位：m）";
    case "startAngleDeg":
    case "endAngleDeg":
    case "displayEndAngleDeg":
      return "有限数（单位：度）";
    case "direction":
      return "1 或 -1";
    case "airResistance":
      return "布尔值；true 当前不受支持";
    case "groundY":
      return "有限数（单位：m）";
    case "initialSpeed":
      return "大于等于 0 的有限数（单位：m/s）";
  }
}

function cloneValue(value: unknown): unknown {
  if (isVector2(value)) return { x: value.x, y: value.y };
  return value;
}

function emptySources(): ProblemInputValidationResult["sources"] {
  return Object.fromEntries(
    PHYSICS_PROBLEM_PARAMETER_NAMES.map((name) => [name, "missing"]),
  ) as ProblemInputValidationResult["sources"];
}

function resultBase(): Omit<ProblemInputValidationResult, "status"> {
  return {
    issues: [],
    missing: [],
    defaultsApplied: [],
    assumptions: [],
    unsupported: [],
    sources: emptySources(),
  };
}

function addIssue(
  target: ProblemInputIssue[],
  code: string,
  message: string,
  field?: string,
): void {
  target.push(field ? { code, message, field } : { code, message });
}

function buildResolved(
  values: Record<string, unknown>,
  assumptions: ProblemAssumption[],
): ResolvedProblemInput {
  return {
    schemaVersion: PHYSICS_PROBLEM_INPUT_SCHEMA_VERSION,
    problemId: "PHYS-001",
    units: "SI",
    assumptions,
    parameters: {
      gravity: values.gravity as number,
      mass: values.mass as number,
      inclineLength: values.inclineLength as number,
      inclineAngleDeg: values.inclineAngleDeg as number,
      friction: values.friction as number,
      radius: values.radius as number,
      center: values.center as Vector2,
      startAngleDeg: values.startAngleDeg as number,
      endAngleDeg: values.endAngleDeg as number,
      direction: values.direction as 1 | -1,
      airResistance: values.airResistance as boolean,
      groundY: values.groundY as number,
      initialSpeed: values.initialSpeed as number,
      displayEndAngleDeg: values.displayEndAngleDeg as number,
    },
    sources: Object.fromEntries(
      PHYSICS_PROBLEM_PARAMETER_NAMES.map((name) => [name, "user"]),
    ) as ResolvedProblemInput["sources"],
  };
}

/**
 * Validate a structured PHYS-001 problem input.
 *
 * The function never silently fills missing values: a default is used only
 * when the caller explicitly lists that parameter in `defaults`.
 */
export function validateProblemInput(input: unknown): ProblemInputValidationResult {
  const result = resultBase();
  const values: Record<string, unknown> = {};

  if (!isRecord(input)) {
    addIssue(result.issues, "invalid_input", "输入必须是对象");
    return { ...result, status: "invalid" };
  }

  if (input.schemaVersion !== PHYSICS_PROBLEM_INPUT_SCHEMA_VERSION) {
    addIssue(result.issues, "invalid_schema_version", "schemaVersion 必须为 1", "schemaVersion");
  }
  if (input.problemId !== "PHYS-001") {
    addIssue(result.issues, "unsupported_scene", "v1 只支持 PHYS-001", "problemId");
    if (!result.unsupported.includes("unsupported_scene")) {
      result.unsupported.push("unsupported_scene");
    }
  }
  if (input.units !== "SI") {
    addIssue(result.issues, "invalid_units", "units 必须为 SI", "units");
  }

  const assumptionsInput = input.assumptions;
  if (!Array.isArray(assumptionsInput)) {
    addIssue(result.issues, "missing_assumption", "assumptions 必须是数组", "assumptions");
  } else {
    const seen = new Set<ProblemAssumption>();
    for (const item of assumptionsInput) {
      if (typeof item !== "string" || !KNOWN_ASSUMPTIONS.has(item)) {
        addIssue(result.issues, "unknown_assumption", `未知假设：${String(item)}`, "assumptions");
        continue;
      }
      seen.add(item as ProblemAssumption);
    }
    result.assumptions = [...seen];
    for (const required of REQUIRED_PROBLEM_ASSUMPTIONS) {
      if (!seen.has(required)) {
        addIssue(result.issues, "missing_assumption", `缺少必须声明的假设：${required}`, "assumptions");
      }
    }
  }

  const defaultsInput = input.defaults ?? [];
  const declaredDefaults = new Set<PhysicsProblemParameterName>();
  if (!Array.isArray(defaultsInput)) {
    addIssue(result.issues, "invalid_defaults", "defaults 必须是数组", "defaults");
  } else {
    for (const item of defaultsInput) {
      if (
        typeof item !== "string" ||
        !PHYSICS_PROBLEM_PARAMETER_NAMES.includes(item as PhysicsProblemParameterName)
      ) {
        addIssue(result.issues, "unknown_default", `未知默认参数：${String(item)}`, "defaults");
        continue;
      }
      declaredDefaults.add(item as PhysicsProblemParameterName);
    }
  }

  const unsupportedInput = input.unsupported ?? [];
  if (!Array.isArray(unsupportedInput)) {
    addIssue(result.issues, "invalid_unsupported", "unsupported 必须是数组", "unsupported");
  } else {
    for (const item of unsupportedInput) {
      if (typeof item !== "string" || !(item in UNSUPPORTED_CONCEPTS)) {
        addIssue(result.issues, "unknown_unsupported_concept", `未知不支持能力：${String(item)}`, "unsupported");
        continue;
      }
      const concept = item as UnsupportedConcept;
      if (!result.unsupported.includes(concept)) {
        result.unsupported.push(concept);
      }
      addIssue(
        result.issues,
        "unsupported_concept",
        `${concept}：${UNSUPPORTED_CONCEPTS[concept]}`,
        "unsupported",
      );
    }
  }

  const parameters = input.parameters;
  if (!isRecord(parameters)) {
    addIssue(result.issues, "invalid_parameters", "parameters 必须是对象", "parameters");
  }

  const paramsObject = isRecord(parameters) ? parameters : {};
  for (const name of PHYSICS_PROBLEM_PARAMETER_NAMES) {
    if (hasOwn(paramsObject, name)) {
      const value = paramsObject[name];
      if (!isValidParameter(name, value)) {
        addIssue(
          result.issues,
          "invalid_parameter",
          `${name} 必须满足：${constraintFor(name)}`,
          `parameters.${name}`,
        );
        continue;
      }
      values[name] = cloneValue(value);
      result.sources[name] = "user";
      continue;
    }

    if (declaredDefaults.has(name)) {
      values[name] = cloneValue(DEFAULT_VALUES[name]);
      result.sources[name] = "default";
      result.defaultsApplied.push(name);
      continue;
    }

    result.missing.push(name);
  }

  if (paramsObject.airResistance === true && !result.unsupported.includes("air_resistance")) {
    result.unsupported.push("air_resistance");
    addIssue(
      result.issues,
      "air_resistance_not_implemented",
      UNSUPPORTED_CONCEPTS.air_resistance,
      "parameters.airResistance",
    );
  }

  const status: ProblemInputStatus = result.unsupported.length > 0
    ? "unsupported"
    : result.issues.some(
        (issue) =>
          issue.code.startsWith("invalid") ||
          issue.code === "unknown_assumption" ||
          issue.code === "unknown_default" ||
          issue.code === "unknown_unsupported_concept",
      )
      ? "invalid"
      : result.missing.length > 0 || result.issues.some((issue) => issue.code === "missing_assumption")
        ? "needs_input"
        : "ready";

  if (status === "ready") {
    result.resolved = buildResolved(values, result.assumptions);
    result.resolved.sources = Object.fromEntries(
      PHYSICS_PROBLEM_PARAMETER_NAMES.map((name) => [name, result.sources[name]]),
    ) as ResolvedProblemInput["sources"];
  }

  return { ...result, status };
}
