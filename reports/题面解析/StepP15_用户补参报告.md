# Step P1.5 用户补参报告

日期：2026-12-08

## 1. 需求

题目未给出 `g` 等常数时，允许用户填写，而不是停在 `missing_information`。对应文档 §8.3（用户修正参数）与 §11（scene_revision 记录）。

## 2. 实现

- `src/problem/types.ts`：新增 `SceneRevisionIR`，`ProblemIR.revisions[]` 为可选字段
- `src/problem/corrections.ts`：新增 `applyUserCorrections(ir, corrections, now?)`
- `src/problem/validate.ts`：校验 `revisions[]` 结构与 `source="user"`
- `src/problem/index.ts`：导出补参模块
- `tests/milestoneP-step15.test.ts`：4 条测试

行为：

- 补入的字段保留 `sourceType=explicit`、`sourceText="用户补充"`、`confidence=1`
- 已满足的 `givens.*` unknowns 被清除，重新评估后 `status` 可升为 `ready_for_simulation`
- 派生字段联动：补 `h` → `ground.params.y = -h`；补 `v0` → `body.initial.velocity` 与 `initialConditions.velocity`
- 修改已有值时 `revisions[]` 记录 `originalValue`，不覆盖原始识别结果
- 未知参数必须显式提供 `unit`，否则拒绝

## 3. 验证

| 项目 | 结果 |
| --- | --- |
| `npm run typecheck` | 通过 |
| `npm run build` | 通过 |
| `npm test` | **68/68 通过，0 失败** |
| PHYS-001 golden | 逐字节一致 |

测试覆盖：补 `g=9.8` 后状态就绪、补 `h=1.25` 地面联动、修正 `v0` 保留原值、未知参数单位要求。

## 4. 后续

页面上的补参输入框属于 P4（页面输入与播放），本步只完成契约与逻辑层。

当前变更尚未提交 Git。
