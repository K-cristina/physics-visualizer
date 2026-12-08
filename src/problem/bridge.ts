/**
 * IR → ModelSceneConfig 词汇桥
 *
 * 这里是封闭词表的唯一事实源，分两个方向：
 *  1. benchmark / 题面词汇 → ProblemIR：规则解析器与 benchmark 共用；
 *  2. ProblemIR → 模型层：Builder / recipe 只通过这里决定 id 与 kind，
 *     不再自己写 "ground" / "GRAVITY" / "geometry.ground" 这类字符串。
 *
 * 桥只做结构翻译，不做物理推断：是否启用某约束、阶段如何切换仍由 recipe 决定。
 */
import type {
  ModelConstraintDef,
  ModelForceDef,
  ModelGeometryDef,
} from "../model/types.js";
import type {
  CandidateEventIR,
  ConstraintIR,
  ContactSide,
  ForceIR,
  GeometryIR,
  ProblemIR,
  SIUnit,
} from "./types.js";

export const IR_GEOMETRY_KINDS: readonly GeometryIR["kind"][] = [
  "table_top", "ground", "incline", "circle", "point",
  "horizontal_plane", "vertical_plane", "circular_arc",
  "straight_track", "projectile_region", "spring", "pulley", "wedge",
];
export const IR_CONSTRAINT_KINDS: readonly ConstraintIR["type"][] = [
  "contact_constraint", "fixed_constraint", "rope_constraint",
  "spring_constraint", "track_constraint", "surface_constraint",
];
export const IR_FORCE_KINDS: readonly ForceIR["type"][] = [
  "gravity", "normal_force", "friction", "tension",
  "spring_force", "external_force", "air_resistance",
];
export const IR_EVENT_KINDS: readonly CandidateEventIR["type"][] = [
  "release", "enter_track", "reach_position", "turning_point",
  "collision", "detachment", "landing", "rope_slack", "stop",
];

/** benchmark / 题面词汇 → ProblemIR */
export const BENCHMARK_SIDE_MAP: Record<string, string> = {
  above: "unilateral-outer",
  below: "unilateral-outer",
  inner: "unilateral-inner",
  outer: "unilateral-outer",
};
export const BENCHMARK_FORCE_TYPE_MAP: Record<string, string> = {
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
export const BENCHMARK_EVENT_TYPE_MAP: Record<string, string | undefined> = {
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
export const BENCHMARK_ANSWER_UNIT_MAP: Record<string, string> = {
  m: "m", s: "s", kg: "kg", "m/s": "m/s", "m/s^2": "m/s^2",
  N: "N", J: "J", rad: "rad", "rad/s": "rad/s",
  degree: "degree", dimensionless: "dimensionless",
  boolean: "boolean", "N/m": "N/m",
};

/** ProblemIR → ModelSceneConfig */
export const GEOMETRY_KIND_MAP: Record<
  GeometryIR["kind"],
  ModelGeometryDef["kind"] | undefined
> = {
  table_top: "line",
  ground: "ground",
  incline: "line",
  circle: "circle",
  point: undefined,
  horizontal_plane: "line",
  vertical_plane: "vertical_plane",
  circular_arc: "circle",
  straight_track: "line",
  projectile_region: undefined,
  spring: "spring",
  pulley: "pulley",
  wedge: "wedge",
};

export const CONSTRAINT_KIND_MAP: Record<
  ConstraintIR["type"],
  ModelConstraintDef["kind"] | undefined
> = {
  contact_constraint: "contact",
  fixed_constraint: "implicit",
  rope_constraint: "rope",
  spring_constraint: "spring",
  track_constraint: "line",
  surface_constraint: "ground",
};

export const FORCE_KIND_MAP: Record<
  ForceIR["type"],
  ModelForceDef["kind"] | undefined
> = {
  gravity: "gravity",
  normal_force: "normal",
  friction: "friction",
  tension: "tension",
  spring_force: "spring",
  external_force: "applied",
  air_resistance: "drag",
};

export const EVENT_TYPE_MAP: Record<CandidateEventIR["type"], string | undefined> = {
  release: "RELEASE",
  enter_track: "ENTER_TRACK",
  reach_position: "REACH_SURFACE",
  turning_point: "TURNING_POINT",
  collision: "COLLISION",
  detachment: "DETACH_TRACK",
  landing: "LANDING",
  rope_slack: undefined,
  stop: undefined,
};

export const SIDE_MAP: Record<ContactSide, ModelConstraintDef["side"]> = {
  "unilateral-inner": "unilateral-inner",
  "unilateral-outer": "unilateral-outer",
  bilateral: "bilateral",
};

export function toModelGeometryKind(kind: GeometryIR["kind"]): ModelGeometryDef["kind"] | undefined {
  return GEOMETRY_KIND_MAP[kind];
}

export function toModelConstraintKind(type: ConstraintIR["type"]): ModelConstraintDef["kind"] | undefined {
  return CONSTRAINT_KIND_MAP[type];
}

export function toModelForceKind(type: ForceIR["type"]): ModelForceDef["kind"] | undefined {
  return FORCE_KIND_MAP[type];
}

export function toModelEventType(type: CandidateEventIR["type"]): string | undefined {
  return EVENT_TYPE_MAP[type];
}

export function toModelSide(side: ContactSide | null | undefined): ModelConstraintDef["side"] {
  return side ? SIDE_MAP[side] : "unilateral-outer";
}

export function toModelUnit(unit: SIUnit): string {
  return unit;
}

/** 统一 id 前缀：IR 的 ground → 模型层的 geometry.ground */
export function toModelId(prefix: "geometry" | "force" | "constraint" | "event", id: string): string {
  return id.startsWith(`${prefix}.`) ? id : `${prefix}.${id}`;
}

export interface BridgeReport {
  ok: boolean;
  issues: string[];
}

/** 静态能力检查：IR 中声明的每类实体是否都能被桥翻译 */
export function inspectBridge(ir: ProblemIR): BridgeReport {
  const issues: string[] = [];
  for (const geometry of ir.geometry) {
    if (!toModelGeometryKind(geometry.kind)) {
      issues.push(`geometry.${geometry.id}: ${geometry.kind} 没有模型层对应类型`);
    }
  }
  for (const constraint of ir.constraints) {
    if (!toModelConstraintKind(constraint.type)) {
      issues.push(`constraint.${constraint.id}: ${constraint.type} 没有模型层对应类型`);
    }
  }
  for (const force of ir.forces) {
    if (!toModelForceKind(force.type)) {
      issues.push(`force.${force.id}: ${force.type} 没有模型层对应类型`);
    }
  }
  for (const event of ir.candidateEvents) {
    if (!toModelEventType(event.type)) {
      issues.push(`event.${event.id}: ${event.type} 没有模型层对应事件`);
    }
  }
  return { ok: issues.length === 0, issues };
}
