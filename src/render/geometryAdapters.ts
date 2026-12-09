/**
 * 渲染启动入口：一次 import 完成所有内置几何 adapter 的注册。
 * 新增几何时在这里加一行 import，modelScene.ts 不需要改动。
 */
export * from "./geometryAdapter.js";

import "./adapters/line.js";
import "./adapters/circle.js";
import "./adapters/ground.js";
import "./adapters/spring.js";
import "./adapters/pulley.js";
import "./adapters/wedge.js";
