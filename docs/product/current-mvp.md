# 当前 MVP（Current MVP）

> 本文由 AI-001 从源码反推，描述**现在能跑起来的产品范围**。它不是路线图，也不代表产品负责人已确认的未来决策。

## 1. 一句话定义

当前 MVP 是一个**单题 PHYS-001「斜面 → 圆弧 → 抛体」二维物理动画页面**：物理过程由求解器预先算成帧数据，浏览器只负责回放、标注和数值核对。

## 2. Current MVP（已实现且有代码/测试证据）

| 能力 | 具体表现 | 证据 |
|---|---|---|
| 固定场景动画 | 斜面、圆弧、地面、坐标轴；Pi / P0 / C 标签；自动缩放视图 | `index.html`、`src/render/staticScene.ts`、`tests/milestoneA.test.ts` |
| 播放回放 | 播放/暂停、重置、上一帧、下一帧、拖动时间轴、0.5×/1×/2× | `src/render/playback.ts`、`src/render/pageRenderer.ts`、`tests/milestoneC.test.ts` |
| 事件导航 | 时间轴红色标记 + 入弧/脱离/撞回/滑回终点跳转按钮 | `src/render/pageRenderer.ts`、`src/physics/types.ts` |
| 可视化图层 | 轨迹、`v`、`a`、`mg`、`N`、`f` 箭头开关 | `src/render/dynamicScene.ts`、`src/render/renderConfig.ts` |
| 数值面板 | 阶段、时间、帧号、位置、速度矢量及模长、加速度、支持力、重力 | `src/render/pageRenderer.ts::updateReadout()` |
| 物理阶段流转 | 斜面 → 圆弧 → 抛体 → 撞回圆弧 → 滑回终点/落地 | `src/model/events.ts`、`src/model/motions.ts` |
| 事件定位 | 解析预估 + 二分精确定位；脱离用 `N<=0`，撞回用圆残差，落地用抛体方程求根 | `src/model/events.ts`、`src/model/eventSystem.ts`、`tests/milestoneB.test.ts` |
| 数值积分 | RK4，默认 `dt=0.001s`，最长 20s | `src/model/motions.ts`、`src/model/simulator.ts` |
| 力与约束 | 重力、斜面支持力、斜面摩擦、圆弧支持力；直线/圆弧/地面约束 | `src/model/forces.ts`、`src/model/constraints.ts` |
| 场景参数化（代码层） | 重力、质量、斜面长度/角度/摩擦、半径/圆心/角度/方向、地面高度、初速度等可通过 `buildScene(overrides)` 覆盖 | `src/scene/sceneConfig.ts` |
| 参数校验 | 非法几何/参数抛错；切线连续、法向单位、末端在圆上 | `src/scene/validate.ts`、`tests/milestoneA.test.ts` |
| 回归保护 | golden 基线 3336 帧 / 4 事件 / SHA-256 冻结 | `tests/golden/PHYS-001-baseline.json`、`tests/milestoneE-step7.test.ts` |

## 3. 当前明确不提供（Not in MVP）

以下不是“还没做完的功能”，而是**当前代码里不存在或没有接线**：

| 项 | 状态 |
|---|---|
| 页面参数编辑控件 | 不存在；页面调用 `buildScene()` 无覆盖 |
| 场景切换 / 多题目 / 题目导入导出 | 不存在；`scene.id` 固定 `PHYS-001` |
| 多物体、一般碰撞、任意约束求解 | 不存在；当前是单物体、预设约束 |
| 弹簧、拉力、空气阻力 | 类型里有 `spring/tension/drag`，但未注册实现；`airResistance` 字段未进入抛体方程 |
| 能量图、相图、公式推导面板 | 不存在 |
| 后端、数据库、登录、保存/分享、协作 | 不存在；纯静态前端 |
| CI、PR 模板、自动化审批 | 仓库内无 `.github/` 配置 |
| 移动端专门适配 | 无；只有固定 960×560 Canvas 与控制面板 |

## 4. Northstar（TBD）

仓库内**没有 Northstar、产品路线图或目标用户文档**。为避免发明产品决策，这里不填写具体愿景。

需要人类回答的问题（均为 TBD）：

1. 该产品是教学演示工具、题目求解器，还是可配置的物理实验平台？
2. 是否计划在 UI 中开放参数编辑和题型切换？
3. 是否要求跨题目复用当前 golden 机制，还是每题独立基线？
4. 是否需要部署形态（静态站点、嵌入课件、SaaS）与持久化/分享能力？
5. 谁审批产品范围变化与 golden 基线更新？

在这些答案确定前，任何“未来功能”都只能写成 TBD，不能写成承诺。

## 5. 当前 MVP 的验收锚点

- `npm ci`、`npm run typecheck`、`npm run build`、`npm test` 全部退出 0。
- `npm test` 实测 48/48 通过。
- golden 重新计算的 SHA-256 与文件记录一致：`ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3`。
- 运行时代码未被 AI-001 修改；本任务只新增文档与 schema。
