# Independent Review Report — B2-02 ProblemIR → ModelSceneConfig 数据契约设计

## 1. 版本绑定（任务卡 §2 / §8）

| 项                        | Commit SHA                                     | 说明                                                               |
| ------------------------ | ---------------------------------------------- | ---------------------------------------------------------------- |
| 代码基线（Review Target）      | `f65a4134318f443710f787bc33c5cadd55c4de2b`     | 代码事实来源；`f65a413..HEAD` 在 `src tests/golden tests/benchmark` 差异为空 |
| B2-01 审计材料               | `5931c07d955ab66bd25974b6fd6527c3dbcf7599`     | 字段消费地图 135 判定的批准版本                                               |
| B2-01 Independent Review | `9446190a7383a1f1b8a81488640ad324c2459617`     | 上一阶段独立复核结论                                                       |
| **B2-02 设计稿（审查对象）**      | **`033634fd15c0bd95a89274327ee7d6683c189156`** | 9 文件，工作区 SHA 与 HEAD 逐一 MATCH、无未提交修改                              |
| 审查时点 HEAD                | `033634fd15c0bd95a89274327ee7d6683c189156`     | 审查全程未变                                                           |

- 分支：`batch2`。
- 前置条件：任务开始时（15:53）设计稿未提交、无 commit SHA，按 §2 判 **BLOCKED** 并停止；执行 Agent 随后提交 `033634f`，复核 PRECONDITION=READY 后正式启动。原 BLOCKED 记录保留于 `logs/review-baseline.log`。
- 所有结论均绑定上述具体 SHA，未用分支名替代。

## 2. 审查过程

严格按三阶段 + 一致性检查：

1. **Phase A（独立重建）**：从 `src/**` 独立重建 ProblemIR 23 字段分组、ModelSceneConfig 12 字段语义、6 个注册 Recipe 的数据来源、当前映射、数据重复/硬编码/隐式默认/字段丢失。产出 `independent-contract-baseline.md`、`logs/source-spot-check.log`（280 行）。
2. **Phase B（完整性审查）**：客观脚本核对字段覆盖、映射属性、MD/JSON 一致性（`logs/consistency-check.log`，34 行），产出 `field-coverage-matrix.md`、`mapping-coverage-matrix.md`。
3. **Phase C（设计挑战 + 可测性）**：逐项审查 D-1~D-6（`decision-challenge.md`），从设计稿推导 12 项 Contract Tests（`testability-review.md`）。
4. **一致性 + 差异 + 验收**：`discrepancy-list.md`、`acceptance-matrix.md`、本报告。

**方法论限制（诚实披露）**：任务卡 §3 要求 Phase A「先不读设计稿结论」形成盲审基线，但用户在本轮明确指令「继续读文档，把设计稿内容读出来」，盲审隔离因此解除。独立基线仍严格从 `src/**` 重建、每条附代码符号/行号，不照抄设计稿措辞；此限制已记入 `independent-contract-baseline.md`，不隐瞒、不美化。

## 3. 主要发现

### 3.1 正面结论

- **字段覆盖完整**：ProblemIR 23/23、关键嵌套 14 项、ModelSceneConfig 12/12，字段名与 TypeScript 类型 100% 一致。
- **映射完整可追溯**：6/6 注册 Recipe 全覆盖；63 条映射的 12 项属性 63/63 齐全；MD 属性矩阵 63 行与 JSON 63 条一致；`state` 与 `mappingStatus` 零冲突；证据行号抽查（bridge/solve/incline/projectile/registry）全部准确。
- **权威/派生区分清晰**：`givens` 数值权威、`bodies[].initial` 初值权威、`id/type/geometryId` 结构权威；`extension=mg/k`、`slopeAngle`、`max_distance`、`groundY=-h` 等均标为派生并写清来源。
- **当前与目标严格区分**：`[CURRENT]`/`[TARGET]` 标记贯彻全文，未把「当前硬编码」写成「已由 IR 驱动」；`config.id/units`、`frame.gravityDirection` 等构造无读者字段被明确定性。
- **六个设计挑战全部 DECIDED**：D-1~D-6 均有明确设计结论，实施 DEFERRED 均标注「需另行审批最小代码改造」，未越权实施。
- **既有登记未被改写**：PHYS-001 SHA 漂移、answerFormat 运行期环、T-4 两次仿真、T-5 incline 硬编码张力等全部保留。

### 3.2 差异与严重程度

| 严重程度 | 数量 | 内容                                                     |
| ---- | -- | ------------------------------------------------------ |
| P0   | 0  | 无                                                      |
| P1   | 0  | 无                                                      |
| P2   | 0  | 无                                                      |
| P3   | 4  | D-1 引用行号精度；D-2 MD §8 属性分表；D-3 错误类型/单位白名单表述；D-4 缺几何层级说明 |

详见 `discrepancy-list.md`。另如实登记 3 项审查方自查修正（假阳性 D-R1/D-R2、误判 D-R3），保证判断过程可追溯。

## 4. 验收结论

- 任务卡 §10 的 14 项 Acceptance Criteria **14/14 满足**（`acceptance-matrix.md`）。
- 停止条件 §12 全部满足：未改设计稿/业务代码/测试、未创建 TS 类型、未启动 B2-03、本 Review 未执行任何 git 写操作。

## 5. 最终判定

> **Review Result: PASS**

**理由**：设计完整覆盖 23 顶层字段、12 Config 字段与全部 6 个注册 Recipe；IR→Model 映射 63 条属性齐全、MD/JSON 一致、证据可追溯；数据权威来源、派生规则、单位/坐标/默认值、防隐式丢弃规则均明确；D-1~D-6 全部有决定或有理由的延期；12 项 Contract Tests 可从契约推导。仅 4 项 P3 表达/引用精度问题，不影响契约正确性。

**是否可以进入 B2-03：是。** 四项 P3 不构成启动前置条件，但建议在 B2-03 Contract Test 编写时顺手落实：

1. 修正 D-6 的 `PRODUCT.md` 路径/行号引用（D-1）；
2. 在 MD §8 属性矩阵表头补注「完整 11 项见 JSON 同 id 条目 + §0-6 对应行」（D-2）；
3. 明确错误类型（`ProblemBuildError`）与合法单位白名单的契约条目位置（D-3）；
4. 在 D-5/契约 §1 补一句「顶层 geometry 缺失→抛错 / params.y 缺失→派生 -h」的层级说明（D-4）。

**需注意的实施边界**（非本设计缺陷，属后续批准必读）：

- D-1~D-5 的 DECIDED 结论进入实施需改 `corrections.ts`/`scenarios/*.ts`/测试，必须另立任务、跑 `npm run typecheck`/`npm test`/必要时 `npm run build`，并保留原始日志。
- D-5 改 `geometry.params` 消费者会改变数值结果，需 Golden/Benchmark 回归，**禁止无审批改基线**（PHYS-001 SHA 漂移已登记）。
- 人工批准与进入 B2-03 的最终决策由项目负责人作出；本 Review 的 PASS 不等于已获实施授权。
- pass--ktn/261210

---

**交付物**（`reports/audit/batch2-design-review-01/`）：`review-report.md`、`independent-contract-baseline.md`、`field-coverage-matrix.md`、`mapping-coverage-matrix.md`、`decision-challenge.md`、`testability-review.md`、`discrepancy-list.md`、`acceptance-matrix.md`，及 `logs/` 下 `review-baseline.log`、`source-spot-check.log`、`consistency-check.log`、`scope-check.log`。
