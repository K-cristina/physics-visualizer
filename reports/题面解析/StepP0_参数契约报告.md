# Step P0 参数契约报告

日期：2026-12-07

## 1. 范围

本步冻结题面解析后的稳定参数格式 `ProblemIR` 与校验器，不实现具体题干解析器，不改动仿真内核与页面。

新增文件：

- `src/problem/types.ts`
- `src/problem/validate.ts`
- `src/problem/index.ts`
- `tests/milestoneP-step0.test.ts`
- `reports/题面解析/StepP0_参数契约报告.md`

## 2. 设计原则

输入是真实高考物理题自然语言文本，不是固定模板。解析器可以先用规则实现，最终允许替换为 LLM；下游只消费统一的 `ProblemIR`。

```text
高考题文本 → Parser（rule / llm / manual）→ ProblemIR → Validator → Builder → ModelSceneConfig
```

## 3. ProblemIR 结构

顶层字段：

- `id`：题目编号；
- `source`：原始题干，当前 `kind="gaokao_text"`；
- `scenario`：题型分类、置信度、分类证据；
- `frame`：坐标系约定、原点锚点、基轴、重力方向；
- `givens[]`：带单位与原文位置的参数量；
- `assumptions[]`：物理假设，如 `no_air_resistance`；
- `bodies[]`：物体及初始状态；
- `geometry[]`：表格、地面、斜面、圆、点等几何元素；
- `targets[]`：用户要求的求解量；
- `outputSpec`：输出约定，强制包含事件坐标与加速度模长；
- `parseMeta`：解析器来源、置信度、未解字段与警告。

`Quantity` 采用数组化结构，而不是写死 `h/v0/g` 字段，便于 LLM 输出和未来题型扩展。

## 4. 校验规则

`validateProblemIR(value): value is ProblemIR` 检查：

- 顶层结构与必填字段；
- `source.kind`、`frame.units`、单位白名单；
- 数值为有限数字，置信度位于 `[0,1]`；
- `givens`、`bodies`、`targets` 的 id 唯一性；
- 几何参数只能是数字、字符串或 `Vec2`；
- `outputSpec.showEventCoordinates === true`；
- `outputSpec.accelerationMode === "magnitude"`；
- `parseMeta.parser` 只能是 `rule/llm/manual`；
- 场景 `projectile.horizontal_launch` 必须具有：
  - givens：`h`、`v0`、`g`
  - assumptions：`no_air_resistance`
  - targets：`flight_time`、`horizontal_range`、`impact_speed`

`isProblemIR()` 是不抛异常的布尔版本。校验失败抛出 `ProblemIRValidationError`，并携带全部 `issues`。

## 5. 验证结果

| 项目 | 结果 |
| --- | --- |
| `npm run typecheck` | 通过 |
| `npm run build` | 通过 |
| `npm test` | 53/53 通过，0 失败 |
| 新增 P0 测试 | 5/5 通过 |
| PHYS-001 golden | 逐字节一致 |

P0 新增测试：

- P0-1：高考题解析结果通过参数契约校验；
- P0-2：缺少场景必需量 `h` 时拒绝；
- P0-3：`accelerationMode` 非 `magnitude` 时拒绝；
- P0-4：置信度越界时拒绝；
- P0-5：LLM 解析器输出使用同一契约。

## 6. 结论与下一步

Step P0 已完成。`ProblemIR` 现在是规则解析器和未来 LLM 解析器的共同出口契约。

本步未改动：

- 题干解析器；
- PHYS-001 场景与 golden；
- 仿真内核；
- 页面渲染。

下一步 P1：定义 `ProblemParser` 接口并实现规则版解析器，输出必须通过 `validateProblemIR()`。

当前变更尚未提交 Git。
