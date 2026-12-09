import type { ModelGeometryDef } from "../../model/types.js";
import { registerGeometryAdapter, type GeometryAdapter } from "../geometryAdapter.js";

const style = { stroke: "#1f2329", fill: "#e8edf3", lineWidth: 2 };

/** 活动劈：按 origin / tangent / angle 画一个直角三角形。 */
export const wedgeGeometryAdapter: GeometryAdapter = {
  kind: "wedge",
  style,
  draw(geometry: ModelGeometryDef, paint) {
    if (geometry.kind !== "wedge") return;
    const { ctx } = paint;
    const length = 120;
    const base = paint.view.toScreen(geometry.origin);
    const apexWorld = {
      x: geometry.origin.x + geometry.tangent.x * length / paint.view.scale,
      y: geometry.origin.y + geometry.tangent.y * length / paint.view.scale,
    };
    const apex = paint.view.toScreen(apexWorld);
    const foot = { x: apex.x, y: base.y };

    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(apex.x, apex.y);
    ctx.lineTo(foot.x, foot.y);
    ctx.closePath();
    ctx.fillStyle = style.fill;
    ctx.fill();
    ctx.strokeStyle = style.stroke;
    ctx.lineWidth = style.lineWidth;
    ctx.stroke();
  },
};

registerGeometryAdapter(wedgeGeometryAdapter);
