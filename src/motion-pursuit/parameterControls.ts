import { rangeForParameter, type MotionPursuitParameterEditorState } from "./parameterEditor.js";
import type { MotionPursuitParameterKey } from "./types.js";

export interface MotionPursuitParameterDescriptor {
  key: MotionPursuitParameterKey;
  label: string;
  unit: string;
  value: string;
  min: number;
  max: number;
  step: number;
}

const LABELS: Record<MotionPursuitParameterKey, { label: string; unit: string }> = {
  xA0: { label: "物体 A 初始位置", unit: "m" },
  vA0: { label: "物体 A 初速度", unit: "m/s" },
  aA: { label: "物体 A 加速度", unit: "m/s²" },
  xB0: { label: "物体 B 初始位置", unit: "m" },
  vB0: { label: "物体 B 初速度", unit: "m/s" },
  aB: { label: "物体 B 加速度", unit: "m/s²" },
  t0: { label: "仿真起始时刻", unit: "s" },
  t1: { label: "仿真终止时刻", unit: "s" },
};

const ORDER: MotionPursuitParameterKey[] = [
  "xA0",
  "vA0",
  "aA",
  "xB0",
  "vB0",
  "aB",
  "t0",
  "t1",
];

export function buildParameterDescriptors(
  state: MotionPursuitParameterEditorState,
): MotionPursuitParameterDescriptor[] {
  return ORDER.map((key) => {
    const range = rangeForParameter(state.config, key);
    return {
      key,
      label: LABELS[key].label,
      unit: LABELS[key].unit,
      value: state.draft[key],
      min: range.min,
      max: range.max,
      step: range.step,
    };
  });
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function renderParameterControls(state: MotionPursuitParameterEditorState): string {
  const descriptors = buildParameterDescriptors(state);
  const error = state.lastError
    ? `<p class="parameter-error" role="alert">${escapeHtml(state.lastError)}</p>`
    : "";
  const fields = descriptors
    .map((descriptor, index) => {
      const id = `motion-param-${descriptor.key}`;
      const safeValue = escapeHtml(descriptor.value);
      const input =
        state.mode === "exact"
          ? `<input id="${id}" data-param="${descriptor.key}" type="number" step="${descriptor.step}" min="${descriptor.min}" max="${descriptor.max}" value="${safeValue}" />`
          : `<input id="${id}" data-param="${descriptor.key}" type="range" step="${descriptor.step}" min="${descriptor.min}" max="${descriptor.max}" value="${safeValue}" />`;
      const output =
        state.mode === "slider"
          ? `<output for="${id}" data-output="${descriptor.key}">${safeValue}</output>`
          : "";
      return `<label class="parameter-field" for="${id}">
        <span class="parameter-field__label">${escapeHtml(descriptor.label)}</span>
        <span class="parameter-field__control">${input}${output}<span class="parameter-field__unit">${escapeHtml(descriptor.unit)}</span></span>
        <small>范围 ${descriptor.min} ～ ${descriptor.max}，步长 ${descriptor.step}</small>
      </label>${index === 2 || index === 5 ? '<div class="parameter-divider"></div>' : ""}`;
    })
    .join("");
  return `${error}<div class="parameter-grid">${fields}</div>`;
}
