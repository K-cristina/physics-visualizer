# PRODUCT.md — 产品能力视图

- 生成日期：2026-12-10
- 证据材料：`reports/audit/batch1/B1-01-project-structure.md`、`B1-02-data-flow.md`、`B1-05-test-map.md`
- 代码基线：`b41dff8d3990637380f1171033a26d1ae007cf9d`

## 适用范围

说明当前仓库**已经存在**的用户可见能力、输入/输出形态与运行入口。面向产品理解与改动前确认范围，不描述内部实现细节（见 `ARCHITECTURE.md`、`DATA-FLOW.md`），也不把规划写成现有功能。

不适用：性能承诺、部署 SLA、仓库外调用方式、未来路线图。

## 一、当前运行入口

| 入口 | 页面 / 命令 | 用户可见能力 | 证据 |
|---|---|---|---|
| 固定场景演示 | `index.html` → `dist/main.js`（`index.html:108`），入口 `src/main.ts:1-3` → `src/render/pageRenderer.ts:102 mountPage()` | PHYS-001 内置斜面—圆弧场景的仿真、绘制、播放控制与事件跳转 | B1-01 §三、§七；`pageRenderer.ts:109-110` |
| 题面驱动解析 | `problem.html` → `dist/problemMain.js`（`problem.html:226`），入口 `src/problemMain.ts:1-3` → `src/render/problemPage.ts:82 mountProblemPage()` | 输入题面文本/图片 → 解析 → 缺参补参 → 仿真 → 答案表、事件表、Canvas 绘制与回放 | B1-01 §三；B1-02 §2、§3 |
| HTTP 服务 | `package.json:10` `serve` → `src/server/api.ts:183-199` | 静态托管仓库根目录文件；`POST /api/chat` 代理上游 LLM（默认端口 8140） | B1-01 §三、§五；`api.ts:164-178` |
| 测试 | `package.json:9`：`node --import tsx --test tests/*.test.ts` | 开发侧回归验证，非产品功能 | B1-01 §三；B1-05 §0 |

独立应用 CLI：UNKNOWN。B1-01 §三、§十仅在 `package.json` 与 `src/**` 中发现开发脚本、HTTP 服务与浏览器入口，仓库外调用方式无法判断。

## 二、用户可提供的输入

1. **题面文本**：`problem.html` 的 `#problem-text`；`ParseRequest.text`（`src/problem/parser/types.ts:4`）。B1-02 §2 记录 `questionId` 在页面中写死为 `"PHYS-002"`（`problemPage.ts:438`）。
2. **题面图片**：`#problemImages`，经 `readImageAsDataUrl()` 转为 data URL；仅 LLM 解析路径消费（`B1-02 §3.1`、`§3.9`）。规则解析忽略图片（B1-05 P5-8）。
3. **URL 参数**：`?q=` 带入题面；`?scene=phys001` / `#loadPhys001` 加载旧固定场景（`B1-02 §2`、`B1-01 §三`）。
4. **补参输入**：当 `status=missing_information` 时，按 `src/problem/unknowns.ts:buildUnknownFields()` 生成字段并由用户填写，经 `src/problem/corrections.ts:applyUserCorrections()` 回写（`B1-02 §3.3`、`§4.6`）。
5. **LLM 连接配置**：`LLM_ENDPOINT`、`LLM_API_KEY`、`LLM_MODEL`、`PORT`（`.env.example:1-8`，`src/server/api.ts:187-190`）。注入方式 UNKNOWN（B1-01 §十.4）。

## 三、用户可获得的输出

| 输出 | 来源 | 事实边界 |
|---|---|---|
| 答案值与单位、取值依据 | `src/problem/solve.ts:192 solveTargets()` → `TargetAnswer{id,value,unit,basis,typed?}`；`src/problem/answerFormat.ts:258 formatAnswers()` | 数值全部来自仿真结果；solver 不重算物理（B1-02 §3.8、`solve.ts:3-5`）。精确形式由 `src/problem/exactForm.ts:toExactForm()` 识别引擎数值得到 |
| 事件表 | `src/render/eventTable.ts:99 renderEventTableHtml()` | 事件坐标与 `|a|` 来自 `ModelSimulationResult.events/frames`（B1-02 §3.9） |
| 场景绘制与回放 | `src/render/modelScene.ts:305 drawModelScene()`、`src/render/modelPlayback.ts:25 ModelPlaybackController` | 几何绘制经 `src/render/geometryAdapter.ts:41 registerGeometryAdapter()` 注册表（B1-02 §3.9） |
| 旧场景绘制与播放 | `src/render/staticScene.ts:71 buildStaticDrawPlan()`、`src/render/dynamicScene.ts`、`src/render/playback.ts` | PHYS-001 专用链路，与题面驱动主链路并存（B1-01 §七） |
| HTTP 响应 | `src/server/api.ts:87 handleChat()` | 仅代理上游与静态文件；不产出物理解答 |

**不存在独立「Scene JSON」产物**：B1-02 §3.9、§5 UNKNOWN-1 与 B1-03 §2.10 均确认 `src/**` 中没有把 `ProblemIR` / `ModelSceneConfig` 序列化为 Scene JSON 的函数、端点或文件；渲染直接消费内存对象。测试数据集 `tests/benchmark/PhysicsSceneParser-Benchmark-V1.0.schema.json` 与 `tests/golden/*.json` 是文件契约/结果快照，不是运行时输出。此项与 `src/problem/types.ts:8` 注释「对外 JSON 直接序列化本结构」的口径差异登记为 `T-2`，不在本文件解决。

## 四、当前已注册的场景能力

`src/problem/scenarios/registry.ts:122-132` 静态导入并注册六个 recipe（B1-02 §3.4）：

1. `projectile.horizontal_launch`
2. `spring.vertical_static_equilibrium`
3. `connection.fixed_pulley_horizontal_hanging`
4. `incline.smooth`
5. `incline.friction`
6. `incline.applied`

注册能力来自 `src/problem/capability.ts` 的 `defineCapability()`；目录/提示词/问项词表由 capability 派生（B1-05 SC-1、SC-4）。**覆盖范围以真实题面解析与端到端测试为准**：B1-05 §2 记录端到端锚点集中在 INC-01/02/03、SPR-01、CON-01、PRO-01/PHYS-002；其余基准题主要做结构与词汇检查。

## 五、当前不支持或未证实的能力

- 独立 CLI：UNKNOWN（见上）。
- 对外 Scene JSON 序列化/端点/文件：当前代码中**不存在**（B1-02 §5 UNKNOWN-1、B1-03 F-16）。
- 页面装配层的自动化测试：`mountPage()` / `mountProblemPage()` 无直接测试；DOM 绑定未断言（B1-05 §4、UNKNOWN-2）。此项是测试缺口，不是功能缺陷。
- 真实上游 LLM 质量 / 视觉模型效果：测试使用 mock transport；未接真实模型（B1-05 TS-3、P5-3）。
- `dist/` 产物与两个 HTML `<script>` 的构建后一致性：UNKNOWN（B1-01 §十.6，本批文档未执行 build）。
- 仓库外部署方式、`.env` 注入方式：UNKNOWN（B1-01 §十.4）。

## 六、与其他材料口径不同的事项

- `T-1`：B1-01 §十.1 记录「未执行 npm scripts、脚本运行结果未确认、工作区未发现 `node_modules/` 与 `dist/`」；B1-02 §0 与 B1-05 §0 记录后来真实执行 `npm test`，251/251 通过并留有原始日志。本文件同时保留两个事实，不合并为「始终未运行」或「始终可运行」。
- `T-2`：运行时 Scene JSON 不存在 vs `src/problem/types.ts:8` 的对外序列化注释。
- `T-5`：题面层宣称 `ProblemIR` 为对外契约（B1-02 §3.3）vs B1-03 §3 显示 incline 三个 recipe 只校验声明、物理由 recipe 内硬编码决定。两种口径并列，待判定。

## 七、验证结论的引用口径

本批文档未重新执行测试。B1-02 的 `npm test` 原始输出在 `reports/audit/batch1/logs/npm-test-dataflow.log`（SHA-256 `b83e4ce0…`），B1-05 的 TAP/JUnit 在 `logs/B1-05-test.tap` 与 `logs/B1-05-test.junit.xml`。任何「测试通过」语句必须引用对应轮次日志，不得转述。
