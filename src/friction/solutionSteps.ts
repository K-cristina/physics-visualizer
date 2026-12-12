import { fillFormulaSource } from "./mathRenderer.js";
import type {
  FrictionStage,
  FrictionCaseParameters,
  FrictionTeachingViewModel,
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

/** 通用数值格式化：最多 6 位小数，去掉尾随零，避免浮点尾噪。 */
function fmt(value: number): string {
  return Number(value.toFixed(6)).toString();
}

/** 从 ViewModel 汇总插值占位符，全部同源。 */
interface TemplateValues {
  normalForce: string;
  fMax: string;
  fk: string;
  tc: string;
}

function templateValues(vm: FrictionTeachingViewModel): TemplateValues {
  const fk = vm.boundary.rightLimit?.friction;
  return {
    normalForce: fmt(vm.readings.normalForce),
    fMax: fmt(vm.boundary.staticSide.friction),
    fk: fk === undefined || fk === null ? "不可用" : fmt(fk),
    tc: fmt(vm.boundary.criticalTime),
  };
}

function interpolate(template: string, values: TemplateValues): string {
  return template.replace(/\{(normalForce|fMax|fk|tc)\}/g, (match, key: keyof TemplateValues) =>
    key in values ? values[key] : match,
  );
}

/** LaTeX 插值数值全部来自 ViewModel；缺失的右极限保持 undefined，填入 "?"。 */
function latexValues(vm: FrictionTeachingViewModel): Record<string, number | undefined> {
  const right = vm.boundary.rightLimit;
  return {
    normalForce: vm.readings.normalForce,
    fMax: vm.boundary.staticSide.friction,
    fk: right?.friction,
    tc: vm.boundary.criticalTime,
    fStatic: vm.boundary.staticSide.friction,
    aStatic: vm.boundary.staticSide.acceleration,
    fRight: right?.friction,
    aRight: right?.acceleration,
  };
}

/** 公式源只来自步骤定义中的 LaTeX 模板；可读文本单独作为 aria/降级文本。 */
function buildStepFormulas(
  step: SolutionStepDefinition,
  textual: TemplateValues,
  numeric: Record<string, number | undefined>,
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
  numeric: Record<string, number | undefined>,
): { staticFormula: MathFormula; slidingFormula: MathFormula | null } {
  const staticFormula: MathFormula = {
    id: "boundary-static",
    source: fillFormulaSource(
      String.raw`f_s = {fStatic} \mathrm{N}, \quad a = {aStatic} \mathrm{m/s^2}`,
      numeric,
    ),
    mode: "inline",
    accessibleText: `f = ${fmt(vm.boundary.staticSide.friction)} N，a = ${fmt(vm.boundary.staticSide.acceleration)} m/s²`,
  };
  const slidingFormula: MathFormula | null = vm.boundary.rightLimit
    ? {
        id: "boundary-sliding-right-limit",
        source: fillFormulaSource(
          String.raw`f_k = {fRight} \mathrm{N}, \quad a(t_c^+) = {aRight} \mathrm{m/s^2}`,
          numeric,
        ),
        mode: "inline",
        accessibleText: `f = ${fmt(vm.boundary.rightLimit.friction)} N，a = ${fmt(vm.boundary.rightLimit.acceleration)} m/s²`,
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
): readonly SolutionValue[] {
  const p = vm.parameters;
  const r = vm.readings;
  const s = vm.boundary.staticSide;
  const right = vm.boundary.rightLimit;
  switch (id) {
    case "S1":
      return [
        { label: "质量 m", value: p.mass, unit: "kg", source: "parameters" },
        { label: "重力加速度 g", value: p.gravity, unit: "m/s²", source: "parameters" },
        { label: "支持力 N", value: r.normalForce, unit: "N", source: "readings" },
      ];
    case "S2":
      return [
        { label: "最大静摩擦力 f_s,max", value: s.friction, unit: "N", source: "boundary.staticSide" },
      ];
    case "S3":
      return [
        { label: "临界时刻 t_c", value: vm.boundary.criticalTime, unit: "s", source: "boundary.staticSide" },
        { label: "拉力增长率 k", value: p.forceGrowthRate, unit: "N/s", source: "parameters" },
        { label: "静摩擦因数 μs", value: p.staticFrictionCoefficient, unit: "", source: "parameters" },
      ];
    case "S4":
      return [
        { label: "滑动摩擦力 f_k", value: right ? right.friction : r.friction, unit: "N", source: right ? "boundary.rightLimit" : "readings" },
        { label: "动摩擦因数 μk", value: p.kineticFrictionCoefficient, unit: "", source: "parameters" },
      ];
    case "S5":
      return [
        { label: "当前拉力 F", value: r.appliedForce, unit: "N", source: "readings" },
        { label: "当前摩擦力 f", value: r.friction, unit: "N", source: "readings" },
        { label: "当前加速度 a", value: r.acceleration, unit: "m/s²", source: "readings" },
        { label: "当前速度 v", value: r.velocity, unit: "m/s", source: "readings" },
        { label: "当前位移 x", value: r.position, unit: "m", source: "readings" },
      ];
  }
}

function buildBoundary(
  vm: FrictionTeachingViewModel,
  numeric: Record<string, number | undefined>,
): SolutionBoundary {
  const s = vm.boundary.staticSide;
  const r = vm.boundary.rightLimit;
  return {
    ...buildBoundaryFormulas(vm, numeric),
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

function buildSummary(vm: FrictionTeachingViewModel): string | null {
  if (Math.abs(vm.time - vm.duration) > TIME_EPS) return null;
  return (
    `本案例 ${fmt(vm.parameters.startTime)}–${fmt(vm.parameters.endTime)} s 内：` +
    `物体先静止至 t_c = ${fmt(vm.boundary.criticalTime)} s，随后向右加速；` +
    `终点 v = ${fmt(vm.readings.velocity)} m/s、x = ${fmt(vm.readings.position)} m。`
  );
}

/**
 * 从统一 ViewModel 派生五步规范解题模型（纯函数）。
 * 不修改 vm；不创建时间状态；不重算物理。
 */
export function buildSolutionSteps(vm: FrictionTeachingViewModel): SolutionStepsModel {
  const timeState = mapSolutionTimeState(vm);
  const statuses = mapSolutionStepStatuses(timeState);
  const values = templateValues(vm);
  const numeric = latexValues(vm);
  return {
    caseId: FRICTION_CASE_ID,
    schemaVersion: FRICTION_CASE_SCHEMA_VERSION,
    time: vm.time,
    timeState,
    stage: vm.readings.stage,
    isEndpoint: timeState === "endpoint",
    summary: buildSummary(vm),
    parameters: vm.parameters,
    boundary: buildBoundary(vm, numeric),
    steps: SOLUTION_STEPS.map((step) => ({
      ...step,
      status: statuses[step.id],
      conclusionText: interpolate(step.conclusion, values),
      formulaLatex: buildStepFormulas(step, values, numeric),
      formulasText: step.formulaTexts.map((formula) => interpolate(formula, values)),
      explanationText: interpolate(step.explanation, values),
      values: stepValues(step.id, vm),
    })),
  };
}
