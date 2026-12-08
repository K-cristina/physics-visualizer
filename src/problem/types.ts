/**
 * ProblemIR — 对外契约（对齐《Physics Scene Parser V1.0》§4 / §5）
 *
 * 命名约定：沿用 TypeScript camelCase，语义与 §5 字段一一对应：
 *   schemaVersion ↔ schema_version, sceneId ↔ scene_id, questionId ↔ question_id,
 *   givens ↔ known_parameters, bodies ↔ objects, targets ↔ requested_outputs,
 *   outputSpec ↔ output_spec, parseMeta ↔ parse_meta, validation ↔ validation。
 * 对外 JSON 直接序列化本结构，不引入第二套 schema 映射层。
 */

export type SIUnit =
  | "m"
  | "s"
  | "kg"
  | "m/s"
  | "m/s^2"
  | "N"
  | "N/m"
  | "J"
  | "rad";

/** §4.2 / §6.3：参数来源分类 */
export type SourceType = "explicit" | "inferred" | "default" | "derived" | "physical_model";

/** §6.4：场景状态机 */
export type SceneStatus =
  | "parsing"
  | "parsed"
  | "needs_confirmation"
  | "missing_information"
  | "validation_failed"
  | "ready_for_simulation";

/** §6.2：未知量重要程度 */
export type Importance = "required" | "optional" | "conditional";

/** §4.9：候选事件验证状态 */
export type Verification = "pending_physics" | "confirmed" | "not_applicable";

export type ParserKind = "rule" | "llm" | "manual";

export interface Vec2 {
  x: number;
  y: number;
}

/** §5.3：图片来源区域 */
export interface SourceRegion {
  page?: number;
  bbox?: readonly [number, number, number, number];
}

/** §4.2 / §5.2 / §5.3：统一参数量，标准化值与原始值双保留 */
export interface Quantity {
  id: string;
  symbol?: string;
  label: string;
  value: number;
  unit: SIUnit;
  rawValue?: number;
  rawUnit?: string;
  sourceType: SourceType;
  sourceText?: string;
  span?: readonly [number, number];
  sourceRegion?: SourceRegion;
  confidence: number;
}

/** §4.1：物理对象。首期保留 ball/block/particle，映射为引擎 point_mass */
export interface PhysicsBodyIR {
  id: string;
  type: "ball" | "block" | "particle";
  mass?: Quantity | null;
  initial?: {
    position?: Vec2 | null;
    velocity?: Vec2 | null;
    motionState?: string;
  };
  sourceType?: SourceType;
  confidence?: number;
}

export type GeometryParam = number | string | Vec2 | null;

/** §4.3：几何结构。kind 覆盖文档首期列表，引擎暂不支持的类型只做契约表达 */
export interface GeometryIR {
  id: string;
  kind:
    | "table_top"
    | "ground"
    | "incline"
    | "circle"
    | "point"
    | "horizontal_plane"
    | "vertical_plane"
    | "circular_arc"
    | "straight_track"
    | "projectile_region"
    | "spring"
    | "pulley"
    | "wedge";
  params: Record<string, GeometryParam>;
  orientation?: string;
  sourceType: SourceType;
  confidence?: number;
}

/** §4.4：空间关系。引擎首期支持 contacts/lies_on/connected_geometry，其余只预留 */
export type RelationKind =
  | "contacts"
  | "attached_to"
  | "connected_by_rope"
  | "connected_by_spring"
  | "lies_on"
  | "inside"
  | "above"
  | "below"
  | "adjacent_to"
  | "fixed_to"
  | "connected_geometry";

/** 与引擎 ModelConstraintDef.side 对齐 */
export type ContactSide = "unilateral-inner" | "unilateral-outer" | "bilateral";

export interface RelationIR {
  id: string;
  type: RelationKind;
  sourceId: string;
  targetId: string;
  contactSide?: ContactSide | null;
  properties?: Record<string, GeometryParam>;
  sourceType: SourceType;
  verification?: Verification;
}

/** §4.5：物理约束（Parser 识别层，不代表已算出支持力） */
export interface ConstraintIR {
  id: string;
  type:
    | "contact_constraint"
    | "fixed_constraint"
    | "rope_constraint"
    | "spring_constraint"
    | "track_constraint"
    | "surface_constraint";
  objectId: string;
  geometryId: string;
  contactSide?: ContactSide | null;
  sourceType: SourceType;
}

/** §4.6：受力条件（Parser 只识别，不填支持力大小） */
export interface ForceIR {
  id: string;
  type:
    | "gravity"
    | "normal_force"
    | "friction"
    | "tension"
    | "spring_force"
    | "external_force"
    | "air_resistance";
  targetObject: string;
  magnitude?: Quantity | null;
  sourceType: SourceType;
}

/** §4.7：初始条件 */
export interface InitialConditionIR {
  objectId: string;
  position?: Vec2 | null;
  velocity?: Vec2 | null;
  acceleration?: Vec2 | null;
  motionState?: string;
  sourceType: SourceType;
}

/** §4.8：候选运动阶段，实际是否发生由引擎判定 */
export interface MotionStageIR {
  id: string;
  objectId: string;
  motionType: string;
  regionId?: string;
  startCondition?: string;
  endCondition?: Record<string, GeometryParam>;
  sourceType: SourceType;
}

/** §4.9：候选事件，不得直接当作已发生事件 */
export interface CandidateEventIR {
  id: string;
  type:
    | "release"
    | "enter_track"
    | "reach_position"
    | "turning_point"
    | "collision"
    | "detachment"
    | "landing"
    | "rope_slack"
    | "stop";
  objectId: string;
  trigger?: Record<string, GeometryParam>;
  sourceType: SourceType;
  verification: "pending_physics";
}

/** §6.2：未知量 */
export interface UnknownIR {
  field: string;
  reason: string;
  importance: Importance;
  questionToUser?: string;
}

/** §6.3：结构化假设 */
export interface AssumptionIR {
  field: string;
  value: string | number | boolean;
  reason: string;
  sourceType: SourceType;
}

export interface TargetIR {
  id: string;
  label: string;
  unit: SIUnit;
  precision?: number;
}

/** §5.1 / §8.4：静态校验结果，不等于运动结果正确 */
export interface ValidationIR {
  schemaValid: boolean;
  parametersComplete: boolean;
  geometryValid: boolean;
  constraintsValid: boolean;
  issues: string[];
}

/** §8.3 / §11：用户修正记录，不覆盖原始识别结果 */
export interface SceneRevisionIR {
  field: string;
  originalValue: string | number | boolean | null;
  correctedValue: string | number | boolean;
  source: "user";
  correctedAt: string;
  note?: string;
}

export interface ProblemIR {
  schemaVersion: "1.0";
  sceneId: string;
  questionId: string;

  source: {
    kind: "gaokao_text";
    text: string;
    images?: string[];
  };
  scenario: {
    kind: string;
    confidence: number;
    evidence: string[];
  };
  frame: {
    units: "SI";
    originAnchor: string;
    origin?: Vec2;
    xAxis: string;
    yAxis: string;
    gravityDirection: Vec2;
    groundYExpr?: string;
  };

  givens: Quantity[];
  assumptions: AssumptionIR[];
  bodies: PhysicsBodyIR[];
  geometry: GeometryIR[];
  relations: RelationIR[];
  constraints: ConstraintIR[];
  forces: ForceIR[];
  initialConditions: InitialConditionIR[];
  motionStages: MotionStageIR[];
  candidateEvents: CandidateEventIR[];

  unknowns: UnknownIR[];
  targets: TargetIR[];

  outputSpec: {
    showEventCoordinates: true;
    accelerationMode: "magnitude";
    showVectorArrows?: boolean;
    precision?: number;
    /**
     * §5.4 答案呈现格式，按高考阅卷要求：
     * 有效数字位数与题目给定数据一致，题目明确要求时按要求。
     */
    answerFormat?: {
      significantDigits?: number;
      decimalPlaces?: number;
      source: "explicit" | "inferred";
    };
  };
  validation: ValidationIR;
  parseMeta: {
    parser: ParserKind;
    confidence: number;
    unresolved: string[];
    warnings: string[];
  };
  revisions?: SceneRevisionIR[];
  status: SceneStatus;
}

export class ProblemIRValidationError extends Error {
  constructor(public readonly issues: string[]) {
    super(`ProblemIR 校验失败：${issues.join("；")}`);
    this.name = "ProblemIRValidationError";
  }
}
