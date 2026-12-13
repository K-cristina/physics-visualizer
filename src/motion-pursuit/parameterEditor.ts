import { getParameterValue, validateMotionPursuitConfig, withParameterValue } from "./config.js";
import { generateMotionPursuitResult } from "./frames.js";
import { isFiniteNumber } from "./numeric.js";
import {
  MOTION_PURSUIT_CASE_ID,
  type MotionPursuitConfig,
  type MotionPursuitEditorMode,
  type MotionPursuitParameterFeedback,
  type MotionPursuitParameterKey,
  type MotionPursuitParameterRange,
  type MotionPursuitResult,
  type MotionPursuitResultSummary,
} from "./types.js";

export interface MotionPursuitParameterEditorState {
  mode: MotionPursuitEditorMode;
  config: MotionPursuitConfig;
  draft: Record<MotionPursuitParameterKey, string>;
  lastError: string | null;
}

export interface ParameterUpdateResult {
  state: MotionPursuitParameterEditorState;
  changed: boolean;
  error: string | null;
}

export type MotionPursuitResultFactory = (config: MotionPursuitConfig) => MotionPursuitResult;

const KEY_ORDER: MotionPursuitParameterKey[] = [
  "xA0",
  "vA0",
  "aA",
  "xB0",
  "vB0",
  "aB",
  "t0",
  "t1",
];

export function createParameterEditorState(
  config: MotionPursuitConfig,
  mode: MotionPursuitEditorMode = "exact",
): MotionPursuitParameterEditorState {
  return {
    mode,
    config,
    draft: {
      xA0: String(config.bodies.A.positionM),
      vA0: String(config.bodies.A.velocityMS),
      aA: String(config.bodies.A.accelerationMS2),
      xB0: String(config.bodies.B.positionM),
      vB0: String(config.bodies.B.velocityMS),
      aB: String(config.bodies.B.accelerationMS2),
      t0: String(config.initialTimeS),
      t1: String(config.finalTimeS),
    },
    lastError: null,
  };
}

export function rangeForParameter(
  config: MotionPursuitConfig,
  key: MotionPursuitParameterKey,
): MotionPursuitParameterRange {
  switch (key) {
    case "xA0":
    case "xB0":
      return config.ranges.positionM;
    case "vA0":
    case "vB0":
      return config.ranges.velocityMS;
    case "aA":
    case "aB":
      return config.ranges.accelerationMS2;
    case "t0":
      return config.ranges.initialTimeS;
    case "t1":
      return config.ranges.finalTimeS;
  }
}

export function parseParameterValue(
  key: MotionPursuitParameterKey,
  raw: string,
  config: MotionPursuitConfig,
): { ok: true; value: number } | { ok: false; error: string } {
  const text = raw.trim();
  if (text === "") return { ok: false, error: `${key} 不能为空` };
  const value = Number(text);
  if (!isFiniteNumber(value)) return { ok: false, error: `${key} 必须是有限数值` };
  const range = rangeForParameter(config, key);
  if (value < range.min || value > range.max) {
    return { ok: false, error: `${key} 必须在 [${range.min}, ${range.max}] 内` };
  }
  return { ok: true, value };
}

export function applyParameterUpdate(
  state: MotionPursuitParameterEditorState,
  key: MotionPursuitParameterKey,
  raw: string,
): ParameterUpdateResult {
  if (!KEY_ORDER.includes(key)) {
    return { state, changed: false, error: "该量为只读派生结果，不可编辑" };
  }
  const parsed = parseParameterValue(key, raw, state.config);
  if (!parsed.ok) {
    return {
      state: { ...state, draft: { ...state.draft, [key]: raw }, lastError: parsed.error },
      changed: false,
      error: parsed.error,
    };
  }

  const nextConfig = withParameterValue(state.config, key, parsed.value);
  try {
    validateMotionPursuitConfig(nextConfig);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      state: { ...state, draft: { ...state.draft, [key]: raw }, lastError: message },
      changed: false,
      error: message,
    };
  }

  const changed = getParameterValue(state.config, key) !== parsed.value;
  return {
    state: {
      ...state,
      config: nextConfig,
      draft: { ...state.draft, [key]: String(parsed.value) },
      lastError: null,
    },
    changed,
    error: null,
  };
}

export function setEditorMode(
  state: MotionPursuitParameterEditorState,
  mode: MotionPursuitEditorMode,
): MotionPursuitParameterEditorState {
  return { ...state, mode, lastError: null };
}

/** 两种编辑模式共用同一 solver 工厂；注入工厂可用于调用次数测试。 */
export function recomputeFromEditorState(
  state: MotionPursuitParameterEditorState,
  factory: MotionPursuitResultFactory = generateMotionPursuitResult,
): MotionPursuitResult {
  return factory(state.config);
}

function formatTimes(times: number[]): string {
  return times.length ? times.map((time) => `${time.toFixed(3)} s`).join("、") : "无";
}

function formatExtrema(summary: MotionPursuitResultSummary): string {
  if (!summary.distanceExtrema.length) return "无内部距离极值";
  return summary.distanceExtrema
    .map((extremum) => {
      const label = extremum.type === "DISTANCE_MINIMUM" ? "极小" : "极大";
      return `${label} ${extremum.distanceM.toFixed(3)} m（${extremum.timeS.toFixed(3)} s）`;
    })
    .join("、");
}

export function buildChangeFeedback(
  before: MotionPursuitResultSummary,
  after: MotionPursuitResultSummary,
  changedKey: MotionPursuitParameterKey | null,
): MotionPursuitParameterFeedback {
  const initialDelta = after.initialRelativePositionM - before.initialRelativePositionM;
  const velocityDelta = after.initialRelativeVelocityMS - before.initialRelativeVelocityMS;
  const accelerationDelta = after.relativeAccelerationMS2 - before.relativeAccelerationMS2;
  const parts: string[] = [];

  if (Math.abs(initialDelta) > 1e-9) {
    parts.push(
      `初始有符号间距由 ${before.initialRelativePositionM.toFixed(3)} m 变为 ${after.initialRelativePositionM.toFixed(3)} m`,
    );
  }
  if (Math.abs(velocityDelta) > 1e-9) {
    parts.push(
      `初始相对速度由 ${before.initialRelativeVelocityMS.toFixed(3)} m/s 变为 ${after.initialRelativeVelocityMS.toFixed(3)} m/s`,
    );
  }
  if (Math.abs(accelerationDelta) > 1e-9) {
    parts.push(
      `相对加速度由 ${before.relativeAccelerationMS2.toFixed(3)} m/s² 变为 ${after.relativeAccelerationMS2.toFixed(3)} m/s²`,
    );
  }
  if (!parts.length) parts.push("输入参数未发生有效变化");

  parts.push(
    `相遇时刻由 ${formatTimes(before.meetingTimesS)} 变为 ${formatTimes(after.meetingTimesS)}`,
  );
  parts.push(
    `距离极值由「${formatExtrema(before)}」变为「${formatExtrema(after)}」`,
  );

  return {
    changedKey,
    before,
    after,
    causalText: `${parts.join("；")}。`,
  };
}

export function parameterKeyOrder(): readonly MotionPursuitParameterKey[] {
  return KEY_ORDER;
}

export function assertEditorStateCase(state: MotionPursuitParameterEditorState): string {
  if (state.config.caseId !== MOTION_PURSUIT_CASE_ID) return "案例 ID 不一致";
  return "";
}
