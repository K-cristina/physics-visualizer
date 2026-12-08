# Milestone E 7.2 第 7 步 — 主循环路由报告

> 状态：**待检查**。本步把 `simulate()` 的内部路由换成 `stageGraph` 驱动，对外签名不变，golden 结果逐字节一致。

## 1. 做了什么

新增：
- `src/model/motions.ts`：`incline / circular / projectile / settled` 四个运动模型，以及 `createMotionRegistry()`。
- `src/model/simulator.ts`：模型驱动主循环 `runModelSimulation()` 与兼容入口 `simulateModel()`。
- `tests/milestoneE-step7.test.ts`：2 条测试。

修改：
- `src/physics/simulator.ts`：删除原 `moduleFor` / `nextStageFor` / `prioritize` / 事件分支主循环；`simulate()` 现在直接委托 `simulateModel()`，`initialState()` 保持原样。
- `ModelSceneConfig` 增加可选 `legacyScene`，作为过渡桥复用现有积分器；`ModelStatePatch` 增加 `forces`。
- 脱离事件的 `action` 显式写入 `forces.normal = (0,0)`，保持旧事件帧数据。

## 2. 路由方式

`stageGraph` 定义 5 个阶段到运动模型的映射：

```text
incline    → motion.incline
circular   → motion.circular
projectile → motion.projectile
landed     → motion.none
settled    → motion.none
```

主循环不再 `switch(stage)`，而是通过 `motions.forStage(state.stageId)` 取模型；事件通过 `events.forStage(stageId)` 取定义，力与约束通过注册表提供。

## 3. 为保持 golden 所做的两处关键对齐

1. **事件后 vars 的重建时机**：旧代码在事件帧重建受力后，再用重建后的状态初始化下一阶段 vars。模型主循环也改为“先用事件前状态重建 h=0 事件帧 → 再用重建后的状态初始化下一阶段 q”，否则入弧后第一步会出现 `1e−15` 级偏差。
2. **事件定位谓词与条件谓词分开**：声明式 `RECONTACT_TRACK.condition` 用 `1e−9` 容差做粗判定，但二分定位必须用旧谓词 `residual >= 0`，否则会提前 `1e−9 s` 定位。模型主循环为 `DETACH_TRACK` 和 `RECONTACT_TRACK` 使用专门的定位谓词。

## 4. 验证结果

| 检查项 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `npm run build` | 通过 |
| 原有 29 条测试 | 通过 |
| E3/E4/E5/E6 共 14 条 | 通过 |
| 新增 E7 | 2/2 |
| 合计 | **45/45 通过，0 失败** |
| `simulate()` 重新模拟的 SHA-256 | `ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3` |
| 与第 1 步基线一致 | 是 |

E7-1 直接在测试里重算 frames/events 哈希并与 `tests/golden/PHYS-001-baseline.json` 比对；E7-2 验证 5 个阶段的路由与模型结果一致。

## 5. 当前工作区状态

未提交 Git。本步新增/修改：
- `src/model/motions.ts`、`src/model/simulator.ts`、`src/model/types.ts`、`src/model/index.ts`
- `src/model/events.ts`（脱离事件 forces 补丁）
- `src/physics/simulator.ts`（委托模型主循环）
- `tests/milestoneE-step7.test.ts`
- 本报告

## 6. 下一步

检查通过后进入第 8 步：渲染解耦，把静态标签、箭头样式、倍速白名单配置化，让 `main.ts` 只做装配。
