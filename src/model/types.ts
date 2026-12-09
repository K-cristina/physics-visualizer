export interface ModelVec2 {
  x: number;
  y: number;
}

export type ModelUnitSystem = "SI";

export interface ModelFrame {
  id: "world-xy-y-up";
  origin: ModelVec2;
  basis: { x: ModelVec2; y: ModelVec2 };
  gravityDirection: ModelVec2;
  /** 运动平面；水平平面时重力垂直于求解平面 */
  plane?: "vertical" | "horizontal";
  gravityInPlane?: boolean;
  units: {
    length: "m";
    mass: "kg";
    time: "s";
    angle: "rad";
    force: "N";
    energy: "J";
  };
  anchorReason: string;
  ambiguous: boolean;
  candidates?: ModelFrame[];
}

export interface ModelBody {
  id: string;
  mass: number;
  position: ModelVec2;
  velocity: ModelVec2;
  acceleration: ModelVec2;
}

export interface ModelPhysicsState {
  time: number;
  body: ModelBody;
  stageId: string;
  q: Record<string, number>;
  activeConstraints: string[];
  forces: Record<string, ModelVec2>;
  scalars: Record<string, number>;
  /** 多物体扩展位；单物体场景可不填，body 仍是主物体快照 */
  bodies?: Record<string, ModelBody>;
}

export type ModelGeometryDef =
  | {
      kind: "line";
      id: string;
      from: ModelVec2;
      to: ModelVec2;
      tangent: ModelVec2;
      normal: ModelVec2;
      slopeAngle?: number;
    }
  | {
      kind: "circle";
      id: string;
      center: ModelVec2;
      radius: number;
      startAngle: number;
      endAngle?: number;
      direction: 1 | -1;
    }
  | {
      kind: "ground";
      id: string;
      y: number;
    }
  | {
      kind: "vertical_plane";
      id: string;
      x: number;
      normal?: ModelVec2;
    }
  | {
      kind: "spring";
      id: string;
      anchor: ModelVec2;
      axis: ModelVec2;
      restLength: number;
    }
  | {
      kind: "pulley";
      id: string;
      center: ModelVec2;
      radius: number;
      /** 当前仅支持定滑轮；动滑轮留待 P2 */
      axle?: "fixed";
    }
  | {
      kind: "wedge";
      id: string;
      /** 随劈一起水平运动的物体 id */
      bodyId: string;
      angle: number;
      /** 斜面上物体的初始位置 */
      origin: ModelVec2;
      /** 沿斜面向下的单位方向 */
      tangent: ModelVec2;
    };

export interface ModelForceDef {
  id: string;
  kind: "gravity" | "normal" | "friction" | "applied" | "spring" | "tension" | "drag";
  dependsOn: string[];
  coefficient?: number;
  geometryId?: string;
  bodyId?: string;
  direction?: ModelVec2;
  directionMode?: "global" | "tangent" | "anti_tangent" | "angle_to_tangent";
  angle?: number;
  magnitude?: number;
  springConstant?: number;
  restLength?: number;
  anchor?: ModelVec2;
  /** 静摩擦 / 动摩擦模式；默认按动摩擦处理 */
  frictionMode?: "kinetic" | "static";
  /** 摩擦作用的另一物体，用于双体接触 */
  pairBodyId?: string;
  /** 显式法向力；缺省取 m·g */
  normalForce?: number;
  description?: string;
}

export interface ModelConstraintDef {
  id: string;
  kind: "line" | "circle" | "ground" | "spring" | "rope" | "contact" | "implicit";
  side: "unilateral-inner" | "unilateral-outer" | "bilateral";
  geometryId: string;
  /** rope 约束的两端物体 */
  bodyId?: string;
  otherBodyId?: string;
  /** rope 两端各自沿绳运动方向（内核归一化） */
  direction?: ModelVec2;
  otherDirection?: ModelVec2;
  description?: string;
}

export interface ModelStageDef {
  id: string;
  motionId: string;
  forceIds: string[];
  constraintIds: string[];
  eventIds: string[];
  /** 该阶段主几何；运动模型据此取 line/circle，不再依赖固定 id */
  geometryId?: string;
  /** 声明式终止阶段；替代主循环里的固定 TERMINAL_STAGES */
  terminal?: boolean;
}

export interface ModelEventDef {
  id: string;
  type: string;
  priority: number;
  fromStages: string[];
  geometryId?: string;
  nextStageId?: string;
  /** 碰撞恢复系数；缺省 0（完全非弹性） */
  restitution?: number;
  description?: string;
}

/**
 * 求解目标 → 引擎量的映射声明。
 * Builder 依据题目问项填写，结果层据此从帧/事件中取值，不反向依赖 ProblemIR。
 */
export type ModelOutputSource =
  | { kind: "event_time"; eventType: string; order?: "first" | "last" }
  | { kind: "event_position"; eventType: string; component: "x" | "y" | "horizontal_from_origin" }
  | { kind: "event_speed"; eventType: string }
  | { kind: "event_acceleration_magnitude"; eventType: string }
  /**
   * 从状态标量取值。不带 eventType 时取末帧；带 eventType 时取该事件所在帧，
   * 因此事件 action 写入的 scalars（如碰撞前速度、staticOk）也能被问项取到。
   */
  | {
      kind: "scalar";
      key: string;
      eventType?: string;
      order?: "first" | "last";
      /** 把仿真数值标注为布尔或符号答案；不填则按 number 处理 */
      cast?: "boolean" | "symbolic";
      /** cast=symbolic 时展示的精确文本，如 "√(2h/g)" */
      symbolic?: string;
    }
  /** 从广义坐标 q 取值，例如弹簧伸长量存在 q.x */
  | {
      kind: "state_q";
      key: string;
      eventType?: string;
      order?: "first" | "last";
      cast?: "boolean" | "symbolic";
      symbolic?: string;
    }
  /**
   * 从物体状态取值。多体场景用 bodyId 指定；单体场景 bodyId 与主物体 id 相同时
   * 回退到 state.body。component 省略时取矢量模长。
   */
  | {
      kind: "body_state";
      bodyId: string;
      field: "position" | "velocity" | "acceleration";
      component?: "x" | "y" | "magnitude";
      eventType?: string;
      order?: "first" | "last";
    };

export interface ModelOutputDef {
  id: string;
  label: string;
  unit: string;
  source: ModelOutputSource;
}

export interface ModelSceneConfig {
  id: string;
  units: ModelUnitSystem;
  frame: ModelFrame;
  environment: { gravity: number; airResistance: boolean; groundY: number };
  bodies: ModelBody[];
  geometry: ModelGeometryDef[];
  forces: ModelForceDef[];
  constraints: ModelConstraintDef[];
  initial: {
    stageId: string;
    body: ModelBody;
    q: Record<string, number>;
    activeConstraints: string[];
  };
  stageGraph: ModelStageDef[];
  events: ModelEventDef[];
  /** 可选：求解目标映射，物理内核不读取 */
  outputs?: ModelOutputDef[];
}

export interface ModelPreviousContext {
  state: ModelPhysicsState;
  q: Record<string, number>;
}

export interface ModelContext {
  time: number;
  state: ModelPhysicsState;
  scene: ModelSceneConfig;
  q: Record<string, number>;
  geometry: Record<string, ModelGeometryDef>;
  previous?: ModelPreviousContext;
}

export interface ModelStepResult {
  q: Record<string, number>;
  state: ModelPhysicsState;
}

export interface ModelForceModel {
  id: string;
  kind: ModelForceDef["kind"];
  dependsOn: string[];
  evaluate(ctx: ModelContext): ModelVec2;
  potentialEnergy?(ctx: ModelContext): number;
}

export interface ModelConstraintModel {
  id: string;
  kind: ModelConstraintDef["kind"];
  side: ModelConstraintDef["side"];
  toWorld(q: Record<string, number>, ctx: ModelContext): ModelVec2;
  tangentAt(q: Record<string, number>, ctx: ModelContext): ModelVec2;
  normalAt(q: Record<string, number>, ctx: ModelContext): ModelVec2;
  reaction(ctx: ModelContext): ModelVec2;
  residual(ctx: ModelContext): number;
  isWithinDomain(point: ModelVec2, ctx: ModelContext): boolean;
}

export interface ModelMotionModel {
  id: string;
  coords: string[];
  initialize(state: ModelPhysicsState, scene: ModelSceneConfig): Record<string, number>;
  derivative(q: Record<string, number>, ctx: ModelContext): Record<string, number>;
  integrate(q: Record<string, number>, ctx: ModelContext, h: number): ModelStepResult;
  toWorld(q: Record<string, number>, ctx: ModelContext): ModelPhysicsState;
}

export interface ModelEventProbe {
  integrate(h: number): ModelStepResult;
  hasEvent(result: ModelStepResult): boolean;
}

export interface ModelStatePatch {
  bodyId?: string;
  /** 同时更新多个物体（相对静止、碰撞冲量） */
  bodyPatches?: Record<
    string,
    {
      position?: ModelVec2;
      velocity?: ModelVec2;
      acceleration?: ModelVec2;
    }
  >;
  q?: Record<string, number>;
  position?: ModelVec2;
  velocity?: ModelVec2;
  activeConstraints?: { activate?: string[]; deactivate?: string[] };
  stageId?: string;
  scalars?: Record<string, number>;
  forces?: Record<string, ModelVec2>;
  terminate?: boolean;
}

export interface ModelEventModel {
  id: string;
  type: string;
  priority: number;
  fromStages: string[];
  guard(ctx: ModelContext): boolean;
  condition(ctx: ModelContext): boolean;
  locate(probe: ModelEventProbe, h: number, iterations?: number): number;
  action(ctx: ModelContext): ModelStatePatch;
  estimateTime?(ctx: ModelContext): number;
  /** 二分定位谓词；未提供时按 estimateTime 给出的步长触发，不做二分 */
  locateCondition?(ctx: ModelContext, previous: ModelPreviousContext): boolean;
  /** 事件后是否需要按新阶段的运动模型重建 q */
  rebuildNextStage?: boolean;
}

export interface ModelSimulationEvent {
  id: string;
  type: string;
  time: number;
  position: ModelVec2;
  velocity: ModelVec2;
  previousStage: string;
  nextStage: string;
}

export interface ModelSimulationResult {
  frames: ModelPhysicsState[];
  events: ModelSimulationEvent[];
  meta: {
    dt: number;
    duration: number;
    solver: string;
    tolerance: Record<string, number>;
  };
}

/** 内核仿真选项：模型层自给，不依赖 legacy 的 SimulationOptions。 */
export interface ModelSimulationOptions {
  dt?: number;
  maxDuration?: number;
}
