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

## 4. Northstar（已批准）

Northstar 与产品战略的权威来源是 `docs/product/northstar.md`（STR-001 Product Strategy v1.0，Northstar 状态：已批准）。本文只描述**当前已实现事实**，不重复战略全文。

战略确立的长期方向：覆盖高中物理完整知识体系的动态学习系统，培养学生独立推演物理问题的能力。两个维度为「知识覆盖」与「学习能力」；最终价值是「知识覆盖是基础，独立推理能力是学习成果」。产品演进分 Phase 0～4，当前处于 **Phase 1 学习价值验证**，首个验证场景为「静摩擦向滑动摩擦转换」，与本仓库 `research/friction-model/PHYS-FRICTION-001` 及已实现的 `src/friction/` 独立案例一致。

仍为 TBD 的问题（战略未回答，不得由 AI 发明）：

1. 跨题目是否复用 golden 机制，还是每题独立基线？
2. 部署形态（静态站点、嵌入课件、SaaS）与持久化/分享能力？
3. 谁审批产品范围变化与 golden 基线更新？

战略已将「UI 参数调整与结果预测」列入 Phase 4，但当前 Phase 1 不实现；用户画像与学习效果均标注为「尚未通过访谈/学习实验验证」。在这些答案确定前，任何“未来功能”都只能写成 TBD，不能写成承诺。

## 5. 当前 MVP 的验收锚点

- `npm ci`、`npm run typecheck`、`npm run build`、`npm test` 全部退出 0。
- `npm test` 实测 48/48 通过。
- golden 重新计算的 SHA-256 与文件记录一致：`ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3`。
- 运行时代码未被 AI-001 修改；本任务只新增文档与 schema。
