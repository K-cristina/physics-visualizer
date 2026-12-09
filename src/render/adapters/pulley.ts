import type { ModelGeometryDef } from "../../model/types.js";
import { registerGeometryAdapter, type GeometryAdapter } from "../geometryAdapter.js";

const style = { stroke: "#1f2329", fill: "#86909c", lineWidth: 2 };

export const pulleyGeometryAdapter: GeometryAdapter = {
  kind: "pulley",
  style,
  draw(geometry: ModelGeometryDef, paint) {
    if (geometry.kind !== "pulley") return;
    const { ctx } = paint;
    const center = paint.view.toScreen(geometry.center);
    const radius = Math.max(4, geometry.radius * paint.view.scale);

    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = style.stroke;
    ctx.lineWidth = style.lineWidth;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(center.x, center.y, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = style.fill;
    ctx.fill();
  },
};

registerGeometryAdapter(pulleyGeometryAdapter);
