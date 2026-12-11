import type {
  FrictionCausalCurveId,
  FrictionCausalExplanation,
  FrictionCausalStepStatus,
} from "./causalExplanation.js";

/**
 * E 通道解释面板的展示层（P1-03）。
 *
 * 只把 buildCausalExplanation(vm) 的输出投影为结构化内容与 HTML 字符串，
 * 不访问 DOM、不挂载页面、不含播放控制或计时器。P1-04 负责把 HTML 片段
 * 放进 A–E 工作台，并在每次 snapshot 更新时重新调用本模块。
 */

export interface FrictionCausalCurveMeta {
  id: FrictionCausalCurveId;
  label: string;
}

/** 与 P1-02 曲线 ID 对齐；此处只用于展示名称，不读取曲线数据。 */
export const FRICTION_CAUSAL_CURVES: readonly FrictionCausalCurveMeta[] = [
  { id: "force-applied", label: "拉力 F–t" },
  { id: "force-friction", label: "摩擦力 f–t" },
  { id: "acceleration", label: "加速度 a–t" },
  { id: "velocity", label: "速度 v–t" },
  { id: "position", label: "位置 x–t" },
] as const;

const STATUS_LABEL: Record<FrictionCausalStepStatus, string> = {
  upcoming: "尚未发生",
  active: "当前解释",
  completed: "已完成",
};

export interface FrictionCausalPanelEvidence {
  label: string;
  /** 由 ViewModel 数值格式化得到的显示文本，不含二次计算。 */
  valueText: string;
  unit: string;
  source: string;
  curveId?: FrictionCausalCurveId;
  curveLabel?: string;
}

export interface FrictionCausalPanelStep {
  id: string;
  title: string;
  status: FrictionCausalStepStatus;
  statusLabel: string;
  className: string;
  conclusion: string;
  reason: string;
  phaseLabel: string;
  eventSemantics: string;
  curveIds: readonly FrictionCausalCurveId[];
  curveLabels: string[];
  evidence: FrictionCausalPanelEvidence[];
}

export interface FrictionCausalPanelContent {
  caseId: string;
  timeText: string;
  durationText: string;
  criticalTimeText: string;
  stageText: string;
  boundarySide: string;
  heading: string;
  subtitle: string;
  boundaryNote: string;
  isCriticalBoundary: boolean;
  isSummary: boolean;
  summaryText: string | null;
  steps: FrictionCausalPanelStep[];
}

type CausalTemplateKey =
  | "tc"
  | "duration"
  | "fMax"
  | "fStatic"
  | "aStatic"
  | "fRight"
  | "aRight"
  | "fk";

function fixed(value: number, digits = 3): string {
  return value.toFixed(digits);
}

/** 模板数值全部来自解释对象，解释对象又来自 P1-01 ViewModel。 */
export function causalTemplateValues(
  explanation: FrictionCausalExplanation,
): Record<CausalTemplateKey, string> {
  const { boundary, duration, criticalTime } = explanation;
  const right = boundary.rightLimit;
  const fk = right?.friction ?? boundary.staticSide.friction;
  return {
    tc: fixed(criticalTime),
    duration: fixed(duration),
    fMax: fixed(boundary.staticSide.friction),
    fStatic: fixed(boundary.staticSide.friction),
    aStatic: fixed(boundary.staticSide.acceleration),
    fRight: right ? fixed(right.friction) : "不可用",
    aRight: right ? fixed(right.acceleration) : "不可用",
    fk: fixed(fk),
  };
}

/** 替换 {tc}/{fMax} 等占位符；未知占位符原样保留，便于测试发现。 */
export function interpolateCausalText(
  template: string,
  values: Record<CausalTemplateKey, string>,
): string {
  return template.replace(/\{(tc|duration|fMax|fStatic|aStatic|fRight|aRight|fk)\}/g, (match, key: string) =>
    key in values ? values[key as CausalTemplateKey] : match,
  );
}

const PHASE_LABEL: Record<string, string> = {
  static: "静止阶段",
  critical: "临界边界（static 侧）",
  "slip-transition": "临界后的紧邻因果转换",
  sliding: "滑动阶段",
};

function curveLabel(id: FrictionCausalCurveId): string {
  return FRICTION_CAUSAL_CURVES.find((curve) => curve.id === id)?.label ?? id;
}

function stepClassName(status: FrictionCausalStepStatus): string {
  return `causal-step causal-step--${status} is-${status}`;
}

/** 结构化面板内容：供 P1-04 决定如何装配到页面。 */
export function renderCausalPanel(
  explanation: FrictionCausalExplanation,
): FrictionCausalPanelContent {
  const values = causalTemplateValues(explanation);
  const text = (template: string): string => interpolateCausalText(template, values);
  const stageText = explanation.stage === "static" ? "static（静止）" : "sliding（滑动）";
  const boundaryPrefix = explanation.isCriticalBoundary ? "临界说明：" : "边界语义：";

  return {
    caseId: explanation.caseId,
    timeText: fixed(explanation.time, 6),
    durationText: fixed(explanation.duration),
    criticalTimeText: values.tc,
    stageText,
    boundarySide: explanation.boundarySide,
    heading: "动态因果解释（六步）",
    subtitle: `当前 t = ${fixed(explanation.time, 6)} s；阶段：${stageText}`,
    boundaryNote: `${boundaryPrefix}${text(explanation.boundary.staticReadingNote)}${text(
      explanation.boundary.rightLimitNote,
    )}`,
    isCriticalBoundary: explanation.isCriticalBoundary,
    isSummary: explanation.isSummary,
    summaryText: explanation.summaryText ? text(explanation.summaryText) : null,
    steps: explanation.steps.map((step) => ({
      id: step.id,
      title: step.title,
      status: step.status,
      statusLabel: STATUS_LABEL[step.status],
      className: stepClassName(step.status),
      conclusion: text(step.conclusion),
      reason: text(step.reason),
      phaseLabel: PHASE_LABEL[step.phase] ?? step.phase,
      eventSemantics: text(step.eventSemantics),
      curveIds: step.curveIds,
      curveLabels: step.curveIds.map(curveLabel),
      evidence: step.evidence.map((item) => ({
        label: item.label,
        valueText: fixed(item.value),
        unit: item.unit,
        source: item.source,
        curveId: item.curveId,
        curveLabel: item.curveId ? curveLabel(item.curveId) : undefined,
      })),
    })),
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * 纯字符串 HTML 片段：没有 <input>/<button>/<script>，
 * 不创建第二个时间源或播放控制器。
 */
export function renderCausalPanelHtml(panel: FrictionCausalPanelContent): string {
  const steps = panel.steps
    .map((step) => {
      const evidence = step.evidence
        .map((item) => {
          const curve = item.curveLabel
            ? ` data-curve="${escapeHtml(item.curveId ?? "")}" title="关联曲线：${escapeHtml(item.curveLabel)}"`
            : "";
          return `<li data-source="${escapeHtml(item.source)}"${curve}><span class="causal-evidence__label">${escapeHtml(item.label)}</span><b>${escapeHtml(item.valueText)}</b> ${escapeHtml(item.unit)}</li>`;
        })
        .join("");
      const curves = step.curveLabels.map(escapeHtml).join("、");
      return `<li class="${escapeHtml(step.className)}" data-step="${escapeHtml(step.id)}" data-status="${escapeHtml(step.status)}">
        <div class="causal-step__head"><span class="causal-step__id">${escapeHtml(step.id)}</span><h4>${escapeHtml(step.title)}</h4><span class="causal-step__status">${escapeHtml(step.statusLabel)}</span></div>
        <p class="causal-step__conclusion">${escapeHtml(step.conclusion)}</p>
        <p class="causal-step__reason">${escapeHtml(step.reason)}</p>
        <ul class="causal-step__evidence">${evidence}</ul>
        <div class="causal-step__curves">关联曲线：${curves}</div>
        <div class="causal-step__phase">${escapeHtml(step.phaseLabel)}｜${escapeHtml(step.eventSemantics)}</div>
      </li>`;
    })
    .join("\n");
  const summary = panel.summaryText
    ? `<footer class="causal-panel__summary">${escapeHtml(panel.summaryText)}</footer>`
    : "";

  return `<section class="causal-panel" data-case-id="${escapeHtml(panel.caseId)}" data-time="${escapeHtml(panel.timeText)}">
    <header class="causal-panel__header">
      <h3>${escapeHtml(panel.heading)}</h3>
      <p>${escapeHtml(panel.subtitle)}</p>
      <p class="causal-panel__boundary${panel.isCriticalBoundary ? " is-critical" : ""}">${escapeHtml(panel.boundaryNote)}</p>
    </header>
    <ol class="causal-step-list">${steps}</ol>
    ${summary}
  </section>`;
}
