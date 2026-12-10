# B2-03 独立复核 — 范围与 Diff 审查

- 审查范围：`41b18271f4b3e3cea161a655671c6fd9768b015c..ca33bc977a447a8c1762fcab161c8f1b888706f2`
- 日志：`logs/review-baseline.log`、`logs/scope-review.log`、`logs/diff-review.log`

## 1. 版本链

| 项 | SHA | 核实 |
|---|---|---|
| 代码基线（B2-01 起点） | `f65a4134318f443710f787bc33c5cadd55c4de2b` | 存在 |
| B2-02 设计稿 | `033634fd15c0bd95a89274327ee7d6683c189156` | 存在 |
| B2-02 Review / B2-03 起点 | `41b18271f4b3e3cea161a655671c6fd9768b015c` | 存在 |
| B2-03 Final Review Target | `ca33bc977a447a8c1762fcab161c8f1b888706f2` | 存在；本地 HEAD = 远端 batch2 = origin/batch2 |

工作区：`git status --short` 仅 3 项未跟踪（`.ignore/`、`.workbuddy/`、`B2-03 Independent Review.md`），均为任务起点既有的非代码内容；无未提交代码变更。前置条件（任务卡 §2）满足。

## 2. 实际修改文件（41b1827..HEAD）

| 文件 | 状态 | 授权（任务卡 §4） |
|---|---|---|
| `src/problem/scenarios/incline.ts` | M (+256/-15) | ✅ 允许 |
| `src/problem/buildError.ts` | M (+6/-3) | ✅ 允许 |
| `tests/inclineBlockSlideContract.test.ts` | A (+249) | ✅ 允许 |
| `reports/audit/batch2/implementation/*`（3 md + 8 log） | A | ✅ 允许 |

共 14 文件、4424 insertions / 29 deletions。`git diff --check` Exit 0（无 whitespace 错误）。

## 3. 禁改文件核验（全部 CLEAN）

`src/problem/types.ts`、`src/problem/bridge.ts`、`src/problem/scenarios/registry.ts`、`projectile.ts`、`spring.ts`、`connection.ts`、`inclineEvents.ts`、`src/model/**`、`tests/golden`、`tests/benchmark`、`package.json`、`package-lock.json` —— `git diff --name-only 41b1827..HEAD -- <path>` 全部为空。

- Golden SHA 记录：PHYS-001=`dea9aa82…`、PHYS-002=`8868bd19…`（原始文件字节哈希，非 Canonical SHA）。
- 未修改 Golden / Benchmark / package / 其他 Recipe / model 内核 / 事件系统。

## 4. buildError.ts 改动（reason 扩展）

```diff
  public readonly reason:
    | "unsupported_scenario"
    | "missing_parameter"
    | "invalid_geometry"
+   | "unsupported_target"
+   | "unsupported_force"
+   | "unsupported_event"
```

属任务卡 §4.7「只允许增加必要的错误分类」授权范围；三个新 reason 均在 incline.ts 中被显式使用，无冗余。

## 5. incline.ts 改动要点

- 新增 5 个 INC-01 专用 helper（buildSmoothGeometry/Body/Force/Event、smoothOutputsOf）；
- 新增具名常量 `INCLINE_SLIDE_EPSILON=1e-9`、`DERIVED_BODY_MASS_KG=1`、`INCIDENT_EVENT_MAP`、`NON_MAPPED_CANDIDATE_EVENTS`；
- `buildSmooth` 从硬编码（geometry.id fallback、body id="block"、mass=1、position/velocity={0,0}、force.gravity 硬编码）改为 IR 声明驱动；
- `outputsFor` 的 flatMap 版本保留给 INC-02/03（未改，非本任务范围），INC-01 改用严格 `smoothOutputsOf`；
- INC-02/03 的 assemble/build/outputs 未改（diff 仅显示 INC-01 段与 recipe.outputs）。

## 6. 结论

改造范围精确落在任务卡 §4 允许清单内，禁改文件零改动，diff 干净。执行 Agent 的提交 `ca33bc9 feat(incline): implement B2-03 INC-01 IR-to-model contract slice` 为单一提交，无越权变更、无隐藏改动。
