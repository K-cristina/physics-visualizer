# Milestone E 7.2 第 6 步 — 事件声明化报告

> 状态：**待检查**。本步新增模型层事件定义，旧 `simulator.ts` 的事件分支未替换，物理结果不变。

## 1. 做了什么

新增 `src/model/events.ts`，把事件写成 `guard / condition / locate / action / estimateTime` 五段式：

| 事件 id | type | 触发条件 | action |
|---|---|---|---|
| `event.enterCircular` | `ENTER_CIRCULAR_TRACK` | `s ≥ 斜面长度` | 切换到 circular，激活圆弧约束、解除斜面约束 |
| `event.detach` | `DETACH_TRACK` | 前帧 `N>0` 且当前 `N≤0` 且 `sinθ>0` | 切到 projectile，解除圆弧约束，`N=0` |
| `event.recontact` | `RECONTACT_TRACK` | 前帧在圆内、当前残差回到圆上且在轨道段内 | 法向速度归零、切向速度保留；激活圆弧约束，切回 circular |
| `event.exitTrackEnd` | `EXIT_TRACK_END` | 正向到 `endAngle` 或反向回 `startAngle` | 切到 settled，`terminate=true` |
| `event.landing` | `LANDING` | 抛体时间到达解析落地时刻 | 位置钳到 `groundY`，切到 landed，`terminate=true` |

说明：此前文档中“六个事件”的说法把“终止”也数进去了。实际具名事件是 **5 个**；“终止”已作为 `action.terminate` 字段表达，不单独建事件。

同时提供 `createEventRegistry()`，支持 `get / all / forStage`。

为支持脱离与撞回判定，`ModelContext` 增加可选 `previous?: { state, q }`，用于表达“前帧 N>0”“前帧在圆内”这类跨步条件。

## 2. 撞回事件的关键处理

事件帧的圆残差实测为 `-2.22e−16`，并非严格 `0`。因此 `RECONTACT_TRACK` 的判定使用 `1e−9` 容差：

```ts
previousResidual < -DOMAIN_EPS &&
currentResidual >= -DOMAIN_EPS &&
withinTrack(ctx, theta)
```

冲量动作按位置反算 `θ`，取轨道切向 `t = (−sinθ, cosθ)`，令 `v' = (v·t)t`，从而**法向分量归零、切向分量保留**，并把方向符号写入 `scalars.dir`。

## 3. 验证结果

| 检查项 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `npm run build` | 通过 |
| 原有 29 条测试 | 通过 |
| E3 / E4 / E5 各 3 条 | 全部通过 |
| 新增 E6 测试 | 5/5 |
| 合计 | **43/43 通过，0 失败** |
| 当前代码重新模拟的 SHA-256 | 与第 1 步基线一致 |

E6 实测：
- 入弧：`s≥4.000000 m` 触发，动作切换到 circular；
- 脱离：`θ=0.200000 rad` 时 `N≤0` 触发，动作解除圆弧约束；
- **撞回**：`θ=−0.268307 rad`，撞回前切向速率 `3.843323 m/s`，动作后法向速度归零、速率等于切向分量；
- 轨道末端：`EXIT→settled`；落地：`t=0.638877 s`，`y=groundY`；
- 注册表按阶段返回正确事件集合。

## 4. 没有做的事

- 没有替换 `simulator.ts` 中的 `prioritize` / 事件分支；
- 没有改事件 id 规则；
- 没有改 golden 数据。

## 5. 下一步

检查通过后进入第 7 步：替换 `moduleFor` 路由，让主循环由 `stageGraph` 驱动。届时才真正把新模型接入运行链路。
