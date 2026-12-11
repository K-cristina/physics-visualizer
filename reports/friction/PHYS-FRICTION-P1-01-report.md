# PHYS-FRICTION-P1-01 执行报告：4 秒规格收敛 + 教学 ViewModel/Selector

- 任务卡：`specs/tasks/PHYS-FRICTION-P1-001-viewmodel.json`（PHYS-FRICTION-P1-001）
- 工作流：PHYS-FRICTION-P1
- 目标分支：`feat/phys-friction-p1-01-viewmodel`
- 基线 main HEAD：`95ae25b29aed7dcd4b078e228ddb37fc31d7a877`
- 工作模式：纯数据层收敛，不实现曲线/因果 UI（P1-02～04 的范围）
- 日期：2026-12-11

## A. 完成内容（对照 implementation_plan 五步）

| 步骤 | 内容 | 状态 |
|---|---|---|
| Step 1 | 审查配置/求解器/帧/播放快照/测试，确认 expected fixture 真实路径、盘点 6 秒引用 | 完成 |
| Step 2 | 标准案例 `endTime` 收敛为 4 s；新建独立 expected fixture；更新标准案例测试中的 6 秒检查点 | 完成 |
| Step 3 | 新增纯教学 ViewModel/Selector，输出当前帧 + 精确读数 + 临界语义 + 右极限 + D/E 共用字段 | 完成 |
| Step 4 | 增加标准检查点、ViewModel 时间一致性/纯派生/边界左右值测试 | 完成 |
| Step 5 | 执行质量门禁、确认 Golden 无 diff、输出报告 | 完成（1 项外部阻塞见 E 节） |

## B. 文件变更

### 新增（2）
| 文件 | 说明 |
|---|---|
| `src/friction/teachingViewModel.ts` | 纯派生层：`selectTeachingViewModel(result, snapshot)`、`toTeachingReadings`、`toTeachingBoundary` |
| `fixtures/friction/phys-friction-001-p1-expected.json` | 标准案例专属 expected 数据（0–4 s、7 检查点、临界左右极限、容差 1e-6），明确不与 PHYS-001 Golden 混用 |

### 修改（4）
| 文件 | 变更 |
|---|---|
| `src/friction/config.ts` | `DEFAULT_FRICTION_CONFIG.endTime` 6 → 4，并加注释说明标准窗口决策 |
| `src/friction/types.ts` | 新增 `FrictionTeachingViewModel`、`FrictionTeachingReadings`、`FrictionTeachingBoundary` 三个类型 |
| `src/friction/renderer.ts` | 仅注释：移除示例性“12N/9.8N”具体数值表述，避免残留 6 秒窗口痕迹（无逻辑改动） |
| `tests/frictionThreshold.test.ts` | 修正 6 秒引用（F1-3/F3-1/F4-1/F4-2/F7-6/F7-7/F7-10），新增 F8-1～F8-4、F9-1～F9-5 共 9 项测试 |

### 删除（0）
无。

### 明确未改（范围保护）
`src/model/**`、`src/physics/**`、`src/render/**`、`src/friction/{solver,frames,events,playback,casePage,main}.ts`、`friction.html`、`index.html`、`package.json`、CI 配置、`tests/golden/PHYS-001-baseline.json`、其他 P1 任务卡。

## C. 技术实现

### 4 秒收敛
`endTime: 6 → 4`。采样帧数 241（0～4 s，1/60 s 步长）+ `tc=1.96` 不在 1/60 网格上额外插入 1 个精确事件帧 = **242 帧**。4 秒终点 `v=6.1608 m/s`、`x=4.869072 m`，与 RES-001 基准一致。参数、临界时刻、受力模型均未变。`casePage.ts` 与 `renderer.ts` 的缩放/时间轴均按 config 动态取值，无需改码即自动适配 4 秒。

### expected fixture 独立性
新 fixture 位于 `fixtures/friction/`，`case_id=PHYS-FRICTION-001`，含 `golden_isolation` 段显式声明与 `tests/golden/PHYS-001-baseline.json` 分离。测试 F8-2 断言二者结构不同、fixture 不含 golden 的 `integrity` 字段。

### ViewModel 纯派生
`selectTeachingViewModel(result, snapshot)` 只接收两个输入，返回单一 `FrictionTeachingViewModel`：
- **动画帧** `frame`：直接取 `snapshot.frame`，与播放状态同源；
- **精确读数** `readings`：经 `stateAt(config, time)` 解析查询取得，不使用帧插值（避免把插值误当精确物理查询，见 F9-5）；
- **临界语义** `boundary`：`side` 三态（before/at-critical/after）、`isCriticalBoundary`、解析 `criticalTime`、静态侧读数与滑动侧 `rightLimit` 分离保留，落实 C3/T10；
- D/E 共用字段：五类读数 + 阶段 + 边界左右极限，`time` 三项严格等于 `snapshot.time`。
不创建 timer/controller、不持有播放状态、不修改输入（F9-4 用 `JSON.stringify` 前后比对验证）。

### 临界点处理
`readings` 在 `t=tc` 返回 static 侧（f=3.92 N、a=0）；`boundary.rightLimit` 独立给出 sliding 侧（f=2.94 N、a=0.98 m/s²），x/v 连续。事件帧仍为 static 侧，未被右极限覆盖（F8-4）。

## D. 测试结果（实际执行）

| 命令 | 结果 |
|---|---|
| `npm ci` | 退出 0，0 vulnerabilities |
| `npm run typecheck` | 退出 0 |
| `npm run build` | 退出 0 |
| `npm test` | **91 / 91 pass / 0 fail**，duration_ms ≈ 600（基线 82 + 新增 9） |
| `npm run validate:task-specs` | **失败（退出 1）** — 见 E 节外部阻塞；与本任务代码改动无关 |
| Golden SHA | `754881f8…e1e5`，与远端 main 逐字节一致，`git diff` 无变化 |
| `git diff --check` | 无空白/冲突标记问题（本地无 .git，用 `diff -rq` 核对改动清单） |

新增测试：F8-1～F8-4（4 秒收敛与 fixture）、F9-1～F9-5（ViewModel）。全部通过。

## E. 已知问题 / 未解决

### E1（外部并发变更，需人工决策）`validate:task-specs` 当前失败
执行本任务期间（18:37–18:38），`specs/tasks/PHYS-FRICTION-P1-002-chart-system.json`、`P1-003-causal-explanation.json`、`P1-004-teaching-workbench-integration.json` 被**外部进程逐张**从 `status: draft` 改为 `status: approved`（同时改 `approval.status`）。`approved` 不在 `specs/task.schema.json` 的 status 枚举 `['draft','ready','in_progress','blocked','in_review','done','abandoned']` 中，导致校验器在首张非法卡处退出 1。

- **归属**：这三张卡不属于本任务（P1-01），改动非我所为；本任务卡片 P1-001 仍为 `draft`，合法。
- **隔离验证**：将这些卡临时还原为远端 main 原件后，校验器即通过（错误仅指向被外部改动的卡）；我已原样恢复外部审批改动，未篡改。
- **建议**：由审批方将 `approved` 改为 schema 合法的 `ready`（语义等价：规格已批准、待实施），或扩充 schema 枚举纳入 `approved`。此问题不阻塞本任务代码正确性，但阻塞验收命令全绿。

### E2 本任务卡片状态
`PHYS-FRICTION-P1-001.json` 仍为 `draft`（status / approval.status）。本报告按用户"按任务卡完成任务"指令执行实现；任务卡状态推进（draft → in_review/done）需人工决定，未擅自修改。

### E3 D/E UI 未实现（符合范围）
按任务卡 out_of_scope，未实现五条曲线、六步因果 UI，也未改 `friction.html`/`casePage.ts`。本任务仅提供稳定的 ViewModel 数据契约供 P1-02/03/04 消费。

## F. Git 状态

```
开发分支：feat/phys-friction-p1-01-viewmodel（远端克隆，基于 main 95ae25b2）
PR：https://github.com/K-cristina/physics-visualizer/pull/15 （OPEN，isDraft=true）
功能提交：f9f0fe0 feat: converge friction case to 4s and add teaching viewmodel (P1-01)
CI run：48766025282 success，PR checks quality-gate SUCCESS
工作区：干净；1 个提交，仅本任务 7 个交付文件（4 改 + 3 新增），无现有无关文件改动
合并状态：未合并到 main；PR 保持 Draft，等待人工审查
```

本地 `/Users/tinakuang/physics-visualizer` 为非 git 内容目录；按既有模式在远端克隆上提交。注意本地工作区在任务执行期间（18:37–18:38）被外部进程把 P1-002/003/004 任务卡改为 `approved`（见 E1），这些改动**未**纳入本 PR，远端分支上三张卡仍为合法的 `draft`。
