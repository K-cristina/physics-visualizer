# B2-03-CLOSE-01 力集合严格校验证据（F-01）

- Review Target SHA：`d64f32979cab493af0e1f312f44266151274ca38`
- 原始证据：`logs/final-targeted-test.log`（T5/T12/T13/T14）、`logs/final-test.log`

## 1. 修复前（独立复核 E-系列探针与实现分析）

原 `buildSmoothForce()` 逻辑：`findUnique(ir.forces, f => f.type === "gravity", ...)`，只对 gravity 计数并取唯一项；`ir.forces` 中的 friction / external_force(applied) 不参与校验也不进入 Config，被静默丢弃。独立复核据此登记 F-01 为阻断问题（IR 力声明被静默忽略）。

## 2. 修复后规则（`src/problem/scenarios/incline.ts` 的 `buildSmoothForce()`）

构建前先校验整个力集合：

```
allTypes = ir.forces.map(f => f.type)
gravityCount = allTypes.filter(t => t === "gravity").length
if (ir.forces.length !== 1 || gravityCount !== 1)
    throw ProblemBuildError(`INC-01 要求 forces 恰好包含一个 gravity（实际 N 个力：...，其中 gravity M 个）`, "unsupported_force")
```

之后才取唯一 gravity 并经 `toModelForceKind()` 转换，id 经 `toModelId("force", ...)` 派生。

错误信息含实际力数量、类型清单与 gravity 数量，满足任务卡 §3.E 的诊断要求。

## 3. 四类非法输入验证

| 场景 | IR 力集合构造 | 期望 reason | 测试 | 结果 |
|---|---|---|---|---|
| 正常 | `[gravity]` | 不抛，输出 gravity | T1/T3 | PASS |
| gravity + friction | 追加 `{type:"friction"}` | `unsupported_force` | T12 | PASS |
| gravity + applied | 追加 `{type:"external_force"}`（IR→模型 applied 的真实类型） | `unsupported_force` | T13 | PASS |
| 重复 gravity | 复制 gravity 并改 id | `unsupported_force` | T14 | PASS |
| 缺失 gravity | 过滤掉 gravity | `unsupported_force` | T5 | PASS |

`ForceIR.type` 按 `src/problem/types.ts:153-166` 真实联合构造，未修改生产类型。IR `external_force` → 模型 `applied` 的映射见 `bridge.ts:124`。

## 4. 不变量与范围

- 只对 INC-01（`buildSmooth`）生效；INC-02 合法含 friction、INC-03 合法含 applied，其力处理逻辑未改（禁改范围内的其他 recipe 未触碰）。
- 通用 Bridge（`inspectBridge`）未改；它只判断类型是否可翻译，不判断力集合合法性——严格校验放在 INC-01 recipe 内，符合任务卡 §3.F。
- 不存在「只输出 gravity、忽略其他力」的静默路径：任何额外力在进入 Config 前即失败。
- `unsupported_force` reason 为 B2-03 已加入的枚举，本次未修改 `buildError.ts`。
