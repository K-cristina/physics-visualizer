# TESTING.md — 测试体系与验证口径

- 生成日期：2026-12-10
- 主要证据：`reports/audit/batch1/B1-05-test-map.md`（完整逐测试映射）、`reports/audit/batch1/logs/B1-05-test.tap`、`reports/audit/batch1/logs/B1-05-test.junit.xml`、`reports/audit/batch1/logs/npm-test-dataflow.log`（SHA-256 `b83e4ce0e55b18516fc21493e77831b943bb5949620856237e29f45860302bd6`）
- 代码基线：`b41dff8d3990637380f1171033a26d1ae007cf9d`（B1-05 §0 记录的 HEAD）

## 适用范围

说明当前测试文件、数量、分类、覆盖与缺口，以及「测试结果如何引用」的口径。用于改动前确认哪一层有回归保护。本文件**不重新执行测试**，所有通过/失败结论均引用 B1-02、B1-05 的原始日志。

不适用：测试结果的历史追溯链细节（见 `reports/audit/batch0-baseline/`）、性能基准、真实 LLM 或浏览器验证。

## 一、证据与当前状态

| 项目 | 事实（来自 B1-05 §0） |
|---|---|
| 测试命令 | `node --import tsx --test tests/*.test.ts --test-reporter=tap` |
| 完整测试运行结果 | `exit_code=0`；`tests 251` / `pass 251` / `fail 0` / `skipped 0`；`duration_ms 7167.7568` |
| JUnit 复核 | 同一命令换 `junit` reporter，`exit_code=0`，251 个 `testcase` |
| 原始日志 | `reports/audit/batch1/logs/B1-05-test.tap`、`reports/audit/batch1/logs/B1-05-test.junit.xml`；另有 B1-02 的 `reports/audit/batch1/logs/npm-test-dataflow.log` |
| Golden 实际比对 | `GOLDEN-1` / `E7-1`：PHYS-001 `shaMatch=false`（实测 `4df2d202…` vs 基线 `ceeea14e…`），但 `numericCompare equal=true`、`diffs=0`、`maxAbsDiff=3.552714e-15`、`epsilon=1e-6`；PHYS-002 `shaMatch=true` |
| 口径边界 | 251 条全通过；Canonical SHA 仍只记录、不参与 pass/fail。**不能据此声称「SHA 漂移已消失」** |

## 二、文件与数量

共 **39** 个 `.test.ts` 文件、**251** 条测试（B1-05 §1）。分类计数：Unit 108 / Contract 45 / Integration 75 / Golden 18 / Benchmark 5。

| 分类 | 含义 | 代表文件 |
|---|---|---|
| Unit | 单模块/纯函数/解析公式，不依赖跨层链路 | `milestoneA/B`、`milestoneE-step3..6`、`p1a`、`p1b-*`、`answerValues`、`outputSources` |
| Contract | 接口、注册表、词表、能力声明、结构不变量或静态源码约束 | `bridgeContract`、`capabilityContract`、`generatedContracts`、`scenarioContract`、`primitiveRegistry`、`legacyBoundary`、`goldenCompare` |
| Integration | 跨层链路（题面→IR→Config→仿真→答案、HTTP 代理、回放） | `milestoneP-step1/2/15`、`scenarioEndToEnd`、`inclineEndToEnd`、`llmTwoStage`、`milestoneP-step5-*` |
| Golden | 冻结基线或比较器自身 | `golden.test.ts`（2）、`goldenCompare.test.ts`（11）、`milestoneE-step7`（部分）、`milestoneP-step3`（部分） |
| Benchmark | 数据集结构、一致性或题库抽查 | `benchmark.test.ts`（B-01~B-06，主类型 Benchmark 5 条，B-06 主类型 Integration） |

逐测试名称、被测模块、验收能力、稳定性与局限见 `B1-05-test-map.md §2`。辅助文件（不计入测试数）：`tests/benchmarkSupport.ts`、`tests/goldenCompare.ts`、`tests/goldenScenarios.ts`、`tests/fixtures/extensionPrimitives.ts`；资源：`tests/golden/*.json`、`tests/benchmark/*`、`tests/milestone-*-raw.log`。

## 三、模块覆盖矩阵（B1-05 §3）

| 业务模块 | 主要测试文件 | 保护形态 |
|---|---|---|
| `scene/sceneConfig` + `scene/validate` | `milestoneA`、`batch0`、`milestoneB`、`milestoneE-step4/5/7/8` | A1–A7 几何/参数；`validateScene` 经 `buildScene` 间接覆盖 |
| `legacy/simulator` + `legacy/adapters` + `legacy/integrator` | `milestoneB`、`milestoneC`、`goldenScenarios`、`milestoneE-step6/7`、`legacyBoundary` | PHYS-001 事件/能量/收敛、双入口；LEG-1 守内核边界 |
| `model/{forces,constraints,motions,contact,eventSystem,events,energy,simulator,primitiveExtensions}` | `milestoneE-step3/4/5/6`、`milestoneB`、`batch0`、`p1a`、`p1b-*`、`primitiveRegistry` | 解析公式、注册表、扩展点、Golden |
| `problem/parser/*` | `milestoneP-step1/4-llm`、`llmTwoStage`、`bridgeContract`、`scenarioContract`、`benchmark` | 规则解析、LLM/回退、两阶段、词表 |
| `problem/{validate,bridge,builder,solve,capability,contractCases,corrections,unknowns,answerFormat,answerValue,answerFormatters,exactForm}` | `milestoneP-step0/1.5/2/3/4`、各 Contract 测试、`outputSources`、`answerValues` | 契约校验、IR→Config、答案取值与格式化 |
| `problem/scenarios/*` | `scenarioContract`、`generatedContracts`、`inclineEndToEnd`、`scenarioEndToEnd` | 能力声明、样例题面、INC/SPR/CON 端到端 |
| `render/*`（数据层） | `milestoneA/C`、`milestoneE-step8`、`milestoneP-step3`、`geometryAdapter`、`goldenCompare` | 数据层与 HTML 字符串；Canvas 调用为 mock |
| `server/api` | `milestoneP-step5-proxy`（6） | 请求构造、错误状态、真实本地 HTTP 代理、静态托管 |
| `render/{pageRenderer,problemPage}` + 两个根入口 | **无直接测试** | 仅 P5-15 验证静态 `problem.html` 可访问 |

## 四、缺少测试保护的能力（B1-05 §4）

1. **页面装配层**：`src/main.ts`、`src/problemMain.ts`、`src/render/pageRenderer.ts`、`src/render/problemPage.ts` 无直接测试；DOM 选择器、按钮事件、`localStorage`、FileReader、URL 参数、RAF 循环均未断言。与 B1-02 UNKNOWN-2 一致。
2. **静态场景校验器**：`src/scene/validate.ts:27 validateScene` 无直接测试；A7 只经 `buildScene` 间接覆盖四类非法参数。
3. **代理服务端边界**：未测上游非 2xx、超时、异常 `Content-Type`、超大请求体、非 POST 方法；`serveStatic` 未测编码穿越变体、缺失文件、目录路径、MIME 回退。
4. **LLM/fetch transport 失败路径**：只测成功响应；HTTP 4xx/5xx、超时、空 `choices`、非字符串 `content` 未测。
5. **Golden 比较器边界**：C-01~C-11 覆盖小于/大于 epsilon，但未测恰好等于 epsilon、`maxDiffs` 截断、`describeNumericResult` 格式。
6. **注册表重复注册**：REG-2 只覆盖 motion；GA-1/AV-2 覆盖 geometry/formatter；force、constraint、event 未直接测。
7. **仿真器边界**：`maxDuration` 上限、非法 `dt`（0/负/NaN）、空 `bodies`、奇异几何未直接测。
8. **答案类型化边界**：未知 cast kind、空 symbolic、vector 分量缺失；`exactForm` 未测 NaN/Infinity/-0/超大数/临界舍入。
9. **Benchmark 广度**：32 条主要做结构与词汇检查；端到端数值集中在 PRO-01、INC-01/02/03、SPR-01、CON-01 等。

上述是**测试缺口登记**，不是功能缺陷判定；补测建议见 B1-05 §8/§9，本批文档不执行补测。

## 五、重复验证同一逻辑（B1-05 §5，不删除，仅登记）

- PHYS-002 的 `t=0.4` / `x=0.8` / `|v|=√20`：B-06、P2-2/3/5/7、P3-2/9/21/35、P4-8/14、TS-3、E2E-3。
- PHYS-001 脱离点 `(2.992007, 1.910684)`、`1.323105`、`N=0`：B5、B6、C3、C4、C10、P3-17、E7-1、GOLDEN-1。
- PHYS-001 `3336` 帧 / `4` 事件：P3-11、E7-1、GOLDEN-1、P3-14。
- 默认五事件注册表：E6-5、REG-1、P1a-6、P1b-6/10/14/17。
- 播放控制、补参链路、精确形式 `2√5`、提示词词表、capability 声明一致性、几何 id 不写死亦有多处重复。

`goldenCompare.test.ts` 的 C-01~C-11 验证工具本身，`GOLDEN-1`/`E7-1` 验证业务基线，属分层而非简单重复（B1-05 §5 补充事实）。

## 六、测试对 UI / 运行环境的依赖（B1-05 §6）

| 依赖类型 | 涉及测试 | 事实 |
|---|---|---|
| Canvas / 浏览器类型 | GA-2、GA-3 | `as unknown as CanvasRenderingContext2D` mock，只记录调用名，不校验像素 |
| HTML 字符串 | P3-38、P3-40 | 断言返回字符串，不解析 DOM |
| 本地 HTTP 监听 | P5-14、P5-15 | 绑定 `127.0.0.1:0` 随机端口，依赖本机监听权限与关闭逻辑 |
| 当前工作目录 | P5-14、P5-15 | `createApiServer({root:process.cwd()})`，需在仓库根目录运行 |
| 源码目录结构 | LEG-1、LEG-2 | 递归扫描 `src/`，依赖目录与文件名布局 |
| 测试资源文件 | B-01~B-06、GOLDEN-1、E7-1、P1b 系列 | 依赖 `tests/golden/*.json`、`tests/benchmark/*.jsonl` |
| 模块级 `await` / tsx | `milestoneP-step3`、`milestoneP-step4` | 顶层 `await` 需要 ESM + `node --import tsx` |
| 文件级全局注册状态 | REG-*、GA-3、CAP-3 | 顶层 import 修改进程内注册表；当前靠 Node test runner 每文件独立进程隔离 |

## 七、Golden 漂移的正确表述

- 当前 pass 条件：结构不变量 + 数值容差（`goldenNumericEpsilon=1e-6`）；Canonical SHA 只留痕。
- PHYS-001：`shaMatch=false`，实测 `4df2d202…`，基线 `ceeea14e…`；数值比较 `equal=true`、`diffs=0`、`maxAbsDiff=3.552714e-15`。
- **禁止**把 `numericCompare equal=true` 写成「SHA 已一致」或「漂移已修复」（B1-05 §9.3、B1-06 任务要求、`AGENTS.md` 第四节）。
- 根因与处置背景：`reports/audit/batch0-baseline/PHYS-001-drift-root-cause.md`；原始证据在同目录 `logs/`。本文件不重开判定。

## 八、矛盾与待判定

- `T-1`：B1-01 §十.1 记「未执行 npm scripts、脚本结果未确认、工作区未发现 `node_modules/`/`dist/`」；B1-02 §0 与 B1-05 §0 记录后来真实执行 `npm test`，251/251 通过并留下原始日志。两者并列保留：B1-01 的结论只描述其自身审计时点，不覆盖后续轮次；本文件也不据此推断 `build` / `serve` 已验证。
- `T-4`：两次仿真的一致性保证无代码层断言（B1-02 UNKNOWN-4）；B1-04 对后果标【假设】。风险分级待判定。

## 九、验证口径

1. 任何「测试通过」必须引用具体轮次日志路径与退出码；不得仅转述报告。
2. 改 `src/**` / `tests/**` 后执行 `npm run typecheck`、`npm test` 及最小覆盖测试；有构建影响再执行 `npm run build`（`AGENTS.md` 第五节）。
3. 日志与报告/JSON 各司其职：报告总结结论，JSON 存可机器读取数据，日志保留完整 stdout/stderr、退出码与时间戳。
4. 验证失败时如实写 `FAIL` 或 `CAPTURED_WITH_FAILURES`，不得删除失败日志。

## 十、测试结果的可信边界（B1-REVIEW-01 / R03 补充）

本节限定「通过」一词的可解释范围；**不删除、不缩小**第四节已登记的任何测试缺口。

| 结论 | 可信范围与不可外推的部分 |
|---|---|
| `251/251`（历史轮次） | 是 B1-05 在代码审计基线下，用 `node --import tsx --test tests/*.test.ts --test-reporter=tap` 得到的该版本、该命令、该环境结果。它证明当时 251 条断言通过，**不代表完整产品质量**，也不覆盖本次收尾新增的架构边界测试。 |
| `260/260`（本轮） | `npm test` 在本次收尾代码状态下 `exit_code=0`，`tests 260 / pass 260 / fail 0`；原始日志 `reports/audit/batch1-review-01/logs/npm-test.log`。260 = 251 条原有断言 + 9 条新增架构边界测试。结果只代表该命令、该环境、该代码状态。 |
| 架构边界 | `tests/architectureBoundary.test.ts` 新增 9 条测试，用 TypeScript AST 覆盖 ARCH-001~ARCH-005（import / import type / export-from / 动态 import / require，另含 `import = require`），含 REV-1~REV-3 反向/误报用例与 DOC-1 已知环登记；定向日志 `reports/audit/batch1-review-01/logs/architecture-boundary-targeted.log`（9/9，exit 0）。DOC-1 是**登记性测试**，只用 `t.diagnostic` 记录 `answerFormat ↔ answerFormatters` 运行期环的可观测值，**不是循环依赖检测或防护测试**，其 PASS 不得作为「无环 / 环已防护」的证据，环状态以诊断输出为准并按 `DEPENDENCY-RULES.md §三` 登记。ARCH-006（render 展示职责）不能由依赖测试替代，须按 `REVIEW-CHECKLIST.md` 人工核查。 |
| 页面 DOM 行为 | `src/main.ts`、`src/problemMain.ts`、`render/pageRenderer.ts`、`render/problemPage.ts` 仍无直接 DOM 断言；选择器、按钮事件、localStorage、FileReader、URL 参数、RAF 循环尚未充分测试。 |
| 真实浏览器 / Canvas 像素 | 现有 Canvas 相关测试使用 mock，只记录调用名；未在真实浏览器验证像素输出、布局与交互。 |
| LLM 网络失败路径 | `createFetchTransport` / `LlmProblemParser` 的成功路径有覆盖；HTTP 4xx/5xx、超时、空 `choices`、非字符串 `content` 等失败路径仍有覆盖缺口。 |
| HTTP 边界情况 | `server/api.ts` 的本地代理与静态托管已测基本路径；上游非 2xx、超时、异常 `Content-Type`、超大请求体、非 POST 方法、编码穿越变体、MIME 回退等尚未充分测试。 |
| Benchmark 广度 | 32 条题主要做结构与词汇检查；只有 PRO-01、INC-01/02/03、SPR-01、CON-01 等完成数值端到端验证，**并非所有题目都完成数值端到端验证**。 |
| PHYS-001 Canonical SHA | 数值容差比较通过（`equal=true`、`epsilon=1e-6`、`maxAbsDiff=3.552714e-15`），但 `shaMatch=false`（实测 `4df2d202…` vs 基线 `ceeea14e…`）仍是已知观察项，**不得表述为 SHA 已一致或漂移已解决**。 |

> 以上边界用于审查时判断“哪些结论可以被测试日志支持”；任何未执行的命令、未读取的页面行为、未验证的运行期环都保持 UNKNOWN，不因文档更新而自动转化为事实。
