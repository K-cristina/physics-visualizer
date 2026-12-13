/**
 * 架构验证竖切（spike）：照片输入 → ProblemSpec → 能力路由 → 确定性求解 → 教学 ViewModel → HTML。
 *
 * 本文件是 PRODUCT-RESET-001 的验收证据，不是产品功能：
 * 它证明新契约能直接调用现有 slider-plank Solver，且不修改该 Solver 任何一行。
 * 生产实现由 MVP-001 的五个任务包替换，届时本文件整体删除。
 */

import { EXPLORER_SCHEMA_VERSION } from "./contracts.js";
import type {
  ProblemSpec,
  SolveResult,
  SpecQuantity,
  TeachingViewModel,
} from "./contracts.js";
import { CapabilityRegistry } from "./registry.js";
import { buildSliderPlankCapability } from "./capabilities/sliderPlankFirstCommon.js";
import { buildTwoBodyTimelineTemplate } from "./templates/twoBodyTimeline.js";

/* ------------------------------------------------------------------ *
 * 照片输入 → ProblemSpec
 * ------------------------------------------------------------------ */

/** 模拟识别层输出：每个数值都必须带来源证据。 */
export interface RecognizedQuantity {
  key: string;
  symbol: string;
  value: number;
  unit: string;
  /** 该数值来自图片的哪一块，或由谁确认。 */
  evidence: {
    evidenceId: string;
    sourceType: "ocr" | "formula_recognition" | "diagram_interpretation" | "model_inference" | "human_correction" | "user_input";
    description: string;
  };
  /** 识别置信度低于阈值时必须置为 needs_confirmation。 */
  confidence?: number;
}

export interface PhotoIntake {
  intakeId: string;
  statementText: string;
  mechanismId: string;
  quantities: RecognizedQuantity[];
  targets: Array<{ key: string; symbol: string; unit: string; description: string }>;
  assumptions: Array<{ key: string; label: string; confirmed: boolean }>;
  ambiguities: Array<{ ambiguityId: string; description: string; blocking: boolean }>;
  createdAt: string;
}

const CONFIRM_THRESHOLD = 0.9;

export function buildProblemSpec(intake: PhotoIntake): ProblemSpec {
  const quantities: SpecQuantity[] = intake.quantities.map((item) => ({
    key: item.key,
    symbol: item.symbol,
    value: item.value,
    unit: item.unit,
    status:
      item.confidence !== undefined && item.confidence < CONFIRM_THRESHOLD
        ? "needs_confirmation"
        : "confirmed",
    evidenceIds: [item.evidence.evidenceId],
  }));

  return {
    specId: `${intake.intakeId}:spec`,
    schemaVersion: EXPLORER_SCHEMA_VERSION,
    createdAt: intake.createdAt,
    mechanismId: intake.mechanismId,
    statementText: intake.statementText,
    quantities,
    targets: intake.targets,
    assumptions: intake.assumptions,
    ambiguities: intake.ambiguities,
    evidence: intake.quantities.map((item) => ({
      evidenceId: item.evidence.evidenceId,
      sourceType: item.evidence.sourceType,
      description: item.evidence.description,
    })),
  };
}

/* ------------------------------------------------------------------ *
 * 路由 → 求解 → ViewModel
 * ------------------------------------------------------------------ */

export interface ExplorerRun {
  spec: ProblemSpec;
  outcome:
    | { status: "rendered"; result: SolveResult; vm: TeachingViewModel; capabilityId: string }
    | { status: "refused"; reasonCode: string; explanation: string; blockingFields: string[] };
}

export function createRegistry(): CapabilityRegistry {
  const registry = new CapabilityRegistry();
  registry.register(buildSliderPlankCapability());
  return registry;
}

export function runExplorer(spec: ProblemSpec, timeS = 0): ExplorerRun {
  const registry = createRegistry();
  const resolved = registry.resolve(spec);
  if (resolved.status !== "resolved") {
    return {
      spec,
      outcome: {
        status: "refused",
        reasonCode: resolved.reasonCode,
        explanation: resolved.explanation,
        blockingFields: resolved.status === "blocked" ? resolved.blockingFields : [],
      },
    };
  }

  const solved = resolved.capability.solve(spec);
  if (solved.status !== "solved") {
    return {
      spec,
      outcome: {
        status: "refused",
        reasonCode: solved.reasonCode,
        explanation: solved.explanation,
        blockingFields: solved.blockingFields,
      },
    };
  }

  const template = buildTwoBodyTimelineTemplate();
  const vm = template.buildViewModel(solved.result, { timeS, playing: false, speed: 1 });
  vm.specId = spec.specId;
  return {
    spec,
    outcome: {
      status: "rendered",
      result: solved.result,
      vm,
      capabilityId: resolved.capability.capabilityId,
    },
  };
}

/* ------------------------------------------------------------------ *
 * HTML 交付渲染（纯字符串，可在 Node 中直接断言）
 * ------------------------------------------------------------------ */

/** 展示用数值格式：最多 3 位小数，去掉尾随零，极小/极大值用科学计数法。 */
function formatValue(value: number, digits = 3): string {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs !== 0 && (abs < 0.001 || abs >= 100000)) return value.toExponential(2);
  return value.toFixed(digits).replace(/\.?0+$/, "");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function chartSvg(chart: TeachingViewModel["charts"][number]): string {
  const width = 320;
  const height = 150;
  const padding = 28;
  const all = chart.series.flatMap((series) => series.points);
  if (all.length === 0) return "";
  const maxT = Math.max(...all.map((point) => point.timeS), 1e-6);
  const values = all.map((point) => point.value);
  const minV = Math.min(...values, 0);
  const maxV = Math.max(...values, 1e-6);
  const spanV = maxV - minV || 1;
  const toX = (t: number): number => padding + (t / maxT) * (width - padding * 2);
  const toY = (v: number): number =>
    height - padding - ((v - minV) / spanV) * (height - padding * 2);

  const paths = chart.series
    .map((series, index) => {
      const points = series.points
        .map((point) => `${toX(point.timeS).toFixed(1)},${toY(point.value).toFixed(1)}`)
        .join(" ");
      const color = index === 0 ? "#3370ff" : "#00b42a";
      return `<polyline fill="none" stroke="${color}" stroke-width="2" points="${points}" />`;
    })
    .join("");

  const eventLines = chart.eventTimesS
    .map(
      (timeS) =>
        `<line x1="${toX(timeS).toFixed(1)}" y1="${padding}" x2="${toX(timeS).toFixed(1)}" y2="${height - padding}" stroke="#f53f3f" stroke-dasharray="4 3" />`,
    )
    .join("");

  return `<figure class="chart">
  <figcaption>${escapeHtml(chart.title)}<span class="axis">${escapeHtml(chart.yLabel)}</span></figcaption>
  <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(chart.title)}">
    <line x1="${padding}" y1="${height - padding}" x2="${width - padding}" y2="${height - padding}" stroke="#d0d3d8" />
    <line x1="${padding}" y1="${padding}" x2="${padding}" y2="${height - padding}" stroke="#d0d3d8" />
    ${eventLines}${paths}
  </svg>
  <ul class="legend">${chart.series
    .map((series, index) => `<li><i style="background:${index === 0 ? "#3370ff" : "#00b42a"}"></i>${escapeHtml(series.label)}</li>`)
    .join("")}</ul>
</figure>`;
}

function sceneSvg(vm: TeachingViewModel): string {
  const blockX = Number(vm.sceneState.blockPositionM ?? 0);
  const plankX = Number(vm.sceneState.plankPositionM ?? 0);
  const blockV = Number(vm.sceneState.blockVelocityMS ?? 0);
  const plankV = Number(vm.sceneState.plankVelocityMS ?? 0);
  const relative = Number(vm.sceneState.relativePositionM ?? 0);
  const scale = 42;
  const originX = 60;
  const blockW = 34;
  const plankW = 96;
  const blockLeft = originX + blockX * scale;
  const plankLeft = originX + plankX * scale;
  const arrow = (x: number, y: number, v: number, color: string): string => {
    if (Math.abs(v) < 1e-9) return "";
    const len = Math.min(90, Math.abs(v) * 9);
    const dir = Math.sign(v);
    return `<line x1="${x}" y1="${y}" x2="${x + dir * len}" y2="${y}" stroke="${color}" stroke-width="3" marker-end="url(#arrow-${color.slice(1)})" />`;
  };
  return `<svg viewBox="0 0 420 200" role="img" aria-label="滑块与木板运动示意">
  <defs>
    <marker id="arrow-3370ff" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 z" fill="#3370ff"/></marker>
    <marker id="arrow-00b42a" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 z" fill="#00b42a"/></marker>
  </defs>
  <line x1="20" y1="160" x2="400" y2="160" stroke="#86909c" stroke-width="2" />
  <rect x="${plankLeft.toFixed(1)}" y="126" width="${plankW}" height="16" fill="#e8f3ff" stroke="#1d4ed8" stroke-width="2" />
  <rect x="${blockLeft.toFixed(1)}" y="104" width="${blockW}" height="24" fill="#3370ff" stroke="#1d4ed8" stroke-width="2" />
  <text x="${(blockLeft + blockW / 2).toFixed(1)}" y="98" text-anchor="middle" class="label">m</text>
  <text x="${(plankLeft + plankW / 2).toFixed(1)}" y="156" text-anchor="middle" class="label">M</text>
  ${arrow(blockLeft + blockW / 2, 92, blockV, "#3370ff")}
  ${arrow(plankLeft + plankW / 2, 120, plankV, "#00b42a")}
  <text x="20" y="30" class="meta">相对位移 Δs ≈ ${relative.toFixed(3)} m</text>
  <text x="20" y="52" class="meta">${escapeHtml(vm.phaseLabel)}</text>
</svg>`;
}

export function renderExplorerHtml(vm: TeachingViewModel): string {
  const readouts = vm.readouts
    .map(
      (item) =>
        `<div class="readout readout--${item.tone}"><span class="sym">${escapeHtml(item.symbol)}</span><strong>${escapeHtml(item.valueText)}</strong><em>${escapeHtml(item.unit)}</em></div>`,
    )
    .join("");

  // 结果层保留全精度，展示层统一格式化；精确解析值不加 ≈，近似值加 ≈。
  const derived = vm.derived
    .map(
      (item) =>
        `<li><span class="sym">${escapeHtml(item.symbol)}</span>${escapeHtml(item.label)} ${item.exact ? "=" : "≈"} <strong>${formatValue(item.value)}</strong> ${escapeHtml(item.unit)}</li>`,
    )
    .join("");

  const steps = vm.solutionSteps
    .map(
      (step) => `<section class="step">
  <h3>${escapeHtml(step.title)}</h3>
  <p>${escapeHtml(step.body)}</p>
  ${step.formulas.map((formula) => `<div class="formula" data-latex="${escapeHtml(formula)}">${escapeHtml(formula)}</div>`).join("")}
</section>`,
    )
    .join("");

  const events = vm.currentEvents.length
    ? `<p class="event">当前事件：${vm.currentEvents.map((event) => escapeHtml(event.label)).join("、")}</p>`
    : "";

  return `<article class="explorer">
  <header>
    <h2>${escapeHtml(vm.capabilityId)}</h2>
    <p class="sub">模板 ${escapeHtml(vm.templateId)} · 场景 ${escapeHtml(vm.sceneRendererId)}</p>
  </header>
  <section class="scene">${sceneSvg(vm)}${events}</section>
  <section class="readouts">${readouts}</section>
  <section class="derived"><h3>关键量</h3><ul>${derived}</ul></section>
  <section class="charts">${vm.charts.map(chartSvg).join("")}</section>
  <section class="solution"><h3>规范解题</h3>${steps}</section>
  <footer>t = ${vm.timeS.toFixed(3)} s / T = ${vm.durationS.toFixed(3)} s</footer>
</article>`;
}
