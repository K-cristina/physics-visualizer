import {
  MOTION_1D_PARAMETER_ORDER,
  MOTION_1D_UI_LIMITS,
} from "./config.js";
import { buildMotion1DParameterDescriptors } from "./parameterEditor.js";
import { sig } from "./notation.js";
import type { Motion1DConfig, Motion1DParameterKey } from "./types.js";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function renderMotion1DParameterControls(config: Motion1DConfig): string {
  const descriptors = buildMotion1DParameterDescriptors(config, MOTION_1D_UI_LIMITS);
  return descriptors
    .map((descriptor) => {
      const limit = MOTION_1D_UI_LIMITS[descriptor.key];
      return `<label class="parameter-field">
        <span class="parameter-field__label">${escapeHtml(descriptor.label)} <span class="parameter-symbol">${escapeHtml(descriptor.symbol)}</span> / ${escapeHtml(descriptor.unit)}</span>
        <input type="number" data-param="${descriptor.key}" value="${sig(descriptor.value)}" step="${descriptor.step}" min="${limit.min}" max="${limit.max}" />
        <small>允许范围 ${sig(limit.min)} ～ ${sig(limit.max)}，步长 ${sig(descriptor.step)}</small>
      </label>`;
    })
    .join("");
}

export function motion1DParameterOrder(): readonly Motion1DParameterKey[] {
  return MOTION_1D_PARAMETER_ORDER;
}
