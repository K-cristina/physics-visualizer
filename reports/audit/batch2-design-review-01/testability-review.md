# B2-02 Independent Review — 设计挑战测试可推导性审查

- 审查对象：B2-02 设计稿 @ `033634f`
- 方法：按任务卡 §6 的 12 项测试，尝试仅从设计稿推导 Given/When/Expected/Failure Condition/对应契约条目；**无法推导预期结果的记为设计缺陷，不自行填入假设**。
- 判定：✅ 可完整推导 / ⚠️ 部分可推导（缺失败条件或契约条目）/ ❌ 无法推导预期结果

---

### 1. 正常输入的标准映射 ✅
- Given：projectile.horizontal_launch，givens h=20 m / v0=10 m/s / g=10 m/s²，targets=flight_time/horizontal_range/impact_speed
- When：build(ir) → solveTargets(config)
- Expected：`environment.groundY=-h`、三 output id 与 targets 1:1、`horizontal_range=v0·√(2h/g)=20 m`
- Failure：任一 target 无对应 output，或数值偏离公式
- 契约条目：映射 §1 PRO-01~PRO-09；R-5

### 2. 缺少必填字段时的处理 ⚠️
- Given：缺 `givens.h`，status 未 ready
- When：problemPage 门禁 → build
- Expected：设计稿称「未 ready 禁止 build/solve」「缺失由 givenValue() 抛错」（ProblemIR 契约 §1 givens）
- Failure：缺参仍进入 build 或静默取 0
- **⚠️ 保留**：设计稿未给出统一错误类型/错误码（部分写 `ProblemBuildError`、部分写「build 抛错」），Expected 的错误行为不能精确断言。属非阻断表达模糊（P3），不自行假设错误码。

### 3. 非法单位时的处理 ⚠️
- Given：`givens.g.unit = "km/h"`（非法 SI 单位）
- When：校验 / build
- Expected：映射表多处写「非法值/非法单位显式失败（ProblemBuildError）」（PRO-03/SPR-01 等）
- Failure：非法单位被 normalizeUnit 接受并产生错误数值
- **⚠️ 保留**：设计稿未列出合法单位白名单的契约条目位置（指向 `SIUnit` 类型但未逐项列明），Expected 可定性不可逐值断言。P3。

### 4. 不同单位转换 ✅
- Given：`givens.g = 980 cm/s²`；incline `givens.theta = 30 degree`
- When：normalizeUnit / `theta*π/180`（INC-F-01 声明 degree→rad）
- Expected：g 归一化为 9.8 m/s²；slopeAngle=π/6 rad
- Failure：单位未换算直接进内核
- 契约条目：ProblemIR 契约 §2 givens[].value/unit；映射 INC-F-01/INC-A-01；D-5

### 5. 不同坐标方向 ✅
- Given：projectile `frame.origin=(0,5)`，`horizontal_from_origin` 分量
- When：solve event_position
- Expected：水平射程按 `event.position.x - origin.x`（solve.ts:112-118 独立确认），origin 作为基准
- Failure：忽略 origin 直接用世界 x
- 契约条目：通用映射 C-02；ProblemIR 契约 frame.origin；ModelSceneConfig frame

### 6. IR 中缺少几何声明 ✅（需分层）
- 独立复核澄清：设计稿两处文字是**不同层级**，并非口径冲突——
  - 整个 `geometry` 顶层字段缺失 → ProblemIR 契约 §1 geometry 行「缺失由 build 抛错」。
  - `geometry` 存在但 projectile 的 `ground.params.y` 子字段缺失 → D-5「非法/缺失时显式派生 `-h` 并记录」。
- Given A：`geometry=[]`，givens 有 h/v0 → When：build → Expected：显式抛错 → Failure：静默生成默认几何。
- Given B：`geometry=[ground]`，`params.y` 缺失 → When：build → Expected：派生 `groundY=-h` 并记录 → Failure：静默取 0 无记录。
- 契约条目：ProblemIR 契约 §1 geometry；D-5 projectile 行；R-3 缺省具名。
- **⚠️ 表达建议（P3）**：设计稿未显式区分「顶层缺失」与「子字段缺失」两种情形，读者需跨两节拼合才能得出分层 Expected。建议在 D-5 或契约 §1 加一句层级说明。不构成设计缺陷，Expected 可从代码与设计稿推导。

### 7. 多个匹配事件的选择 ✅
- Given：同类 eventType 出现 2 次，source.order="last"
- When：solve eventOf
- Expected：取最后匹配（solve.ts:50 独立确认 `order==="last"?matched[last]:matched[0]`）
- Failure：取了 first 或报错
- 契约条目：D-4；contractTestHints「incline 硬编码值 == IR 或显式派生」

### 8. outputs 映射缺失 ✅
- Given：targets 含未知 id `foo`
- When：build outputs
- Expected：显式失败 `unsupported_target`，不得 flatMap 返回空（设计稿 D-3 明确替代当前 projectile.ts:428-431 行为）
- Failure：静默丢弃该 target
- 契约条目：D-3；R-5；ProblemIR 契约 §4.5；contractTestHints[0]

### 9. 初始条件数据不一致 ✅
- Given：补参后 `bodies[ball_001].initial.velocity=(10,0)` 与 `initialConditions[ball_001].velocity=(5,0)` 不一致
- When：一致性 Contract Test
- Expected：以 bodies.initial 为准并输出诊断（D-2 目标契约第 2 条）
- Failure：以 initialConditions 覆盖权威初值，或静默任选
- 契约条目：D-2；contractTestHints[3]

### 10. givens 与 geometry 派生值冲突 ✅
- Given：`givens.h=20` 但 `geometry[ground].params.y=-10`
- When：build（目标契约）
- Expected：构建失败并列出两侧值（R-2「双声明冲突显式失败」、D-5 projectile 冲突规则）
- Failure：recipe 静默选一个（当前 incline 行为）
- 契约条目：R-2；D-5；ProblemIR 契约 §4.2；映射 T-07

### 11. 不同 Recipe 之间的行为差异 ✅
- Given：同名字段 `geometry[].params.y` 分别用于 projectile 与 incline
- When：两 recipe build
- Expected：projectile 消费 params.y；incline 由 givens.theta/L 派生几何、params 仅校验（映射 §1/§4 独立确认）
- Failure：把三 incline 伪装成已统一消费 IR params
- 契约条目：映射 §7 不变量 5；D-1/D-5；T-5/T-6

### 12. 派生字段的确定性与可追溯性 ✅
- Given：spring 场景 k=100 N/m、m=1 kg、g=10 m/s²
- When：build 派生 `extension=mg/k`
- Expected：`initial.q.x=0.1`、`position.y=-0.1`，且映射表 Transformation 记录来源 givens.k/m/g（R-7）
- Failure：派生值无来源记录，或把 extension 写成 IR 原始字段
- 契约条目：R-7；映射 §2 SPR-04；ProblemIR 契约 §4

---

## 可测性汇总

| 项 | 判定 | 说明 |
|---|---|---|
| 1,4,5,6,7,8,9,10,11,12 | ✅ 可完整推导（10 项） | Given/When/Expected/Failure/契约条目齐备 |
| 2,3 | ⚠️ 部分可推导（2 项） | 错误类型/合法单位白名单未精确定义，P3 表达模糊 |

- 设计稿自带 `contractTestHints`（6 条）覆盖 target↔output 对应、capability 一致性、incline 硬编码判定、初值一致、sceneId/frame.origin 对应、outputs 重复检测——与本审查推导的多数测试吻合。
- **无 P0/P1/P2 设计缺陷**：12 项测试全部可从设计稿推导预期结果。测试 2/3 的 P3 表达模糊（错误类型、合法单位白名单未逐项列出）不阻断 Contract Test 编写，实现时按 `SIUnit`/`ProblemBuildError` 现有类型补齐即可。
- 任务卡 §6「无法推导预期结果记为设计缺陷」：本轮无此类情形；所有 Expected 均来自设计稿条目 + 代码事实，未自行填入假设。
