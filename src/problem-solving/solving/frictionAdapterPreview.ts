import { validateFrictionConfig } from "../../friction/config.js";
import type { FrictionThresholdConfig } from "../../friction/types.js";
import type {
  FrictionPilotUnderstanding,
  Wq01ReasonCode,
} from "../understanding/frictionPilotParser.js";

export interface FrictionAdapterPreview {
  status: "supported" | "needs_confirmation" | "unsupported";
  config?: FrictionThresholdConfig;
  assumptions: string[];
  reasonCode?: Wq01ReasonCode;
  explanation: string;
  blockingFields: string[];
}

const MODEL_ASSUMPTIONS = [
  "单一物块置于粗糙水平面",
  "水平拉力向右，且严格满足 F(t)=k·t（k>0、零截距）",
  "无滑轮、弹簧、第二个物体、额外外力或变化的法向力",
];

function numericValue(
  understanding: FrictionPilotUnderstanding,
  key:
    | "mass"
    | "gravity"
    | "staticFrictionCoefficient"
    | "kineticFrictionCoefficient"
    | "forceGrowthRate",
): number | undefined {
  const field = understanding.fields[key];
  if (!field || typeof field.value !== "number" || !Number.isFinite(field.value)) {
    return undefined;
  }
  return field.value;
}

function assumptionValue(
  understanding: FrictionPilotUnderstanding,
  key: "initialPosition" | "initialVelocity" | "startTime" | "endTime" | "sampleInterval",
): number | undefined {
  const assumption = understanding.assumptions.find((item) => item.key === key);
  return assumption?.confirmed ? assumption.value : undefined;
}

/**
 * Produces the existing solver's config shape only after all fields and fixed
 * assumptions are confirmed. WQ-01 stops here: no solver/frame function is called.
 */
export function buildFrictionAdapterPreview(
  understanding: FrictionPilotUnderstanding,
): FrictionAdapterPreview {
  const assumptions = [
    ...MODEL_ASSUMPTIONS,
    ...understanding.assumptions.map((item) => `${item.label}（已由学生确认）`),
  ];

  if (understanding.status === "unsupported") {
    return {
      status: "unsupported",
      assumptions,
      reasonCode: understanding.reasonCode,
      explanation: understanding.explanation,
      blockingFields: [],
    };
  }

  if (understanding.status === "needs_confirmation") {
    return {
      status: "needs_confirmation",
      assumptions,
      reasonCode: understanding.reasonCode ?? "CONFIRMATION_REQUIRED",
      explanation: understanding.explanation,
      blockingFields: [...understanding.blockingFields],
    };
  }

  const mass = numericValue(understanding, "mass");
  const gravity = numericValue(understanding, "gravity");
  const staticFrictionCoefficient = numericValue(
    understanding,
    "staticFrictionCoefficient",
  );
  const kineticFrictionCoefficient = numericValue(
    understanding,
    "kineticFrictionCoefficient",
  );
  const forceGrowthRate = numericValue(understanding, "forceGrowthRate");
  const initialPosition = assumptionValue(understanding, "initialPosition");
  const initialVelocity = assumptionValue(understanding, "initialVelocity");
  const startTime = assumptionValue(understanding, "startTime");
  const endTime = assumptionValue(understanding, "endTime");
  const sampleInterval = assumptionValue(understanding, "sampleInterval");

  const values = {
    mass,
    gravity,
    staticFrictionCoefficient,
    kineticFrictionCoefficient,
    forceGrowthRate,
    initialPosition,
    initialVelocity,
    startTime,
    endTime,
    sampleInterval,
  };
  if (Object.values(values).some((value) => value === undefined)) {
    return {
      status: "needs_confirmation",
      assumptions,
      reasonCode: "CONFIRMATION_REQUIRED",
      explanation: "仍有必需条件或固定模型假设未确认，不能生成适配请求。",
      blockingFields: [...understanding.blockingFields],
    };
  }
  const resolved = values as Record<keyof typeof values, number>;

  if (resolved.staticFrictionCoefficient <= resolved.kineticFrictionCoefficient) {
    return {
      status: "unsupported",
      assumptions,
      reasonCode: "COEFFICIENT_ORDER_UNSUPPORTED",
      explanation: "当前案例要求 μs > μk ≥ 0；相等或倒序不属于本试点。",
      blockingFields: [],
    };
  }

  const config: FrictionThresholdConfig = {
    mass: resolved.mass,
    gravity: resolved.gravity,
    staticFrictionCoefficient: resolved.staticFrictionCoefficient,
    kineticFrictionCoefficient: resolved.kineticFrictionCoefficient,
    forceGrowthRate: resolved.forceGrowthRate,
    initialPosition: resolved.initialPosition,
    initialVelocity: resolved.initialVelocity,
    startTime: resolved.startTime,
    endTime: resolved.endTime,
    sampleInterval: resolved.sampleInterval,
  };

  try {
    validateFrictionConfig(config);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      status: "unsupported",
      assumptions,
      reasonCode: "CONFIG_VALIDATION_FAILED",
      explanation: `生成的配置未通过现有 validateFrictionConfig：${message}`,
      blockingFields: [],
    };
  }

  const criticalTime =
    (resolved.staticFrictionCoefficient * resolved.mass * resolved.gravity) /
    resolved.forceGrowthRate;
  if (!Number.isFinite(criticalTime) || criticalTime >= resolved.endTime) {
    return {
      status: "unsupported",
      assumptions,
      reasonCode: "CRITICAL_TIME_OUT_OF_WINDOW",
      explanation: "临界时刻必须严格落在标准 0–4 s 观察窗口内。",
      blockingFields: [],
    };
  }

  return {
    status: "supported",
    config,
    assumptions,
    explanation: "已生成与现有 FrictionThresholdConfig 完全一致的适配预览；尚未执行求解。",
    blockingFields: [],
  };
}
