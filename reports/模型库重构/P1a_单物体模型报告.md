# P1a 单物体模型验收报告

> 日期：2026-12-08。状态：**完成，待用户验收**。
> 范围：P1 模型层的单物体部分；多物体/弹簧/碰撞/XTRA-01/02 仍在后续子批次。
> 回归门：174 条测试 + PHYS-001/PHYS-002 双 golden。

---

## 1. 新增模型与能力

| ID | 模型 | 实现要点 |
|---|---|---|
| F-03 | `force.applied` | 支持 `global` / `tangent` / `anti_tangent` / `angle_to_tangent` 四种方向声明；`magnitude` 为力的大小；沿切线的投影进入一维运动加速度 |
| S-01 | `motion.linear` | 通用一维运动别名，行为沿用 `motion.incline`，几何由 `stageGraph.geometryId` 指定；不再要求阶段名必须是 `incline` |
| E-02 | `event.turningPoint` | `v` 从正降到 0 且 `N>0` 时触发；通过 `StatePatch.q` 翻转 `dir` 与速度，保留约束，不误判脱离 |
| C-02 | 外侧圆弧脱离 | `detach` 判定去掉 `dir===1` 限制；配合 `side=unilateral-outer` 的 `N=g·sinθ−v²/R`，在 `N≤0` 时脱离 |
| E-01 | `event.reachSurface` | 用几何 residual 统一判定到达直线、地面、竖直平面、圆；`nextStageId` 由事件配置声明 |
| C-04 | `vertical_plane` 几何 | 新增 `kind:"vertical_plane"` 与法向，支持 PRO-05 类“垂直命中篮板”判定 |
| — | `StatePatch.q` | 状态补丁可合并广义坐标；模拟器事件后优先使用 patch.q |

---

## 2. 覆盖的直接验证场景

| 测试 | 场景 | 结果 |
|---|---|---|
| P1a-1 | INC-03：光滑斜面上 20 N 外力沿斜面向上 | 合成加速度 `−5 m/s²`（沿斜面向上 5），外力进入受力记录 |
| P1a-2 | MUL-04：圆弧上升至 `v=0` 后原路返回 | 事件 `TURNING_POINT`；转折高度 `y≈−0.5`，即从底端上升 60°；无脱离 |
| P1a-3 | CIR-04：光滑半球外表面由静止下滑 | 事件 `DETACH_TRACK`；脱离高度 `y≈2/3`，与 `cosθ=2/3` 一致 |
| P1a-4 | PRO-03：水平抛出落到 45° 斜面 | 事件 `REACH_SURFACE`；`t=2 s`、`x=20 m`、`|v|=10√5` |
| P1a-5 | PRO-05 类：水平抛出命中竖直平面 | 事件 `REACH_SURFACE`；`t=1 s`、`x=10 m` |
| P1a-6 | 新事件注册表 | `TURNING_POINT` / `REACH_SURFACE` 可由配置 id 解析；默认注册表仍为 5 个旧事件 |

---

## 3. 验收结果

| 项目 | 结果 |
|---|---|
| `npm test` | **174/174 通过**（168 + P1a 6 条） |
| `npm run typecheck` | 通过 |
| `npm run build` | 通过 |
| PHYS-001 canonical SHA | `ceeea14e…f4bb1e3`（3336 帧 / 4 事件） |
| PHYS-002 canonical SHA | `e030495e…a74397`（401 帧 / 1 事件） |

---

## 4. 已知边界

- 这些能力目前以**直接 `ModelSceneConfig` 测试**为主，尚未全部接入 Parser/Builder 场景路由；题面链路仍只支持 `projectile.horizontal_launch`。
- `REACH_SURFACE` 目前终止于 `nextStageId` 声明的阶段，尚未处理反弹；碰撞/反弹留给后续碰撞事件。
- 弹簧、绳/滑轮、多物体接触、真正弹性/非弹性碰撞、活动楔块与两体相遇尚未实现，对应 XTRA-01/02 仍只有 gold。
- `TURNING_POINT` 只按速度符号翻转，尚未引入静摩擦停住判定（INC-02 的“是否返回”仍待后续子批次）。

---

## 5. 下一步：P1b

建议 P1b 完成：

1. F-05 弹簧力 + C-06 弹簧约束 + S-04 弹簧变加速运动 + E-05 接触/分离/最大速度（SPR-01~05、MUL-01）；
2. F-04 张力 + C-05 绳长/滑轮 + S-05 耦合直线运动 + E-03 绳松弛（CON-01/02/03/05、CIR-01）；
3. C-07 物体接触 + E-04 碰撞 + E-06 静摩擦临界（CON-04、MUL-02、INC-02）；
4. XTRA-01 活动楔块、XTRA-02 两体相遇的多物体积分。

回归门继续为 174 条测试 + 双 golden SHA；新增能力逐组追加测试。
