# Physics Scene Parser — Batch 0 Baseline Report

## 1. 执行摘要

- 项目名称：Physics Scene Parser
- 仓库：K-cristina/physics-visualizer
- 执行批次：Batch 0
- 执行状态：CAPTURED_WITH_FAILURES
- 执行时间：2026-12-09 21:42 ~ 21:43 (UTC+8)；原始日志见 `logs/`
- 执行人：WorkBuddy (QA / Release Engineer)
- 当前 Git Commit：657fbf1b6a1f86da9ecc1b46976b8a4f362d5314
- 是否修改业务代码：否

> 说明：全量测试存在 2 个失败用例，均指向同一 PHYS-001 Canonical SHA 漂移。按任务要求未修改 Golden、未修改物理计算、未通过放宽容差消除失败。本基线按 CAPTURED_WITH_FAILURES 冻结。

## 2. Git 基线

| 项目 | 结果 |
|---|---|
| Branch | main |
| Commit SHA | 657fbf1b6a1f86da9ecc1b46976b8a4f362d5314 (短: 657fbf1) |
| Working Tree Before | 非完全干净：3 个未跟踪任务材料文件（`TASK PSP-B0-00-Baseline Freeze.md`、`baseline-report.md`、`baseline-manifest.json`），无已跟踪文件修改 |
| Working Tree After | 同上，另新增未跟踪 `reports/audit/`；无已跟踪文件修改 |
| Source Changes | 无（`git diff --stat` 为空，`git diff --check` 为空） |
| Golden Changes | 无（原始文件 SHA-256 前后一致，见 `artifacts.sha256`） |
| Benchmark Changes | 无（原始文件 SHA-256 前后一致，见 `artifacts.sha256`） |

最近一次提交：`657fbf1 feat(scenarios): onboard incline family recipes (batch A)`，作者 K-cristina，时间 2026-12-09T17:32:36+08:00。

Phase 1 未发现已跟踪文件的未提交修改，因此未触发“停止并报告”条件；未跟踪文件仅为本任务提供的文档与报告模板，未作清理或覆盖。

## 3. 环境信息

| 项目 | 版本 |
|---|---|
| Operating System | Microsoft Windows 10.0.22000.2538 |
| Node.js | v22.23.4 |
| npm | 10.9.9 |
| TypeScript | 5.9.3 (由 `node_modules/typescript/package.json` 读取) |
| tsx | 4.23.15 (由 `node_modules/tsx/package.json` 读取) |
| Git | 2.55.0.windows.3 |

## 4. 工程检查结果

| 检查项目 | 命令 | 退出码 | 结果 |
|---|---|---:|---|
| 安装依赖 | npm ci | 0 | 通过。added 6 packages, audited 7 packages, found 0 vulnerabilities |
| 类型检查 | npm run typecheck | 0 | 通过，无诊断输出 |
| 全量测试 | npm test | 1 | 失败：240 tests / 238 pass / 2 fail |
| 构建 | npm run build | 0 | 通过，无诊断输出 |

`npm ci` 环境备注：会话默认 HTTP 代理访问 `registry.npmjs.org` 返回 502 Bad Gateway（直接连接验证为 HTTP 200）。首次尝试失败，审计采用清空代理环境变量后重新执行，最终退出码 0；`logs/npm-ci.log` 记录了实际生效命令与该说明。此问题属环境网络层，非项目依赖缺陷。`package.json` 与 `package-lock.json` 哈希前后未变。

## 5. 测试统计

| 指标 | 数值 |
|---|---:|
| Test Files | 38 (`tests/*.test.ts`) |
| Total Tests | 240 |
| Passed | 238 |
| Failed | 2 |
| Skipped | 0 |
| Todo | 0 |
| Cancelled | 0 |
| duration_ms | 8935.0297 |

### 失败用例

| Test ID | Failure | 分类 | 关联文件 |
|---|---|---|---|
| GOLDEN-1 (not ok 32) | PHYS-001 canonical SHA 漂移：expected `ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3`, actual `4df2d20254a2f339ab5316f9d986f15200f0e17b6e82e36e0956f3be591398c0` | Golden 基线漂移 | `tests/golden.test.ts:20` |
| E7-1 (not ok 88) | 模型驱动主循环与冻结基线逐字节一致：同一 SHA 漂移（expected `ceeea14e...`, actual `4df2d202...`） | Golden 基线漂移（同源） | `tests/milestoneE-step7.test.ts:32` |

两个失败为同一根因。其余 238 项（含 Benchmark 6 项、Batch0 5 项、模型库重构、题面解析、场景端到端等）全部通过。原始输出见 `logs/test.log`。

## 6. Golden 基线

Canonical SHA 指程序对 `{ frames, events }` 做 `JSON.stringify` 后计算的 SHA-256；本表的 SHA 均为 Canonical SHA，不是原始文件哈希（原始文件哈希单列于 `artifacts.sha256`）。

| Scenario | Frames | Events | Canonical SHA256 | 结果 |
|---|---:|---:|---|---|
| PHYS-001 | 3336 (基线 3336，一致) | 4 (基线 4，一致) | 基线 `ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3` / 实测 `4df2d20254a2f339ab5316f9d986f15200f0e17b6e82e36e0956f3be591398c0` | FAIL（SHA 漂移，帧/事件数量一致） |
| PHYS-002 | 401 (基线 401，一致) | 1 (基线 1，一致) | `e030495ece8587fcfb8179f3750d890ddb612848d4ab80574d8452a5a3a74397` | PASS（与基线逐字节一致） |

PHYS-002 Answers:

- flight_time: 0.4 s (`LANDING@t=0.4`) — 与基线一致
- horizontal_range: 0.8 m (`LANDING@(0.8, -0.8)`) — 与基线一致
- impact_speed: 4.47213595499958 m/s (`LANDING@v=(2, -4)`) — 与基线一致

重复执行结果是否一致：一致。`node --import tsx --test tests/golden.test.ts` 连续两轮均为 1 pass / 1 fail，失败点与 SHA 实测值完全相同（退出码均为 1）。因 GOLDEN-1 在 PHYS-001 断言处中断，另以只读诊断脚本分别运行两个场景取得实际值（见 `logs/golden-repeat.log` 的 SUPPLEMENTARY DIAGNOSTIC 段）：PHYS-001 SHA 漂移但帧/事件数一致，PHYS-002 三项答案数值与单位全部正确。未更新 Golden 文件。

## 7. Benchmark 基线

- Benchmark Version: 1.0
- Dataset Path: `tests/benchmark/PhysicsSceneParser-Benchmark-V1.0.jsonl`
- Schema Path: `tests/benchmark/PhysicsSceneParser-Benchmark-V1.0.schema.json`
- Total Cases: 32
- Unique IDs: 32（无重复）
- Ready Cases: 26 (`ready_for_simulation`)
- Missing Information Cases: 5 (`missing_information`)
- Needs Confirmation Cases: 1 (`needs_confirmation`)
- 原始文件 SHA-256: 见 `artifacts.sha256`

| 验证项目 | 结果 |
|---|---|
| Schema | PASS（B-01 ~ B-06 共 6 项全通过，退出码 0） |
| Unique IDs | PASS（32 条记录，32 个唯一 ID） |
| Status Distribution | PASS（26 / 5 / 1） |
| Targets / Answers | PASS（B-02 每题一致） |
| Exact / Value | PASS（B-02 不冲突，B-04 数值式求值正确） |
| Vocabulary Mapping | PASS（B-03 数据词汇可被 Builder 映射覆盖） |
| PRO-01 End-to-End | PASS（B-06 基准 gold 端到端求解并对齐答案） |

Benchmark 测试统计：6 tests / 6 pass / 0 fail，duration_ms 281.3514。原始输出见 `logs/benchmark.log`。

## 8. 已知问题

| ID | 问题 | 严重程度 | 证据 | 后续批次 |
|---|---|---|---|---|
| B0-01 | PHYS-001 Canonical SHA 漂移：帧数 3336、事件数 4 与基线一致，但 `{frames,events}` 序列化 SHA 从 `ceeea14e...` 变为 `4df2d202...`。疑为帧/事件内某字段数值或结构变化，需逐字段 diff 定位。 | High（Golden 基线失守，阻塞 Batch 1） | `logs/golden-repeat.log`、`logs/test.log` (not ok 32 / not ok 88) | Batch 1 前必须定位并判定是代码回归还是基线过期；禁止直接更新 Golden 消除失败 |
| B0-02 | E7-1 失败与 B0-01 同源，模型驱动主循环不再与冻结基线逐字节一致。 | Medium（同一根因的二次表现） | `logs/test.log` (not ok 88) | 随 B0-01 一并处理 |
| B0-03 | 会话默认 HTTP 代理访问 npm registry 返回 502，需清空代理环境变量才能完成 `npm ci`。 | Low（环境层，不影响项目文件） | `logs/npm-ci.log` 头部说明与安装输出 | CI 环境需确认 registry 可达性；无需改代码 |

## 9. 当前工程限制

- Build 覆盖范围：`tsconfig.build.json` 仅包含 `src/**/*.ts`，排除 `src/server/**`，输出到 `dist/`；不覆盖 `tests/**`。
- Typecheck 覆盖范围：`tsconfig.json` 包含 `src/**/*.ts` 与 `tests/**/*.ts`，`noEmit: true`，`strict: true`。
- 自动 CI 是否存在：否（仓库无 `.github/` 目录，无 CI 配置）。
- Lint 是否存在：否（`package.json` 无 lint 脚本，仓库无 lint 配置）。
- 测试覆盖率是否可测量：否（未接入 coverage 工具，无法给出覆盖率数值）。
- Golden 判定方式：`canonicalHash` 基于 `JSON.stringify({ frames, events })`，对字段顺序与浮点末位敏感；本基线中帧/事件数量相同但 SHA 不同，说明差异在内容而非数量。
- 本批次为只读审计：未执行重构、修 Bug、改 Prompt/Schema/物理计算、更新 Golden、删除测试、放宽容差、安装新依赖或提交推送。

## 10. 最终验收

- [x] Git 基线已固定
- [x] 依赖可重复安装
- [x] Typecheck 通过
- [ ] 全量测试通过（238/240，2 失败）
- [x] Build 通过
- [ ] Golden 两场景验证通过（PHYS-002 通过，PHYS-001 SHA 漂移）
- [x] Benchmark 验证通过
- [x] 没有修改原有业务代码
- [x] 报告和原始日志已保存

最终结论：

CAPTURED_WITH_FAILURES

## 11. Batch 1 准入意见

当前不具备直接进入 Batch 1 的条件。阻塞项为 B0-01 / B0-02：PHYS-001 的 Canonical SHA 与冻结基线不一致，导致 2 个测试失败，Golden 基线失去对照意义。进入 Batch 1 前必须先定位 `4df2d202...` 与 `ceeea14e...` 的差异来源（建议逐字段 diff 首帧与事件字段），由项目负责人判定属于代码回归还是基线需要正式变更；若为后者，必须走正式 Golden 更新审批而非在重构过程中顺手修改。

可复用的部分：typecheck、build、Benchmark（6/6）、PHYS-002 Golden 均稳定通过；Git 与环境可追溯；所有受版本控制文件哈希前后一致，业务代码零修改。这些可作为 Batch 1 重构的对照起点，但在 B0-01 关闭前，任何“测试通过”的结论都必须以本目录原始日志为准，不得仅凭报告转述。

---

## 12. 追加记录 — 方案 B 处置结果（2026-12-10）

> 本节记录 2026-12-10 对上述阻塞项的处置。第 1~11 节保留为 **2026-12-09 冻结时刻**的原始审计结论（`CAPTURED_WITH_FAILURES`），不改写，以保证历史可追溯。原始日志仍保存在 `logs/`（无 `-after-b` 后缀）；方案 B 实施后的新日志带 `-after-b` 后缀。

### 12.1 根因

根因分析详见 `PHYS-001-drift-root-cause.md`。一句话结论：**不是物理计算回归，而是 macOS（基线生成环境）与 Windows / Node v22（当前环境）之间 `Math.cos/sin/atan2` + RK4 迭代的浮点末位（ULP）差异，被逐字节 SHA 判定为失败。** 关键反证：用基线冻结提交 `767e372` 的原始代码在当前环境运行，得到的同样是 `4df2d202...`。

### 12.2 处置方案

用户选择 **方案 B：改用数值容差比较，Canonical SHA 降级为记录信息**。

具体改动（仅测试侧，未触碰任何 `src/` 业务代码、Golden、Benchmark、物理计算或容差值）：

| 文件 | 改动 |
|---|---|
| `tests/goldenCompare.ts`（新增） | 递归数值比较工具，容差取基线自带 `tolerances.goldenNumericEpsilon = 1e-6`；输出 diff 路径、diff 数、最大绝对误差 |
| `tests/goldenScenarios.ts` | `GoldenBaseline` 接口补 `tolerances` 可选字段 |
| `tests/golden.test.ts` | GOLDEN-1：帧数/事件数仍硬约束；frames/events 改为数值容差比较；SHA 继续计算并打印 `shaMatch`，但不参与断言 |
| `tests/milestoneE-step7.test.ts` | E7-1 同样改为数值容差比较；E7-2 未改（同环境内 SHA 自比，不涉及跨平台） |

容差未放宽：仍使用基线文件里原有的 `1e-6`，实测最大绝对误差仅 `3.552714e-15`（约为容差的 3.55e-9 倍）。

### 12.3 处置后验证结果（原始日志：`logs/*-after-b.log`）

| 检查项目 | 命令 | 退出码 | 结果 | 日志 |
|---|---|---:|---|---|
| 类型检查 | npm run typecheck | 0 | 通过 | `logs/typecheck-after-b.log` |
| Golden 专项 | node --import tsx --test tests/golden.test.ts | 0 | 2/2 通过 | `logs/golden-after-b.log` |
| E7 专项 | node --import tsx --test tests/milestoneE-step7.test.ts | 0 | 2/2 通过 | `logs/e7-after-b.log` |
| 全量测试 | npm test | 0 | **240/240 通过，0 失败** | `logs/test-after-b.log` |
| 构建 | npm run build | 0 | 通过 | `logs/build-after-b.log` |
| Benchmark | node --import tsx --test tests/benchmark.test.ts | 0 | 6/6 通过 | `logs/benchmark-after-b.log` |

数值比较留痕（摘自 `logs/golden-after-b.log`）：

```
[GOLDEN-PHYS-001] sha256=4df2d202... baselineSha=ceeea14e... shaMatch=false frames=3336 events=4
[GOLDEN-PHYS-001] frames numericCompare: equal=true leaves=38178 diffs=0 maxAbsDiff=3.552714e-15 epsilon=1.000000e-6
[GOLDEN-PHYS-001] events numericCompare: equal=true leaves=20 diffs=0 maxAbsDiff=0 epsilon=1.000000e-6
[GOLDEN-PHYS-002] sha256=e030495e... baselineSha=e030495e... shaMatch=true frames=401 events=1
```

注意：`shaMatch=false` 被**如实保留在日志中**，只是不再作为 pass/fail 条件。Canonical SHA 漂移这一事实没有被掩盖，仍可追溯。

### 12.4 完整性复核

- `sha256sum -c artifacts.sha256`：两个 Golden JSON、Benchmark JSONL、Benchmark schema **全部 OK**，基线数据文件零改动。
- Golden 文件原始字节哈希与 Canonical SHA 仍是两类独立记录，未混用。
- 未修改任何 `src/` 业务代码、物理计算、容差数值、Prompt、Schema；未删除测试；未自动提交或推送以外的越权操作。

### 12.5 更新后的最终结论

冻结时刻结论：`CAPTURED_WITH_FAILURES`（见第 10 节，历史保留）。

**当前结论（方案 B 实施后）：PASS**

- 240/240 测试通过，typecheck / build / benchmark 全部通过。
- B0-01 / B0-02 已关闭：PHYS-001 在数值容差内与基线一致，物理结果无回归。
- 残余说明：PHYS-001 的 Canonical SHA 仍与基线不同（跨平台浮点末位差异），已明确降级为观测指标；若未来要求字节级一致，需改用方案 C（锁定环境）。
- Batch 1 准入：**具备条件**。
