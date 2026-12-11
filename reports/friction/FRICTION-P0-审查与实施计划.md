# DES-001 P0 — 第一阶段仓库审查与实施计划

- 文档类型：Coding Agent 启动前审查（规格第 14 节要求）
- 规格来源：DES-001 v1.0《Physics Visualizer：摩擦力临界状态变化 P0 执行规格》
- 目标方案：方案 B 独立案例模型；开发范围 P0 端到端 MVP
- 状态：**审查通过（2026-12-11）；C3/C4/C5/C6 已由人工决定，见第 10 节**
- 审查日期：2026-12-11
- 基线分支：main，HEAD `f532e903af705161b319be993ec58a7838415bd9`（含恢复提交）
- 建议开发分支：`feat/friction-threshold-mvp`

## 1. 仓库当前状态（规格第 14 节 · 第 1 项前置检查）

### 1.1 Git 与工作区

| 项 | 事实 |
|---|---|
| 本地工作区 | `/Users/tinakuang/physics-visualizer`，**不是 git 仓库**（无 `.git`） |
| 远端 main HEAD | `f532e903af705161b319be993ec58a7838415bd9`（`fix: restore non-process files deleted by 677910ab`） |
| 本地与远端一致性 | 恢复文件已在本地就位；除本报告与 `research/` 研究资产外，源码/测试/golden 与远端 main 内容一致 |
| 分支策略 | 本地无法建分支；沿用既有模式——提交在远端克隆上完成，开 Draft PR，不自行合并 |

### 1.2 依赖与验证基线（本次实跑）

| 命令 | 结果 |
|---|---|
| `npm ci` | 退出 0，`added 12 packages`，`found 0 vulnerabilities` |
| `npm run typecheck` | 退出 0，无诊断 |
| `npm run build` | 退出 0，输出 `dist/`（构建产物，非源码） |
| `npm test` | 退出 0，`tests 55 / pass 55 / fail 0`（含恢复的 7 项 problemInput 测试） |
| Golden E7-1 | 包含在 55 项内，逐字节比对通过（基线 `ceeea14e…`） |
| `npm run validate:task-specs` | 退出 0，`Task specifications: 3 valid`，`Result: PASS` |

### 1.3 审查发现：main 上存在既有基线异常（非本任务造成）

远端 main 的提交 `677910ab` 曾把此前"过程文件清理"同步到了 main，其中**误删了一批非过程文件**。**现已由人工恢复**：提交 `f532e903af70`（`fix: restore non-process files deleted by 677910ab`），本地已核对这些文件全部就位，基线测试从 48 项回升至 55 项。原误删清单留作历史记录：

- `src/problem/{types,toPhysicsScene,validateProblemInput}.ts`（PHY-DEV-001 成果）
- `tests/problemInput.test.ts`、`fixtures/problems/*.json`
- `specs/workflow.schema.json`、`specs/workflows/*.json`（6 份）、`scripts/validate-workflow-specs.mjs`
- `specs/tasks/AI-003-workflow-specification.json`、`specs/tasks/PHY-DEV-001.json`
- `docs/ai-work-system/workflow-specification-standard.md`
- `reports/ai-workflow/AI-003-report.md`、`reports/physics/PHY-DEV-001-report.md`

影响：当前 `specs/tasks/` 只剩 `AI-002-ci-baseline.json`；`specs/workflows/` 缺失。对本任务的直接后果见 §5.4（DES-001 任务卡 schema 校验）。需人工决定是否单独开恢复任务。

## 2. 当前代码结构与本规格的对应关系（规格第 14 节 · 第 1 项）

| 现有模块 | 本规格角色 | 处置 |
|---|---|---|
| `src/scene/`（sceneConfig/types/validate） | PHYS-001 专用斜面/圆弧场景 | **不复用、不修改**；仅复用 `Vector2` 类型与"配置集中 + 显式校验"范式 |
| `src/model/`（注册表/主循环/事件） | 旧通用物理引擎 | **不复用、不修改**；规格明确禁止塞进旧引擎 |
| `src/physics/types.ts`（`StageName`/`EventType`） | 旧枚举 | **不复用、不修改**；新案例用独立 `FrictionStage`/`FrictionEventType` |
| `src/physics/simulator.ts`（`simulate()`） | 旧公共门面 | **不复用、不修改** |
| `src/render/playback.ts`（`PlaybackController`） | 播放控制 | **接口语义复用、类不复用**；旧类硬绑 `SimulationResult`+旧枚举，见 §4 |
| `src/render/frameInterpolation.ts`（`frameAt()`） | 帧插值 | **必须绕开**；它对 friction/acceleration 一律线性插值，会平滑掉临界跳变（规格 6 明令禁止） |
| `src/render/dynamicScene.ts`（`buildArrows`/`makeArrow`） | 力箭头绘制 | **范式复用、实现独立**；复用统一比例尺 / 箭头结构思路 |
| `src/render/pageRenderer.ts`（`mountPage()`） | 旧页面装配 | **不修改**；新案例独立 `casePage.ts` |
| `src/render/renderConfig.ts`（`RenderConfig`） | 旧展示配置 | 类型耦合旧 `StageName`，**不复用**；新案例自带 config |
| `src/render/staticScene.ts` | 旧静态绘制计划 | 不复用；水平面场景自行绘制 |
| `index.html` | 旧应用入口 | **不修改**；新增 `friction.html` 独立入口 |
| `tests/*.test.ts`（node:test + assert/strict + tsx） | 测试范式 | 复用；`npm test` 的 `tests/*.test.ts` glob 自动纳入新测试 |
| `package.json` / `tsconfig*.json` | 构建与类型检查 | 复用；`tsconfig.json` 已 include `src/**/*.ts`+`tests/**/*.ts`，新文件自动纳入 |

结论：规格要求的"独立案例链路"与现有架构兼容，无需触及任何现有源码即可实现。

## 3. 计划新增和修改的文件（规格第 14 节 · 第 2 项）

### 3.1 新增文件

| 路径 | 职责 | 对应 DEV |
|---|---|---|
| `src/friction/types.ts` | `FrictionStage`、`ForceVector`、`FrictionForce`、`FrictionThresholdFrame`、`FrictionThresholdEvent`、`FrictionThresholdConfig`、`FrictionThresholdResult` | DEV-001/002 |
| `src/friction/config.ts` | 默认参数常量 + `validateFrictionConfig()`（§9.5 异常校验） | DEV-001 |
| `src/friction/solver.ts` | `criticalTime()`、静止/滑动阶段 `stateAt(t)`、力与运动解析计算 | DEV-001 |
| `src/friction/events.ts` | `locateSlipStart()` 解析定位 `SLIP_START`，生成事件数据 | DEV-002 |
| `src/friction/frames.ts` | 帧生成（采样 + `tc` 精确事件帧）、`frameAtCase()` 分段查询 | DEV-002 |
| `src/friction/playback.ts` | `FrictionPlaybackController`（play/pause/reset/step/seek/seekToEvent/tick/snapshot） | DEV-003 |
| `src/friction/renderer.ts` | 水平面/物体/四力箭头/状态/事件标记/读数绘制 | DEV-004 |
| `src/friction/casePage.ts` | 案例页装配与 UI 绑定 | DEV-004 |
| `src/friction/main.ts` | 案例入口（调用 `mountFrictionPage()`） | DEV-004 |
| `friction.html` | 独立案例页面（复用现有 CSS 风格，自带 DOM 结构） | DEV-004 |
| `tests/frictionThreshold.test.ts` | 物理/事件/帧插值/异常参数/回归测试 | DEV-005 |
| `reports/friction/FRICTION-P0-report.md` | 最终交付报告（13.3 格式 A–F） | DEV-005 |
| `specs/tasks/DES-001-friction-p0.json` | 任务卡（见 §5.4，待确认是否本题内产出） | 待定 |

### 3.2 修改文件

**零。** 不修改任何现有源码、测试、`index.html`、配置、Golden。这是满足规格 0.2 / 13.1 回归保护的最强约束。

### 3.3 删除文件

**零。**

## 4. 现有接口复用方案（规格第 14 节 · 第 3 项）

| 现有能力 | 复用决策与理由 |
|---|---|
| `Vector2`（`src/scene/types.ts`） | 类型导入复用（`import type`），避免重复造不兼容向量类型；不引入运行时依赖 |
| `PlaybackController` 的方法语义 | 独立实现 `FrictionPlaybackController`，保持 `play/pause/reset/step/seek/seekToEvent/tick/snapshot/duration/events` 同名接口，使 UI 绑定方式一致；旧类硬绑 `SimulationResult` 与旧 `EventType`，复用类就必须给旧枚举加 `SLIP_START`，规格 4.2E 明确禁止 |
| `buildArrows` / `makeArrow` 范式 | 独立实现箭头构建：保留"统一比例尺 + maxArrowPx 截断 + 标签"思路；`friction.html` 需要 4 个力箭头（含旧渲染层没有的 appliedForce） |
| `node:test` + `assert/strict` + tsx 测试范式 | 直接复用；新测试文件被现有 `npm test` glob 自动发现 |
| `npm run typecheck/build/test/validate:task-specs` | 直接复用，不改脚本 |

不复用项：`simulate()`、`StageName`/`EventType`、`frameAt()`、`RenderConfig`、`mountPage()`、`buildStaticDrawPlan()`，理由见 §2。

## 5. 临界点帧插值处理方案（规格第 14 节 · 第 4 项）

这是本任务的技术核心，直接对应规格第 6 节与验收 T10。

### 5.1 帧数据结构

`FrictionThresholdFrame` 在规格 5.3 字段基础上增补 `forces.appliedForce` 与 `slipRightLimit`（临界右侧状态），用于：
- 渲染层读取全部四个力，不重算；
- 在 `t=tc` 同时携带左极限（static，f=3.92，a=0）与右极限（sliding，f=2.94，a(1.96⁺)=0.98）。

### 5.2 帧生成

- 采样间隔 `1/60 s`，`startTime=0`、`endTime=6 s` → 361 个采样帧（t=0 到 t=6）。
- `tc=1.96` 不落在 1/60 网格上（1.96×60=117.6），必须**额外插入精确事件帧**，最终 362 帧。
- 事件帧：time=1.96、stage=`static`、isEventBoundary=true、position=0、velocity=0、acceleration=0、friction=3.92；`slipRightLimit` 记录 sliding 侧。
- 事件由 `locateSlipStart()` 用解析式 `tc = μ_s m g / k` 生成，**不遍历帧找首次越界**。

### 5.3 分段查询 `frameAtCase(result, t)`

| 区间 | 行为 |
|---|---|
| `t < tc` | 返回 static 状态；position/velocity/acceleration 用静止解析式（恒 0）；friction=kt |
| `t = tc` | 返回事件帧快照（static 侧），带 `slipRightLimit` |
| `t > tc` | 返回 sliding 状态；位置/速度连续，由滑动解析式求值 |

不连续量的保护：
- 对跨临界点的相邻帧，**不对 friction 与 acceleration 插值**——按目标时刻落在哪一侧，直接取该侧解析值；
- 位置与速度在各自连续区间内可插值（解析式求值本身即精确，可选插值仅用于任意时刻查询）；
- 事件时间作为时间轴上的精确定位点，`seekToEvent("SLIP_START")` 停在 `tc`。

明确禁止项（写入代码注释与测试）：不得通过提高采样频率掩盖边界；不得对摩擦力/加速度做跨阶段线性插值；不得把临界点摩擦力平滑到 3.92 与 2.94 之间。

### 5.4 需人工确认的一处规则细化

规格 6.3 要求 `t=tc` 返回"临界事件状态，标记最大静摩擦力"，规格 9.3 要求 `t=1.96` 时"拉力 3.92、静摩擦 3.92、位置 0、速度 0"。计划据此把 `t=tc` 归为 **static 侧**（a=0），滑动侧值通过 `slipRightLimit` 提供；这与规格 3.2 的 `a(tc⁺)=0.98` 不冲突。若审查希望 `t=tc` 归入 sliding 侧，需在 DEV 前明确，以免测试断言反复。

## 6. PHYS-001 回归保护方案（规格第 14 节 · 第 5 项）

1. **零改动**：`src/**` 现有文件、`tests/**` 现有文件、`tests/golden/PHYS-001-baseline.json`、`index.html`、配置、依赖均不改。
2. **命名空间隔离**：全部新代码在 `src/friction/`，全部新测试在 `tests/frictionThreshold.test.ts`，与旧枚举、旧门面无类型交叉。
3. **全量回归**：DEV-005 跑 `npm run typecheck`、`npm run build`、`npm test`（旧 48 项必须全过）、`npm run validate:task-specs`；单独核验 E7-1 golden SHA 仍为 `ceeea14e…`。
4. **禁止弱化**：不删除、不跳过、不放宽任何现有测试。
5. **交付证据**：报告 D 节写实际执行输出（数量/通过/失败），不写"测试通过"空话。

## 7. 规格冲突与待决策清单

| 编号 | 事项 | 计划处置 | 需人工？ |
|---|---|---|---|
| C1 | 规格 3.1 `endTime=6s`，而 RES-001 研究资产用 4s | 以规格为准取 6s；4s 检查点（v=6.1608、x=4.869072）两处一致；新增 6s 基准 v=20.2808、x=29.977339 | 否，已在计划中固化 |
| C2 | 规格解析式笔误风险 | 采用规格 2.5 的 `t_c` 参数化式（已验算 t=2/3/4/6 全部与基准一致）；RES-001 中记录的笔误常数不得写入测试 | 否 |
| C3 | `t=tc` 归属（static 侧 vs sliding 侧） | **人工决定：取 static 侧 + 右极限字段**，与规格 9.3 一致 | 已定 |
| C4 | 是否本题内产出 `specs/tasks/DES-001-friction-p0.json` | **人工决定：产出**；`workflow_id` 填 `DES-001`（该 workflow 已随恢复提交就位且状态 approved） | 已定 |
| C5 | main 上误删文件的恢复 | **人工已恢复**（`f532e903af70`），本地已核对就位，无需另开任务 | 已定 |
| C6 | Git 交付形态 | **人工决定：沿用既有模式**——远端克隆提交到 `feat/friction-threshold-mvp`，开 Draft PR，不合并 | 已定 |

## 8. DEV 实施顺序与验收映射

| DEV | 目标 | 主要交付 | 对应验收 |
|---|---|---|---|
| DEV-001 | 独立配置 + 解析求解器 | config/solver + 单元测试 | 12.1 物理正确性 |
| DEV-002 | 事件定位 + 帧数据 + 边界保护 | events/frames + 插值边界测试 | 12.2 数据正确性、T10 |
| DEV-003 | 播放适配 | playback + 控制测试 | 12.4 播放正确性 |
| DEV-004 | 水平面动态场景 + 入口 | renderer/casePage/main/friction.html | 12.3 可视化正确性 |
| DEV-005 | 端到端验收 | 测试套件 + 回归 + 交付报告 | 12.5 工程正确性 |

## 9. 审查结论

- 规格 DES-001 v1.0 与现有代码架构**可兼容**，无需重构通用引擎、无需修改任何现有文件。
- 技术风险集中在**临界点边界处理**（§5），计划已给出可测试的明确方案。
- 前置风险为 main 上的既有误删（§1.3），不影响本任务实现，但影响任务卡/workflow 规格的完整性。
## 10. 人工审查决定（2026-12-11）

| 编号 | 决定 |
|---|---|
| C3 | `t=tc` 取 **static 侧 + 右极限字段** |
| C4 | 本题内 **产出** `specs/tasks/DES-001-friction-p0.json` |
| C5 | 误删文件**已人工恢复**（`f532e903af70`），无需另开任务 |
| C6 | **沿用既有 Git 模式**：远端克隆提交到 `feat/friction-threshold-mvp`，开 Draft PR，不合并 |

审查通过。按 DEV-001 → DEV-005 顺序实施。
