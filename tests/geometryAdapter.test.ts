/**
 * 渲染 adapter 契约：渲染核心只做分派，新增几何不改 modelScene.ts。
 */
import assert from "node:assert/strict";
import test from "node:test";
import type { ModelSceneConfig } from "../src/model/types.js";
import { allCapabilities } from "../src/problem/scenarios/registry.js";
import {
  geometryAdapterFor,
  registerGeometryAdapter,
  registeredGeometryKinds,
} from "../src/render/geometryAdapter.js";
import "../src/render/geometryAdapters.js";
import { drawModelGeometry, type ModelViewTransform } from "../src/render/modelScene.js";

const view: ModelViewTransform = {
  scale: 100,
  origin: { x: 0, y: 0 },
  toScreen(point) {
    return { x: 400 + point.x * 100, y: 250 - point.y * 100 };
  },
};

function mockCanvas() {
  const calls: string[] = [];
  const ctx = {
    beginPath: () => calls.push("beginPath"),
    moveTo: () => calls.push("moveTo"),
    lineTo: () => calls.push("lineTo"),
    stroke: () => calls.push("stroke"),
    fill: () => calls.push("fill"),
    arc: () => calls.push("arc"),
    closePath: () => calls.push("closePath"),
    setLineDash: () => calls.push("setLineDash"),
    fillText: () => calls.push("fillText"),
    measureText: (text: string) => ({ width: text.length * 7 }),
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 1,
    font: "",
  } as unknown as CanvasRenderingContext2D;
  return {
    calls,
    ctx,
    canvas: { width: 800, height: 500 } as HTMLCanvasElement,
  };
}

test("GA-1 内置几何 adapter 由启动入口一次 import 完成注册", () => {
  for (const kind of ["line", "circle", "ground", "spring", "pulley", "wedge"]) {
    const adapter = geometryAdapterFor(kind);
    assert.ok(adapter, `${kind} 必须有渲染 adapter`);
    assert.ok(adapter.style.stroke, `${kind} 必须声明描边颜色`);
    assert.ok(adapter.style.lineWidth > 0, `${kind} 必须声明线宽`);
  }
  assert.throws(
    () =>
      registerGeometryAdapter({
        kind: "line",
        style: { stroke: "#000", fill: "#000", lineWidth: 1 },
        draw: () => {},
      }),
    /已注册/,
  );
});

test("GA-2 所有内置几何都能经统一入口绘制，核心不含 kind 分支", () => {
  const { ctx, canvas, calls } = mockCanvas();
  const config = {
    geometry: [
      { kind: "line", id: "l", from: { x: 0, y: 0 }, to: { x: 1, y: 0 } },
      { kind: "circle", id: "c", center: { x: 1, y: 1 }, radius: 0.5, startAngle: 0 },
      { kind: "ground", id: "g", y: -1 },
      { kind: "spring", id: "s", anchor: { x: 0, y: 1 }, axis: { x: 0, y: -1 }, restLength: 0.5 },
      { kind: "pulley", id: "p", center: { x: 2, y: 1 }, radius: 0.1 },
      { kind: "wedge", id: "w", bodyId: "w", angle: 0.5, origin: { x: 0, y: 0 }, tangent: { x: 1, y: 0 } },
    ],
  } as unknown as ModelSceneConfig;

  drawModelGeometry(ctx, canvas, view, config);
  assert.ok(calls.includes("stroke"), "几何应产生描边调用");
  assert.ok(calls.includes("arc"), "圆弧/滑轮应产生 arc 调用");
  assert.ok(calls.includes("lineTo"), "直线/弹簧/劈应产生 lineTo 调用");
  console.log(`  [GA-2] 6 类几何共产生 ${calls.length} 次画布调用`);
});

test("GA-3 新几何只需独立注册即可被统一入口绘制", () => {
  const { ctx, canvas, calls } = mockCanvas();
  registerGeometryAdapter({
    kind: "test_wavefront",
    style: { stroke: "#1677ff", fill: "#1677ff", lineWidth: 2 },
    draw(_geometry, paint) {
      paint.ctx.fillText("wavefront", 10, 10);
    },
  });
  assert.ok(registeredGeometryKinds().includes("test_wavefront"));

  const config = {
    geometry: [{ kind: "test_wavefront", id: "wave" }],
  } as unknown as ModelSceneConfig;
  drawModelGeometry(ctx, canvas, view, config);
  assert.ok(calls.includes("fillText"));
});

test("GA-4 capability 声明的 rendererKinds 都有可用 adapter", () => {
  const kinds = new Set(allCapabilities().flatMap((capability) => [...capability.rendererKinds]));
  for (const kind of kinds) {
    assert.ok(geometryAdapterFor(kind), `声明的渲染几何 ${kind} 缺少 adapter`);
  }
  console.log(`  [GA-4] capability 声明 ${kinds.size} 类渲染几何，全部已注册`);
});
