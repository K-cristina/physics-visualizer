# FRICTION-P0-REVIEW-FIX — PR #9 审查修复报告

## 0. 基本信息

| 项 | 内容 |
|---|---|
| 任务 | PR #9 审查修复（FRICTION-P0-REVIEW-FIX） |
| 分支 | `feat/friction-threshold-mvp`（PR #9 原分支，不新建） |
| PR | https://github.com/K-cristina/physics-visualizer/pull/9 |
| 基线 head | `72125d71ef953129649b0c28753003b42a2a5a5f` |
| 目标 | 修复 P0 边界问题、补自动化测试与页面验收证据 |
| 约束 | 不改变已通过审查的物理模型与独立案例架构 |

---

## 1. 修改文件清单

| 文件 | 改动 |
|---|---|
| `src/friction/config.ts` | FIX-001：`startTime` 固定为 0 并显式校验拒绝其他值 |
| `src/friction/playback.ts` | FIX-002：`step()` 改为基于当前帧索引的单帧前进/后退，移除时间网格二次取整与无用的 `dt` 字段 |
| `src/friction/renderer.ts` | FIX-003：整帧统一力箭头比例尺；FIX-004：移除场景竖线，改为明确的时间轴事件文字注记 + 跟随物体的事件位置高亮 |
| `tests/frictionThreshold.test.ts` | FIX-005：新增 11 项测试（F7-1～F7-11），不删除、不弱化原有测试 |
| `reports/friction/FRICTION-P0-REVIEW-FIX-report.md` | 本报告（新增） |

未修改：`src/model/`、`src/render/`、`tests/golden/`、`index.html`、任何既有源码/配置/依赖；未新增外部依赖；未新增 P1 曲线功能；未重构播放框架；未修改物理公式。

---

## 2. 每项 FIX 实现说明

### FIX-001 时间范围约束
`validateFrictionConfig()` 原有校验只保证 `startTime` 为有限数，且允许非零值；而拉取力 `F(t)=k·t` 与解析解均以时间原点 0 为基准。现改为：
- 显式拒绝 `startTime !== 0`（`本案例固定起始时间为 0 s`）；
- `initialPosition`、`initialVelocity` 继续固定为 0（原有约束保留）；
- 不扩展非零起始时间支持。

### FIX-002 单步播放定义
原 `step()` 先做 `Math.round(time / dt) * dt` 再 `±dt`。精确事件帧 `tc=1.96` 不在 `1/60` 网格上（1.96×60=117.6），跳转事件后会被重新对齐到网格并跳过事件帧。现改为：
- `currentIndex = frameIndexAtCase(result, time)`；
- `targetIndex = clamp(currentIndex + direction, 0, frames.length - 1)`；
- `time = frames[targetIndex].time`。

每次单步的帧索引变化恒为 ±1（边界钳制除外），不做时间网格二次取整。

### FIX-003 力箭头统一比例尺
原 `makeArrow()` 对每个箭头单独做 `min(1, maxArrowPx / raw)` 截断，破坏力的大小关系。现改为：
- 新增导出 `computeFrameForceScale(frame, cfg)`：取该帧四个力的最大幅值，`scale = min(forceScale, maxArrowPx / maxPower)`；
- 同一帧所有箭头共用该系数，长度比恒等于幅值比；
- 保证 9.8N > 3.92N、12N > 9.8N，且临界前后摩擦力长度反映 3.92N → 2.94N 跳变。

### FIX-004 临界事件视觉表达
原实现在场景 `x=0` 处画红色虚线竖线并标注 `SLIP_START @ 1.960 s`，容易被误读为独立空间障碍（且恰与 `tc` 时刻物体位置 `x=0` 重合）。现改为：
- 场景内不再画竖线；改为左上角文字注记，导出 `frictionEventAnnotation()` 生成文案，明确「时间轴事件 / 时间刻度、不是空间障碍、物体位置见蓝色圆点」；
- 保留事件时间显示；
- 当 `frame.isEventBoundary` 时，在物体实际位置画一圈高亮并标注「事件发生位置」——该标记跟随物体，不固定在任何 `x` 坐标。

### FIX-005 边界测试
新增 11 项测试（见下节）。均不修改、不删除、不弱化既有测试。

### FIX-006 端到端页面检查
已具备浏览器验证能力：使用本机 Google Chrome（Playwright `channel: chrome`，headless）加载本地生产构建产物 `dist/friction/main.js`，实测 22 项检查全部通过。详见第 6 节。

---

## 3. 新增测试与通过数量

| 测试 | 覆盖 |
|---|---|
| F7-1 | `startTime`/初位置/初速度固定为 0；非法时间范围与初始状态被拒绝 |
| F7-2 | 初始状态连续单步前进，每次索引 +1 |
| F7-3 | 临界点之前单步进入精确事件帧 |
| F7-4 | 跳转临界事件后单步只前进一帧（1.96 → 118/60） |
| F7-5 | 临界点之后单步与反向单步均恰好一帧 |
| F7-6 | 终点前进钳制、起点反向钳制 |
| F7-7 | 同一帧所有力共用比例；12N > 9.8N > 2.94N |
| F7-8 | 临界前后摩擦力箭头长度反映 3.92N → 2.94N |
| F7-9 | 事件注记文案声明「时间刻度、非空间障碍」 |
| F7-10 | tc 落在采样网格时不产生重复事件帧 |
| F7-11 | tc 等于结束时间时事件帧为末帧且不重复 |

新增 **11** 项，全部通过。

---

## 4. 全量测试结果

| 命令 | 结果 |
|---|---|
| `npm ci` | 退出 0 |
| `npm run typecheck` | 退出 0 |
| `npm run build` | 退出 0 |
| `npm test` | 退出 0；**82/82 通过**（基线 71 + 新增 11），0 失败 |
| `npm run validate:task-specs` | PASS；4 份任务规格有效，2 个负向样例被拒 |

---

## 5. PHYS-001 Golden 回归结果

- `E7-1 模型驱动主循环与冻结基线逐字节一致`：**PASS**
- 仿真结果 SHA-256：`ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3`，与冻结 Golden 一致
- `P1-3`（结构化输入默认输入）同样命中该 SHA
- `tests/golden/PHYS-001-baseline.json` 未改动；`git diff -- src/model src/render tests/golden index.html` 为空

---

## 6. 页面端到端验证结果（FIX-006）

环境：本机 Google Chrome（Playwright `channel: chrome`，headless），本地 `python3 -m http.server` 提供生产构建产物。

构建产物引用检查：
- `friction.html` 引用 `./dist/friction/main.js`；
- `npm run build` 产出 `dist/friction/{main,casePage,config,events,frames,playback,renderer,solver,types}.js`，入口文件存在并可被 HTTP 200 加载。

浏览器实测 **22/22 通过**：
- 页面加载无 JS 运行时错误、无应用 console error、无应用资源 404；
- Play / Pause / Reset 正常（播放推进、暂停冻结、复位到 t=0）；
- Step Forward 前进一帧（0.016667 s）、Step Back 退回一帧（0.000000 s）；
- 跳转到临界事件：t=1.960000 s、stage=static、a=0、标记「临界事件帧」；
- 事件后单步只前进一帧（1.966667 s）并进入 sliding；
- 拖动时间轴到 3 s：读数（位置/速度/阶段）与场景同步，slider value 同步；
- 受力箭头开关改变画面（画布截图字节不同）；
- 交互全过程无运行时错误。

说明：浏览器自动请求 `/favicon.ico` 会产生 1 条静态服务 404，与页面应用无关，已从「应用错误」判据中排除；请求级检查确认无任何应用资源 404。

---

## 7. 新 commit SHA

修复提交：`3cf99b6b19aafe749a69e9596ab4a36a2d0440f9`（message `fix: resolve PR #9 P0 boundary review findings`），已推送到 `feat/friction-threshold-mvp`。

---

## 8. 已知问题

1. `main` 的 `package.json` 与 `.github/workflows/ci.yml` 仍为回退版本，缺少 `validate:workflow-specs` 脚本与 CI 步骤；`specs/workflows/` 等文件虽已恢复到 main，但 workflow 规格校验只能手动执行。本任务未改动这些文件。
2. 报告第 7 节 commit SHA 采用「报告提交后回填」的方式，避免因回填自身导致 head SHA 循环推进；最终 SHA 以 PR #9 页面显示的 head 为准。
3. 静态服务下 `/favicon.ico` 404 为浏览器默认行为，非页面缺陷；如需消除可在页面加内联 data URI favicon（本任务未改 HTML 结构，故未处理）。

---

## 9. 结论

PR #9 的六项审查修复已全部实现并验证：物理模型与独立案例架构未变，Golden 回归一致，页面端到端实测通过。提交已推送到 PR #9 原分支，等待人工重新审查；不合并到 main。
