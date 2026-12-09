import type { ModelGeometryDef } from "../../model/types.js";
import { registerGeometryAdapter, type GeometryAdapter } from "../geometryAdapter.js";

const style = { stroke: "#1f2329", fill: "#4e5969", lineWidth: 3 };

export const lineGeometryAdapter: GeometryAdapter = {
  kind: "line",
  style,
  draw(geometry: ModelGeometryDef, paint) {
    if (geometry.kind !== "line") return;
    const from = paint.view.toScreen(geometry.from);
    const to = paint.view.toScreen(geometry.to);
    paint.line(from, to, style.stroke, style.lineWidth);

    paint.ctx.fillStyle = style.fill;
    for (const point of [geometry.from, geometry.to]) {
      if (paint.isOccupied(point)) continue;
      paint.label(
        `(${paint.format(point.x)}, ${paint.format(point.y)})`,
        paint.view.toScreen(point),
        false,
      );
    }
  },
};

registerGeometryAdapter(lineGeometryAdapter);
