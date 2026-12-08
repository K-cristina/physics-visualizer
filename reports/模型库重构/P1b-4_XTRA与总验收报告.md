# P1b-4 XTRA 专项与 P1b 总验收报告

日期：2026-12-08
范围：P1b 第 4 子批次——XTRA-01 活动楔块、XTRA-02 两体竖直相遇，并给出 P1b 整体验收结论。

## 1. 轴向推广

P1b-3 的接触/碰撞只支持水平 x 轴。本批次把接触约束的 `direction` 作为唯一轴向来源：

- `contactAccelerations(ctx, A, B, axis)` 把重力、外力、相对速度都投影到该轴；
- `motion.contact_pair` 用轴向标量坐标积分，垂直分量保留；
- `RELATIVE_REST` / `COLLISION` 的接近判定与冲量方向都沿该轴；
- 碰撞前速度写入 `scalars.vABefore / vBBefore`（世界 y 分量），避免事件记录被碰撞后速度覆盖导致诊断量丢失。

## 2. 活动楔块

新增 `kind: "wedge"` 几何（随劈水平移动的物体 id、倾角、斜面上初始点、沿斜面向下切线）。

闭式解：

```txt
a_rel = g·sinθ·(M+m) / (M + m·sin²θ)
a_wedge = −m·g·sinθ·cosθ / (M + m·sin²θ)
```

`motion.wedge_pair` 的 `q = { s, v, X, V }`：`s` 为滑块相对斜面位移，`X` 为劈的水平位移；两物体绝对位置与速度由这两组量合成，写入 `state.bodies`。

## 3. 验证场景

新增 `tests/p1b-xtra.test.ts`，3 条测试：

| 测试 | 题号 | 结果 |
| --- | --- | --- |
| P1b-15 | XTRA-01 活动劈 | `a_rel=80/13`、`a_wedge=−10√3/13`；滑块沿斜面滑 4m 时劈向左位移；与 benchmark exact 对齐 |
| P1b-16 | XTRA-02 两球竖直相遇 | `RELEASE@0` → `COLLISION@1s`；相遇高度 `15m`；碰撞前 `v_A=−10`、`v_B=+10`（世界 y 向上） |
| P1b-17 | 注册表与闭式解 | `motion.wedge_pair`、`RELEASE`/`COLLISION` 可按配置构造；默认事件仍为 5 个 |

## 4. P1b 总验收

| 子批次 | 能力 | 覆盖题号 | 新增测试 |
| --- | --- | --- | --- |
| P1b-1 | 弹簧力/约束/运动/事件 | SPR-01～05、MUL-01 | 6 |
| P1b-2 | 定滑轮绳与连接体 | CON-01、CON-02、CON-04 | 4 |
| P1b-3 | 接触摩擦与碰撞 | CON-03、CON-05、弹性碰撞 | 4 |
| P1b-4 | 活动楔块与竖直相遇 | XTRA-01、XTRA-02 | 3 |

合计新增 **17 条测试**，回归门由 P1a 的 174 条提升至 **191 条**。

**统一设计约束保持成立**：
- 力、约束、运动、事件全部由 `ModelSceneConfig` 驱动，不按业务题号分派；
- 多物体统一用 `state.bodies` + `bodyId`，`state.body` 镜像主物体；
- `StatePatch` / `bodyPatches` 支持事件同时改写多个物体；
- 新增模型只进按 id 解析的注册表，默认事件注册表始终为 5 个旧事件；
- PHYS-001 / PHYS-002 双 golden SHA 全程未漂移。

## 5. 回归门

- `npm run typecheck`：通过
- `npm run build`：通过
- `npm test`：**191/191 通过**
- PHYS-001 canonical SHA：`ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3`（3336 frames / 4 events）
- PHYS-002 canonical SHA：`e030495ece8587fcfb8179f3750d890ddb612848d4ab80574d8452a5a3a74397`（401 frames / 1 event）

## 6. 已知边界

- 楔块只支持光滑斜面与水平地面；粗糙斜面/动滑轮留待 P2。
- 碰撞为一维沿轴冲量，暂不处理二维斜碰与转动。
- 接触静摩擦判定要求初始相对速度为零；初始即滑动时按动摩擦处理。

P1b 全部子批次完成。后续按清单进入 P2 复杂场景（动滑轮、二维斜碰、转动体等）。
