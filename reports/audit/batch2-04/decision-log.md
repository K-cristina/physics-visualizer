# B2-04-01 — Decision Log（INC-02 契约冻结设计建议）

- 任务 ID：`B2-04-01-INC02-CONTRACT-FREEZE`
- 性质：本阶段作出的**设计建议**；都不是实施授权。实施须另立 B2-04-02 任务卡并取得人工批准。
- 基线：`61017083817e6d110b7230420fa0fe6a6c312c90`（branch `batch2`）
- 遵循：B2-02 D-1~D-6 与 R-1~R-8

---

## 1. 本阶段设计建议（DD-1 ~ DD-8）

| ID | 设计建议 | 与 B2-02 的一致性 | 需人工批准 |
|---|---|---|---|
| DD-1 | Geometry 一对多：`upId=toModelId("geometry", irGeometry.id)`、`returnId=upId+".return"`；IR id 为语义权威，禁止硬编码 | D-1（id 从 IR 绑定）、R-7（派生可追溯） | 是（实施） |
| DD-2 | Force 一对多：gravity/friction id 经 `toModelId` 来自 IR；`friction.return=frictionId+".return"` 显式登记；两 coefficient 同源 `givens.mu` | D-1、R-1、R-7 | 是（实施） |
| DD-3 | 力集合严格校验：恰好 1 gravity + 1 friction，其余 `unsupported_force`（对齐 INC-01 `buildSmoothForce`） | D-1（未知力不静默忽略）、R-8 | 是（实施） |
| DD-4 | Event 显式映射表：`release`→不映射；`turning_point`→`TURN_AT_REST`；`reach_position`→`LINE_END`；不用 bridge 通用词表（`TURNING_POINT`/`REACH_SURFACE`） | D-1（候选不等于事实，R-4）、R-7 | 是（实施，含 `inclineEvents.ts` id 绑定） |
| DD-5 | Body 初值以 `bodies[].initial` 为权威，`givens.v0` 为数值事实，不一致 `invalid_geometry`；质量缺省具名 1 kg | D-2、R-2、R-3 | 是（实施） |
| DD-6 | Outputs 单一来源：`recipe.outputs(ir)` 唯一定义，`build()` 复用；targets 与 outputs 一一对应顺序一致，未知/重复 `unsupported_target` | D-3、R-5、R-6 | 是（实施） |
| DD-7 | 三角一致性：`theta/sin_theta/cos_theta` 并存时校验 `sin²+cos²≈1` 与题面给定值优先；冲突 `invalid_geometry` | D-5（派生视图一致性）、R-2 | 是（需先定容差与豁免口径，见 OQ-H） |
| DD-8 | 位置连续性列为**阻断**：当前 5 m 跳变必须修复，方案 A/B 二选一由人工决策，不自行实施 | R-7、AGENTS.md 第七节（不把推测当事实） | 是（决策 + 另立任务） |

## 2. 与 B2-02 D-1~D-6 逐条对齐

| B2-02 决定 | 本阶段承接 | 差异 / 注意 |
|---|---|---|
| D-1 数值权威来自 givens；id/type 应驱动 Config | DD-1/2/3/4 把 id 驱动落地到 INC-02；givens 仍为数值权威 | 当前 INC-02 全部未做到（mutation 证实），属实施缺口非设计变更 |
| D-2 `bodies[].initial` 运行时权威 | DD-5 | 当前 INC-02 完全由 givens 硬编码覆盖，违反 D-2；实施时会影响 T7 |
| D-3 `outputs()` 单一来源 | DD-6 | 当前双份定义；实施需消除重复 |
| D-4 `order` 语义 | 沿用：`scalar` 带 eventType 时 order 生效 | 本场景 `TURN_AT_REST` scalar 建议显式 `order:"first"`；不扩展三个不支持 order 的分支 |
| D-5 `geometry.params` 分 INPUT/DERIVED/METADATA | DD-1（上滑 from 取 body.initial）、DD-7（三角一致性） | 返回几何 from/to 为派生，须在映射中登记；不映射字段显式列于 §6 |
| D-6 注册 id 为运行时权威 | 全文使用 `incline.block_slide_with_friction_reversal` 注册 id | 不增加兼容别名 |

## 3. 需要人工批准的事项（阻塞实施）

1. **DD-8 / OQ-A 位置连续性方案 A vs B** —— 最高优先级，决定是否允许进入内核/事件适配层改造。未决策前不启动 B2-04-02 的 T14 修复。
2. **DD-5 / OQ-B** —— 是否把运行时初值权威从 givens 切换到 `bodies[].initial`（影响补参链路与多个测试变异点）。
3. **DD-4 / OQ-D** —— 是否授权修改 `inclineEvents.ts` 的事件 id 绑定，以支撑 IR 事件 id 驱动。
4. **DD-7 / OQ-E/H** —— 三角一致性容差与“题面给定三角函数优先”的豁免口径（避免把默认样例误判为冲突）。
5. **OQ-G** —— `mark:"returns"` 是否正式进入 `ModelEventDef` 类型（触及 `src/model/types.ts`）。

## 4. 本阶段明确不做的事

- 未修改任何生产代码、测试、Golden、Benchmark、类型、容差、物理公式或比较规则。
- 未执行 `git add` / `commit` / `merge` / `push`。
- 未启动 B2-04-02，未合并 main。
- 未把任何设计建议写成“已实现”；当前答案正确但由硬编码 Config 产出，不等于 IR 已驱动（任务卡 §11 风险项）。
- 未修改 `DECISIONS.md`（发现的新冲突 OQ-A~H 在本目录登记，是否回填由人工决定）。

## 5. 交付状态

- 审计与映射设计：`CAPTURED_WITH_BLOCKER`
- Independent Reviewer：待指定
- Review Result：PENDING
- Human Approval：PENDING
