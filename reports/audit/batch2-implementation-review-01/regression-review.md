# B2-03 独立复核 — 物理与回归审查

- Final SHA：`ca33bc9...`
- 日志：`logs/regression-review.log`、`logs/full-test-review.log`、`logs/targeted-test-review.log`、`logs/typecheck-review.log`、`logs/build-review.log`

## 1. INC-01 答案独立重算（真实 parser→builder→simulator→solve 链路）

任务卡 §8 期望（容差 1e-6）：

| Answer | 期望 | 独立重算实测 | 绝对误差 | 结论 |
|---|---:|---:|---:|---|
| acceleration | 5 m/s² | 4.999999999999999 | 8.88e-16 | ✅ |
| slide_time | 0.894427191 s | 0.8944272930648832 | 1.02e-7 | ✅ |
| bottom_speed | 4.472135955 m/s | 4.47213646532434 | 5.10e-7 | ✅ |

三项均在 1e-6 内。帧数 896、事件数 1。

## 2. INC-02 / INC-03 回归（独立重算）

| 场景 | Answer | 实测 | benchmark gold | 误差 | 结论 |
|---|---|---:|---:|---:|---|
| INC-02 | max_distance | 5.000000000000102 | 5 | 1.02e-13 | ✅ |
| INC-02 | returns | true | true | — | ✅ |
| INC-02 | bottom_speed | 4.472135957065993 | 4.472135955 | 2.07e-9 | ✅ |
| INC-03 | acceleration | 5.000000000000001 | 5 | 8.88e-16 | ✅ |

INC-02 frames=3238/events=2，INC-03 frames=634/events=1。无回归。

## 3. 针对性测试（§9）

命令：`node --import tsx --test tests/inclineBlockSlideContract.test.ts tests/inclineEndToEnd.test.ts tests/scenarioContract.test.ts`
结果：18 tests / 18 pass / 0 fail / Exit 0。含 SC-6（能力清单与真实 Config/outputs 一致）、INC-E2E-1/2/3。

## 4. 全量测试 / typecheck / build

| 命令 | 结果 | 日志 |
|---|---|---|
| `npm run typecheck` | Exit 0 | typecheck-review.log |
| `npm test` | 268 tests / 268 pass / 0 fail / Exit 0 | full-test-review.log |
| `npm run build` | Exit 0 | build-review.log |
| `git diff --check 41b1827..HEAD` | Exit 0 | diff-review.log |

测试数由改造前 260 → 268（新增 8 个契约测试），无既存测试被删/跳过。执行 Agent 的 baseline 日志（baseline-test.log 260/260）与本 Reviewer 独立复跑的 268/268 一致。

## 5. Golden 数值回归（PHYS-001 / PHYS-002）

真实回归由 `golden.test.ts` 用当前代码 `runGoldenScenario` 重算实际帧/事件后比较（SHA 只记录，不作 pass/fail）。摘自全量测试原始输出：

```
[GOLDEN-PHYS-001] sha256=4df2d20254a2... baselineSha=ceeea14e92ef... shaMatch=false frames=3336 events=4
[GOLDEN-PHYS-001] frames numericCompare: equal=true leaves=41514 diffs=0 maxAbsDiff=3.552714e-15 epsilon=1e-6
[GOLDEN-PHYS-001] events numericCompare: equal=true leaves=36 diffs=0 maxAbsDiff=0 epsilon=1e-6
[GOLDEN-PHYS-002] sha256=e030495ece85... baselineSha=e030495ece85... shaMatch=true frames=401 events=1
[GOLDEN-PHYS-002] frames numericCompare: equal=true leaves=6817 diffs=0 maxAbsDiff=0 epsilon=1e-6
ok 41 - GOLDEN-1 PHYS-001 与 PHYS-002 必须同时在数值容差内对齐 golden
```

- PHYS-001 Canonical SHA 漂移 `4df2d202…` vs `ceeea14e…`：这是 `DECISIONS.md §三`、`AGENTS.md §四.2` 已登记的历史事实，**非本轮引入**（改造前后的 baseline/final-test.log 均显示同一漂移）。帧数 3336、事件数 4 对齐，数值 `equal=true maxAbsDiff=3.55e-15 << epsilon=1e-6`。
- PHYS-002：SHA 完全一致，数值零差异。
- GOLDEN-1 与 E7-1 测试均 PASS。未修改 Golden/Benchmark（git diff 为空）。

## 6. 方法论说明

Reviewer 曾对 golden 文件自身 `{frames,events}` 计算 SHA 得到 shaMatch=true（见 regression-review.log 的 correction 段）——这是同义反复（基线即由此算出），不构成回归证据，已在该日志中明确标注澄清。真实回归以 golden.test.ts 实测输出为准。

## 7. 结论

INC-01/02/03 物理结果、针对性测试、全量测试、typecheck、build、Golden 数值回归全部通过。PHYS-001 SHA 漂移为已知历史事实，数值一致，不构成回归。未改 Golden/Benchmark/物理公式/容差。
