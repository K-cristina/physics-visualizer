import {
  ProblemIRValidationError,
  type AssumptionIR,
  type CandidateEventIR,
  type ContactSide,
  type ConstraintIR,
  type ForceIR,
  type GeometryParam,
  type Importance,
  type InitialConditionIR,
  type MotionStageIR,
  type ProblemIR,
  type Quantity,
  type RelationIR,
  type SceneStatus,
  type SIUnit,
  type SourceRegion,
  type SourceType,
  type UnknownIR,
  type Vec2,
  type Verification,
} from "./types.js";
import { capabilityExtensions, getScenarioRecipe } from "./scenarios/registry.js";

/**
 * 运行时词表 = TS 已验证核心 + 各场景 capability 显式声明的扩展。
 * 必须在校验时动态派生：注册表支持运行期注册，import 时冻结会漏掉后加入的场景。
 */
function withExtensions(core: readonly string[], extra: readonly string[]): Set<string> {
  return new Set([...core, ...extra]);
}

const CORE_SI_UNITS = [
  "m", "s", "kg", "m/s", "m/s^2", "N", "N/m", "J", "rad",
] as const;
const SOURCE_TYPES = new Set<SourceType>([
  "explicit", "inferred", "default", "derived", "physical_model",
]);
const STATUSES = new Set<SceneStatus>([
  "parsing", "parsed", "needs_confirmation", "missing_information",
  "validation_failed", "ready_for_simulation",
]);
const IMPORTANCES = new Set<Importance>(["required", "optional", "conditional"]);
const VERIFICATIONS = new Set<Verification>(["pending_physics", "confirmed", "not_applicable"]);
const CONTACT_SIDES = new Set<ContactSide>([
  "unilateral-inner", "unilateral-outer", "bilateral",
]);
const CORE_BODY_TYPES = ["ball", "block", "particle"] as const;
const CORE_GEOMETRY_KINDS = [
  "table_top", "ground", "incline", "circle", "point",
  "horizontal_plane", "vertical_plane", "circular_arc",
  "straight_track", "projectile_region", "spring", "pulley", "wedge",
] as const;
const RELATION_KINDS = new Set([
  "contacts", "attached_to", "connected_by_rope", "connected_by_spring",
  "lies_on", "inside", "above", "below", "adjacent_to", "fixed_to",
  "connected_geometry",
]);
const CORE_CONSTRAINT_TYPES = [
  "contact_constraint", "fixed_constraint", "rope_constraint",
  "spring_constraint", "track_constraint", "surface_constraint",
] as const;
const CORE_FORCE_TYPES = [
  "gravity", "normal_force", "friction", "tension",
  "spring_force", "external_force", "air_resistance",
] as const;
const CORE_EVENT_TYPES = [
  "release", "enter_track", "reach_position", "turning_point",
  "collision", "detachment", "landing", "rope_slack", "stop",
] as const;
const PARSERS = new Set(["rule", "llm", "manual"]);

type Obj = Record<string, unknown>;

function isObj(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function issue(issues: string[], path: string, message: string): void {
  issues.push(`${path} ${message}`);
}

function expectObject(value: unknown, path: string, issues: string[]): Obj | null {
  if (!isObj(value)) {
    issue(issues, path, "必须是对象");
    return null;
  }
  return value;
}

function expectArray(obj: Obj, key: string, path: string, issues: string[]): unknown[] | null {
  const value = obj[key];
  if (!Array.isArray(value)) {
    issue(issues, `${path}.${key}`, "必须是数组");
    return null;
  }
  return value;
}

function expectString(obj: Obj, key: string, path: string, issues: string[]): string | null {
  const value = obj[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    issue(issues, `${path}.${key}`, "必须是非空字符串");
    return null;
  }
  return value;
}

function expectOptionalString(obj: Obj, key: string, path: string, issues: string[]): void {
  if (obj[key] === undefined) return;
  if (typeof obj[key] !== "string") issue(issues, `${path}.${key}`, "必须是字符串");
}

function expectFiniteNumber(value: unknown, path: string, issues: string[]): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    issue(issues, path, "必须是有限数字");
    return null;
  }
  return value;
}

function expectNumberField(obj: Obj, key: string, path: string, issues: string[]): number | null {
  return expectFiniteNumber(obj[key], `${path}.${key}`, issues);
}

function expectUnit(obj: Obj, key: string, path: string, issues: string[]): SIUnit | null {
  const value = obj[key];
  const allowed = withExtensions(CORE_SI_UNITS, capabilityExtensions().units);
  if (typeof value !== "string" || !allowed.has(value)) {
    issue(issues, `${path}.${key}`, `必须是受支持的 SI 单位：${[...allowed].join(", ")}`);
    return null;
  }
  return value as SIUnit;
}

function expectEnum(
  obj: Obj,
  key: string,
  path: string,
  allowed: Set<string>,
  issues: string[],
): string | null {
  const value = obj[key];
  if (typeof value !== "string" || !allowed.has(value)) {
    issue(issues, `${path}.${key}`, `必须是以下之一：${[...allowed].join(" / ")}`);
    return null;
  }
  return value;
}

function expectConfidence(obj: Obj, path: string, issues: string[]): number | null {
  const value = expectNumberField(obj, "confidence", path, issues);
  if (value !== null && (value < 0 || value > 1)) {
    issue(issues, `${path}.confidence`, "必须在 0 到 1 之间");
    return null;
  }
  return value;
}

function expectStringArray(obj: Obj, key: string, path: string, issues: string[]): string[] {
  const array = expectArray(obj, key, path, issues);
  if (!array) return [];
  return array.filter((item, index): item is string => {
    if (typeof item === "string") return true;
    issue(issues, `${path}.${key}[${index}]`, "必须是字符串");
    return false;
  });
}

function expectVec2(value: unknown, path: string, issues: string[]): Vec2 | null {
  const obj = expectObject(value, path, issues);
  if (!obj) return null;
  const x = expectNumberField(obj, "x", path, issues);
  const y = expectNumberField(obj, "y", path, issues);
  return x !== null && y !== null ? { x, y } : null;
}

function expectMaybeVec2(value: unknown, path: string, issues: string[]): Vec2 | null | undefined {
  if (value === undefined || value === null) return value === null ? null : undefined;
  return expectVec2(value, path, issues);
}

function expectSpan(value: unknown, path: string, issues: string[]): readonly [number, number] | undefined {
  if (value === undefined) return undefined;
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    typeof value[0] !== "number" ||
    typeof value[1] !== "number" ||
    !Number.isFinite(value[0]) ||
    !Number.isFinite(value[1]) ||
    value[0] >= value[1]
  ) {
    issue(issues, path, "必须是 [start, end] 且 start < end");
    return undefined;
  }
  return [value[0], value[1]];
}

function expectSourceRegion(value: unknown, path: string, issues: string[]): SourceRegion | undefined {
  if (value === undefined) return undefined;
  const obj = expectObject(value, path, issues);
  if (!obj) return undefined;
  if (obj.page !== undefined && (!Number.isInteger(obj.page) || (obj.page as number) < 1)) {
    issue(issues, `${path}.page`, "必须是正整数");
  }
  if (Array.isArray(obj.bbox)) {
    if (
      obj.bbox.length !== 4 ||
      obj.bbox.some((n) => typeof n !== "number" || !Number.isFinite(n))
    ) {
      issue(issues, `${path}.bbox`, "必须是 4 个有限数字");
    }
  }
  return { page: obj.page as number | undefined, bbox: obj.bbox as SourceRegion["bbox"] };
}

function expectQuantity(value: unknown, path: string, issues: string[]): Quantity | null {
  const obj = expectObject(value, path, issues);
  if (!obj) return null;

  const id = expectString(obj, "id", path, issues);
  const label = expectString(obj, "label", path, issues);
  const magnitude = expectNumberField(obj, "value", path, issues);
  const unit = expectUnit(obj, "unit", path, issues);
  const sourceType = expectEnum(obj, "sourceType", path, SOURCE_TYPES, issues);
  const confidence = expectConfidence(obj, path, issues);

  expectOptionalString(obj, "symbol", path, issues);
  expectOptionalString(obj, "sourceText", path, issues);
  expectOptionalString(obj, "rawUnit", path, issues);
  if (obj.rawValue !== undefined) expectFiniteNumber(obj.rawValue, `${path}.rawValue`, issues);
  const span = expectSpan(obj.span, `${path}.span`, issues);
  const sourceRegion = expectSourceRegion(obj.sourceRegion, `${path}.sourceRegion`, issues);

  return id && label && magnitude !== null && unit && sourceType && confidence !== null
    ? {
        id, label, value: magnitude, unit,
        sourceType: sourceType as SourceType,
        confidence,
        rawValue: obj.rawValue as number | undefined,
        rawUnit: obj.rawUnit as string | undefined,
        sourceText: obj.sourceText as string | undefined,
        span, sourceRegion,
      }
    : null;
}

function expectPositiveInt(obj: Obj, key: string, path: string, issues: string[]): void {
  const value = obj[key];
  if (value === undefined) return;
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    issue(issues, `${path}.${key}`, "必须是正整数");
  }
}

function expectGeometryParam(value: unknown, path: string, issues: string[]): GeometryParam | null {
  if (value === null) return null;
  if (typeof value === "string") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (isObj(value)) return expectVec2(value, path, issues);
  issue(issues, path, "必须是数字、字符串、Vec2 或 null");
  return null;
}

function expectParamMap(value: unknown, path: string, issues: string[]): Record<string, GeometryParam> {
  const obj = expectObject(value, path, issues);
  if (!obj) return {};
  const result: Record<string, GeometryParam> = {};
  for (const [key, param] of Object.entries(obj)) {
    const checked = expectGeometryParam(param, `${path}.${key}`, issues);
    if (checked !== null) result[key] = checked;
  }
  return result;
}

function expectRelation(value: unknown, path: string, issues: string[]): RelationIR | null {
  const obj = expectObject(value, path, issues);
  if (!obj) return null;
  const id = expectString(obj, "id", path, issues);
  const type = expectEnum(obj, "type", path, RELATION_KINDS, issues);
  const sourceId = expectString(obj, "sourceId", path, issues);
  const targetId = expectString(obj, "targetId", path, issues);
  const sourceType = expectEnum(obj, "sourceType", path, SOURCE_TYPES, issues);
  if (obj.contactSide !== undefined && obj.contactSide !== null) {
    expectEnum(obj, "contactSide", path, CONTACT_SIDES, issues);
  }
  if (obj.verification !== undefined) expectEnum(obj, "verification", path, VERIFICATIONS, issues);
  if (obj.properties !== undefined) expectParamMap(obj.properties, `${path}.properties`, issues);
  return id && type && sourceId && targetId && sourceType
    ? { id, type: type as RelationIR["type"], sourceId, targetId, sourceType: sourceType as SourceType }
    : null;
}

function expectConstraint(value: unknown, path: string, issues: string[]): ConstraintIR | null {
  const obj = expectObject(value, path, issues);
  if (!obj) return null;
  const id = expectString(obj, "id", path, issues);
  const type = expectEnum(obj, "type", path, withExtensions(CORE_CONSTRAINT_TYPES, capabilityExtensions().constraintTypes), issues);
  const objectId = expectString(obj, "objectId", path, issues);
  const geometryId = expectString(obj, "geometryId", path, issues);
  const sourceType = expectEnum(obj, "sourceType", path, SOURCE_TYPES, issues);
  if (obj.contactSide !== undefined && obj.contactSide !== null) {
    expectEnum(obj, "contactSide", path, CONTACT_SIDES, issues);
  }
  return id && type && objectId && geometryId && sourceType
    ? { id, type: type as ConstraintIR["type"], objectId, geometryId, sourceType: sourceType as SourceType }
    : null;
}

function expectForce(value: unknown, path: string, issues: string[]): ForceIR | null {
  const obj = expectObject(value, path, issues);
  if (!obj) return null;
  const id = expectString(obj, "id", path, issues);
  const type = expectEnum(obj, "type", path, withExtensions(CORE_FORCE_TYPES, capabilityExtensions().forceTypes), issues);
  const targetObject = expectString(obj, "targetObject", path, issues);
  const sourceType = expectEnum(obj, "sourceType", path, SOURCE_TYPES, issues);
  if (obj.magnitude !== undefined && obj.magnitude !== null) {
    expectQuantity(obj.magnitude, `${path}.magnitude`, issues);
  }
  return id && type && targetObject && sourceType
    ? { id, type: type as ForceIR["type"], targetObject, sourceType: sourceType as SourceType }
    : null;
}

function expectInitialCondition(value: unknown, path: string, issues: string[]): InitialConditionIR | null {
  const obj = expectObject(value, path, issues);
  if (!obj) return null;
  const objectId = expectString(obj, "objectId", path, issues);
  const sourceType = expectEnum(obj, "sourceType", path, SOURCE_TYPES, issues);
  const position = expectMaybeVec2(obj.position, `${path}.position`, issues);
  const velocity = expectMaybeVec2(obj.velocity, `${path}.velocity`, issues);
  const acceleration = expectMaybeVec2(obj.acceleration, `${path}.acceleration`, issues);
  expectOptionalString(obj, "motionState", path, issues);
  return objectId && sourceType
    ? { objectId, sourceType: sourceType as SourceType, position, velocity, acceleration }
    : null;
}

function expectMotionStage(value: unknown, path: string, issues: string[]): MotionStageIR | null {
  const obj = expectObject(value, path, issues);
  if (!obj) return null;
  const id = expectString(obj, "id", path, issues);
  const objectId = expectString(obj, "objectId", path, issues);
  const motionType = expectString(obj, "motionType", path, issues);
  const sourceType = expectEnum(obj, "sourceType", path, SOURCE_TYPES, issues);
  if (obj.endCondition !== undefined) expectParamMap(obj.endCondition, `${path}.endCondition`, issues);
  expectOptionalString(obj, "regionId", path, issues);
  expectOptionalString(obj, "startCondition", path, issues);
  return id && objectId && motionType && sourceType
    ? { id, objectId, motionType, sourceType: sourceType as SourceType }
    : null;
}

function expectCandidateEvent(value: unknown, path: string, issues: string[]): CandidateEventIR | null {
  const obj = expectObject(value, path, issues);
  if (!obj) return null;
  const id = expectString(obj, "id", path, issues);
  const type = expectEnum(obj, "type", path, withExtensions(CORE_EVENT_TYPES, capabilityExtensions().eventTypes), issues);
  const objectId = expectString(obj, "objectId", path, issues);
  const sourceType = expectEnum(obj, "sourceType", path, SOURCE_TYPES, issues);
  if (obj.verification !== "pending_physics") {
    issue(issues, `${path}.verification`, "候选事件必须为 pending_physics");
  }
  if (obj.trigger !== undefined) expectParamMap(obj.trigger, `${path}.trigger`, issues);
  return id && type && objectId && sourceType
    ? { id, type: type as CandidateEventIR["type"], objectId, sourceType: sourceType as SourceType, verification: "pending_physics" }
    : null;
}

function expectUnknown(value: unknown, path: string, issues: string[]): UnknownIR | null {
  const obj = expectObject(value, path, issues);
  if (!obj) return null;
  const field = expectString(obj, "field", path, issues);
  const reason = expectString(obj, "reason", path, issues);
  const importance = expectEnum(obj, "importance", path, IMPORTANCES, issues);
  expectOptionalString(obj, "questionToUser", path, issues);
  return field && reason && importance
    ? { field, reason, importance: importance as Importance }
    : null;
}

function expectAssumption(value: unknown, path: string, issues: string[]): AssumptionIR | null {
  const obj = expectObject(value, path, issues);
  if (!obj) return null;
  const field = expectString(obj, "field", path, issues);
  const reason = expectString(obj, "reason", path, issues);
  const sourceType = expectEnum(obj, "sourceType", path, SOURCE_TYPES, issues);
  const raw = obj.value;
  const valid = typeof raw === "string" || typeof raw === "number" || typeof raw === "boolean";
  if (!valid) issue(issues, `${path}.value`, "必须是字符串、数字或布尔值");
  return field && reason && sourceType && valid
    ? { field, reason, sourceType: sourceType as SourceType, value: raw as string | number | boolean }
    : null;
}

function expectValidation(value: unknown, path: string, issues: string[]): void {
  const obj = expectObject(value, path, issues);
  if (!obj) return;
  for (const key of ["schemaValid", "parametersComplete", "geometryValid", "constraintsValid"]) {
    if (typeof obj[key] !== "boolean") issue(issues, `${path}.${key}`, "必须是布尔值");
  }
  expectStringArray(obj, "issues", path, issues);
}

function collectIssues(value: unknown): string[] {
  const issues: string[] = [];
  const root = expectObject(value, "$", issues);
  if (!root) return issues;

  if (root.schemaVersion !== "1.0") issue(issues, "$.schemaVersion", "必须为 1.0");
  expectString(root, "sceneId", "$", issues);
  expectString(root, "questionId", "$", issues);
  const status = expectEnum(root, "status", "$", STATUSES, issues);

  const source = expectObject(root.source, "$.source", issues);
  if (source) {
    if (source.kind !== "gaokao_text") issue(issues, "$.source.kind", "必须是 gaokao_text");
    expectString(source, "text", "$.source", issues);
    if (source.images !== undefined) expectStringArray(source, "images", "$.source", issues);
  }

  const scenario = expectObject(root.scenario, "$.scenario", issues);
  if (scenario) {
    expectString(scenario, "kind", "$.scenario", issues);
    const confidence = expectNumberField(scenario, "confidence", "$.scenario", issues);
    if (confidence !== null && (confidence < 0 || confidence > 1)) {
      issue(issues, "$.scenario.confidence", "必须在 0 到 1 之间");
    }
    expectStringArray(scenario, "evidence", "$.scenario", issues);
  }

  const frame = expectObject(root.frame, "$.frame", issues);
  if (frame) {
    if (frame.units !== "SI") issue(issues, "$.frame.units", "必须是 SI");
    expectString(frame, "originAnchor", "$.frame", issues);
    expectString(frame, "xAxis", "$.frame", issues);
    expectString(frame, "yAxis", "$.frame", issues);
    expectVec2(frame.gravityDirection, "$.frame.gravityDirection", issues);
    if (frame.origin !== undefined) expectVec2(frame.origin, "$.frame.origin", issues);
    expectOptionalString(frame, "groundYExpr", "$.frame", issues);
  }

  const givenIds = new Set<string>();
  const givens = expectArray(root, "givens", "$", issues);
  if (givens) {
    if (givens.length === 0) issue(issues, "$.givens", "不能为空");
    givens.forEach((given, index) => {
      const path = `$.givens[${index}]`;
      const quantity = expectQuantity(given, path, issues);
      if (quantity) {
        if (givenIds.has(quantity.id)) issue(issues, `${path}.id`, "重复");
        givenIds.add(quantity.id);
      }
    });
  }

  const bodyIds = new Set<string>();
  const bodies = expectArray(root, "bodies", "$", issues);
  if (bodies) {
    if (bodies.length === 0) issue(issues, "$.bodies", "至少需要一个物体");
    bodies.forEach((body, index) => {
      const path = `$.bodies[${index}]`;
      const obj = expectObject(body, path, issues);
      if (!obj) return;
      const id = expectString(obj, "id", path, issues);
      if (id) {
        if (bodyIds.has(id)) issue(issues, `${path}.id`, "重复");
        bodyIds.add(id);
      }
      expectEnum(obj, "type", path, withExtensions(CORE_BODY_TYPES, capabilityExtensions().bodyTypes), issues);
      if (obj.mass !== undefined && obj.mass !== null) expectQuantity(obj.mass, `${path}.mass`, issues);
      if (obj.initial !== undefined) {
        const initial = expectObject(obj.initial, `${path}.initial`, issues);
        if (initial) {
          expectMaybeVec2(initial.position, `${path}.initial.position`, issues);
          expectMaybeVec2(initial.velocity, `${path}.initial.velocity`, issues);
          expectOptionalString(initial, "motionState", `${path}.initial`, issues);
        }
      }
    });
  }

  const geometryIds = new Set<string>();
  const geometry = expectArray(root, "geometry", "$", issues);
  if (geometry) {
    geometry.forEach((item, index) => {
      const path = `$.geometry[${index}]`;
      const obj = expectObject(item, path, issues);
      if (!obj) return;
      const id = expectString(obj, "id", path, issues);
      if (id) {
        if (geometryIds.has(id)) issue(issues, `${path}.id`, "重复");
        geometryIds.add(id);
      }
      expectEnum(obj, "kind", path, withExtensions(CORE_GEOMETRY_KINDS, capabilityExtensions().geometryKinds), issues);
      if (obj.params !== undefined) expectParamMap(obj.params, `${path}.params`, issues);
      expectOptionalString(obj, "orientation", path, issues);
    });
  }

  const relationIds = new Set<string>();
  const relations = expectArray(root, "relations", "$", issues);
  if (relations) {
    relations.forEach((item, index) => {
      const path = `$.relations[${index}]`;
      const relation = expectRelation(item, path, issues);
      if (!relation) return;
      if (relationIds.has(relation.id)) issue(issues, `${path}.id`, "重复");
      relationIds.add(relation.id);
      const known = new Set([...bodyIds, ...geometryIds]);
      for (const field of ["sourceId", "targetId"] as const) {
        if (!known.has(relation[field])) {
          issue(issues, `${path}.${field}`, `引用了不存在的对象或几何 ${relation[field]}`);
        }
      }
    });
  }

  const constraints = expectArray(root, "constraints", "$", issues);
  if (constraints) {
    constraints.forEach((item, index) => {
      const path = `$.constraints[${index}]`;
      const constraint = expectConstraint(item, path, issues);
      if (!constraint) return;
      if (!bodyIds.has(constraint.objectId)) {
        issue(issues, `${path}.objectId`, `引用了不存在的物体 ${constraint.objectId}`);
      }
      if (!geometryIds.has(constraint.geometryId)) {
        issue(issues, `${path}.geometryId`, `引用了不存在的几何 ${constraint.geometryId}`);
      }
    });
  }

  const forces = expectArray(root, "forces", "$", issues);
  if (forces) {
    forces.forEach((item, index) => {
      const force = expectForce(item, `$.forces[${index}]`, issues);
      if (force && !bodyIds.has(force.targetObject)) {
        issue(issues, `$.forces[${index}].targetObject`, `引用了不存在的物体 ${force.targetObject}`);
      }
    });
  }

  const initialConditions = expectArray(root, "initialConditions", "$", issues);
  if (initialConditions) {
    initialConditions.forEach((item, index) => {
      const ic = expectInitialCondition(item, `$.initialConditions[${index}]`, issues);
      if (ic && !bodyIds.has(ic.objectId)) {
        issue(issues, `$.initialConditions[${index}].objectId`, `引用了不存在的物体 ${ic.objectId}`);
      }
    });
  }

  const stages = expectArray(root, "motionStages", "$", issues);
  if (stages) {
    stages.forEach((item, index) => {
      const path = `$.motionStages[${index}]`;
      const stage = expectMotionStage(item, path, issues);
      if (!stage) return;
      if (!bodyIds.has(stage.objectId)) {
        issue(issues, `${path}.objectId`, `引用了不存在的物体 ${stage.objectId}`);
      }
    });
  }

  const events = expectArray(root, "candidateEvents", "$", issues);
  if (events) {
    events.forEach((item, index) => {
      const event = expectCandidateEvent(item, `$.candidateEvents[${index}]`, issues);
      if (event && !bodyIds.has(event.objectId)) {
        issue(issues, `$.candidateEvents[${index}].objectId`, `引用了不存在的物体 ${event.objectId}`);
      }
    });
  }

  const unknowns = expectArray(root, "unknowns", "$", issues);
  if (unknowns) {
    let hasRequired = false;
    unknowns.forEach((item, index) => {
      const unknown = expectUnknown(item, `$.unknowns[${index}]`, issues);
      if (unknown?.importance === "required") hasRequired = true;
    });
    if (status === "ready_for_simulation" && hasRequired) {
      issue(issues, "$.status", "ready_for_simulation 不能存在 required 未知量");
    }
  }

  const assumptions = expectArray(root, "assumptions", "$", issues);
  if (assumptions) {
    assumptions.forEach((item, index) => {
      expectAssumption(item, `$.assumptions[${index}]`, issues);
    });
  }

  const targetIds = new Set<string>();
  const targets = expectArray(root, "targets", "$", issues);
  if (targets) {
    if (targets.length === 0) issue(issues, "$.targets", "不能为空");
    targets.forEach((target, index) => {
      const path = `$.targets[${index}]`;
      const obj = expectObject(target, path, issues);
      if (!obj) return;
      const id = expectString(obj, "id", path, issues);
      if (id) {
        if (targetIds.has(id)) issue(issues, `${path}.id`, "重复");
        targetIds.add(id);
      }
      expectString(obj, "label", path, issues);
      expectUnit(obj, "unit", path, issues);
      expectPositiveInt(obj, "precision", path, issues);
    });
  }

  const outputSpec = expectObject(root.outputSpec, "$.outputSpec", issues);
  if (outputSpec) {
    if (outputSpec.showEventCoordinates !== true) {
      issue(issues, "$.outputSpec.showEventCoordinates", "必须为 true");
    }
    if (outputSpec.accelerationMode !== "magnitude") {
      issue(issues, "$.outputSpec.accelerationMode", "必须为 magnitude");
    }
    if (outputSpec.showVectorArrows !== undefined && typeof outputSpec.showVectorArrows !== "boolean") {
      issue(issues, "$.outputSpec.showVectorArrows", "必须是布尔值");
    }
    expectPositiveInt(outputSpec, "precision", "$.outputSpec", issues);
    if (outputSpec.answerFormat !== undefined) {
      const format = expectObject(outputSpec.answerFormat, "$.outputSpec.answerFormat", issues);
      if (format) {
        expectPositiveInt(format, "significantDigits", "$.outputSpec.answerFormat", issues);
        const decimals = format.decimalPlaces;
        if (
          decimals !== undefined &&
          (typeof decimals !== "number" || !Number.isInteger(decimals) || decimals < 0)
        ) {
          issue(issues, "$.outputSpec.answerFormat.decimalPlaces", "必须是非负整数");
        }
        if (format.source !== "explicit" && format.source !== "inferred") {
          issue(issues, "$.outputSpec.answerFormat.source", "必须是 explicit 或 inferred");
        }
      }
    }
  }

  expectValidation(root.validation, "$.validation", issues);

  const parseMeta = expectObject(root.parseMeta, "$.parseMeta", issues);
  if (parseMeta) {
    expectEnum(parseMeta, "parser", "$.parseMeta", PARSERS, issues);
    expectConfidence(parseMeta, "$.parseMeta", issues);
    expectStringArray(parseMeta, "unresolved", "$.parseMeta", issues);
    expectStringArray(parseMeta, "warnings", "$.parseMeta", issues);
  }

  if (root.revisions !== undefined) {
    const revisions = expectArray(root, "revisions", "$", issues);
    if (revisions) {
      revisions.forEach((item, index) => {
        const path = `$.revisions[${index}]`;
        const obj = expectObject(item, path, issues);
        if (!obj) return;
        expectString(obj, "field", path, issues);
        expectString(obj, "correctedAt", path, issues);
        if (obj.source !== "user") issue(issues, `${path}.source`, "必须是 user");
        const primitive = (value: unknown): boolean =>
          typeof value === "string" ||
          typeof value === "number" ||
          typeof value === "boolean" ||
          value === null;
        if (!primitive(obj.originalValue)) {
          issue(issues, `${path}.originalValue`, "必须是原始值或 null");
        }
        if (!primitive(obj.correctedValue)) {
          issue(issues, `${path}.correctedValue`, "必须是标量值");
        }
        expectOptionalString(obj, "note", path, issues);
      });
    }
  }

  return issues;
}

/** 结构校验：只检查 schema 合法性与内部引用一致性，不因信息不全而拒绝 */
export function validateProblemIR(value: unknown): value is ProblemIR {
  const issues = collectIssues(value);
  if (issues.length > 0) throw new ProblemIRValidationError(issues);
  return true;
}

export function isProblemIR(value: unknown): value is ProblemIR {
  try {
    return validateProblemIR(value);
  } catch {
    return false;
  }
}

export interface ProblemAssessment {
  status: SceneStatus;
  unknowns: UnknownIR[];
  issues: string[];
}

/**
 * 完整性评估：把缺失信息转成 unknowns + status，而不是抛异常。
 * 这是文档 §6 的"不确定性管理"入口，ready_for_simulation 才能交给引擎。
 */
export function assessProblemIR(ir: ProblemIR): ProblemAssessment {
  const unknowns: UnknownIR[] = [...ir.unknowns];
  const givenIds = new Set(ir.givens.map((g) => g.id));
  const targetIds = new Set(ir.targets.map((t) => t.id));
  const assumptionKeys = new Set(
    ir.assumptions.flatMap((a) => [a.field, String(a.value)]),
  );

  const capability = getScenarioRecipe(ir.scenario.kind)?.capability;
  if (capability) {
    // 已存在的未知量要按 field 去重：补参后会重新评估，
    // 若不去重，targets/assumptions 这类会被重复追加一遍。
    const known = new Set(unknowns.map((u) => u.field));
    const add = (unknown: UnknownIR): void => {
      if (known.has(unknown.field)) return;
      known.add(unknown.field);
      unknowns.push(unknown);
    };

    for (const id of capability.requiredGivens) {
      if (!givenIds.has(id)) {
        add({
          field: `givens.${id}`,
          reason: "missing_parameter",
          importance: "required",
          questionToUser: `请提供参数 ${id}`,
        });
      }
    }
    for (const id of capability.requiredTargets) {
      if (!targetIds.has(id)) {
        add({ field: `targets.${id}`, reason: "missing_target", importance: "required" });
      }
    }
    for (const id of capability.requiredAssumptions) {
      if (!assumptionKeys.has(id)) {
        add({
          field: `assumptions.${id}`,
          reason: "missing_assumption",
          importance: "required",
        });
      }
    }
  }

  const hasRequired = unknowns.some((u) => u.importance === "required");
  const status: SceneStatus = hasRequired
    ? "missing_information"
    : unknowns.length > 0
      ? "needs_confirmation"
      : "ready_for_simulation";

  return {
    status,
    unknowns,
    issues: unknowns.map((u) => `${u.field}: ${u.reason}`),
  };
}
