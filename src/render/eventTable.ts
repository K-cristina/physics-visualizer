/**
 * 事件表的数值格式化
 *
 * 规则与答案表完全一致（高考物理阅卷口径）：
 *   除得尽 → 小数；除不尽 → 最简分式 / 最简根式；确实无法精确表达 → 小数近似 + ≈。
 * 唯一区别是事件表属于"中间过程"，比最终答案多保留一位有效数字。
 *
 * 单独成模块，便于脱离 DOM 直接测试。
 */
import {
  NUMERIC_EXACT_OPTIONS,
  formatExactAnswer,
  type AnswerFormat,
  type FormattedValue,
} from "../problem/index.js";

/**
 * 事件定位用二分逼近，残差在 1e-6 量级。
 * 坐标若不吸附，事件表里会出现 "1.2×10^-6" 这种非物理数值；
 * 时刻/速率这类标量用更严的阈值，避免把真实的小量抹成 0。
 */
export const COORD_ZERO_TOLERANCE = 1e-5;
export const SCALAR_ZERO_TOLERANCE = 1e-9;

export interface FormattedEventRow {
  type: string;
  label: string;
  time: FormattedValue;
  /** 坐标两个分量共用一个关系符：只要有一个是近似，整体就是近似 */
  position: {
    relation: "=" | "≈";
    x: FormattedValue;
    y: FormattedValue;
    text: string;
  };
  speed: FormattedValue;
  /** 该时刻加速度模长；无同刻帧时为 null */
  acceleration: FormattedValue | null;
}

export interface EventRowInput {
  type: string;
  label: string;
  time: number;
  position: { x: number; y: number };
  speed: number;
  acceleration: number | null;
}

/** 把一条事件的原始数值格式化成展示行 */
export function formatEventRow(
  input: EventRowInput,
  format: AnswerFormat,
): FormattedEventRow {
  const scalar = {
    zeroTolerance: SCALAR_ZERO_TOLERANCE,
    exactForm: NUMERIC_EXACT_OPTIONS,
  };
  const coord = {
    zeroTolerance: COORD_ZERO_TOLERANCE,
    exactForm: NUMERIC_EXACT_OPTIONS,
  };

  const x = formatExactAnswer(input.position.x, format, "", coord);
  const y = formatExactAnswer(input.position.y, format, "", coord);
  const relation: "=" | "≈" =
    x.relation === "≈" || y.relation === "≈" ? "≈" : "=";

  return {
    type: input.type,
    label: input.label,
    time: formatExactAnswer(input.time, format, "", scalar),
    position: { relation, x, y, text: `${relation} (${x.value}, ${y.value})` },
    speed: formatExactAnswer(input.speed, format, "", scalar),
    acceleration:
      input.acceleration === null
        ? null
        : formatExactAnswer(input.acceleration, format, "", scalar),
  };
}

/**
 * 单元格文本：关系符 + 数值。
 * 数值若是分式/根式这类精确形式，补一个淡色小数值便于核对；
 * 本身就是小数的不再重复。
 */
export function eventCellText(formatted: FormattedValue): string {
  const needsReference =
    formatted.relation === "=" &&
    formatted.exactKind !== undefined &&
    formatted.exactKind !== "decimal";
  const reference = needsReference
    ? ` <span class="muted">(${formatted.approximate})</span>`
    : "";
  return `${formatted.relation} ${formatted.value}${reference}`;
}

/** 渲染事件表 HTML（不含容器），note 为表头下方的格式说明 */
export function renderEventTableHtml(
  rows: readonly FormattedEventRow[],
  note: string,
): string {
  if (rows.length === 0) return "";

  return `
      <div class="format-note">${note}</div>
      <table class="grid">
        <thead>
          <tr><th>事件</th><th>时刻 t / s</th><th>坐标 (x, y) / m</th><th>|v| / (m·s⁻¹)</th><th>|a| / (m·s⁻²)</th></tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (row) => `<tr>
                <td>${row.label}</td>
                <td>${eventCellText(row.time)}</td>
                <td>${row.position.text}</td>
                <td>${eventCellText(row.speed)}</td>
                <td>${row.acceleration === null ? "—" : eventCellText(row.acceleration)}</td>
              </tr>`,
            )
            .join("")}
        </tbody>
      </table>`;
}
