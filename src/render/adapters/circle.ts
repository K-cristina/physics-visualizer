import type { ModelGeometryDef } from "../../model/types.js";
import { registerGeometryAdapter, type GeometryAdapter } from "../geometryAdapter.js";

const style = { stroke: "#1f2329", fill: "#86909c", lineWidth: 3 };

export const circleGeometryAdapter: GeometryAdapter = {
  kind: "circle",
  style,
  draw(geometry: ModelGeometryDef, paint) {
    if (geometry.kind !== "circle") return;
    const { ctx } = paint;
    const center = paint.view.toScreen(geometry.center);
    const radius = geometry.radius * paint.view.scale;

    ctx.beginPath();
    if (geometry.endAngle === undefined) {
      ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
    } else {
      ctx.arc(center.x, center.y, radius, -geometry.startAngle, -geometry.endAngle, true);
    }
    ctx.strokeStyle = style.stroke;
    ctx.lineWidth = style.lineWidth;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(center.x, center.y, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = style.fill;
    ctx.fill();

    ctx.fillStyle = style.fill;
    paint.label(
      `(${paint.format(geometry.center.x)}, ${paint.format(geometry.center.y)})`,
      center,
      false,
    );
  },
};

registerGeometryAdapter(circleGeometryAdapter);
