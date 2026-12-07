# Milestone E 7.2 第 5 步 — ConstraintModel 报告

> 状态：**待检查**。本步新增模型层约束，并把 `radialDelta` 的圆残差公式移到模型层；物理结果与 golden 不变。

## 1. 做了什么

新增 `src/model/constraints.ts`，实现三种约束：

| 约束 id | 几何 | side | 主要能力 |
|---|---|---|---|
| `constraint.incline` | 直线 | `unilateral-outer` | `toWorld/tangent/normal/reaction/residual/isWithinDomain` |
| `constraint.circular` | 圆弧 | `unilateral-inner` | 同上，圆心为局部原点 |
| `constraint.ground` | 地面 | `unilateral-outer` | 同上，当前不计算支持力 |

新增纯函数：
- `circleResidual(point, center, radius)`
- `lineResidual(point, from, normal)`

新增 `createConstraintRegistry(defs)`，提供 `get/residual/isWithinDomain/toWorld`。

## 2. projectile.ts 的变化

`radialDelta()` 不再内联写圆方程，而是调用 `circleResidual()`：

```ts
return circleResidual(point, center, radius);
```

**仍需说明**：`projectile.ts` 目前仍从 `scene.circularTrack` 读取 `center` 与 `radius`，所以“场景字段依赖”尚未完全解除。公式已经移到模型层；字段依赖会在第 6 步由 `stageGraph` 路由与场景几何访问统一后解除。这是刻意保留的过渡状态，保证本步 golden 不变。

## 3. 验证结果

| 检查项 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `npm run build` | 通过 |
| 原有 29 条测试 | 通过 |
| E3 3 条 / E4 3 条 / E5 3 条 | 全部通过 |
| 合计 | **38/38 通过，0 失败** |
| 当前代码重新模拟的 SHA-256 | 与第 1 步基线一致 |

E5 实测：
- 直线约束 `s=1` 时 `P=(-2.598076, 1.500000)`，与 `Pi + t̂·s` 一致；切向、法向、残差和域内判定均一致。
- 圆弧约束 `θ=-0.785398 rad` 时 `P=(2.414214, 0.317837)`，切向 `(-sinθ, cosθ)`、法向指向圆心，残差为 0。
- `radialDelta()` 在 `t=0/0.1/0.5` 三个时刻与 `circleResidual()` 偏差 `<1e-15`。

## 4. 当前工作区状态

未提交 Git。本步新增/修改：
- `src/model/constraints.ts`（新增）
- `src/model/index.ts`（导出）
- `src/physics/stages/projectile.ts`（仅替换圆残差公式）
- `tests/milestoneE-step5.test.ts`（新增）
- 本报告

## 5. 下一步

检查通过后进入第 6 步：事件声明化，把六个事件的判定与 action 写成配置，并重点验证撞回事件。
