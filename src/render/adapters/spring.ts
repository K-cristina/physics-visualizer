import type { ModelGeometryDef } from "../../model/types.js";
import { registerGeometryAdapter, type GeometryAdapter } from "../geometryAdapter.js";

const style = { stroke: "#722ed1", fill: "#722ed1", lineWidth: 2 };

/** 弹簧沿 axis 从 anchor 画到原长末端，用锯齿表示弹性元件。 */
export const springGeometryAdapter: GeometryAdapter = {
  kind: "spring",
  style,
  draw(geometry: ModelGeometryDef, paint) {
    if (geometry.kind !== "spring") return;
    const { ctx } = paint;
    const a = paint.view.toScreen(geometry.anchor);
    const length = Math.max(0, geometry.restLength) * paint.view.scale;
    const axis = {
      x: geometry.axis.x / (Math.hypot(geometry.axis.x, geometry.axis.y) || 1),
      y: geometry.axis.y / (Math.hypot(geometry.axis.x, geometry.axis.y) || 1),
    };
    const dir = { x: axis.x, y: -axis.y }; // 世界 y 向上，屏幕 y 向下
    const end = { x: a.x + dir.x * length, y: a.y + dir.y * length };
    const normal = { x: -dir.y, y: dir.x };
    const teeth = 8;
    const amplitude = 6;

    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    for (let i = 1; i < teeth; i += 1) {
      const fraction = i / teeth;
      const offset = i % 2 === 0 ? amplitude : -amplitude;
      ctx.lineTo(
        a.x + dir.x * length * fraction + normal.x * offset,
        a.y + dir.y * length * fraction + normal.y * offset,
      );
    }
    ctx.lineTo(end.x, end.y);
    ctx.strokeStyle = style.stroke;
    ctx.lineWidth = style.lineWidth;
    ctx.stroke();
  },
};

registerGeometryAdapter(springGeometryAdapter);
