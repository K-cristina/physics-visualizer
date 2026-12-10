# B2-03 独立复核 — 测试质量审查

- 审查对象：`tests/inclineBlockSlideContract.test.ts`（T1~T8，249 行）
- Final SHA：`ca33bc9...`
- 独立复核原则：执行 Agent 自己写的测试不自动等于有效测试；以下逐项核对断言强度。

## 1. 是否真正调用生产代码

✅ 是。测试通过 `buildSceneConfig(ir)`（builder.ts:19）与 `smoothInclineRecipe.outputs(ir)` 调用真实生产代码，未 mock、未复制实现。IR 由 `RuleProblemParser.parse()` 真实解析（INC-01 题面，:19-26）。

## 2. 真实 IR / 受控 Fixture

✅ 使用真实 parser 产出的 ProblemIR（:22-27），断言 `status=ready_for_simulation`、`scenario.kind=incline.block_slide`。扰动用 `clone()`（JSON deep copy，:29-31）做受控修改，不污染基线。

## 3. 扰动测试覆盖

✅ 覆盖充分：
- T2 geometry.id 改名（:95-103）
- T3 force.id 改名（:105-112）
- T4 params 数值/单位冲突（:114-129）
- T7 targets 顺序变化（:206-211）
- 异常输入：缺 geometry/force/event/position/velocity（T5）、事件缺失/重复/未知（T6）、未知/重复 target（T7）

## 4. 具体值断言（非弱断言）

✅ 检查具体值，无明显弱断言：
- `geom.slopeAngle ≈ 30×π/180`（:60）、`length ≈ 2`（:62）
- `config.bodies[0].id === irBody.id`（:68）、`position/velocity deepEqual IR`（:69-70）
- `config.forces[0].id === force.<irId>`（:78）、`initial.q.v` 由独立探针补充验证（M-06）
- `config.outputs deepEqual smoothInclineRecipe.outputs(ir)`（:91/:192）

## 5. 关联 ID 检查

✅ T8（:214-249）验证 initial.stageId∈stageGraph、forceIds/eventIds/geometryId 有效、events.nextStageId 有效、terminal 从 initial 可达。这是强断言。

## 6. 异常输入检查

✅ T4/T5/T6/T7 覆盖任务卡 §6 的 13 类异常中的 12 类（缺 geometry/force/event/position/velocity、angle/length/unit 冲突、事件缺失/重复/未知、target 未知/重复）。

## 7. 错误处理契约一致

✅ 统一用 `ProblemBuildError` 的 `reason` 分类（invalid_geometry/missing_parameter/unsupported_force/unsupported_event/unsupported_target），`assertThrowsReason` 检查 reason（:37-43），与实现新增分类一致。

## 8. 独立复核发现的测试缺口

| 缺口 | 严重度 | 说明 |
|---|---|---|
| T1 未直接断言 `initial.q.v` 等于切向投影 | P3 | 静态 fixture 静止释放 q.v=0，无法区分"投影正确"与"恒为 0"；独立探针 M-06（非零切向速度）已补验 q.v=2，实现正确。建议补一条非零切向初速断言 |
| 无 M-05 类 position 扰动测试（几何起点 vs initial.position） | P3 | 见 M-05-geom-start；测试 fixture position=(0,0)，未暴露该口径张力 |
| 正常 fixture 中 velocity=(0,0)，法向分量拒绝（E-10）只在独立探针验证 | P3 | 实现已正确（E-10 PASS），测试 T1 未显式覆盖；非阻断 |

## 9. 中间失败披露核对

执行 Agent 报告：首次 `final-typecheck` 因 `geom.slopeAngle` 可选类型 TS18048（Exit 2），在测试文件内以 `typeof` 断言修复（:59 `assert.equal(typeof geom.slopeAngle,"number")`、:60 类型收窄），重跑 Exit 0。独立复核确认 typecheck-review.log 当前 Exit 0，修复方式合理（非空断言收窄），该中间失败已如实记录于实现方报告，非本轮 Reviewer 掩盖项。

## 10. 结论

测试为真实调用生产代码的强断言测试，覆盖任务卡 §5/§6 绝大多数检查点，无弱断言（非空/config 存在）缺陷。3 项 P3 测试缺口不阻断当前实现正确性，独立探针已补验关键行为（q.v 投影、法向拒绝、position 扰动）。
