# MOT-005 实施报告：自由落体与竖直上抛

- **任务：** MOT-005 Coding Agent Implementation Task Card
- **规格：** Definition v1.0 + Definition Test Set v1.0
- **基线：** `main @ 77d3d1cfc818ad2d549d88384d7da085401bab02`
- **开发分支：** `feat/mot-005-free-fall-vertical-throw`
- **报告状态：** 实现与验证完成，待独立代码审查

---

## 1. 授权与规格状态说明

本任务卡当前状态为：

> **Blocked: Pending Independent Reviewer Sign-off**

仓库中的 `docs/reviews/MOT-005-definition-review.md` 明确写明：

- 审查类型：AI 规格审查（非独立人工签核）
- 独立 Reviewer 签核：ready
- Coding Agent 授权：授予
- Ready for Coding Agent：当前不得标记

上述表述与任务卡的 Blocked 状态存在冲突。项目负责人已于 2026-12-13 明确书面确认：

> 在独立 Reviewer 未签核的情况下授权开发，并说明该偏离任务卡的风险。

因此本次实现按“项目负责人书面授权”继续，但**不把 MOT-005 标记为 ready 或 implemented**。PR 保持 Draft，等待独立 Reviewer 审查。

**风险：** 当前只有 AI 规格审查，缺少独立 Reviewer 签核；若后续审查发现物理口径、事件语义或数值边界缺陷，本次实现可能需要返工。

---

## 2. 实际完成内容

- 建立独立 `src/motion-vertical/` 领域模块，不复用 MOT-004 的任意恒加速度配置。
- 实现自由落体与竖直上抛两种场景，`a(t)=-g` 固定向下。
- 自动计算地面终止时间 `T`，不向学生暴露 `T` 编辑。
- 实现五类事件：释放、抛出、最高点、返回初始高度、到达地面。
- 实现返回初始高度与地面到达同刻时的双事件语义与 UI 单终止节点合并。
- 实现统一时间快照、播放控制、地面精确终止与无反弹。
- 实现 Canvas 竖直场景、速度箭头、始终向下的加速度箭头、初始位置/最高点标记。
- 实现四角 HUD，左上角仅显示当前时间。
- 实现 y-t、v-t、a-t 三图与统一时间游标。
- 实现参数编辑器、场景切换、非法输入保留最近有效配置、有效更新归零并暂停。
- 实现规范运动过程说明与中文事件表达。
- 增加 V01–V16 标准案例测试、边界测试、集成测试与两组真实浏览器 E2E。

---

## 3. 新增与修改文件

### 新增实现

```text
src/motion-vertical/types.ts
src/motion-vertical/numeric.ts
src/motion-vertical/config.ts
src/motion-vertical/solver.ts
src/motion-vertical/events.ts
src/motion-vertical/frames.ts
src/motion-vertical/playback.ts
src/motion-vertical/notation.ts
src/motion-vertical/parameterEditor.ts
src/motion-vertical/parameterControls.ts
src/motion-vertical/teachingViewModel.ts
src/motion-vertical/solutionRenderer.ts
src/motion-vertical/chartRenderer.ts
src/motion-vertical/renderer.ts
src/motion-vertical/casePage.ts
src/motion-vertical/main.ts
free-fall-vertical-throw.html
```

### 新增测试

```text
tests/motionVertical.test.ts
tests/motionVerticalEvents.test.ts
tests/motionVerticalIntegration.test.ts
tests/e2e/motionVerticalWorkbench.spec.mjs
tests/e2e/motionVerticalBoundary.spec.mjs
```

### 文档与资产

```text
docs/product/interactive-unit-registry.md
docs/domain/physics-mechanism-map.md
reports/motion-vertical/MOT-005-report.md
reports/motion-vertical/screenshots/MOT-005-workbench.png
reports/motion-vertical/screenshots/MOT-005-boundary.png
reports/motion-vertical/screenshots/MOT-005-default-upward.png
reports/motion-vertical/screenshots/MOT-005-at-top.png
reports/motion-vertical/screenshots/MOT-005-at-ground.png
```

---

## 4. 物理模型实现说明

统一取竖直向上为正方向：

```text
y(t) = y0 + v0*t - 0.5*g*t²
v(t) = v0 - g*t
a(t) = -g
```

### 4.1 自由落体

```text
v0 = 0
y0 > y_ground
T = sqrt(2*(y0-y_ground)/g)
```

自由落体模式不渲染可编辑的 `v0` 输入，只显示固定值 `v0=0`。

### 4.2 竖直上抛

```text
v0 > 0
y0 >= y_ground
t_top = v0/g
y_top = y0 + v0²/(2g)
T = (v0 + sqrt(v0² + 2g(y0-y_ground)))/g
t_return = 2v0/g
```

`T` 由模型自动计算，不作为外部参数。

### 4.3 事件

- `RELEASE`：自由落体 `t=0` 开始。
- `THROW`：竖直上抛 `t=0` 开始。
- `MAX_HEIGHT`：`v(t)=0`，`a(t)=-g` 仍向下。
- `RETURN_TO_INITIAL_HEIGHT`：仅 `t>0` 的下降侧再次经过 `y0`。
- `GROUND_IMPACT`：仅发生在终止时刻 `T`。

当 `y0=y_ground` 时，`t_return=T`：

- 领域事件保留 `RETURN_TO_INITIAL_HEIGHT` 与 `GROUND_IMPACT` 两个语义。
- UI 合并显示为“返回初始高度并到达地面”的单一终止节点。
- 不产生两个冲突的终止状态或重复地面动作。

### 4.4 数值稳定性

- 所有输入和中间结果检查有限性。
- 地面终止时间计算后回代校验 `y(T)=y_ground`。
- 使用尺度感知时间/数值容差，不使用固定绝对 epsilon 删除 V06 的极短事件。
- `frameAt` 将时间钳制在 `[0,T]`。
- 播放 `tick` 到达 `T` 立即停止，不继续积分或产生地面以下有效帧。

---

## 5. MOT-004 复用情况

复用以下设计模式：

- 解析状态计算与统一时间快照。
- `frames.ts` 的采样帧 + 精确事件帧插入。
- `playback.ts` 的播放、暂停、步进、事件定位和终点钳制。
- `casePage.ts` 的单一 render 管线。
- `chartRenderer.ts` 的三图共享时间游标。
- `renderer.ts` 的固定视觉尺寸与 Canvas 场景。
- `solutionRenderer.ts` 的规范解题结构。
- `teachingViewModel.ts` 的教学 ViewModel。
- `src/friction/mathRenderer.ts` 的 KaTeX 安全渲染入口。

没有复用 MOT-004 的 `Motion1DConfig`，因为其允许任意加速度和任意终止时间，与 MOT-005 的场景约束冲突。

---

## 6. V01–V16 测试结果

测试文件：

- `tests/motionVertical.test.ts`
- `tests/motionVerticalEvents.test.ts`
- `tests/motionVerticalIntegration.test.ts`

| 案例 | 覆盖内容 | 结果 |
|---|---|---|
| V01 | 20 m 自由落体，T=2 s，终速 -20 m/s | PASS |
| V02 | 非整数终止时间与解析精度 | PASS |
| V03 | 地面起抛，最高点、返回与落地同刻 | PASS |
| V04 | 非地面起抛，返回与落地不同时 | PASS |
| V05 | 非零地面高度场景 | PASS |
| V06 | 极小初速度，事件未被 epsilon 删除 | PASS |
| V07 | 自由落体 y0=y_ground 拒绝 | PASS |
| V08 | 竖直上抛 v0=0 拒绝 | PASS |
| V09 | g=0、g<0、NaN、Infinity 拒绝 | PASS |
| V10 | y0<y_ground 拒绝 | PASS |
| V11 | 自由落体非零 v0 拒绝 | PASS |
| V12 | 竖直上抛负 v0 拒绝 | PASS |
| V13 | 上升/最高点/下降/返回阶段与方向一致 | PASS |
| V14 | 播放精确终止于 T，无反弹帧 | PASS |
| V15 | 非法参数更新保留有效配置 | PASS |
| V16 | 有效更新重新计算 T，游标归零暂停 | PASS |

MOT-005 专项测试：

```text
32 tests
32 pass
0 fail
```

完整仓库回归：

```text
362 tests
362 pass
0 fail
```

---

## 7. 质量门禁与 E2E 结果

实际执行命令与结果：

```text
npm run validate:task-specs   # PASS；24 valid，2 个负向样本被拒绝
npm run typecheck             # PASS
npm test                      # 362/362 PASS
npm run build                 # PASS
git diff --check              # PASS（无输出）
```

真实浏览器 E2E：

```text
node tests/e2e/motionVerticalWorkbench.spec.mjs
29/29 checks passed

node tests/e2e/motionVerticalBoundary.spec.mjs
11/11 checks passed
```

E2E 覆盖：

- 自由落体完整播放。
- 竖直上抛完整播放。
- 最高点速度为零、加速度向下。
- 三图与动画时间同步。
- 返回初始高度事件。
- 返回与落地事件重合。
- 地面精确终止。
- 非法参数更新。
- 有效参数更新。
- 极小时间场景。
- 可见文本不暴露内部英文事件 ID。
- 浏览器无未忽略脚本错误。

---

## 8. 与 Definition 的偏差及原因

### 8.1 独立 Reviewer 签核缺失

- Definition 要求独立 Reviewer 签核后才可开发。
- 当前只有 AI 规格审查。
- 项目负责人已书面授权继续开发。
- 本报告与 PR 明确记录该偏离和返工风险。
- 不将 MOT-005 标记为 `ready` 或 `implemented`。

### 8.2 场景切换的自动参数调整

Definition 未规定切换场景时如何处理不兼容的旧参数。实现采用：

- 切换为自由落体：`v0` 强制为 `0`；若 `y0 <= y_ground`，将 `y0` 调整为 `y_ground + 20 m`。
- 切换为竖直上抛：若旧 `v0 <= 0`，恢复为 `20 m/s`。

该行为会在反馈区显示说明，不静默裁剪。若 Reviewer 认为应拒绝切换或要求用户先手动修正参数，可在后续修订。

### 8.3 未修改 Definition 状态

Definition 文档仍保留“待独立 Reviewer 签核”和“尚未授权开发”的原始状态，未由 Coding Agent 自行改写。注册表仅标记为 `in_progress`。

---

## 9. 已知问题与风险

1. **独立规格签核缺失**：最大风险；后续审查可能导致模型、事件或 UI 返工。
2. **无独立视觉验收**：已人工检查默认上抛与自由落体截图，但没有视觉回归基线。
3. **未做移动端/性能专项测试**：E2E 使用 1360px 桌面视口。
4. **场景切换自动调整参数**：属于实现决策，需 Reviewer 确认。
5. **曲线事件线同刻去重**：同一时刻只画一条竖线，但事件语义与 UI 合并文案仍保留。
6. **未新增 index 导航入口**：当前注册表是主要页面登记方式；如需首页导航，可另行补充。

---

## 10. Reviewer 交接重点

建议独立 Reviewer 重点复核：

- V03、V04、V06、V14 的边界行为。
- `y0=y_ground` 时返回与地面同刻的双事件语义。
- 地面终止时间正根选择与回代校验。
- 尺度感知容差是否覆盖极小时间场景。
- 最高点 `v=0` 但 `a=-g` 的 HUD、Canvas、说明一致性。
- 场景切换自动调整参数是否可接受。
- 是否存在 Definition 未覆盖但被实现引入的隐性契约。

---

## 11. PR 与 Commit

- PR：https://github.com/K-cristina/physics-visualizer/pull/63
- Commit SHA：`a6f0b8d3780a8814dbd4e35757bb36447b1391b2`
- 报告提交：`ebda94cfdc050f0f790cbef897eea91be22ee0a6`
- 分支：`feat/mot-005-free-fall-vertical-throw`
- 合并状态：不合并，保持 Draft，等待独立审查


---

## 12. 视觉反馈修订（2026-12-13）

根据用户反馈完成第二轮视觉修订：

- A 区动画重新规划为固定安全区布局：
  - 物体高度标签固定在物体左侧。
  - 速度/加速度箭头只保留 `v`、`a` 方向标识。
  - 移除 Canvas 内重复的“当前事件”长文本，当前事件保留在 E 区与红色事件环。
- 参数编辑器变量与单位全部改为 KaTeX：
  - `y_0`、`y_{ground}`、`g`、`v_0`。
  - `m`、`m/s`、`m/s^2`。
  - 派生量 `T`、`v(T)`、`t_{top}`、`y_{top}`、`t_{return}` 同样使用 KaTeX。
- 派生量网格改为两列布局，避免数值挤压换行。

### 12.1 第二轮补充修订：移除 Canvas 内重复读数面板

用户在 13:53 反馈：四角 HUD 已显示速度与加速度，中央动画区不应重复出现同类数值。据此删除 `renderer.ts` 中的 `drawReadoutPanel`：

- 移除 Canvas 右侧中部的“速度 `v≈… m/s` / 加速度 `a=-g≈… m/s²`”浮动面板。
- 速度、加速度数值统一由四角 HUD 承担：右上角显示 `y`、`v`，右下角显示 `a` 与当前阶段。
- Canvas 内仅保留 `v`、`a` 箭头方向标识（不含数值），避免与 HUD 语义重复。
- 物体高度标签 `y≈…` 属于物体位置标注，与本轮诉求（速度、加速度）不同域，暂予保留；如需彻底去除数值、仅由 HUD 承载，可再行调整。
- 同步重拍 `MOT-005-default-upward.png`、`MOT-005-at-top.png`、`MOT-005-at-ground.png` 三张截图。

- 复验结果：
  - 主工作台 E2E **29/29 PASS**。
  - 边界 E2E **11/11 PASS**。
  - 全量测试 **362/362 PASS**。
  - `validate:task-specs`、`typecheck`、`build`、`git diff --check` 全部 PASS。

### 12.2 第三轮补充修订：Canvas 彻底去数值，成为纯几何示意图

用户确认“按数值只留在 HUD 的标准修改 Canvas”，并就坐标轴是否应一并删除提出疑问。结论：**违反该标准的是轴上的刻度数字，不是轴线本身**，因此保留轴线与方向箭头作为高度参照，删除全部数值文本。

`renderer.ts` 变更：

- 删除物体左侧的 `y≈… m` 高度标注（此前与右上角 HUD 的 `y` 重复）。
- 删除纵轴 5 组刻度数字（`16.2 m`、`10.0 m`、`3.80 m` 等）与对应刻度短线。
- 删除 `v=0` 文本。最高点处不再绘制速度箭头，也不再标注 `v=0`，“箭头消失但加速度箭头仍在”本身即为瞬时静止的教学表达，数值由 HUD 与阶段文案承担。
- 保留：纵轴线 + 向上方向箭头、`y 正方向 ↑`、地面横线与 `地面` 标注、`初始位置` 与 `最高点` 虚线标注、物体、`v`/`a` 箭头字母标识、事件红框。
- 修正 `地面` 标注位置：原先绘制在 `groundY + 30`，被左下角 HUD 面板遮挡；改到 `groundY - 12`（地面线上方），恢复可见。
- 清理因此失效的 `sig` 导入与 `TICK_FONT_PX` 常量。

坐标轴保留的判断依据：竖直运动的语义是“位置相对参考系的变化”，轴线提供竖直参考与正方向，删掉后 Canvas 只剩物体在空白中上下移动，失去高度参照；而轴线本身不含任何数值，不违反“数值只留在 HUD”。

- 复验结果（同上）：主工作台 E2E **29/29**、边界 E2E **11/11**、全量 **362/362**、`validate:task-specs` / `typecheck` / `build` 全部 PASS。5 张截图重拍。

---

## 13. 合并决定（2026-12-13 14:18）

- **决策人：** 项目负责人
- **指令原文：** “push 到远端并 merge”
- **事实状态：** 独立 Reviewer 始终未签核。MOT-005 Definition 与正式任务卡均要求 `Ready for Coding Agent` 前置独立签核，本 PR 全程处于该偏离之下。
- **授权链条：** 项目负责人于本轮开发开始时已书面“同意”在未签核情况下授权开发并接受返工风险（见第 8 节）；本次合并指令是该授权的延续，构成对合并门禁的显式跳过。
- **风险确认：** 合并后 MOT-005 进入 `main`，但未经过独立规格复核。若 Reviewer 后续提出模型语义或边界处理异议，需要以新的修复 PR 返工，无法通过“未合并”回退。
- **本报告的处理：** 保留全部偏离记录，不修改第 8、9、10 节结论；本节点仅追加合并事实，供后续审计追溯。

### 13.1 合并前状态

| 项 | 值 |
|---|---|
| PR | #63 `feat/mot-005-free-fall-vertical-throw` → `main` |
| 合并前 head | `632da6c489ed1f1280370f948b28be5b77083db5` |
| head tree | `85bf40cdf7f2879fc3dc947a8303fde788b29094` |
| 合并前状态 | OPEN / Draft / MERGEABLE / mergeState CLEAN |
| CI | `quality-gate` pass |
| 全量测试 | 362/362 PASS |
| E2E | 主工作台 29/29、边界 11/11 |
