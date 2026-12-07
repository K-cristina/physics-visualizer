# Milestone E 7.2 第 4 步 — ForceModel 注册表报告

> 状态：**待检查**。本步只新增模型层力模型，旧 stage 内的受力计算未改，主循环未改。

## 1. 做了什么

新增 `src/model/forces.ts`，实现 4 个力模型：

| 力模型 id | 公式 | 与旧代码对应 |
|---|---|---|
| `force.gravity` | `(0, −mg)` | 三个 stage 内重复计算的重力 |
| `force.normal.incline` | `mg·cosα·n̂` | `integrateIncline` 中的支持力 |
| `force.friction.incline` | `−μ·mg·cosα·sign(v)·t̂` | `integrateIncline` 中的摩擦力 |
| `force.normal.circular` | `m(v²/R − g·sinθ)`，方向指向圆心 | `normalForce()` + `integrateCircular` 中的支持力 |

同时提供 `createForceRegistry(defs)`：
- `get(id)` 取单个力模型；
- `evaluateAll(ctx, ids)` 按 id 返回力向量表；
- `total(ctx, ids)` 求合力。

斜面摩擦系数从 `ModelForceDef.coefficient` 读取；为此给 `ModelForceDef` 增加了可选 `coefficient` 字段，适配器会从 `scene.incline.friction` 填入。

`legacyStateToModelState()` 增加可选 `mass` 参数，便于力模型从状态或场景取质量；已有调用方式不变。

## 2. 没有做的事

- 没有删除 `incline.ts` / `circular.ts` / `projectile.ts` 里的受力计算；
- 没有修改 `simulator.ts`；
- 没有改变任何物理结果或 golden 数据。

## 3. 验证结果

| 检查项 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `npm run build` | 通过 |
| 原有测试 | 29/29 |
| E3 测试 | 3/3 |
| 新增 E4 测试 | 3/3 |
| 合计 | **35/35 通过，0 失败** |
| 当前代码重新模拟的 SHA-256 | 与第 1 步基线一致 |

E4 实测：
- `E4-1`：`μ=0.2` 时斜面支持力 `(4.243524, 7.350000) N`，摩擦力 `(-1.470000, 0.848705) N`，与旧实现逐向量偏差 `<1e-12`；合力也一致。
- `E4-2`：`θ=-1.047198 rad`、`v=3 m/s` 时圆弧支持力 `12.987048957 N`，与旧实现偏差 `<1e-12`。
- `E4-3`：4 个力模型按场景定义注册，未知 id 正确抛错。

## 4. 当前工作区状态

未提交 Git。新增内容包括：
- `src/model/forces.ts`
- `tests/milestoneE-step4.test.ts`
- 本报告

`src/model/types.ts`、`adapters.ts`、`index.ts` 有增量修改。

## 5. 下一步

检查通过后进入第 5 步：`ConstraintModel`，先把直线和圆弧约束抽出来，并把 `radialDelta` 从 `projectile.ts` 的依赖中解除。
