# Milestone E 7.2 第 3 步 — 事件系统参数化报告

> 状态：**待检查**。本步只新增模型层事件系统，旧 `physics/eventSystem.ts` 与主循环都未改。

## 1. 做了什么

新增 `src/model/eventSystem.ts`：

| 函数 | 作用 |
|---|---|
| `createEventProbe()` | 把“积分 + 判定”两个闭包打包成 `ModelEventProbe` |
| `locateEventTime()` | 与旧实现相同的 48 次二分定位，但签名改为模型接口 |
| `eventShouldTrigger()` | 组合 `guard()` 与 `condition()` |
| `estimateEventTime()` | 读取可选的 `estimateTime()`，缺省为 `+∞` |
| `buildEvent()` | 按旧格式构建 `ModelSimulationEvent`，事件 id 仍为 `${type}_${index}` |

`src/model/index.ts` 已导出事件系统。

## 2. 与旧实现的关系

- 旧 `src/physics/eventSystem.ts` **保持原样**，仍被 `simulator.ts` 使用。
- 新模型层版本是并行实现，供后续 Step 6 替换 `moduleFor` 时使用。
- 事件 id 规则保持 `${type}_${index}`，所以将来接入时不会改变 golden 数据里的事件记录。

## 3. 验证结果

| 检查项 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `npm run build` | 通过 |
| 原有测试 | **29/29 通过** |
| 新增 E3 测试 | **3/3 通过** |
| 合计 | **32/32 通过，0 失败** |
| 当前代码重新模拟的 SHA-256 | 与第 1 步基线一致 |

E3 测试实测：
- `E3-1`：同一阈值 `0.37` 下，旧实现与参数化实现都定位到 `0.369999999999999`；无事件时返回整个步长。
- `E3-2`：事件记录构建为 `DETACH_TRACK_2`，`circular → projectile`。
- `E3-3`：`guard`、`condition`、`estimateTime` 均按模型接口返回。

## 4. 当前工作区状态

未提交 Git。待提交内容包括：
- `src/model/`（第 2、3 步）
- `tests/milestoneE-step3.test.ts`
- `tests/golden/`（第 1 步）
- `reports/模型库重构/基线冻结报告.md`、`reports/模型库重构/Step2_类型外壳报告.md`、`reports/模型库重构/Step3_事件系统参数化报告.md`
- `tests/milestone-C-raw.log` 更新

## 5. 下一步

检查通过后进入第 4 步：`ForceModel` 注册表。本步不动主循环，不修正任何物理约定，不改变 golden 结果。
