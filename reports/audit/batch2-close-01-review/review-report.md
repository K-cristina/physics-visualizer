# B2-03-CLOSE-01 独立代码复核报告 — INC-01 阻断问题修复

## 1. 三个基线 SHA（锁定结果）

| 项 | SHA | 说明 |
|---|---|---|
| Review 起点（B2-03 Review 产物提交） | `d64f32979cab493af0e1f312f44266151274ca38` | Expected Starting HEAD，冻结 |
| 关联实现 | `ca33bc977a447a8c1762fcab161c8f1b888706f2` | B2-03 实施 |
| **修复 Review Target SHA** | `e3c1307a08415cf037a372466ee49382edf6dc57` | 本轮锁定；本地 HEAD = 远端 batch2 = origin 实测一致 |

复核开始时：HEAD=`e3c1307`，分支=`batch2`，`git ls-remote` 远端 batch2=`e3c1307`；工作区业务代码与该 SHA 一致（未跟踪项仅 `.ignore/`、`.workbuddy/`、任务卡、图片）。

## 2. 审查范围与独立性声明

- 范围：`d64f329..e3c1307`，17 文件（生产代码 1 改、测试 1 改、执行 Agent 证据 15 新增）。授权清单：`src/problem/scenarios/incline.ts`、`tests/inclineBlockSlideContract.test.ts`、`reports/audit/batch2-close-01/**`。
- 禁改清单（types/bridge/registry/其他 recipe/inclineEvents/src/model/golden/benchmark/package\*）：`git diff` 输出为空，全部 CLEAN。
- **独立性**：先读 `AGENTS.md`、`DECISIONS.md`（T-1~T-5、UNKNOWN 口径保持），再逐行读生产代码 diff 与当前 `incline.ts`（`buildSmoothGeometry`/`buildSmoothBody`/`buildSmoothForce`/`buildSmooth`）、`types.ts`（ForceIR 真字段 `targetObject`）、`builder.ts`、`simulator.ts`（`runModelConfigSimulation`）。**在形成独立判断前不采信执行 Agent 的测试结果**；由 Reviewer 亲自编写 IR 扰动探针 `logs/independent-probe.mts` 并实际运行，亲自向 IR 追加 friction、applied(external_force)、重复/缺失 gravity。

## 3. 用户需求对照（验收图）

| 验收图要求 | 独立实测 | 结论 |
|---|---|---|
| IR position=(5,7) → Config geometry.from=(5,7) → Simulation frame[0]=(5,7) | `D03-position-chain`、`D03-sim-frame0`：body/initial.body/geom.from/frame[0] 四处均 `(5,7)` | ✅ |
| gravity（允许） | `BASE-force-count`：IR=1 个 gravity，config.forces=1 | ✅ |
| gravity + friction（拒绝） | `F01-friction`：Reviewer 追加 friction → `unsupported_force` | ✅ |
| gravity + applied（拒绝） | `F01-applied`：Reviewer 追加 external_force → `unsupported_force` | ✅ |
| 重复 gravity（拒绝） | `F01-dup-gravity` → `unsupported_force` | ✅ |
| 不得静默丢弃额外力 | `F01-no-silent-drop`：构建被正确阻断，非静默输出 gravity | ✅ |

## 4. 关键结论与代码证据

| 结论 | 位置（当前 `e3c1307`） |
|---|---|
| 几何起点取唯一 block 的 IR position：`from=origin`、`to=origin+length×tangent` | `src/problem/scenarios/incline.ts:264-322`（`buildSmoothGeometry`） |
| 先取 body 初值再建几何，position 单一权威 | `incline.ts:462-467`（`buildSmooth`：`buildSmoothBody` → `buildSmoothGeometry(...,body.position)`） |
| tangent/normal/slopeAngle 仍由角度派生，未改规则 | `incline.ts:311-320`；`inclineEvents.ts:115-133`（未改） |
| 力集合严格校验：`forces.length===1 && gravityCount===1`，否则 `unsupported_force` | `incline.ts:376-396`（`buildSmoothForce`） |
| 错误信息含实际力数量与类型清单 | `incline.ts:382-385` |
| 初速切向投影 + 法向拒绝 | `incline.ts:355-372` |
| T9~T14 正式契约测试 | `tests/inclineBlockSlideContract.test.ts:251-353` |

## 5. 验证结果（全部来自本轮真实命令，日志见 `logs/`）

| 命令 | 结果 | 日志 |
|---|---|---|
| Reviewer 独立探针 `node --import tsx .../independent-probe.mts` | **14 PASS / 0 FAIL**，Exit 0 | `independent-probe.log`、`independent-probe.mts` |
| `node --import tsx --test tests/inclineBlockSlideContract.test.ts` | 14/14 PASS，Exit 0 | `verification-summary.log` |
| `npm test` | **274/274 PASS**，fail 0，Exit 0 | `full-test.log` |
| `npm run typecheck` | Exit 0 | `typecheck.log`、`verification-summary.log` |
| `npm run build` | Exit 0 | `build.log`、`verification-summary.log` |
| `git diff --check d64f329..e3c1307` | Exit 0 | `scope-check.log` |
| 禁改文件范围 diff | 输出为空（CLEAN） | `scope-check.log` |

物理答案（全量测试原始输出）：INC-01 acceleration=4.999999999999999（≈5）、slide_time=0.894427293（≈0.894427191）、bottom_speed=4.472136465（≈4.472135955），误差均 <1e-6；INC-02/03 通过。

Golden：PHYS-001 sha256=`4df2d202…` vs baseline=`ceeea14e…`（`shaMatch=false`，历史已知漂移，非本轮引入），frames/events `equal=true`、`maxAbsDiff=3.552714e-15`、`epsilon=1e-6`；PHYS-002 `shaMatch=true`、`equal=true`。GOLDEN-1 PASS。

## 6. 差异与问题清单

| ID | 问题 | 等级 | 证据 | 判定 |
|---|---|---|---|---|
| D-01 | Reviewer 独立探针首次运行 `F01-no-silent-drop` FAIL，系探针断言取反错误，非产品缺陷 | P3（观察，已澄清） | `independent-probe.attempt1.log` 保留原始 FAIL；修正断言后 `independent-probe.log` 该 PASS；`F01-friction` 同时段已证明 build 正确抛 `unsupported_force` | 不阻断；如实披露，未删改失败日志 |
| D-02 | `buildSmooth()` 用 `inclineGeometry("geometry.incline",…)` 计算 tangent/normal，形状 helper 的 id 参数与实际 geometryId 字面不同 | P3（非缺陷） | `incline.ts:464` 用字面 id 仅取 tangent/normal/slopeAngle（与 id 无关）；`buildSmoothGeometry` 内 `:311` 用真实 geometryId 重建形状，两者数值一致；探针 `D03-geometry-to`/`D03-theta45` 实测正确 | 不阻断；建议后续统一 id 来源以免误读 |
| D-03 | `geometry.to` 在 origin 非原点时等于 `origin+length×tangent`，与旧 `inclineGeometry()` 固定的绝对 `(length·tx,length·ty)` 不同 | P3（预期行为） | 任务卡 §2 C 明确要求该式；探针 `D03-geometry-to`、`D03-theta45` 实测符合 | 不阻断；符合任务卡 |

**无 P0 / P1 / P2。** 原 B2-03 两个阻断项 D-03、F-01 均已按任务卡 §1 的 7 条目标修复并有独立实测证据。

## 7. 停止条件遵守

未修改业务代码、测试、Golden、Benchmark、设计稿；未替执行 Agent 改任何产物；未启动 B2-04；未提交、推送、合并。Review Target HEAD 仍为 `e3c1307`。Human Approval 由项目负责人作出，Reviewer 不代签。

## 8. Review Result

**PASS** — 无未解决 P0/P1/P2；D-03 位置链与 F-01 力链由 Reviewer 独立构造 IR 扰动实测通过；全量 274/274、针对性 14/14、typecheck、build、Golden 数值回归通过；禁改范围精确。**可进入人工验收。**

- Reviewer：独立代码复核（未参与 B2-03-CLOSE-01 实施；先独立读码与实测，后对照执行 Agent 报告）
- Review 日期：2026-12-10
- Human Approval：**PENDING**（待项目负责人验收）

## 9. 交付物

`reports/audit/batch2-close-01-review/`：
- `review-report.md`、`discrepancy-list.md`、`acceptance-matrix.md`
- `logs/independent-probe.mts`（Reviewer 自写探针，含亲自追加 friction/applied）
- `logs/review-baseline.log`、`logs/independent-probe.log`、`logs/independent-probe.attempt1.log`（首次失败原始记录）、`logs/targeted-test.log`、`logs/typecheck.log`、`logs/build.log`、`logs/full-test.log`、`logs/verification-summary.log`、`logs/scope-check.log`
