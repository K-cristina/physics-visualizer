# B2-04-01-R2 独立复核 — 验收矩阵

复核对象 SHA：`b7c9ad5d846fcdd32d7824318f27b0fd41f0eda6`

## Task Card §4 修订要求

| ID | 要求 | 结论 | 证据 |
|---|---|---|---|
| R2-01 | T14 删除相邻帧位移判据，改 6 条几何坐标关系判据 | 符合 | test-plan §T14 6 条断言；探针 T14-2~6 真实 frame 实测 PASS |
| R2-02 | 冻结三角数值权威五项口径，同步 G3/G6/OQ-E/OQ-H/DD-7/T5 | 符合 | 六处口径一致；T5 覆盖 5 类输入；探针算术自检 PASS |
| R2-03 | Event ID 三层统一表，删除 DD-4 旧表述 | 符合 | mapping §3 / OQ-D / DD-4 同一张表；探针实测 registry id 与 mark 扩展 |
| R2-04 | 关闭 OQ-G，保留 mark 断言式扩展，不改 Model 类型 | 符合 | OQ-G 状态 DESIGN RESOLVED；mapping E8 / decision-log §3 同步 |

## Task Card §5 统一性检查

| 检查项 | 结论 | 证据 |
|---|---|---|
| 所有 T14 判据一致 | 符合 | 全文 grep：仅否定性说明含旧判据 |
| G6/OQ-E/OQ-H/DD-7 精度定义一致 | 符合 | 五项口径、eps=1e-6 |
| Event Registry ID 一致 | 符合 | `event.turnAtRest` / `event.lineEnd` 三处统一 |
| DD-4 无旧事件适配器修改要求 | 符合 | 已删除"含 inclineEvents.ts id 绑定" |
| OQ-G 不再列为实施阻断 | 符合 | DESIGN RESOLVED — retain existing extension |
| 未实施方案未表述为已实现 | 符合 | `[TARGET]` / `[CURRENT]` 保留 |

## Task Card §6 验收标准

| 验收项 | 结论 | 证据 |
|---|---|---|
| 只修改允许范围内文件 | 符合 | `logs/baseline.log` name-status：6 文件全在审计目录 |
| `git diff --check` 通过 | 符合 | Exit 0（`logs/baseline.log`、`logs/scope-check.log`） |
| 不存在未解决的互相矛盾规则 | 符合 | §5 检查 + 探针交叉验证 |
| T5/T14 可直接转自动化断言 | 符合 | `logs/r2-probe.log` 29/29，真实 frame 字段 |
| 设计目标与当前实现事实明确区分 | 符合 | 标记体系保留，探针验证 `[CURRENT]` 属实 |
| 不修改生产代码/测试/Golden/Benchmark | 符合 | R2 范围 diff 为空（`logs/scope-check.log`） |
| 不自动 commit/merge/push | 符合 | Reviewer 本轮未执行任何 git 写操作 |

## Task Card §8 停止条件

| 停止条件 | 是否触发 | 证据 |
|---|---|---|
| T14 坐标关系无法由现有 Model 公式推导 | 未触发 | `motions.ts:233` + 探针逐帧 2237 帧零违背 |
| 三角规则需改变已有全局数据契约 | 未触发 | 构建期门禁，不改类型/epsilon |
| Event Registry 机制必须修改 | 未触发 | registry id 冻结，仅 mapping 绑定 |
| 需要修改 ProblemIR 类型 | 未触发 | 初速生成在 Assembly 阶段 |

## REVIEW-CHECKLIST §二 必查项

| 类别 | 结论 |
|---|---|
| Git Diff | 符合（`git diff --check` Exit 0；逐 hunk 读完；无越界；Reviewer 未写 git） |
| 实际变更范围 | 符合（仅审计文档；src/Golden/Benchmark 空；无新依赖；既有日志未删改） |
| 领域约束 | 符合（未改物理/公式/epsilon/断言；未把假设写成事实；DECISIONS T-1~T-5 无新冲突） |
| 接口契约 | 符合（引用具体符号与行号；ProblemIR/ModelSceneConfig/帧事件形状未变；ARCH 规则无新破坏） |
| 测试日志 | 符合（本次真实命令：typecheck Exit 0、npm test 274/274 Exit 0、探针 29/29） |
| Golden 与 Benchmark | 符合（未重生成；未改 integrity/tolerances；PHYS-001 漂移口径按既有登记） |
| 未解决风险 | 符合（D-01~D-04 如实登记；未把风险写成已解决） |
| 验收条件 | 符合（每条有证据；交付清单齐备） |

## REVIEW-CHECKLIST §三 ARCH-006 人工核查

本次为纯文档任务（DOC-ONLY），未触及 render/problem/model 职责边界，REVIEW-CHECKLIST §三 四项核查点沿用 B1-REVIEW-01-R 的既有结论，本轮无扩大边界。R2 的 6 个改动文件均在 `reports/audit/` 下，不涉及 `src/render`、`src/problem`、`src/model` 代码。

## 总计

- 符合：全部检查项
- 不符合：0
- P0/P1/P2：0
- P3：4（D-01~D-04，不阻断）
- Review Result：**PASS**；Human Approval：**PENDING**
