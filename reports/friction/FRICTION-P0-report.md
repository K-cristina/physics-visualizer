# DES-001 — 摩擦力临界状态变化 P0 交付报告

- 规格：DES-001 v1.0《Physics Visualizer：摩擦力临界状态变化 P0 执行规格》
- 任务卡：`specs/tasks/DES-001-friction-p0.json`
- 方案：B 独立案例模型
- 基线：`main` @ `f532e903af705161b319be993ec58a7838415bd9`
- 开发分支：`feat/friction-threshold-mvp`（远端克隆上创建，见 F 节）
- 日期：2026-12-11

## A. 完成内容

| DEV | 目标 | 状态 | 说明 |
|---|---|---|---|
| DEV-001 | 独立物理模型和解析求解器 | 完成 | `types/config/solver`：集中参数 + 全量合法性校验 + `t_c` 参数化解析解 |
| DEV-002 | 事件和帧数据 | 完成 | `events/frames`：解析定位 `SLIP_START`，362 帧含精确事件帧，`frameAtCase` 分段边界保护 |
| DEV-003 | 播放控制适配 | 完成 | `playback`：play/pause/reset/step/seek/seekToEvent/tick/snapshot，类型独立 |
| DEV-004 | 水平面动态场景 | 完成 | `renderer/casePage/main` + `friction.html`：四力箭头、状态、临界标记、帧驱动读数 |
| DEV-005 | 端到端验收 | 完成 | 16 项新增测试 + 全量回归 + 本报告 |

人工审查决定均已落实：C3（t=tc 归 static 侧 + `slipRightLimit`）、C4（产出任务卡）、C5（误删文件已恢复，基线重取）、C6（Draft PR 模式）。

## B. 文件变更

**新增（13 个）**
```
src/friction/types.ts
src/friction/config.ts
src/friction/solver.ts
src/friction/events.ts
src/friction/frames.ts
src/friction/playback.ts
src/friction/renderer.ts
src/friction/casePage.ts
src/friction/main.ts
friction.html
tests/frictionThreshold.test.ts
specs/tasks/DES-001-friction-p0.json
reports/friction/FRICTION-P0-report.md
```
另：第一阶段计划文档 `reports/friction/FRICTION-P0-审查与实施计划.md`、RES-001 研究资产 `research/friction-model/*`（3 份）为前置产物，非本 DEV 增量。

**修改（1 个，文档）**：`.workbuddy-ai/memory/2026-12-11.md`（工作日志，非交付代码）。

**修改现有源码/测试/golden/配置：0**。删除：0。

## C. 技术实现

1. **求解器**：规格 2.5 的 `t_c` 参数化解析式。静止段 `f_s=kt`、`a=v=x=0`；滑动段 `a=(kt-μ_kmg)/m`、`v`、`x` 均由解析式。派生量 `t_c=μ_smg/k=1.96`。使用 `deriveFriction()` 集中计算，避免 RES-001 记录的常数笔误。
2. **事件定位**：`locateSlipStart()` 用 `t_c=μ_smg/k` 直接算出，**不遍历帧找首次越界**。
3. **帧数据结构**：`FrictionThresholdFrame` 含规格 5.3 全部字段，并增补 `appliedForce`（四力齐备）与 `slipRightLimit`（临界右极限）。帧数 362 = 361 个 1/60 采样帧 + 1 个 `tc` 精确事件帧。
4. **临界点插值处理**：`frameAtCase()` 三分支——`t=tc` 返回带右极限的事件帧；同阶段内线性插值；跨阶段区间调用解析式按当前时刻所属侧求值，**绝不插值摩擦力/加速度**。事件判定 `t>tc` 为 sliding、`t=tc` 为 static（C3）。
5. **播放适配**：独立 `FrictionPlaybackController`，接口语义对齐旧 `PlaybackController` 但类型完全独立；`seekToEvent` 精确停在 `tc` 而非最近采样帧。
6. **渲染**：`drawFrictionScene()` 读帧数据绘制水平面、物体、四力箭头（统一比例尺 + 最大像素截断）、状态文字、临界标记；读数面板数值全部来自当前帧。

## D. 测试结果（实际执行输出）

```
npm ci                    退出 0，added 12 packages，found 0 vulnerabilities
npm run typecheck         退出 0，无诊断
npm run build             退出 0，dist/ 含 dist/friction/main.js 等 9 个模块
npm test                  # tests 71 / # pass 71 / # fail 0 / # duration_ms 558.82
npm run validate:task-specs    Task Schema: valid / specifications: 4 valid / Result: PASS
```

- 测试数：基线 55 → 71，**新增 16 项**，全部通过，失败 0。
- PHYS-001 回归：原 55 项（含 E7 golden）全部通过。
- Golden 独立核验：E7-1 SHA-256 `ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3`，与 `tests/golden/PHYS-001-baseline.json` 记录**逐字节一致**。
- 新增测试覆盖：F1 物理计算（派生量/静止/滑动）、F2 事件（解析定位/三分支）、F3 帧与插值（帧数/单调性/跨边界不平滑/连续性/双向拖动/事件索引）、F4 播放、F5 异常参数（12 种）、F6 类型隔离。

## E. 已知问题

1. **临界点摩擦力跳变的可视化**：动画在 `t=tc` 处摩擦力箭头从 3.92 N 瞬间变为 2.94 N，这是物理正确的跳变；若人工希望教学上更"顺滑"，需要另开规格，不得在本 P0 内偷偷插值。
2. **μs = μk 被拒绝**：本案例要求 `μs > μk ≥ 0`；相等时无跳变，不属于本案例（规格 9.5 的"本案例配置拒绝"分支）。
3. **task.schema 的 approval.status 枚举**：不含 `approved`，故按 schema 记为 `done` 并在 notes 说明人工已批准，与既有 AI-003 的处理方式一致。
4. **本地非 git 仓库**：本地工作区无法建分支/提交，Git 交付通过远端克隆完成（见 F）。
5. **构建产物**：`dist/` 由 `npm run build` 生成，已被 `.gitignore` 忽略，不作为源码交付。

## F. Git 状态

```
开发分支：feat/friction-threshold-mvp（远端克隆）
PR：https://github.com/K-cristina/physics-visualizer/pull/9 （OPEN，isDraft=true）
最终 head：f44c1d8daec3e92a4121958487ac0db72884c856
CI run：48732579252（success，head=f44c1d8），PR checks：quality-gate SUCCESS
工作区：干净；5 个提交，仅新增文件，无现有文件改动
合并状态：未合并到 main；PR 保持 Draft，等待人工审查
```

提交序列：
```
f44c1d8 docs: fill verified PR and CI evidence in P0 report
bbf3b92 test: add friction threshold integration and acceptance coverage
2271331 feat: add friction case playback adapter and scene renderer
1fe92a9 feat: add friction threshold case solver, events and frames
d4541d2 research: define PHYS-FRICTION-001 standard case and P0 review plan
```

> 说明：本地 `/Users/tinakuang/physics-visualizer` 不是 git 仓库。按 C6 人工决定，沿用既有模式在远端克隆上提交到 `feat/friction-threshold-mvp` 并开 Draft PR，未自行合并。
