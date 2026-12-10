# B2-02 Independent Review — 差异清单

- 审查对象：B2-02 设计稿 @ `033634f`
- 说明：本清单记录独立审查中发现的**所有**差异、保留意见与自查修正，按 P0~P3 定级。审查方自身在核查过程中产生的假阳性/误判也如实登记（D-R1~D-R3），以保证可追溯、不掩盖判断过程。

## 1. 设计稿差异（对外）

| ID | 严重程度 | 类别 | 描述 | 证据 | 影响 |
|---|---|---|---|---|---|
| D-1 | P3 | 引用精度 | 决策日志 D-6 写 `PRODUCT.md:48-53`，实际为 `docs/project-context/PRODUCT.md:51-53`（路径层级与行号偏差） | `decision-challenge.md` D-6；`docs/project-context/PRODUCT.md:51-53` | 不影响「代码 id 为权威、不加别名」决策；仅引用定位不准 |
| D-2 | P3 | 表达精度 | MD §8 属性矩阵只列 8 列，任务卡 §4.3 的 11 项属性分散在 §0-6 表与 §8 矩阵两处；完整 11 项需交叉拼合 | `mapping-coverage-matrix.md` §2；`consistency-check.log` | JSON 同 id 条目 63/63 属性齐全，可复核；增加核对成本 |
| D-3 | P3 | 表达精度 | 测试 2/3 的错误类型、合法单位白名单未逐项界定（部分写 `ProblemBuildError`、部分写「build 抛错」） | `testability-review.md` 测试 2/3 | 不阻断 Contract Test；实现时按现有 `SIUnit`/`ProblemBuildError` 类型补齐 |
| D-4 | P3 | 表达精度 | 缺几何场景未显式区分「顶层 geometry 缺失→抛错」与「params.y 缺失→派生 -h」两种层级 | `testability-review.md` 测试 6 | 两处文字组合后语义完整、可推导；建议加一句层级说明 |

**结论：无 P0、无 P1、无 P2。** 4 项均为 P3 表达/引用精度问题，不影响契约正确性、不阻断 B2-03。

## 2. 审查方自查修正（D-R1 ~ D-R3）

独立审查过程中曾产生以下误判，经复核后修正，如实登记以避免掩盖：

| ID | 情形 | 修正 | 证据 |
|---|---|---|---|
| D-R1 | 首版 `consistency-check.log` 用错误正则判「23 个 IR 字段在 TS 中不存在」 | 正则转义错误导致假阳性；改用 `ProblemIR` 接口体子串检查，确认 23/23 存在（`types.ts:251-313`） | `consistency-check.log` CORRECTION 段 |
| D-R2 | 首版脚本按顶层键找映射属性，判「63 条映射全部缺属性」 | 属性实际在 `m.attributes.*` 嵌套对象；改对层级后确认 63/63 属性齐全、state 零冲突 | `consistency-check.log` CORRECTION 段 |
| D-R3 | 初判测试 6 为「P2 口径冲突、不可唯一推导」 | 复核两处原文后确认是「顶层缺失 vs 子字段缺失」不同层级、非矛盾；降为 P3 表达建议，判可推导 | `testability-review.md` 测试 6 |

## 3. 前置条件状态变化

| ID | 情形 | 处理 |
|---|---|---|
| D-P1 | 任务开始时（15:53）设计稿 `reports/audit/batch2/design/` 未跟踪、无 commit SHA，按任务卡 §2 判 BLOCKED 并停止正式审查 | 用户指令先读设计稿；随后执行 Agent 于 `033634f` 提交设计稿（9 文件，工作区 SHA 与 HEAD 逐一 MATCH）。复核后 PRECONDITION=READY，正式审查授权成立。`review-baseline.log` 保留原 BLOCKED 记录 + 追加 UPDATE 段 |

## 4. 与设计稿重合的独立结论（非差异）

以下结论经我独立从 `src/**` 重建后与设计稿一致，计入「确认」而非「差异」：

- 23 顶层字段 / 12 Config 字段 / 6 Recipe / 63 映射的属性完整性
- D-1~D-5 的全部代码事实（incline 硬编码、初值双轨、outputs 重复、order 三分支不传、params.y 唯一读取）
- `config.id/units`、`frame.gravityDirection` 等构造无读者字段
- 当前事实 vs 目标契约的 `[CURRENT]`/`[TARGET]` 区分
- PHYS-001 SHA 漂移、运行期环、T-4 两次仿真等既有登记未被改写
