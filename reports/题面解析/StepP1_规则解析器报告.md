# Step P1 规则解析器报告

日期：2026-12-08

## 1. 范围

定义可替换的 `ProblemParser` 接口，实现规则版解析器，把真实高考题文本解析为 P0.5 冻结的 `ProblemIR`。本步不写 Builder、不改仿真与页面。

新增文件：

- `src/problem/parser/types.ts`
- `src/problem/parser/rule.ts`
- `src/problem/parser/index.ts`
- `tests/milestoneP-step1.test.ts`

修改文件：

- `src/problem/types.ts`：`PhysicsBodyIR.initial` 的 `position / velocity` 允许 `null`，显式表达"题目未给出"，与初始条件层一致

## 2. 接口设计

```ts
interface ParseRequest {
  questionId: string;
  text: string;
  images?: string[];
}

interface ProblemParser {
  readonly kind: ParserKind;
  parse(request: ParseRequest): Promise<ProblemIR>;
}
```

`ProblemParseError` 区分 `unsupported_scenario / no_parameters / invalid_text / parse_failed`。

接口是异步的，规则版内部同步完成后返回 Promise；后续 LLM 版实现同一接口，下游无需改动。

## 3. 规则版解析能力

- **场景识别**：`水平抛出 / 平抛` → `projectile.horizontal_launch`
- **参数抽取**：`h`、`v0`（兼容 `v_0` / `v0`）、`g`
- **单位**：LaTeX（`\mathrm{m}`、`\mathrm{m/s^2}`）与纯文本（`m`、`m/s²`、`m/s2`、`cm`、`cm/s`）；确定性换算并双保留 `rawValue / rawUnit` 与标准 `value / unit`
- **假设识别**：`不计空气阻力` → explicit；`小球 / 质点` → inferred `point_mass`
- **问项识别**：飞行时间、水平距离、落地速度大小
- **建系**：抛出点为原点，x 沿初速度，y 向上，重力 `(0,-1)`，地面 `y=-h`
- **结构装配**：物体、桌面、地面、关系、地面约束、重力、初始条件、运动阶段、候选落地事件
- **追溯**：每个参数保留 `sourceType / sourceText / span / confidence`

## 4. 缺失信息处理

解析器不补默认值、不猜参数：

- 识别到场景但缺 `g` 时，产出合法 `ProblemIR`，`status = missing_information`，`unknowns` 含 `{ field: "givens.g", importance: "required" }`；
- `validation.parametersComplete = false`，`parseMeta.unresolved` 记录缺失路径；
- 出口仍调用 `validateProblemIR()`，保证任何解析结果都符合对外契约；
- 非水平抛体题、空题面、完全无参数时抛出 `ProblemParseError`。

## 5. 验证结果

| 项目 | 结果 |
| --- | --- |
| `npm run typecheck` | 通过 |
| `npm run build` | 通过 |
| `npm test` | **64/64 通过，0 失败** |
| P1 新增测试 | 6/6 通过 |
| PHYS-001 golden | 逐字节一致 |

测试用例：

- P1-1：用户原始高考题文本 → 3 参数 / 3 问项 / `ready_for_simulation`
- P1-2：`80cm`、`200cm/s`、`m/s2` 换算与原始值保留
- P1-3：缺 `g` → `missing_information` + required unknown
- P1-4：竖直上抛题明确拒绝
- P1-5：空题面拒绝
- P1-6：接口一致性、原文 span 与候选事件验证状态

## 6. 本步未做

- `ProblemIR → ModelSceneConfig` Builder（P2）
- 事件起止坐标与 `|a|` 输出（P3）
- 页面输入与播放（P4）
- LLM adapter、图片输入、后端 API（P5）

## 7. 下一步

P2：实现 `buildSceneConfig(ir)`，把 `ProblemIR` 转成 `ModelSceneConfig`，并验证 PHYS-002 解析解 `t=0.4 s`、`x=0.8 m`、`|v|=√20 ≈ 4.472135955 m/s`。

当前变更尚未提交 Git。
