# REVIEW-CHECKLIST.md — 独立 Review 检查清单

- 生成依据：`B1-REVIEW-01-Batch 1 收尾与工程治理补齐.md`（B1-R04）
- 配套文档：`AGENTS.md`、`TASK-TEMPLATE.md`、`DECISIONS.md`
- 适用对象：所有在本仓库中交付改动的 AI Coding Agent 与 Reviewer

## 一、独立性前提（必须先满足）

Reviewer 必须回答以下三项；任一项为“否”时，不得给出 PASS：

| 检查项 | 结论 | 证据 |
|---|---|---|
| Reviewer 不是本次 Coding Agent，且未参与同一实现的编码决策 | ☐ 是 / ☐ 否 | <会话/人员标识> |
| 已独立读取 Task Card 与本次全部改动文件，未仅凭 Coding Agent 摘要判断 | ☐ 是 / ☐ 否 | <读取的文件清单> |
| 已独立执行或复核验证命令与原始日志，未把历史报告当作本次结果 | ☐ 是 / ☐ 否 | <命令 + 日志路径 + 退出码> |

> Coding Agent 不允许批准自己的交付。独立 Reviewer 的 `PASS` 与人工批准是两个独立步骤；二者都未完成前，交付状态只能是 `PENDING`。

## 二、必查项

### 1. Git Diff

- ☐ `git diff --check` 已执行，无 whitespace 错误。日志：`<path>`，exit `<n>`。
- ☐ 已逐 hunk 阅读 `git diff`，无隐藏的二进制/大文件改动。
- ☐ 已核对 `git status --short`，未出现超出 Task Card Scope 的改动。
- ☐ 未执行 `git add` / `commit` / `merge` / `push`（除非 Task Card 明确授权且人工确认）。

### 2. 实际变更范围

- ☐ 实际改动文件与 Task Card 的 `Scope` 逐项一致。
- ☐ `src/**` 未被修改：命令 `git diff --name-only -- src` 输出为空，exit `<n>`。
- ☐ Golden / Benchmark 未被修改：命令 `git diff --name-only -- tests/golden tests/benchmark` 输出为空，exit `<n>`。
- ☐ package.json / package-lock.json 未新增第三方依赖。
- ☐ 原始审计日志未被删除或改写；归档日志保留完整 stdout/stderr、退出码与时间戳。

### 3. 领域约束

- ☐ 未改物理公式、模型参数、Parser、Builder、Renderer 或 API 业务实现。
- ☐ 未改 epsilon、Golden 比较规则或现有测试断言以规避失败。
- ☐ 改动未把【假设】或【UNKNOWN】写成【证实】事实。
- ☐ 与 `DECISIONS.md` 中 `T-1`~`T-5` 及 UNKNOWN 条目的口径不冲突；若有新冲突，已登记未自行裁决。

### 4. 接口契约

- ☐ 改动的导出符号、调用者与依赖方向引用了具体文件路径 + 符号名，而非仅凭文件名推测。
- ☐ `ProblemIR` / `ModelSceneConfig` / 帧与事件形状等契约未被无意改变。
- ☐ 静态架构规则 ARCH-001~ARCH-005 的测试结果已核对；规则与 `DEPENDENCY-RULES.md §六` 一致。
- ☐ 已知 `answerFormat ↔ answerFormatters` 运行期环仍按 `DEPENDENCY-RULES.md §三` 登记，未在本类任务中“顺手修复”。

### 5. 测试日志

- ☐ `npm run typecheck`、`npm test`、`npm run build` 均已执行（按 Task Card 要求），日志路径与退出码已回填。
- ☐ 记录的是本次命令的真实输出，不是 B1-02/B1-05 等历史日志的转述。
- ☐ 失败项如实标注 `FAIL` / `CAPTURED_WITH_FAILURES`，未删除失败日志。
- ☐ 新增架构测试含反向用例，确认人为违规依赖能被识别；不是只写“正向通过”的空测试。

### 6. Golden 与 Benchmark

- ☐ 未重新生成 golden / benchmark，未改 `integrity` / `tolerances`。
- ☐ PHYS-001 口径正确：`shaMatch=false`（实测 `4df2d202…` vs 基线 `ceeea14e…`），数值比较 `equal=true`、`epsilon=1e-6`；未写成“SHA 已一致”。
- ☐ 未在测试失败时通过放宽容差或修改基线来消除失败。

### 7. 未解决风险

- ☐ Task Card 的 `Risks` 已逐项复核，未把风险改写为已解决。
- ☐ 页面 DOM、真实浏览器/Canvas 像素、LLM 网络失败、HTTP 边界、Benchmark 全题数值验证等缺口仍按 `TESTING.md §十` 保留。
- ☐ 新增风险已写入报告与 Task Card；需要人工取舍的项标记为 `TO BE DECIDED` / `UNKNOWN`。

### 8. 验收条件

- ☐ Task Card 的每条 Acceptance Criteria 都有对应证据。
- ☐ 本次交付清单齐全，且路径与 Task Card `Deliverables` 一致。
- ☐ 若任一项不满足，Review Result 必须为 `FAIL` 或 `PENDING`，不得给 PASS。

## 三、ARCH-006 人工核查（不可由依赖测试替代）

ARCH-006 关注“render 的展示职责”，模块依赖检查只能证明依赖方向，不能证明职责是否越界。Reviewer 必须人工核查并记录：

| 核查点 | 证据位置 | 结论 |
|---|---|---|
| 题面文本 → IR → Config → 仿真 → 答案/事件表的链路中，`problem` 不直接绘制 Canvas，`model` 不直接操作 DOM | `src/render/problemPage.ts:82,407,478,594`、`src/problem/builder.ts:19`、`src/model/simulator.ts:160,281` | ☐ 符合 / ☐ 不符合 |
| 物理量来自引擎，页面侧不自行估算物理结果 | `src/render/problemPage.ts:414,503-508`、`src/problem/solve.ts:192` | ☐ 符合 / ☐ 不符合 |
| 新旧两套 frame/playback/scene 组件的并存边界未被本次改动扩大 | `docs/project-context/MODULE-RESPONSIBILITY.md §三`、`DEPENDENCY-RULES.md §六` | ☐ 符合 / ☐ 不符合 |
| 几何 adapter / 场景 recipe / 事件原语的注册副作用仍集中在既有入口 | `src/render/geometryAdapters.ts:7-12`、`src/render/problemPage.ts:41`、`src/problem/scenarios/registry.ts:122-132`、`src/problem/scenarios/inclineEvents.ts:8` | ☐ 符合 / ☐ 不符合 |

## 四、Review 结论

```markdown
- Task ID: <...>
- Coding Agent: <...>
- Independent Reviewer: <...>
- Review Result: PASS / FAIL / PENDING
- Evidence:
  - Git Diff: <path>
  - Verification logs: <paths + exit codes>
  - Scope check: <command output>
- Blocking issues: <无则写“无”；有则逐条列出并引用证据>
- Human Approval: PENDING / APPROVED by <name> at <time>
```

> 只有所有必查项均为“是/符合”，且不存在 Blocking issues时，Reviewer 才可给出 `PASS`；人工批准仍需单独取得。
