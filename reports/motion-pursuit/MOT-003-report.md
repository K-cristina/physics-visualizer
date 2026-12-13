# MOT-003 追及与相遇实施与验证报告

## 1. 交付标识

- Repository：`K-cristina/physics-visualizer`
- Working branch：`feat/mot-003-pursuit-meeting`
- Base：`main`
- Task card baseline：`408d5138eda9ad299b769bcf7e3c03317bda1c44`（PR #57 合并后的 friction/slider-plank 最终代码）
- Actual branch point / latest main：`bd7eac24890c50ba3a0ff93710cd8d2b4237678d`（PR #58 合入 MOT-003 定义与任务卡）
- Implementation HEAD：`408ed642c489cc76aecec7554c7a9ff4068b41e7`
- PR：https://github.com/K-cristina/physics-visualizer/pull/59 ，Draft / Open，保持打开等待独立 Reviewer 与产品负责人审查，未合并
- Task card status：`ready`；交互单元注册表中本单元状态更新为 `in_progress`，待审查后再决定是否改为 implemented

## 2. 基线说明

任务卡 pinned baseline 为 `408d513`，实际从远端最新 `main` `bd7eac2` 创建分支。两者差异仅为 3 个文档/规格文件：

```text
docs/physics-units/MOT-003-pursuit-meeting.md
docs/product/interactive-unit-registry.md
specs/tasks/MOT-003-pursuit-meeting.json
```

没有运行时代码、测试 Golden 或依赖清单变化，因此实现仍满足任务卡的物理与仓库边界。

任务卡 `approval.notes` 中出现“授权合入 main”的描述，但 `constraints` 同时明确要求“Coding Agent 仅在独立工作分支开发并提交独立 PR；不得写 main、合并 PR”。本次按更严格的约束执行：只推送分支并创建 Draft PR，不合并。

## 3. 物理模型与事件语义

实现采用一维双独立质点、恒加速度解析模型。对 `i ∈ {A, B}`，以 `τ = t - t0`：

```text
x_i(t) = x_i0 + v_i0 τ + (1/2) a_i τ²
v_i(t) = v_i0 + a_i τ
a_i(t) = a_i
```

相对量统一按 B 相对 A 定义，不混用符号：

```text
r  = x_B - x_A
v_r = v_B - v_A
a_r = a_B - a_A
d  = |r|
```

事件语义：

- `MEETING`：`r(t)=0` 且 `t ∈ [t0,t1]`。处理无根、单根/重根、双根、区间外根、端点根和初始重合；同一时刻只生成一个事件；端点根保留并标记边界。
- `RELATIVE_VELOCITY_ZERO`：`v_r(t)=0` 且 `a_r≠0` 时生成离散事件；它表示瞬时同速，不等价于相遇。若 `v_r≡0` 且 `r≠0`，标记为 `CONSTANT_SEPARATION`；若 `v_r≡0` 且 `r≡0`，标记为 `CONTINUOUS_COINCIDENCE`，不生成无限离散事件。
- `DISTANCE_MINIMUM` / `DISTANCE_MAXIMUM`：非相遇点用 `v_r=0` 候选并按解析符号判定极大/极小；相遇点即使 `v_r≠0` 也识别为距离局部最小值；相切式相遇（`r=0, v_r=0, a_r≠0`）的相遇与极小事件通过 `relatedEventIds` 关联，不渲染成两个不同时间点。
- 所有根先按解析域求出，再按闭区间过滤；端点容差规范化、根去重和时间比较集中在 `src/motion-pursuit/numeric.ts`，不在各模块散落魔法 epsilon。
- 事件时刻是精确可定位时间，不依赖最近采样帧；展示帧仅用于绘制。

## 4. 实现范围

新增独立案例模块 `src/motion-pursuit/`，未修改既有生产求解器或通用引擎：

- `types.ts`：独立案例 ID、配置、状态、事件、持续状态、帧、结果、snapshot、ViewModel 与参数编辑器类型。
- `numeric.ts`：集中数值容差、根规范化、排序去重。
- `config.ts`：默认工程验收配置、参数范围、配置校验与不可变更新；页面明确标注“工程验收预览（非产品默认案例）”。
- `solver.ts`：单体与相对运动解析状态、派生量计算。
- `events.ts`：相遇、同速、距离极值、端点、重根、持续状态和事件关联。
- `frames.ts`：解析采样帧与结果摘要；事件帧可按精确时刻定位。
- `playback.ts`：播放/暂停/重置/倍速/时间轴定位/单步/事件跳转/时间推进。
- `teachingViewModel.ts`：唯一教学 ViewModel，所有展示通道共用。
- `notation.ts`：标准物理量符号、SI 单位、三位有效数字和中文事件标签。
- `parameterEditor.ts`：双模式共享配置状态、不可变更新、校验、重新计算与变化反馈。
- `parameterControls.ts`：精确输入与滑块控件渲染及 HTML 转义。
- `renderer.ts`：一维场景 Canvas，绘制 A/B、数轴、实际距离线段与当前中文事件标签。
- `chartRenderer.ts`：相对位置 `r(t)` 与实际距离 `d(t)` 双图，标题/图例/事件标签分层，避免重叠。
- `solutionRenderer.ts`：规范解题说明，公式经现有白名单 KaTeX 安全渲染入口输出。
- `casePage.ts` / `main.ts`：页面装配、唯一 render 管线、参数交互和动画循环。

新增页面 `motion-pursuit.html`，包含 A 场景、B 实时读数、D 相对量图表、E 规范解题过程，以及参数编辑器面板。C 事件列表区已在后续视觉修订中移除，当前事件改在 E 区单行呈现。

## 5. MOT-003-STD-001 标准案例覆盖

`tests/motionPursuit.test.ts` 以独立手算/解析预期覆盖 10 个标准案例，并额外验证精确事件帧和相遇—极小事件关联。

| ID | 关键预期 | 实现结果 |
| --- | --- | --- |
| TEST-01 | 恒定间距 5，无相遇，持续 `CONSTANT_SEPARATION` | 通过；无离散同速事件 |
| TEST-02 | 一次相遇 `t=5`，相遇时 `v_r=-2`，距离局部最小 | 通过 |
| TEST-03 | 一次相遇 `t=2.5`，`v_r=-4` 仍识别零距离极小 | 通过 |
| TEST-04 | `t=2` 同速且 `r=d=14`，非相遇点距离极大 | 通过；无相遇 |
| TEST-05 | `t=1` 相切式相遇，同速与极小关联 | 通过；通过 `relatedEventIds` 关联 |
| TEST-06 | `t=1` 与 `t=3` 两次独立相遇，中间 `r<0` | 通过；事件无重复 |
| TEST-07 | `t=0` 初始重合一次，随后分离 | 通过；仅一个端点事件 |
| TEST-08 | 全区间持续重合，无无限事件 | 通过；标记 `CONTINUOUS_COINCIDENCE` |
| TEST-09 | `v_r>0` 全区间，无同速/相遇事件 | 通过 |
| TEST-10 | 右端点 `t=4` 相遇必须保留 | 通过；标记边界相遇 |

## 6. 参数编辑器与一致性设计

- 精确输入模式提供 8 个可编辑量：`x_A0, v_A0, a_A, x_B0, v_B0, a_B, t0, t1`；条件滑块使用同一组键。
- 两种模式共享 `MotionPursuitConfig`、校验函数和 `generateMotionPursuitResult()`，不存在第二套物理计算。
- `r, v_r, a_r, d` 和事件结果为只读派生量，不生成可编辑输入框。
- 滑块范围、步长和默认值来自 `DEFAULT_MOTION_PURSUIT_RANGES`，未散落硬编码；支持有符号输入、有限数值校验和 `t1 > t0`。
- 非法输入显示具体校验错误并保留最近一次有效配置，不污染场景/HUD/图表。
- 参数变化反馈展示变化前后初始有符号间距、相遇时刻与距离极值，使用确定性计算，不引入自然语言模型。
- 页面使用 `requestAnimationFrame` 驱动播放时间推进；每次 render 只取一次 snapshot 并派生一个 ViewModel。参数输入重绘通过 `setTimeout(..., 0)` 延后，避免浏览器 blur/focus 期间移除正在交互的节点。

## 7. 测试覆盖

新增 32 项单元测试：

- `tests/motionPursuit.test.ts`：12 项（10 个标准案例 + 精确事件帧 + 相遇/极小关联）
- `tests/motionPursuitEvents.test.ts`：7 项（非相遇极大、相切关联、两次相遇、端点根、持续状态、区间外同速、同刻去重）
- `tests/motionPursuitParameters.test.ts`：5 项（双模式共享键、范围元数据、同参一致、派生量不可写、更新后解析状态）
- `tests/motionPursuitParameterBoundaries.test.ts`：5 项（正负/零值、越界、非有限输入、非法时间区间、滑块范围步长与回滚）
- `tests/motionPursuitRecompute.test.ts`：3 项（两种模式通过同一工厂重算、时间区间同步、模式切换一致）

新增 3 组真实浏览器 E2E：

- `tests/e2e/motionPursuitWorkbench.spec.mjs`：14/14 通过。覆盖预览标签、中文事件名、8 个精确输入、HUD 标准记号与 `r/d`、题干 KaTeX、C 区移除、Canvas 字号、左上 HUD 仅显示时间且无重复文本、当前事件中文显示、首次相遇跳转、图表分层不重叠、播放推进与图表同步、无未忽略脚本错误。
- `tests/e2e/motionPursuitParameters.spec.mjs`：10/10 通过。覆盖滑块范围、参数重算、变化反馈、精确输入与滑块一致性、越界提示、非法输入不污染有效配置、派生量只读、非法时间区间回滚。
- `tests/e2e/motionPursuitSynchronization.spec.mjs`：6/6 通过。覆盖参数变化后初始时刻同步、播放同步、时间轴定位同步、事件定位同步。

浏览器脚本使用环境已缓存的 `playwright-core`，以临时 symlink 方式挂到 `node_modules`；不提交该 symlink，不修改依赖清单。静态页面地址为 `http://127.0.0.1:8765/motion-pursuit.html`。

## 8. 实际执行命令与结果

所有命令在 `/tmp/pv-p2-001` 实际执行；推送前复跑 E2E 结果与实现提交时的结果一致。

| 命令 | 退出码 | 结果摘要 |
| --- | ---: | --- |
| `npm ci` | 0 | added 14 packages, found 0 vulnerabilities |
| `npm run validate:task-specs` | 0 | Task Schema valid；24 valid；2 negative rejected；PASS |
| `npm run typecheck` | 0 | `tsc -p tsconfig.json` PASS |
| `npm test` | 0 | 304 tests / 304 pass / 0 fail |
| `npm run build` | 0 | `tsc -p tsconfig.build.json` 与 KaTeX 资源复制 PASS |
| `git diff --check` | 0 | 无空白错误 |
| `git diff --exit-code bd7eac2..HEAD -- tests/golden/PHYS-001-baseline.json` | 0 | Golden 无变化 |
| `git diff --exit-code bd7eac2..HEAD -- src/friction/` | 0 | friction 源码无变化 |
| `git diff --exit-code bd7eac2..HEAD -- src/slider-plank/` | 0 | slider-plank 源码无变化 |
| `git diff --exit-code bd7eac2..HEAD -- package.json package-lock.json` | 0 | 依赖清单无变化 |
| `MOTION_PURSUIT_E2E_SHOT_DIR=... node tests/e2e/motionPursuitWorkbench.spec.mjs` | 0 | 14/14 browser checks passed |
| `MOTION_PURSUIT_E2E_SHOT_DIR=... node tests/e2e/motionPursuitParameters.spec.mjs` | 0 | 10/10 browser checks passed |
| `MOTION_PURSUIT_E2E_SHOT_DIR=... node tests/e2e/motionPursuitSynchronization.spec.mjs` | 0 | 6/6 browser checks passed |

## 9. 截图

- `reports/motion-pursuit/screenshots/MOT-003-workbench.png`
- `reports/motion-pursuit/screenshots/MOT-003-parameters.png`
- `reports/motion-pursuit/screenshots/MOT-003-synchronization.png`

## 10. 已知限制与产品验证边界

- 本轮是工程验收，不代表学习价值验证完成。真实高中错题与标准解题表达仍需产品负责人提供并审查。
- 首屏默认案例、默认展示时长尚未由产品负责人确认；当前 `createMotionPursuitConfig()` 的默认值服务工程预览，页面已明确标注“工程验收预览（非产品默认案例）”，不得视为产品决策。
- 模型限定为一维两个独立质点、恒加速度；不含碰撞后动力学、二维运动、三体及以上、阻力、变质量、分段或任意时间函数加速度。
- 不接入 OCR、LLM、外部 CAS，不新增运行时依赖；参数变化反馈是确定性因果说明，不是个性化导师。
- PR 保持 Draft/Open，未合并；未启动 MVP-C / MVP-D 或任何通用多物体引擎重构。

## 11. Reviewer 交接说明

建议重点审查：

1. 事件语义是否严格区分“相遇”“同速”“距离极值”，尤其是 `v_r≠0` 的相遇点仍报告距离极小。
2. 端点根、重根、持续重合/恒定间距是否无重复或无限离散事件。
3. 参数编辑器两种模式是否真正共享同一配置、校验、solver 和 ViewModel，派生量是否只读。
4. 非法输入是否被拒绝且不污染最近一次有效配置；`t1 > t0` 与有限数值校验是否完整。
5. 参数变化或时间推进后，场景、HUD、图表、当前事件行和解题说明是否始终来自同一 snapshot/ViewModel。
6. Golden、摩擦案例、滑块—滑板案例和依赖清单是否保持无回归。

本报告绑定实现提交 `408ed642c489cc76aecec7554c7a9ff4068b41e7`；PR head 后续包含报告提交，以 GitHub PR 页面显示为准。

## 12. 用户视觉反馈修订（2026-12-13）

用户反馈：

> 左上角 HUD 底下还是有文字，预期没有；中央动画区的字号跟 E 区一致，现在太小了，看不清；题目和 C 区域内容和 HUD 重合，可以不要。

定位与修复：

- 根因是 `renderer.ts` 在 Canvas 左上角 `(20,26/46/66)` 额外绘制了 `有符号相对位置 r`、`相对速度 v_r` 和 `当前事件`，正好位于左上 HUD 之下；同时 `casePage.ts` 的左上 HUD 又输出一行“当前事件”，与 C 区事件列表重复。
- 删除 Canvas 中这组重复文本，并移除 `drawMotionPursuitScene()` 的 `currentEventTypes` 参数；左上 HUD 现在只显示 `t`，事件只在 C 区与解题说明中出现。
- 中央动画区字号由 Canvas 内部 `11px / 12px` 提升到 `16px`，按当前显示缩放后与 E 区 `12px` 可读尺寸一致；物体方块由 `18px` 提升到 `22px`，标签和刻度均按文本宽度居中，避免错位。
- HUD 字号由 `10px` 提升到 `12px`，背景透明度提高，保持四角低干扰且不遮挡中央区域。
- 浏览器 E2E 增加“左上 HUD 仅显示时间，不重复题目、事件或相对量文本”检查，并将“相遇帧 HUD 与解题说明”调整为“事件列表与解题说明”。

修订后复跑结果：`npm run typecheck` PASS、`npm test` **304/304**、`npm run build` PASS、主工作台 E2E **12/12**、参数编辑器 E2E **10/10**、同步 E2E **6/6**。截图 `MOT-003-workbench.png`、`MOT-003-parameters.png`、`MOT-003-synchronization.png` 已用最新结果覆盖。

## 13. 第二轮视觉与表达修订（2026-12-13）

用户反馈：

> 左上角 hud 底下还是有文字，预期没有；中央动画区的字号跟 e 区一致，现在太小了，看不清；题目未按 latex 格式显示；c 区域内容和 hud 重合，c 区可以不要。

本轮处理：

- **左上 HUD 清洁**：确认当前源码中左上 HUD 已只输出 `t`；浏览器标签页仍显示旧的“当前事件：无离散事件”是缓存的旧脚本。保持 `hud-corner--tl` 单时间段，并增加 E2E 断言禁止出现“当前事件 / 相对位置 / 相对速度 / 实际距离”等重复文本。
- **Canvas 字号放大**：`renderer.ts` 内部字号由上一轮 `16px / 16px` 提升到刻度 `20px`、物体标签与实际距离 `22px`；物体方块由 `22px` 提升到 `30px`，刻度标签下移以避免与方块重叠。页面缩放后可读尺寸约 `14px`，与 E 区正文一致且明显更清晰。Canvas 通过 `data-scene-font-px` 暴露字号供 E2E 校验。
- **题干 KaTeX**：顶部题干改为 `#motionProblemStatement`，由 `casePage.ts` 调用统一 KaTeX 安全入口渲染 `r=x_B-x_A` 与 `d=|r|`；E2E 断言至少两处 `.katex`。
- **移除 C 区**：删除 `#channelC` 与 `#motionEvents` 的 DOM、渲染和事件监听；事件时刻仍由 E 区步骤 2/3/4 与图表事件标记呈现，当前事件在 E 区新增 `#motionCurrentEvent` 单行显示。时间轴 marker 和“跳到首次相遇”按钮仍可精确定位。
- **测试适配**：三组 E2E 分别从事件列表读取改为从 E 区解题文本 / 当前事件行读取；同步测试的事件定位断言改为检查 `#motionCurrentEvent` 中的中文事件名。
- **保留旧行为**：事件语义、参数双模式和单一 ViewModel 均不变；未修改 `src/friction/**`、`src/slider-plank/**`、Golden 或依赖清单。

本轮复跑结果：`npm run typecheck` PASS、`npm run build` PASS、`npm run validate:task-specs` PASS、`npm test` **304/304**、`git diff --check` PASS；真实浏览器 E2E 主工作台 **14/14**、参数编辑器 **10/10**、同步 **6/6** 全部通过。三张截图已覆盖为最新版本。请刷新预览标签页以加载新脚本。
