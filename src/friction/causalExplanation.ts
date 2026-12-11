import type {
  FrictionStage,
  FrictionTeachingBoundary,
  FrictionTeachingViewModel,
} from "./types.js";
import { FRICTION_CASE_ID, FRICTION_CASE_SCHEMA_VERSION } from "./types.js";

/**
 * 六步动态因果解释的数据模型（P1-03）。
 *
 * 职责边界：
 * - 唯一输入是 P1-01 的 FrictionTeachingViewModel；不接收 result、snapshot，
 *   不持有定时器/播放器，不重算任何物理方程。
 * - 所有数值证据直接读取 ViewModel.readings / ViewModel.boundary，
 *   因此与 A/B/C/D 通道同帧同源。
 * - 文案中的 {tc} / {duration} 等占位符由渲染层用同源数值替换，
 *   因果层只提供模板，不内嵌“看起来像基准值”的硬编码数值。
 */

const TIME_EPS = 1e-9;

export type FrictionCausalStepId = "E1" | "E2" | "E3" | "E4" | "E5" | "E6";

export type FrictionCausalStepStatus = "upcoming" | "active" | "completed";

/** 曲线 ID 与 P1-02 的 FrictionChartSeriesId 取值一致，此处独立定义避免跨任务耦合。 */
export type FrictionCausalCurveId =
  | "force-applied"
  | "force-friction"
  | "acceleration"
  | "velocity"
  | "position";

export type FrictionCausalPhase =
  | "static"
  | "critical"
  | "slip-transition"
  | "sliding";

export type FrictionCausalEvidenceSource =
  | "readings"
  | "boundary.staticSide"
  | "boundary.rightLimit";

export interface FrictionCausalEvidence {
  label: string;
  /** 直接来自 ViewModel，不在本模块运算生成。 */
  value: number;
  unit: string;
  source: FrictionCausalEvidenceSource;
  curveId?: FrictionCausalCurveId;
}

export interface FrictionCausalStepDefinition {
  readonly id: FrictionCausalStepId;
  readonly title: string;
  readonly conclusion: string;
  readonly reason: string;
  readonly phase: FrictionCausalPhase;
  readonly eventSemantics: string;
  readonly curveIds: readonly FrictionCausalCurveId[];
}

/** 顺序严格遵循 P1 Teaching Design v0.1 第 5.1 节，不重排、不删减。 */
export const FRICTION_CAUSAL_STEPS: readonly FrictionCausalStepDefinition[] = [
  {
    id: "E1",
    title: "拉力逐渐增加",
    conclusion: "外力按 F(t)=2t 增大，方向向右。",
    reason: "标准案例的拉力增长率为 2 N/s，时间越晚拉力越大；这是整个因果链的起点。",
    phase: "static",
    eventSemantics: "静止阶段内，SLIP_START 之前",
    curveIds: ["force-applied"],
  },
  {
    id: "E2",
    title: "静摩擦力同步增加",
    conclusion: "物体仍静止，静摩擦力按需平衡拉力，合力为零。",
    reason:
      "静摩擦力是可变的约束力：未达到上限前它随拉力同步变化，f_s=F，因此 a=v=x=0；它不是一直等于最大静摩擦力。",
    phase: "static",
    eventSemantics: "静止阶段内，与 E1 时间重叠（两者不是互斥时间区间）",
    curveIds: ["force-applied", "force-friction", "acceleration", "velocity", "position"],
  },
  {
    id: "E3",
    title: "达到最大静摩擦力",
    conclusion: "t = {tc} s，静摩擦力达到 {fMax} N 的上限。",
    reason:
      "拉力增长到与最大静摩擦力相等时，静止侧的边界读数即为上限；此刻仍按 static 侧取值，a=0。",
    phase: "critical",
    eventSemantics: "临界边界 t = {tc} s，SLIP_START，static 侧",
    curveIds: ["force-applied", "force-friction"],
  },
  {
    id: "E4",
    title: "静止约束不能继续维持",
    conclusion: "拉力超过最大静摩擦力后，静止状态无法继续维持。",
    reason:
      "在 t = {tc} s 时 F = f_s,max = {fMax} N；此后 F > {fMax} N，接触面能提供的静止约束已到极限，物体进入滑动阶段。",
    phase: "slip-transition",
    eventSemantics: "紧邻临界之后，由 SLIP_START 触发，sliding 侧",
    curveIds: ["force-applied", "force-friction"],
  },
  {
    id: "E5",
    title: "摩擦力切换为滑动摩擦力",
    conclusion: "摩擦力大小由 {fMax} N 变为 {fk} N，方向仍与滑动方向相反。",
    reason:
      "临界处存在真实跳变：静止侧右极限取滑动阶段读数，摩擦力不平滑过渡；滑动阶段摩擦力保持 {fk} N。",
    phase: "slip-transition",
    eventSemantics: "紧邻 E4 之后，同一 SLIP_START 事件的摩擦力切换",
    curveIds: ["force-friction", "acceleration"],
  },
  {
    id: "E6",
    title: "合力不为零，物体开始加速",
    conclusion: "拉力大于滑动摩擦力，合力向右，速度与位移开始增长。",
    reason:
      "滑动阶段 f_k={fk} N 保持不变而拉力继续增大，合力 F_net=F−f_k 向右，a=F_net/m 非零，因此 v 与 x 持续增长。",
    phase: "sliding",
    eventSemantics: "滑动阶段，SLIP_START 之后，持续至 {duration} s",
    curveIds: ["force-applied", "force-friction", "acceleration", "velocity", "position"],
  },
] as const;

export interface FrictionCausalStepView extends FrictionCausalStepDefinition {
  status: FrictionCausalStepStatus;
  /** 当前 ViewModel 的阶段；与步骤自身 phase 语义区分。 */
  currentStage: FrictionStage;
  boundarySide: FrictionTeachingBoundary["side"];
  evidence: FrictionCausalEvidence[];
}

export interface FrictionCausalBoundaryComparison {
  criticalTime: number;
  isCriticalBoundary: boolean;
  side: FrictionTeachingBoundary["side"];
  staticSide: FrictionTeachingBoundary["staticSide"];
  rightLimit: FrictionTeachingBoundary["rightLimit"];
  staticReadingNote: string;
  rightLimitNote: string;
}

export interface FrictionCausalExplanation {
  caseId: typeof FRICTION_CASE_ID;
  schemaVersion: typeof FRICTION_CASE_SCHEMA_VERSION;
  /** 与 ViewModel / snapshot.time 严格相同。 */
  time: number;
  duration: number;
  criticalTime: number;
  stage: FrictionStage;
  boundarySide: FrictionTeachingBoundary["side"];
  isCriticalBoundary: boolean;
  /** 仅 t = duration 为真：六步全部 completed，且不引入新的物理过程。 */
  isSummary: boolean;
  summaryText: string | null;
  boundary: FrictionCausalBoundaryComparison;
  steps: FrictionCausalStepView[];
}

function evidence(
  label: string,
  value: number,
  unit: string,
  source: FrictionCausalEvidenceSource,
  curveId?: FrictionCausalCurveId,
): FrictionCausalEvidence {
  return curveId ? { label, value, unit, source, curveId } : { label, value, unit, source };
}

/** 每一步的数值证据；所有 value 均直接取自 ViewModel 字段。 */
export function getCausalStepEvidence(
  stepId: FrictionCausalStepId,
  vm: FrictionTeachingViewModel,
): FrictionCausalEvidence[] {
  const { readings, boundary } = vm;
  switch (stepId) {
    case "E1":
      return [
        evidence("当前时间 t", readings.time, "s", "readings"),
        evidence("当前拉力 F", readings.appliedForce, "N", "readings", "force-applied"),
      ];
    case "E2": {
      const staticSideReading =
        readings.stage === "static" && readings.frictionType === "static";
      const balance = staticSideReading
        ? [
            evidence(
              "静摩擦力 f_s（按需平衡拉力）",
              readings.friction,
              "N",
              "readings",
              "force-friction",
            ),
            evidence("当前拉力 F", readings.appliedForce, "N", "readings", "force-applied"),
          ]
        : [
            evidence(
              "临界静摩擦力 f_s,max（静止侧）",
              boundary.staticSide.friction,
              "N",
              "boundary.staticSide",
              "force-friction",
            ),
            evidence(
              "当前摩擦力 f（滑动侧）",
              readings.friction,
              "N",
              "readings",
              "force-friction",
            ),
          ];
      return [
        ...balance,
        evidence("当前加速度 a", readings.acceleration, "m/s²", "readings", "acceleration"),
        evidence("当前速度 v", readings.velocity, "m/s", "readings", "velocity"),
        evidence("当前位移 x", readings.position, "m", "readings", "position"),
      ];
    }
    case "E3": {
      const right = boundary.rightLimit;
      return [
        evidence(
          "静止侧边界读数 f_s,max（亦等于临界拉力）",
          boundary.staticSide.friction,
          "N",
          "boundary.staticSide",
          "force-friction",
        ),
        evidence(
          "静止侧加速度 a",
          boundary.staticSide.acceleration,
          "m/s²",
          "boundary.staticSide",
          "acceleration",
        ),
        ...(right
          ? [
              evidence(
                "滑动侧右极限 f_k",
                right.friction,
                "N",
                "boundary.rightLimit",
                "force-friction",
              ),
              evidence(
                "滑动侧右极限 a(t_c+)",
                right.acceleration,
                "m/s²",
                "boundary.rightLimit",
                "acceleration",
              ),
            ]
          : []),
      ];
    }
    case "E4":
      return [
        evidence("当前拉力 F", readings.appliedForce, "N", "readings", "force-applied"),
        evidence(
          "静止约束上限 f_s,max",
          boundary.staticSide.friction,
          "N",
          "boundary.staticSide",
          "force-friction",
        ),
      ];
    case "E5": {
      const right = boundary.rightLimit;
      return [
        evidence(
          "静止侧摩擦力 f_s,max",
          boundary.staticSide.friction,
          "N",
          "boundary.staticSide",
          "force-friction",
        ),
        ...(right
          ? [
              evidence(
                "滑动侧右极限摩擦力 f_k",
                right.friction,
                "N",
                "boundary.rightLimit",
                "force-friction",
              ),
              evidence(
                "滑动侧右极限加速度 a(t_c+)",
                right.acceleration,
                "m/s²",
                "boundary.rightLimit",
                "acceleration",
              ),
            ]
          : []),
        evidence("当前摩擦力 f", readings.friction, "N", "readings", "force-friction"),
      ];
    }
    case "E6": {
      const kinetic =
        readings.stage === "sliding"
          ? evidence("滑动摩擦力 f_k", readings.friction, "N", "readings", "force-friction")
          : boundary.rightLimit
            ? evidence(
                "滑动侧右极限摩擦力 f_k",
                boundary.rightLimit.friction,
                "N",
                "boundary.rightLimit",
                "force-friction",
              )
            : evidence("当前摩擦力 f", readings.friction, "N", "readings", "force-friction");
      return [
        evidence("当前拉力 F", readings.appliedForce, "N", "readings", "force-applied"),
        kinetic,
        evidence("当前加速度 a", readings.acceleration, "m/s²", "readings", "acceleration"),
        evidence("当前速度 v", readings.velocity, "m/s", "readings", "velocity"),
        evidence("当前位移 x", readings.position, "m", "readings", "position"),
      ];
    }
  }
}

/**
 * 纯函数状态映射：0≤t<tc 时 E1/E2 active；t=tc 时 E3 active；
 * tc<t<4 时 E1–E5 completed、E6 active；t=4 时六步 completed/总结。
 * 时间侧使用 P1-01 ViewModel 的 boundary.side，确保与 C3 语义一致。
 */
export function mapCausalStepStatuses(
  vm: FrictionTeachingViewModel,
): Record<FrictionCausalStepId, FrictionCausalStepStatus> {
  const isSummary = Math.abs(vm.time - vm.duration) <= TIME_EPS;
  if (vm.boundary.side === "before") {
    return {
      E1: "active",
      E2: "active",
      E3: "upcoming",
      E4: "upcoming",
      E5: "upcoming",
      E6: "upcoming",
    };
  }
  if (vm.boundary.side === "at-critical") {
    return {
      E1: "completed",
      E2: "completed",
      E3: "active",
      E4: "upcoming",
      E5: "upcoming",
      E6: "upcoming",
    };
  }
  return {
    E1: "completed",
    E2: "completed",
    E3: "completed",
    E4: "completed",
    E5: "completed",
    E6: isSummary ? "completed" : "active",
  };
}

function buildBoundaryComparison(vm: FrictionTeachingViewModel): FrictionCausalBoundaryComparison {
  const { boundary } = vm;
  return {
    criticalTime: boundary.criticalTime,
    isCriticalBoundary: boundary.isCriticalBoundary,
    side: boundary.side,
    staticSide: { ...boundary.staticSide },
    rightLimit: boundary.rightLimit ? { ...boundary.rightLimit } : null,
    staticReadingNote:
      "t = {tc} s 为临界边界，当前帧按静止侧（static）读数：f = {fStatic} N，a = {aStatic} m/s²；速度、位置连续。",
    rightLimitNote: boundary.rightLimit
      ? "同一横坐标的滑动侧（sliding）右极限（f = {fRight} N，a = {aRight} m/s²）单独列出，不覆盖当前帧读数。"
      : "事件帧未提供 sliding 侧右极限，无法展示右侧对照值。",
  };
}

/** 从统一 ViewModel 构造完整因果解释；不修改任何输入。 */
export function buildCausalExplanation(
  vm: FrictionTeachingViewModel,
): FrictionCausalExplanation {
  const statuses = mapCausalStepStatuses(vm);
  const isSummary = Math.abs(vm.time - vm.duration) <= TIME_EPS;
  return {
    caseId: FRICTION_CASE_ID,
    schemaVersion: FRICTION_CASE_SCHEMA_VERSION,
    time: vm.time,
    duration: vm.duration,
    criticalTime: vm.boundary.criticalTime,
    stage: vm.readings.stage,
    boundarySide: vm.boundary.side,
    isCriticalBoundary: vm.boundary.isCriticalBoundary,
    isSummary,
    summaryText: isSummary
      ? "仿真到达 {duration} s 终点：六步因果链均已完成，不引入仿真结束后的新物理过程。"
      : null,
    boundary: buildBoundaryComparison(vm),
    steps: FRICTION_CAUSAL_STEPS.map((step) => ({
      ...step,
      status: statuses[step.id],
      currentStage: vm.readings.stage,
      boundarySide: vm.boundary.side,
      evidence: getCausalStepEvidence(step.id, vm),
    })),
  };
}
