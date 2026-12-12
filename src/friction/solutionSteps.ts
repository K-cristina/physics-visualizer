import { buildExactFrictionCase, caseDisplayValues } from "./exactFrictionCase.js";
import { exactInteger, type ExactValue } from "./exactValue.js";
import { fillFormulaSource } from "./mathRenderer.js";
import { asApproximate, formatExactText, toMathFill } from "./numericFormatter.js";
import type {
  FrictionStage,
  FrictionCaseParameters,
  FrictionTeachingViewModel,
  MathFill,
  MathFormula,
} from "./types.js";
import { FRICTION_CASE_ID, FRICTION_CASE_SCHEMA_VERSION } from "./types.js";

/**
 * PHYS-FRICTION-001 五步规范解题内容模型（P2-002-001）。
 *
 * 职责边界：
 * - 唯一输入是 P1 统一教学 ViewModel；不接收 result / snapshot / config，
 *   不创建求解器、不重算物理、不含播放状态或计时器。
 * - 所有数值取自 vm.readings / vm.boundary / vm.parameters；
 *   文案模板中的占位符由这些同源数值填充，模块内不硬编码任何基准数值。
 * - 五步顺序与文案基线严格遵循
 *   specs/design/PHYS-FRICTION-P2-002-TEACHING-WORKBENCH-DESIGN-01.md §4.3。
 * - 本模块只输出数据契约，不做 E 面板 HTML/CSS 渲染（属 P2-002-002）。
 */

const TIME_EPS = 1e-9;

export type SolutionStepId = "S1" | "S2" | "S3" | "S4" | "S5";

/** 步骤状态：S1 始终 prerequisite；当前阶段步骤 focus；已建立前置 established；后续 upcoming。 */
export type SolutionStepStatus = "prerequisite" | "focus" | "established" | "upcoming";

/** 四种时间状态，决定步骤突出规则。 */
export type SolutionTimeState = "before-critical" | "at-critical" | "sliding" | "endpoint";

export type SolutionValueSource =
  | "parameters"
  | "readings"
  | "boundary.staticSide"
  | "boundary.rightLimit";

/**
 * 步骤定义：formulas 是 LaTeX 源（唯一显示来源）；
 * formulaTexts 是等效可读文本，只用于 aria-label 与解析失败降级，不直接显示。
 */
export interface SolutionStepDefinition {
  readonly id: SolutionStepId;
  readonly order: number;
  readonly title: string;
  readonly conclusion: string;
  readonly formulas: readonly string[];
  readonly formulaTexts: readonly string[];
  readonly explanation: string;
}

/** 顺序与标题严格遵循设计 §4.1 / §4.3，不重排、不删减。 */
export const SOLUTION_STEPS: readonly SolutionStepDefinition[] = [
  {
    id: "S1",
    order: 1,
    title: "研究对象与受力分析",
    conclusion: "研究对象为水平面上的物体，受重力 mg、支持力 N、水平向右的拉力 F 和水平方向的摩擦力 f。",
    formulas: [
      String.raw`N - mg = 0`,
      String.raw`N = mg = {normalForce} \mathrm{N}`,
    ],
    formulaTexts: ["N − mg = 0", "N = mg = {normalForce} N"],
    explanation: "竖直方向平衡，本案例中支持力等于重力。",
  },
  {
    id: "S2",
    order: 2,
    title: "静止阶段",
    conclusion: "物体尚未滑动时，水平方向合力为零，静摩擦力按需平衡拉力。",
    formulas: [
      String.raw`f_s = F`,
      String.raw`0 \le f_s \le f_{s,\max}`,
    ],
    formulaTexts: ["f_s = F", "0 ≤ f_s ≤ f_s,max"],
    explanation: "静摩擦力随拉力变化，满足 0 ≤ f_s ≤ {fMax} N；不能写成静摩擦力始终等于最大静摩擦力。",
  },
  {
    id: "S3",
    order: 3,
    title: "临界条件",
    conclusion: "拉力增大到最大静摩擦力时，物体达到即将滑动的临界状态。",
    formulas: [
      String.raw`F = f_{s,\max} = \mu_s N = \mu_s mg = {fMax} \mathrm{N}`,
      String.raw`t_c = \frac{f_{s,\max}}{k} = {tc} \mathrm{s}`,
    ],
    formulaTexts: [
      "F = f_s,max = μs·N = μs·mg = {fMax} N",
      "t_c = f_s,max / k = {tc} s",
    ],
    explanation: "临界时刻按静止侧读取：f_s = {fMax} N、a = 0；滑动侧右极限另列，不覆盖临界帧。",
  },
  {
    id: "S4",
    order: 4,
    title: "滑动阶段",
    conclusion: "拉力超过最大静摩擦力后物体开始向右滑动，摩擦力转为滑动摩擦力，方向与相对运动方向相反。",
    formulas: [String.raw`f_k = \mu_k N = \mu_k mg = {fk} \mathrm{N}`],
    formulaTexts: ["f_k = μk·N = μk·mg = {fk} N"],
    explanation: "本案例 N = mg 恒定，故滑动摩擦力保持 {fk} N；这是本案例特例，不是普遍结论。",
  },
  {
    id: "S5",
    order: 5,
    title: "运动分析",
    conclusion: "滑动时由牛顿第二定律，拉力大于滑动摩擦力，合力向右，物体向右加速。",
    formulas: [
      String.raw`F - f_k = m a`,
      String.raw`a = \frac{F - f_k}{m}`,
    ],
    formulaTexts: ["F − f_k = m·a", "a = (F − f_k)/m"],
    explanation: "本案例拉力继续增大而滑动摩擦力不变，合力向右，速度与位移持续增长。",
  },
] as const;

/** 一个精简数值证据：由 ViewModel 某字段提供，带明确来源。 */
export interface SolutionValue {
  label: string;
  value: number;
  unit: string;
  source: SolutionValueSource;
  /** 受控精确表达；solver 读数在不能证明精确形式时为 approximate。 */
  exact: ExactValue;
  /** 统一格式化后的学生可见文本。 */
  display: string;
}

/** 单步视图：插值后的文本 + LaTeX 公式 + 状态 + 精简数值。无事件语义/曲线关联等工程字段。 */
export interface SolutionStepView extends SolutionStepDefinition {
  status: SolutionStepStatus;
  conclusionText: string;
  /** 供 UI 渲染的 LaTeX 公式；普通文本 formulasText 只作 aria/降级用途。 */
  formulaLatex: readonly MathFormula[];
  formulasText: readonly string[];
  explanationText: string;
  values: readonly SolutionValue[];
}

/** 临界双侧读数：side / sideLabel 明确，防止两侧被合并。 */
export interface SolutionBoundarySide {
  readonly side: "static" | "sliding";
  readonly sideLabel: string;
  readonly friction: number;
  readonly acceleration: number;
  readonly velocity: number;
  readonly position: number;
}

export interface SolutionBoundary {
  readonly criticalTime: number;
  readonly staticSide: SolutionBoundarySide;
  readonly slidingRightLimit: SolutionBoundarySide | null;
  /** 临界读数统一走公式渲染入口：静止侧与滑动右极限各自独立。 */
  readonly staticFormula: MathFormula;
  readonly slidingFormula: MathFormula | null;
  /** 临界读数统一精确表达，供 E/B/C 使用同一 formatter。 */
  readonly staticFrictionExact: ExactValue;
  readonly staticAccelerationExact: ExactValue;
  readonly slidingFrictionExact: ExactValue | null;
  readonly slidingAccelerationExact: ExactValue | null;
}

/** 完整五步解题模型，供后续 E 面板消费。 */
export interface SolutionStepsModel {
  readonly caseId: typeof FRICTION_CASE_ID;
  readonly schemaVersion: typeof FRICTION_CASE_SCHEMA_VERSION;
  /** 与 vm.time / snapshot.time 严格一致。 */
  readonly time: number;
  readonly timeState: SolutionTimeState;
  readonly stage: FrictionStage;
  readonly isEndpoint: boolean;
  readonly summary: string | null;
  /** 来自 vm.parameters（原样投影自 result.config）。 */
  readonly parameters: FrictionCaseParameters;
  readonly boundary: SolutionBoundary;
  readonly steps: readonly SolutionStepView[];
}

/** 从精确案例映射汇总插值占位符；文案文本与 LaTeX 源共用同一 ExactValue。 */
interface TemplateValues {
  normalForce: string;
  fMax: string;
  fk: string;
  tc: string;
}

function templateValues(
  vm: FrictionTeachingViewModel,
  exactCase: ReturnType<typeof buildExactFrictionCase>,
): TemplateValues {
  return {
    normalForce: formatExactText(exactCase.normalForce),
    fMax: formatExactText(exactCase.maxStaticFriction),
    fk: vm.boundary.rightLimit ? formatExactText(exactCase.kineticFriction) : "不可用",
    tc: formatExactText(exactCase.criticalTime),
  };
}

function interpolate(template: string, values: TemplateValues): string {
  return template.replace(/\{(normalForce|fMax|fk|tc)\}/g, (match, key: keyof TemplateValues) =>
    key in values ? values[key] : match,
  );
}

/** 公式插值只接受 formatter 产出的 MathFillValue；缺失右极限填入 "?"。 */
function latexValues(
  vm: FrictionTeachingViewModel,
  exactCase: ReturnType<typeof buildExactFrictionCase>,
): Record<string, MathFill> {
  const hasRight = Boolean(vm.boundary.rightLimit);
  return {
    normalForce: toMathFill(exactCase.normalForce),
    fMax: toMathFill(exactCase.maxStaticFriction),
    fk: hasRight ? toMathFill(exactCase.kineticFriction) : undefined,
    tc: toMathFill(exactCase.criticalTime),
    fStatic: toMathFill(exactCase.maxStaticFriction),
    aStatic: toMathFill(exactInteger(0, "analytic-reading")),
    fRight: hasRight ? toMathFill(exactCase.kineticFriction) : undefined,
    aRight: hasRight ? toMathFill(exactCase.rightAcceleration) : undefined,
  };
}

/** 公式源只来自步骤定义中的 LaTeX 模板；可读文本单独作为 aria/降级文本。 */
function buildStepFormulas(
  step: SolutionStepDefinition,
  textual: TemplateValues,
  numeric: Record<string, MathFill>,
): MathFormula[] {
  return step.formulas.map((template, index) => ({
    id: `${step.id}-${index + 1}`,
    source: fillFormulaSource(template, numeric),
    mode: "display",
    accessibleText: interpolate(step.formulaTexts[index], textual),
  }));
}

function buildBoundaryFormulas(
  vm: FrictionTeachingViewModel,
  numeric: Record<string, MathFill>,
  exactCase: ReturnType<typeof buildExactFrictionCase>,
): { staticFormula: MathFormula; slidingFormula: MathFormula | null } {
  const staticFormula: MathFormula = {
    id: "boundary-static",
    source: fillFormulaSource(
      String.raw`f_s = {fStatic} \mathrm{N}, \quad a = {aStatic} \mathrm{m/s^2}`,
      numeric,
    ),
    mode: "inline",
    accessibleText: `f = ${formatExactText(exactCase.maxStaticFriction)} N，a = ${formatExactText(exactInteger(0, "analytic-reading"))} m/s²`,
  };
  const slidingFormula: MathFormula | null = vm.boundary.rightLimit
    ? {
        id: "boundary-sliding-right-limit",
        source: fillFormulaSource(
          String.raw`f_k = {fRight} \mathrm{N}, \quad a(t_c^+) = {aRight} \mathrm{m/s^2}`,
          numeric,
        ),
        mode: "inline",
        accessibleText: `f = ${formatExactText(exactCase.kineticFriction)} N，a = ${formatExactText(exactCase.rightAcceleration)} m/s²`,
      }
    : null;
  return { staticFormula, slidingFormula };
}

/** 四状态映射：先看临界边界，再看终点，最后按 side 分静止/滑动。 */
export function mapSolutionTimeState(vm: FrictionTeachingViewModel): SolutionTimeState {
  if (vm.boundary.isCriticalBoundary) return "at-critical";
  if (Math.abs(vm.time - vm.duration) <= TIME_EPS) return "endpoint";
  return vm.boundary.side === "before" ? "before-critical" : "sliding";
}

/** 步骤突出规则（设计 §5.2 + 任务卡 constraints）：S1 始终前置。 */
export function mapSolutionStepStatuses(
  timeState: SolutionTimeState,
): Record<SolutionStepId, SolutionStepStatus> {
  const base: Record<SolutionStepId, SolutionStepStatus> = {
    S1: "prerequisite",
    S2: "upcoming",
    S3: "upcoming",
    S4: "upcoming",
    S5: "upcoming",
  };
  switch (timeState) {
    case "before-critical":
      return { ...base, S2: "focus" };
    case "at-critical":
      return { ...base, S2: "established", S3: "focus" };
    case "sliding":
      return { ...base, S2: "established", S3: "established", S4: "focus", S5: "focus" };
    case "endpoint":
      return { ...base, S2: "established", S3: "established", S4: "established", S5: "focus" };
  }
}

/** 每步的精简数值证据（只保留解题所需，且标注来源）。 */
function stepValues(
  id: SolutionStepId,
  vm: FrictionTeachingViewModel,
  exactCase: ReturnType<typeof buildExactFrictionCase>,
  display: ReturnType<typeof caseDisplayValues>,
): readonly SolutionValue[] {
  const p = vm.parameters;
  const r = vm.readings;
  const s = vm.boundary.staticSide;
  const right = vm.boundary.rightLimit;
  const item = (
    label: string,
    value: number,
    unit: string,
    source: SolutionValueSource,
    exact: ExactValue,
  ): SolutionValue => ({
    label,
    value,
    unit,
    source,
    exact,
    display: formatExactText(exact, unit),
  });
  switch (id) {
    case "S1":
      return [
        item("质量 m", p.mass, "kg", "parameters", exactCase.mass),
        item("重力加速度 g", p.gravity, "m/s²", "parameters", exactCase.gravity),
        item("支持力 N", r.normalForce, "N", "readings", display.normalForce),
      ];
    case "S2":
      return [
        item(
          "最大静摩擦力 f_s,max",
          s.friction,
          "N",
          "boundary.staticSide",
          exactCase.maxStaticFriction,
        ),
      ];
    case "S3":
      return [
        item(
          "临界时刻 t_c",
          vm.boundary.criticalTime,
          "s",
          "boundary.staticSide",
          exactCase.criticalTime,
        ),
        item("拉力增长率 k", p.forceGrowthRate, "N/s", "parameters", exactCase.forceGrowthRate),
        item(
          "静摩擦因数 μs",
          p.staticFrictionCoefficient,
          "",
          "parameters",
          exactCase.staticCoefficient,
        ),
      ];
    case "S4":
      return [
        item(
          "滑动摩擦力 f_k",
          right ? right.friction : r.friction,
          "N",
          right ? "boundary.rightLimit" : "readings",
          right ? exactCase.kineticFriction : asApproximate(r.friction),
        ),
        item(
          "动摩擦因数 μk",
          p.kineticFrictionCoefficient,
          "",
          "parameters",
          exactCase.kineticCoefficient,
        ),
      ];
    case "S5":
      return [
        item("当前拉力 F", r.appliedForce, "N", "readings", display.appliedForce),
        item("当前摩擦力 f", r.friction, "N", "readings", display.friction),
        item("当前加速度 a", r.acceleration, "m/s²", "readings", display.acceleration),
        item("当前速度 v", r.velocity, "m/s", "readings", display.velocity),
        item("当前位移 x", r.position, "m", "readings", display.position),
      ];
  }
}

function buildBoundary(
  vm: FrictionTeachingViewModel,
  numeric: Record<string, MathFill>,
  exactCase: ReturnType<typeof buildExactFrictionCase>,
): SolutionBoundary {
  const s = vm.boundary.staticSide;
  const r = vm.boundary.rightLimit;
  const zero = exactInteger(0, "analytic-reading");
  return {
    ...buildBoundaryFormulas(vm, numeric, exactCase),
    staticFrictionExact: exactCase.maxStaticFriction,
    staticAccelerationExact: zero,
    slidingFrictionExact: r ? exactCase.kineticFriction : null,
    slidingAccelerationExact: r ? exactCase.rightAcceleration : null,
    criticalTime: vm.boundary.criticalTime,
    staticSide: {
      side: "static",
      sideLabel: "临界静止侧",
      friction: s.friction,
      acceleration: s.acceleration,
      velocity: s.velocity,
      position: s.position,
    },
    slidingRightLimit: r
      ? {
          side: "sliding",
          sideLabel: "滑动侧右极限",
          friction: r.friction,
          acceleration: r.acceleration,
          velocity: r.velocity,
          position: r.position,
        }
      : null,
  };
}

function buildSummary(
  vm: FrictionTeachingViewModel,
  exactCase: ReturnType<typeof buildExactFrictionCase>,
): string | null {
  if (Math.abs(vm.time - vm.duration) > TIME_EPS) return null;
  return (
    `本案例 ${formatExactText(exactCase.startTime)}–${formatExactText(exactCase.endTime)} s 内：` +
    `物体先静止至 t_c = ${formatExactText(exactCase.criticalTime)} s，随后向右加速；` +
    `终点 v = ${formatExactText(exactCase.endpointVelocity)} m/s、x = ${formatExactText(exactCase.endpointPosition)} m。`
  );
}

/**
 * 从统一 ViewModel 派生五步规范解题模型（纯函数）。
 * 不修改 vm；不创建时间状态；不重算物理。
 */
export function buildSolutionSteps(vm: FrictionTeachingViewModel): SolutionStepsModel {
  const timeState = mapSolutionTimeState(vm);
  const statuses = mapSolutionStepStatuses(timeState);
  const exactCase = buildExactFrictionCase(vm);
  const display = caseDisplayValues(vm, exactCase);
  const values = templateValues(vm, exactCase);
  const numeric = latexValues(vm, exactCase);
  return {
    caseId: FRICTION_CASE_ID,
    schemaVersion: FRICTION_CASE_SCHEMA_VERSION,
    time: vm.time,
    timeState,
    stage: vm.readings.stage,
    isEndpoint: timeState === "endpoint",
    summary: buildSummary(vm, exactCase),
    parameters: vm.parameters,
    boundary: buildBoundary(vm, numeric, exactCase),
    steps: SOLUTION_STEPS.map((step) => ({
      ...step,
      status: statuses[step.id],
      conclusionText: interpolate(step.conclusion, values),
      formulaLatex: buildStepFormulas(step, values, numeric),
      formulasText: step.formulaTexts.map((formula) => interpolate(formula, values)),
      explanationText: interpolate(step.explanation, values),
      values: stepValues(step.id, vm, exactCase, display),
    })),
  };
}
