import type { ModelGeometryDef } from "../../model/types.js";
import { registerGeometryAdapter, type GeometryAdapter } from "../geometryAdapter.js";

const style = { stroke: "#a9aeb8", fill: "#646a73", lineWidth: 2 };

export const groundGeometryAdapter: GeometryAdapter = {
  kind: "ground",
  style,
  draw(geometry: ModelGeometryDef, paint) {
    if (geometry.kind !== "ground") return;
    const y = paint.view.toScreen({ x: 0, y: geometry.y }).y;
    paint.line(
      { x: 16, y },
      { x: paint.canvas.width - 16, y },
      style.stroke,
      style.lineWidth,
    );
    paint.ctx.fillStyle = style.fill;
    paint.label(`y=${paint.format(geometry.y)}`, { x: 20, y }, false);
  },
};

registerGeometryAdapter(groundGeometryAdapter);
