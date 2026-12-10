# B2-03-CLOSE-01 独立复核 — 验收矩阵

- Review Target：`e3c1307a08415cf037a372466ee49382edf6dc57`
- 验收图口径：位置链 `IR(5,7) → geom.from(5,7) → frame[0](5,7)`；力链 `gravity` 允许，`+friction`/`+applied`/重复 `gravity` 拒绝。

| # | 验收项（任务卡 §1~§9） | 判定 | 独立证据 |
|---|---|---|---|
| 1 | §1.1 block.initial.position 为运行时位置权威 | ✅ | `independent-probe.mts` `D03-position-chain`；`incline.ts:462-467` |
| 2 | §1.2 geometry[0].from 与初始位置一致 | ✅ | `D03-position-chain`：geom.from=(5,7) |
| 3 | §1.3 geometry.to = from + tangent×length | ✅ | `D03-geometry-to`：to=(6.732,6) |
| 4 | §1.4 仿真首帧位置 = IR 初始位置 | ✅ | `D03-sim-frame0`：frame[0]=(5,7)（真实 `runModelConfigSimulation`） |
| 5 | §1.5 forces 恰好一个 gravity | ✅ | `BASE-force-count`：IR=1 gravity，config.forces=1 |
| 6 | §1.6 friction/applied/其他力显式 `unsupported_force` | ✅ | `F01-friction`/`F01-applied`/`F01-dup-gravity`/`F01-no-gravity` 全 PASS（Reviewer 亲自追加） |
| 7 | §1.7 契约测试覆盖非零位置/非零切向初速/法向拒绝/额外力拒绝 | ✅ | T9~T14 见 `tests/inclineBlockSlideContract.test.ts:251-353`；independent-probe 对应项 PASS |
| 8 | §2 几何修复仅 INC-01 专用，tangent/normal/slopeAngle 规则不变 | ✅ | `incline.ts:264-322`；`inclineEvents.ts` 未改（scope-check 空）；`D03-theta45` |
| 9 | §3 力校验仅 INC-01，不修改 Bridge/其他 Recipe | ✅ | `incline.ts:376-396`；禁改文件 diff 空 |
| 10 | §4 不删改旧测试有效断言 | ✅ | 测试 diff 仅 +104/-0（T1~T8 未动） |
| 11 | §6.1 针对性测试 | ✅ | 14/14 PASS（`verification-summary.log`） |
| 12 | §6.2 INC-01/02/03 端到端 | ✅ | `full-test.log`：INC-01 a≈5/t≈0.8944/v≈4.4721，INC-02/03 通过 |
| 13 | §6.3 scenarioContract.test.ts | ✅ | 包含在 `npm test` 274/274 内 |
| 14 | §6.4 typecheck | ✅ | Exit 0 |
| 15 | §6.5 npm test | ✅ | 274/274 PASS，fail 0，Exit 0 |
| 16 | §6.6 build | ✅ | Exit 0 |
| 17 | §6.7 git diff --check | ✅ | Exit 0（`scope-check.log`） |
| 18 | §6.8 禁改文件范围检查 | ✅ | 输出为空（CLEAN） |
| 19 | §6 Golden/Benchmark 未改 + 数值回归 | ✅ | golden/benchmark diff 空；PHYS-001 equal=true maxAbsDiff=3.55e-15；PHYS-002 shaMatch=true |
| 20 | §7 证据日志含真实命令/输出/退出码/时间戳/SHA | ✅ | 本目录 logs/ 各日志齐备 |
| 21 | §7 中间失败日志不覆盖 | ✅ | `independent-probe.attempt1.log` 原始 FAIL 保留并说明 |
| 22 | §8 未扩大范围、未自评批准 | ✅ | HEAD 仍 `e3c1307`，未改业务代码/测试/Golden，未提交/推送/合并，人工验收 PENDING |

## 汇总

- 完全符合：22 项
- 部分符合：0 项
- 不符合：0 项
- P3 观察：3 项（D-01 探针断言取反已澄清、D-02 id 字面、D-03 预期几何终点），均不阻断，无 P0/P1/P2。

**Review Result：PASS，可进入人工验收。**
