import type {
  SolutionStepId,
  SolutionStepStatus,
  SolutionStepsModel,
} from "./solutionSteps.js";

/**
 * 规范解题 E 面板展示层（P2-002-002）。
 *
 * 输入只有 P2-002-001 的 SolutionStepsModel；不访问 DOM、不创建时间源、
 * 不读取 result / snapshot / config、不重算任何物理量。
 * 输出为结构化内容 + 纯 HTML 字符串，供后续页面集成任务装配。
 *
 * 与 P1 causalRenderer 的区别：只保留解题逻辑所需的结论、公式与一句解释，
 * 不输出证据清单、曲线 ID、事件语义或工程字段名。
 */

const STATUS_LABEL: Record<SolutionStepStatus, string> = {
  prerequisite: "前置分析",
  focus: "当前步骤",
  established: "已建立",
  upcoming: "后续分析",
};

/** 精简数值格式化：最多 6 位小数，去尾零；只做展示，不参与计算。 */
function formatNumber(value: number): string {
  return Number(value.toFixed(6)).toString();
}

/** 所有动态文本在插入 HTML 前都必须经过此函数。 */
export function escapeSolutionHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface FrictionSolutionPanelStep {
  readonly order: number;
  readonly title: string;
  readonly status: SolutionStepStatus;
  readonly statusLabel: string;
  readonly conclusion: string;
  readonly formulas: readonly string[];
  readonly explanation: string;
  readonly className: string;
}

/** 临界步骤的辅助读数；两个侧别各自独立，不能合并为一个值。 */
export interface FrictionSolutionBoundaryView {
  readonly staticLabel: string;
  readonly staticFrictionText: string;
  readonly staticAccelerationText: string;
  readonly slidingLabel: string;
  readonly slidingFrictionText: string;
  readonly slidingAccelerationText: string;
}

export interface FrictionSolutionPanel {
  readonly heading: string;
  /** 仅用于结构化消费；HTML 中不输出工程状态字段。 */
  readonly steps: readonly FrictionSolutionPanelStep[];
  readonly boundary: FrictionSolutionBoundaryView | null;
  readonly summary: string | null;
}

/** 临界步骤固定为 S3（设计 §4.1 顺序），不在渲染层重排或改名。 */
const CRITICAL_STEP_ID: SolutionStepId = "S3";

function stepClassName(status: SolutionStepStatus): string {
  return `solution-step solution-step--${status} is-${status}`;
}

/** 步骤序号从模型 order 读取，不自行编号（避免与旧六步编号混淆）。 */
function panelStep(
  model: SolutionStepsModel,
  id: SolutionStepId,
): FrictionSolutionPanelStep {
  const step = model.steps.find((item) => item.id === id);
  if (!step) throw new Error(`解题模型缺少步骤 ${id}`);
  return {
    order: step.order,
    title: step.title,
    status: step.status,
    statusLabel: STATUS_LABEL[step.status],
    conclusion: step.conclusionText,
    formulas: step.formulasText,
    explanation: step.explanationText,
    className: stepClassName(step.status),
  };
}

/**
 * 从五步模型投影展示内容（纯函数）。
 * 临界读数只在 t=tc 显示；其他时刻 B/C 已有当前读数，E 不重复堆叠。
 */
export function renderSolutionPanel(model: SolutionStepsModel): FrictionSolutionPanel {
  const critical = model.steps.find((step) => step.id === CRITICAL_STEP_ID);
  const right = model.boundary.slidingRightLimit;
  const boundary: FrictionSolutionBoundaryView | null =
    model.timeState === "at-critical" && critical
      ? {
          staticLabel: model.boundary.staticSide.sideLabel,
          staticFrictionText: formatNumber(model.boundary.staticSide.friction),
          staticAccelerationText: formatNumber(model.boundary.staticSide.acceleration),
          slidingLabel: right?.sideLabel ?? "滑动侧右极限",
          slidingFrictionText: right ? formatNumber(right.friction) : "不可用",
          slidingAccelerationText: right ? formatNumber(right.acceleration) : "不可用",
        }
      : null;

  return {
    heading: "规范解题过程（五步）",
    steps: (["S1", "S2", "S3", "S4", "S5"] as const).map((id) =>
      panelStep(model, id),
    ),
    boundary,
    summary: model.summary,
  };
}

const esc = escapeSolutionHtml;

function renderBoundary(boundary: FrictionSolutionBoundaryView): string {
  const staticSide = `<div class="solution-boundary__side solution-boundary__side--static">
        <span class="solution-boundary__label">${esc(boundary.staticLabel)}</span>
        <span class="solution-boundary__value">f = ${esc(boundary.staticFrictionText)} N，a = ${esc(boundary.staticAccelerationText)} m/s²</span>
      </div>`;
  const slidingSide = `<div class="solution-boundary__side solution-boundary__side--sliding">
        <span class="solution-boundary__label">${esc(boundary.slidingLabel)}</span>
        <span class="solution-boundary__value">f = ${esc(boundary.slidingFrictionText)} N，a = ${esc(boundary.slidingAccelerationText)} m/s²</span>
      </div>`;
  return `<div class="solution-step__boundary" role="group" aria-label="临界边界两侧读数">${staticSide}${slidingSide}</div>`;
}

/**
 * 纯字符串 HTML 片段。没有 input / button / script，
 * 不输出 data-curve、data-source、事件语义或旧六步编号。
 */
export function renderSolutionPanelHtml(panel: FrictionSolutionPanel): string {
  const steps = panel.steps
    .map((step) => {
      const boundary =
        step.order === 3 && panel.boundary ? renderBoundary(panel.boundary) : "";
      const formulas = step.formulas
        .map((formula) => `<li>${esc(formula)}</li>`)
        .join("");
      const current = step.status === "focus" ? ' aria-current="step"' : "";
      return `<li class="${esc(step.className)}" data-step="${esc(String(step.order))}" data-status="${esc(step.status)}"${current}>
        <div class="solution-step__head">
          <span class="solution-step__order">${esc(String(step.order))}</span>
          <h4 class="solution-step__title">${esc(step.title)}</h4>
          <span class="solution-step__status">${esc(step.statusLabel)}</span>
        </div>
        <p class="solution-step__conclusion">${esc(step.conclusion)}</p>
        <ul class="solution-step__formulas">${formulas}</ul>
        <p class="solution-step__explanation">${esc(step.explanation)}</p>
        ${boundary}
      </li>`;
    })
    .join("\n");
  const summary = panel.summary
    ? `<footer class="solution-panel__summary">${esc(panel.summary)}</footer>`
    : "";

  return `<section class="solution-panel" aria-label="规范解题过程">
    <header class="solution-panel__header"><h3>${esc(panel.heading)}</h3></header>
    <ol class="solution-step-list">${steps}</ol>
    ${summary}
  </section>`;
}

/** 便捷入口：模型 → HTML，保证每次渲染都使用同一投影规则。 */
export function renderSolutionHtmlFromModel(model: SolutionStepsModel): string {
  return renderSolutionPanelHtml(renderSolutionPanel(model));
}
