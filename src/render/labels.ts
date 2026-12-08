/**
 * 场景文案与事件集合
 *
 * 抽成独立模块的原因：页面上的事件跳转按钮必须按实际事件动态生成，
 * 不能写死任何一个（抛体只有 LANDING，PHYS-001 是入弧/脱离/撞回/滑回）。
 */
import type { ModelSimulationEvent } from "../model/types.js";

export const STAGE_LABELS: Record<string, string> = {
  projectile: "抛体运动",
  landed: "已落地",
  incline: "斜面下滑",
  circular: "圆弧运动",
  settled: "已静止",
};

export const EVENT_LABELS: Record<string, string> = {
  LANDING: "落地",
  ENTER_CIRCULAR_TRACK: "入弧",
  DETACH_TRACK: "脱离",
  RECONTACT_TRACK: "撞回",
  EXIT_TRACK_END: "滑回终点",
};

export function eventLabel(type: string): string {
  return EVENT_LABELS[type] ?? type;
}

export function stageLabel(stageId: string): string {
  return STAGE_LABELS[stageId] ?? stageId;
}

/** 按出现顺序去重的事件类型，供页面生成跳转按钮 */
export function uniqueEventTypes(
  events: readonly ModelSimulationEvent[],
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const event of events) {
    if (seen.has(event.type)) continue;
    seen.add(event.type);
    result.push(event.type);
  }
  return result;
}
