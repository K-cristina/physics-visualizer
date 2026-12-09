/**
 * 几何绘制 adapter 注册表
 *
 * 渲染核心只负责建立画布上下文与分派，具体几何怎么画由各 adapter 声明。
 * 新增几何 = 新增一个 adapter 文件 + 启动处一次 import，不再改 modelScene.ts。
 * 颜色/线宽集中在 adapter.style，便于主题化与契约测试。
 */
import type { ModelGeometryDef, ModelVec2 } from "../model/types.js";

export interface ModelViewTransform {
  scale: number;
  origin: ModelVec2;
  toScreen(point: ModelVec2): ModelVec2;
}

/** adapter 拿到的绘制工具，避免它依赖 modelScene.ts 的私有函数 */
export interface GeometryPaint {
  ctx: CanvasRenderingContext2D;
  canvas: HTMLCanvasElement;
  view: ModelViewTransform;
  line(a: ModelVec2, b: ModelVec2, color: string, width: number): void;
  label(text: string, point: ModelVec2, below?: boolean): void;
  format(value: number): string;
  isOccupied(point: ModelVec2): boolean;
}

export interface GeometryStyle {
  stroke: string;
  fill: string;
  lineWidth: number;
}

export interface GeometryAdapter {
  kind: string;
  style: GeometryStyle;
  draw(geometry: ModelGeometryDef, paint: GeometryPaint): void;
}

const ADAPTERS = new Map<string, GeometryAdapter>();

export function registerGeometryAdapter(adapter: GeometryAdapter): void {
  if (ADAPTERS.has(adapter.kind)) {
    throw new Error(`几何 adapter ${adapter.kind} 已注册，不能重复注册`);
  }
  ADAPTERS.set(adapter.kind, adapter);
}

export function registeredGeometryKinds(): string[] {
  return [...ADAPTERS.keys()];
}

export function geometryAdapterFor(kind: string): GeometryAdapter | undefined {
  return ADAPTERS.get(kind);
}

/** 渲染核心唯一分派入口；没有 adapter 的几何被跳过，不再抛错或画错。 */
export function drawGeometry(config: { geometry: readonly ModelGeometryDef[] }, paint: GeometryPaint): void {
  for (const geometry of config.geometry) {
    geometryAdapterFor(geometry.kind)?.draw(geometry, paint);
  }
}
