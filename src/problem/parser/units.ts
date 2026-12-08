/**
 * 确定性单位换算（§5.2）
 *
 * 规则解析器与 LLM 解析器共用：无论数值来自正则还是模型，
 * 都按同一张表换算成 SI，并同时保留原始值与原始单位，便于追溯。
 */
import type { SIUnit } from "../types.js";

export type UnitRule = { unit: SIUnit; factor: number };

export const UNIT_RULES: Record<string, UnitRule> = {
  m: { unit: "m", factor: 1 },
  cm: { unit: "m", factor: 0.01 },
  mm: { unit: "m", factor: 0.001 },
  km: { unit: "m", factor: 1000 },
  s: { unit: "s", factor: 1 },
  "m/s": { unit: "m/s", factor: 1 },
  "cm/s": { unit: "m/s", factor: 0.01 },
  "m/s^2": { unit: "m/s^2", factor: 1 },
  "m/s²": { unit: "m/s^2", factor: 1 },
  "m/s2": { unit: "m/s^2", factor: 1 },
  "cm/s^2": { unit: "m/s^2", factor: 0.01 },
  N: { unit: "N", factor: 1 },
  "N/m": { unit: "N/m", factor: 1 },
  "N·m⁻¹": { unit: "N/m", factor: 1 },
  J: { unit: "J", factor: 1 },
  rad: { unit: "rad", factor: 1 },
  degree: { unit: "rad", factor: Math.PI / 180 },
};

/** 去掉 \mathrm{} 包装与空白，得到纯单位符号 */
export function cleanUnit(raw?: string): string | undefined {
  if (!raw) return undefined;
  let unit = raw.trim();
  if (unit.startsWith("\\mathrm{") && unit.endsWith("}")) {
    unit = unit.slice("\\mathrm{".length, -1);
  }
  return unit.replace(/\s+/g, "") || undefined;
}

/**
 * 换算到 SI。单位缺失或不认识时退回 fallback，且不改动数值
 * （宁可不换算，也不猜）。
 */
export function normalizeUnit(
  rawValue: number,
  rawUnit: string | undefined,
  fallback: SIUnit,
): { value: number; unit: SIUnit; factor: number; recognized: boolean } {
  const unit = cleanUnit(rawUnit);
  if (!unit) return { value: rawValue, unit: fallback, factor: 1, recognized: false };
  const rule = UNIT_RULES[unit];
  if (!rule) return { value: rawValue, unit: fallback, factor: 1, recognized: false };
  return { value: rawValue * rule.factor, unit: rule.unit, factor: rule.factor, recognized: true };
}
