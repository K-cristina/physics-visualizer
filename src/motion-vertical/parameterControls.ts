import { MOTION_VERTICAL_UI_LIMITS } from "./config.js";
import { math, mathHtml, quantity, READABLE_SYMBOLS, sig, SYMBOLS, UNITS } from "./notation.js";
import { buildMotionVerticalParameterDescriptors } from "./parameterEditor.js";
import type { MotionVerticalConfig, MotionVerticalNumericParameterKey } from "./types.js";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const PARAMETER_SYMBOLS: Record<
  MotionVerticalNumericParameterKey,
  { source: string; text: string }
> = {
  initialHeightM: { source: "y_0", text: "y₀" },
  groundHeightM: { source: "y_{\\mathrm{ground}}", text: "y_ground" },
  gravityMS2: { source: "g", text: "g" },
  initialVelocityMS: { source: "v_0", text: "v₀" },
};

const UNIT_SOURCES: Record<string, { source: string; text: string }> = {
  m: { source: "\\mathrm{m}", text: "m" },
  "m/s": { source: "\\mathrm{m/s}", text: "m/s" },
  "m/s²": { source: "\\mathrm{m/s^2}", text: "m/s²" },
};

function inlineMath(id: string, source: string, text: string): string {
  return mathHtml(math(id, source, text));
}

export function renderMotionVerticalSceneControl(config: MotionVerticalConfig): string {
  const freeSelected = config.scene === "FREE_FALL" ? " selected" : "";
  const throwSelected = config.scene === "VERTICAL_UPWARD_THROW" ? " selected" : "";
  return `<label class="scene-field">
    <span class="parameter-field__label">场景</span>
    <select data-scene-selector aria-label="选择场景">
      <option value="FREE_FALL"${freeSelected}>自由落体</option>
      <option value="VERTICAL_UPWARD_THROW"${throwSelected}>竖直上抛</option>
    </select>
  </label>`;
}

export function renderMotionVerticalParameterControls(config: MotionVerticalConfig): string {
  const descriptors = buildMotionVerticalParameterDescriptors(config, MOTION_VERTICAL_UI_LIMITS);
  const fields = descriptors
    .map((descriptor) => {
      const limit = descriptor.limit;
      const symbol = PARAMETER_SYMBOLS[descriptor.key];
      const unit = UNIT_SOURCES[descriptor.unit] ?? {
        source: `\\mathrm{${descriptor.unit}}`,
        text: descriptor.unit,
      };
      return `<label class="parameter-field">
        <span class="parameter-field__label">${escapeHtml(descriptor.label)} <span class="parameter-symbol">${inlineMath(`vertical-param-symbol-${descriptor.key}`, symbol.source, symbol.text)}</span> / ${inlineMath(`vertical-param-unit-${descriptor.key}`, unit.source, unit.text)}</span>
        <input type="number" data-param="${descriptor.key}" value="${sig(descriptor.value)}" step="${limit.step}" min="${limit.min}" max="${limit.max}" />
        <small>允许范围 ${sig(limit.min)} ～ ${sig(limit.max)}，步长 ${sig(limit.step)}</small>
      </label>`;
    })
    .join("");

  const fixedVelocity =
    config.scene === "FREE_FALL"
      ? `<label class="parameter-field parameter-field--fixed">
          <span class="parameter-field__label">初速度 <span class="parameter-symbol">${inlineMath("vertical-param-symbol-fixed-v0", "v_0", "v₀")}</span> / ${inlineMath("vertical-param-unit-fixed-v0", "\\mathrm{m/s}", "m/s")}</span>
          <div class="fixed-value">${quantity(
            "vertical-fixed-v0",
            SYMBOLS.initialVelocity,
            READABLE_SYMBOLS.initialVelocity,
            0,
            UNITS.meterPerSecond,
            "m/s",
            "=",
          )}（固定，不可编辑）</div>
          <small>自由落体必须由静止释放</small>
        </label>`
      : "";
  return fields + fixedVelocity;
}

export function renderSceneFormula(config: MotionVerticalConfig): string {
  const source =
    config.scene === "FREE_FALL"
      ? `y(t)=y_0-\\frac{1}{2}g t^2`
      : `y(t)=y_0+v_0 t-\\frac{1}{2}g t^2`;
  return mathHtml(
    math("vertical-scene-height-formula", source, "竖直高度随解析模型变化"),
  );
}
