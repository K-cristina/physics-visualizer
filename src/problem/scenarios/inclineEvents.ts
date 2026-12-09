/**
 * 斜面场景扩展事件：LINE_END（沿直线几何到达线段端点）。
 *
 * 内核 events.ts 不改动：本文件通过 registerEventModel 注册一个新事件模型，
 * 符合"新增原语 = 新增文件 + 启动处一次 import"的底座第 2 项约定。
 * capability.extensions.eventTypes 声明 "LINE_END"。
 */
import { registerEventModel } from "../../model/events.js";
import type { ModelEventModel, ModelVec2 } from "../../model/types.js";

/** 线段终点相对起点的切向距离；line.tangent 指向 from→to。 */
function lineEndDistance(ctx: Parameters<ModelEventModel["guard"]>[0]): number | undefined {
  const id = ctx.scene.events.find((event) => event.id === "event.lineEnd")?.geometryId;
  const geometry = id ? ctx.geometry[id] : undefined;
  if (!geometry || geometry.kind !== "line") return undefined;
  const dx = geometry.to.x - geometry.from.x;
  const dy = geometry.to.y - geometry.from.y;
  const length = Math.hypot(dx, dy);
  return length > 0 ? length : undefined;
}

/** 事件声明里可选的 mark：到达端点时写入 scalars[mark]=1，供 boolean 答案取值。 */
function markOf(ctx: Parameters<ModelEventModel["action"]>[0]): string | undefined {
  const def = ctx.scene.events.find((event) => event.id === "event.lineEnd");
  return (def as { mark?: string } | undefined)?.mark;
}

export const lineEndEvent: ModelEventModel = {
  id: "event.lineEnd",
  type: "LINE_END",
  priority: 25,
  fromStages: ["slide_down", "slide_up", "slide_down_return"],
  guard: (ctx) => lineEndDistance(ctx) !== undefined,
  condition: (ctx) => {
    const end = lineEndDistance(ctx);
    return end !== undefined && (ctx.q.s ?? 0) >= end - 1e-9;
  },
  locate: (probe, h) => {
    let lo = 0;
    let hi = h;
    if (!probe.hasEvent(probe.integrate(h))) return h;
    for (let i = 0; i < 48; i += 1) {
      const mid = (lo + hi) / 2;
      if (probe.hasEvent(probe.integrate(mid))) hi = mid;
      else lo = mid;
    }
    return (lo + hi) / 2;
  },
  estimateTime: (ctx) => {
    const end = lineEndDistance(ctx);
    const s = ctx.q.s ?? 0;
    const v = ctx.q.v ?? 0;
    if (end === undefined || !(v > 1e-12)) return Number.POSITIVE_INFINITY;
    return s >= end ? 0 : (end - s) / v;
  },
  action: (ctx) => {
    const mark = markOf(ctx);
    const next =
      ctx.scene.events.find((event) => event.id === "event.lineEnd")?.nextStageId;
    return {
      stageId: next ?? "bottom",
      terminate: true,
      ...(mark ? { scalars: { [mark]: 1 } } : {}),
    };
  },
};

/**
 * TURN_AT_REST：沿 tangent 负方向运动（上滑）减速到静止的转折点。
 * 内核 TURNING_POINT 只检测 q.v 正→负，这里补负→0 的方向。
 */
export const turnAtRestEvent: ModelEventModel = {
  id: "event.turnAtRest",
  type: "TURN_AT_REST",
  priority: 35,
  fromStages: ["incline"],
  guard: (ctx) => ctx.state.stageId === "incline",
  condition: (ctx) => {
    const before = ctx.previous?.q.v ?? 0;
    const now = ctx.q.v ?? 0;
    return before < -1e-9 && now >= -1e-9;
  },
  locate: (probe, h) => {
    let lo = 0;
    let hi = h;
    if (!probe.hasEvent(probe.integrate(h))) return h;
    for (let i = 0; i < 48; i += 1) {
      const mid = (lo + hi) / 2;
      if (probe.hasEvent(probe.integrate(mid))) hi = mid;
      else lo = mid;
    }
    return (lo + hi) / 2;
  },
  action: (ctx) => {
    const next = ctx.scene.events.find((event) => event.id === "event.turnAtRest")?.nextStageId;
    return {
      // 重置 s=0：返回阶段的几何 from 设在顶点，滑行距离由该阶段几何长度决定。
      q: { v: 0, s: 0 },
      velocity: { x: 0, y: 0 },
      stageId: next ?? ctx.state.stageId,
      scalars: { max_distance: -(ctx.q.s ?? 0) },
    };
  },
};

registerEventModel(lineEndEvent);
registerEventModel(turnAtRestEvent);

export const TURN_AT_REST_TYPE = "TURN_AT_REST";
export const TURN_AT_REST_EVENT_ID = "event.turnAtRest";
export const LINE_END_TYPE = "LINE_END";
export const LINE_END_EVENT_ID = "event.lineEnd";

/** 由 from→to 构造指向下坡的 line 几何参数。 */
export function inclineGeometry(
  id: string,
  angleRad: number,
  length: number,
): {
  from: ModelVec2;
  to: ModelVec2;
  tangent: ModelVec2;
  normal: ModelVec2;
  slopeAngle: number;
} {
  const tangent = { x: Math.cos(angleRad), y: -Math.sin(angleRad) };
  return {
    from: { x: 0, y: 0 },
    to: { x: length * tangent.x, y: length * tangent.y },
    tangent,
    normal: { x: Math.sin(angleRad), y: Math.cos(angleRad) },
    slopeAngle: angleRad,
  };
}
