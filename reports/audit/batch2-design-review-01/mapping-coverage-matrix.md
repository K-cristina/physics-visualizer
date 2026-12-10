# B2-02 Independent Review — 映射覆盖矩阵

- 审查对象：B2-02 设计稿 @ `033634f`
- 证据：`logs/consistency-check.log`（客观断言）、`logs/source-spot-check.log`（源码抽查）
- 判定口径：✅ 完整 / ⚠️ 有保留意见 / ❌ 缺失或错误

## 1. Recipe 覆盖（6/6 注册 Recipe）

任务卡 §3 强调「必须检查所有当前注册 Recipe，不能只检查 incline」。独立核对 `registry.ts:127-132` 确认 6 个注册 recipe，设计稿 `recipeIds[6]` 全部覆盖：

| 注册 Recipe | 设计稿章节 | JSON recipe | 覆盖 |
|---|---|---|---|
| `projectile.horizontal_launch` | §1 | ✅ | ✅ |
| `spring.vertical_static_equilibrium` | §2 | ✅ | ✅ |
| `connection.fixed_pulley_horizontal_hanging` | §3 | ✅ | ✅ |
| `incline.block_slide` | §4 | ✅ | ✅ |
| `incline.block_slide_with_friction_reversal` | §5 | ✅ | ✅ |
| `incline.block_slide_with_applied_force` | §6 | ✅ | ✅ |

**未把 Recipe 差异混为通用表**：设计稿 §0 通用映射显式 `recipeScope=ALL_REGISTERED` 且 JSON 逐条列出 6 个 recipe id；每个 Recipe 单独成章。符合要求。

## 2. 逐映射属性完整性（任务卡 §4.3 的 11 项）

任务卡要求每条映射至少具备：Scenario ID、IR Field、Source of Truth、Transformation、Output Field、Unit Conversion、Coordinate Transformation、Default/Fallback、Validation/Error、Runtime Consumer、Final Effect、Mapping Status。

独立核对（`consistency-check.log`）：
- JSON 映射条目 **63** 条（6 通用 + 49 当前 + 8 目标），MD 属性矩阵 **63** 行，二者一致。
- 每条映射的顶层字段 `irField / transformation / modelField / runtimeConsumer / finalEffect / state` **63/63 齐全**。
- 每条映射的 `attributes`（scenario / sourceOfTruth / unitConversion / coordinateTransformation / defaultFallback / validationError / mappingStatus）**63/63 齐全**，零缺失。
- `state` 与 `attributes.mappingStatus` **零冲突**（0 mismatch）。

| 属性 | 覆盖情况 |
|---|---|
| Scenario ID（`attributes.scenario`） | ✅ 63/63 |
| IR Field（`irField`） | ✅ 63/63 |
| Source of Truth | ✅ 63/63 |
| Transformation | ✅ 63/63 |
| Output Field（`modelField`） | ✅ 63/63 |
| Unit Conversion | ✅ 63/63 |
| Coordinate Transformation | ✅ 63/63 |
| Default / Fallback | ✅ 63/63 |
| Validation / Error | ✅ 63/63 |
| Runtime Consumer | ✅ 63/63 |
| Final Effect | ✅ 63/63 |
| Mapping Status（`state`） | ✅ 63/63 |

**⚠️ 保留意见（P3，非阻断）**：MD §8「逐映射属性矩阵」只有 8 列（Mapping ID/Scenario/Source of Truth/Unit Conversion/Coordinate Transformation/Default/Validation/Status），缺 IR Field、Transformation、Output Field、Runtime Consumer、Final Effect 五列——这些在 §0-6 的映射表中。任务卡 §4.3 要求「每条映射至少需要」11 项，设计稿是**跨两张表**分散满足，而非单表逐条列全。虽 §8 声明「内容不新增事实，以各 Recipe 章节和 JSON 同 id 条目为准」，交叉索引可拼出完整 11 项，但增加了核对成本。建议在 §8 表头补注「完整 11 项见 JSON 同 id 条目 + §0-6 对应行」以降低歧义。不影响契约正确性。

## 3. 五类映射状态区分

任务卡 §4.3 要求分别指出：已实现映射 / 当前缺失映射 / 目标新增映射 / 有意不映射字段 / 暂无法确定映射。

| 类别 | 设计稿表达 | 覆盖 |
|---|---|---|
| 已实现映射 | `[CURRENT]` 9 条 + `[CURRENT+TARGET]` 46 条 | ✅ |
| 当前缺失/硬编码 | 各 Recipe 表中 `[CURRENT]` 行（如 incline forces/constraints/events、spring/connection params）明确标注 | ✅ |
| 目标新增映射 | `[TARGET]` 8 条（T-01~T-08）+ `proposedTargetMappings` | ✅ |
| 有意不映射 | `globalNonMappedFields` 10 组 + ProblemIR 契约 §3「显式不映射清单」13 行 | ✅ |
| 暂无法确定 | `B2-02-open-questions.md` 9 个 OQ（含 UNKNOWN/TO BE DECIDED） | ✅ |

映射状态分布 `{"CURRENT+TARGET":46,"CURRENT":9,"TARGET":8}` 与设计稿 verification.log 自报一致，独立复核确认。

## 4. 映射证据可追溯性

- 每条当前映射附 `evidence[]`（`src/**` 路径+行号），如 `projectile.ts:227-231,392,409`。
- 抽查 5 处证据行号（`source-spot-check.log` §4/§5/§7/§8 + 补核）：`bridge.ts:165` side 缺省、`projectile.ts:228` params.y 唯一读取、`solve.ts:108/112/127/137/142/154/166` order 传/不传、`incline.ts:254/352/416 vs 449/490/529` outputs 重复、`registry.ts:127-132` 六 recipe——**全部与实际代码一致**。
- Runtime Consumer 列明确区分「内核/答案/渲染」以及「无消费者」，例如 `sceneId→id` 标「无；config.id reads=0」、`outputs` 标「物理内核不读」。

## 5. 覆盖结论

- 6/6 Recipe 全覆盖，差异分别保留，未混为通用表。
- 63 条映射的 12 项属性 100% 齐全，JSON/MD 条目数一致（63），state 无冲突。
- 五类映射状态齐全，证据行号抽查准确。
- 唯一保留意见：MD §8 属性矩阵分散在两表（P3），不阻断。
