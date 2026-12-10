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
| DD-4 | Event 显式映射表（R2-03 统一）：`release`→不映射/不生成；`turning_point`→`TURN_AT_REST`/`event.turnAtRest`；`reach_position`→`LINE_END`/`event.lineEnd`；不用 bridge 通用词表（`TURNING_POINT`/`REACH_SURFACE`）。IR ID 为语义来源、Registry ID 为 `events[].id` 实际值、`toModelId()` 派生 ID 不冒充 Registry ID、`sourceEventId` 仅追溯；**不改 `inclineEvents.ts` / `src/model/events.ts` / `src/model/types.ts`** | D-1（候选不等于事实，R-4）、R-7、D-6（注册 id 运行时权威） | 是（仅实施 mapping 绑定；无需改事件适配器或内核） |
| DD-5 | 运行时初值权威沿用 D-2 冻结的 `bodies[].initial`（不再重新讨论归属）；合法初速向量在 Parser/Assembly 阶段从 `givens.v0`+三角给定值生成并写入权威与兼容投影，`build()` 直接消费；不一致 `invalid_geometry`；质量缺省具名 1 kg | D-2（权威已冻结）、R-2、R-3 | 是（实施，生成阶段改造） |
| DD-6 | Outputs 单一来源与 targets 一一对应——**执行 B2-02 既有冻结规则 D-3**，非新增待批设计；INC-02 当前双份定义与静默丢弃按该规则对齐 | D-3（既有冻结）、R-5、R-6 | 否（规则已冻结）；实施仍按 B2-04-02 授权 |
| DD-7 | 三角函数数值权威**五项口径冻结（R2-02）**：①sin/cos 并存即几何数值权威、theta 退化为名义；②单位圆 `abs(sin²+cos²−1)≤1e-6` 必校；③角度范围与方向校验（第一象限 sin>0、cos>0，θ∈(0,π/2)），不得只看平方和忽略象限；④两值并存时**不再**用 `sin(theta°)/cos(theta°)` 与近似值做 1e-6 比对；⑤缺值时从 theta 派生且不与显式值静默混合。任一失败 `invalid_geometry`；标准样例过②、③且按④不因 sin37°≈0.6018 判冲突 | D-1（数值权威来自 givens）、D-5（派生视图一致性）、R-2 | 否（口径已冻结）；实施仍按 B2-04-02 授权 |
| DD-8 | 位置连续性**唯一方案 recipe-only**：返回几何 `from=P_turn`（G5），`TURN_AT_REST.action` 不变，不改 `src/model/**` / `inclineEvents.ts`；机制静态证实、运行值待 T14 实测；原方案 B 删除 | R-7、AGENTS.md 第七节（不把推测当事实） | 是（另立任务实施；方案已定，无需再二选一） |

## 2. 与 B2-02 D-1~D-6 逐条对齐

| B2-02 决定 | 本阶段承接 | 差异 / 注意 |
|---|---|---|
| D-1 数值权威来自 givens；id/type 应驱动 Config | DD-1/2/3/4 把 id 驱动落地到 INC-02；givens 仍为数值权威 | 当前 INC-02 全部未做到（mutation 证实），属实施缺口非设计变更 |
| D-2 `bodies[].initial` 运行时权威 | DD-5 | 权威归属已冻结不再讨论；当前缺口是 Assembly 未生成合法初速向量、build 由 givens 硬编码；实施在 Assembly 写入权威（T7） |
| D-3 `outputs()` 单一来源 | DD-6 | 既有冻结规则，本轮不重新审批；当前双份定义/静默丢弃按规则对齐（T11/T12） |
| D-4 `order` 语义 | 沿用：`scalar` 带 eventType 时 order 生效 | 本场景 `TURN_AT_REST` scalar 建议显式 `order:"first"`；不扩展三个不支持 order 的分支 |
| D-5 `geometry.params` 分 INPUT/DERIVED/METADATA | DD-1（上滑 from 取 body.initial）、DD-7（三角数值权威与校验，R2-02 五项口径） | 返回几何 from/to 为派生，须在映射中登记；不映射字段显式列于 §6 |
| D-6 注册 id 为运行时权威 | 全文使用 `incline.block_slide_with_friction_reversal` 注册 id | 不增加兼容别名 |

## 3. 需要人工批准的事项（阻塞实施）

经 R2 修订，以下 5 项均已收敛为“设计已定、按 B2-04-02 授权实施”，不再是待人工取舍的开放问题（真正待批的是 B2-04-02 实施授权本身，而非设计选项）：

1. **DD-8 / OQ-A 位置连续性** —— 方案已唯一收敛为 recipe-only（返回几何 `from=P_turn`，不改内核），无需再二选一；仍需人工批准 B2-04-02 任务卡后实施 T14，实施前 T14 保持 `CAPTURED_WITH_BLOCKER`。
2. **DD-5 / OQ-B** —— D-2 权威归属已冻结，不再讨论；待批的是 Assembly 阶段生成初速向量的实施（影响 T7），非权威切换。
3. **DD-4 / OQ-D** —— Event ID 采用冻结 registry id + 显式 mapping 绑定，**不需改 `inclineEvents.ts`**；待批的是 mapping 实施，非内核授权。
4. **DD-7 / OQ-E/H** —— 三角函数数值权威口径已由 R2-02 冻结为五项规则（sin/cos 并存即权威 → 单位圆 eps=1e-6 → 第一象限角度范围/方向 → theta 仅名义不比对 → 缺值派生不混合）；标准样例过单位圆与象限、按 theta 名义化不判冲突；待批的是 G6/T5 实施，非容差谈判。
5. **OQ-C** —— 一对多 force ID 方案已冻结（F1/F2/F3），待批的是 B2-04-02 实施授权。

DD-6 / OQ-F 执行的是既有冻结规则 D-3，**不列入待批事项**。
OQ-G（R2-04 关闭）采用最小范围方案：保留 `mark:"returns"` 断言式扩展、不新增 `ModelEventDef.mark` 字段、不改 `src/model/types.ts`；状态 `DESIGN RESOLVED — retain existing extension`，**不再列为实施阻断或待批取舍**。

## 4. 本阶段明确不做的事

- 未修改任何生产代码、测试、Golden、Benchmark、类型、容差、物理公式或比较规则（含本次修订）。
- 本次修订仅限 `reports/audit/batch2-04/**`，未触及生产代码/测试；修订本身未执行 `git add` / `commit` / `merge` / `push`（此前 B2-04-01 审计产物已于 `563a34b` 提交推送，见工作日志）。
- 未启动 B2-04-02，未合并 main。
- 未把任何设计建议写成“已实现”；当前答案正确但由硬编码 Config 产出，不等于 IR 已驱动（任务卡 §11 风险项）。§7 recipe-only 连续性的机制为静态证实，运行值待 T14 实测。
- 未修改 `DECISIONS.md`（发现的新冲突 OQ-A~I 在本目录登记，是否回填由人工决定）。

## 5. 交付状态

- 审计与映射设计：`CAPTURED_WITH_BLOCKER`（T14 运行判据待 B2-04-02 实测；方案已收敛，不等于已修复）
- 本次文档修订：六项口径收敛完成，仍不实施
- Independent Reviewer：待指定
- Review Result：PENDING
- Human Approval：PENDING
