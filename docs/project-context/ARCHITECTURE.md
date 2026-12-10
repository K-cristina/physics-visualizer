# ARCHITECTURE.md — 当前架构视图

- 生成日期：2026-12-10
- 主要证据：`reports/audit/batch1/B1-01-project-structure.md`、`B1-04-module-dependencies.md`（含 `logs/B1-04-evidence.log`）、`B1-02-data-flow.md`
- 代码基线：`b41dff8d3990637380f1171033a26d1ae007cf9d`

## 适用范围

描述**当前代码**的模块划分、程序入口、两条渲染链路与依赖方向。用于改动前确认「哪一层负责什么、边界在哪里」。不描述理想架构，不把待判定方案当成现状（冲突见 `DECISIONS.md`）。

不适用：构建产物内容（`dist/` 未在本批次验证）、运行期性能、仓库外部署拓扑。

## 一、模块与入口总览

六个业务模块 + 两个根入口（`B1-04 §一`，共 71 个 `.ts` 文件；`src` 内 230 条 import 边）：

| 模块 | 文件数 | 已证实的职责 | 关键符号 |
|---|---:|---|---|
| `src/model/` | 11 | 物理内核；只依赖自身（`./`），0 条跨业务模块边 | `simulateConfig`（`simulator.ts:160`）、`runModelConfigSimulation`（`:281`）、`applyModelPatch`（`:87`）；四类注册表 `forces.ts:433`、`constraints.ts:430`、`motions.ts:1038`、`events.ts:807` |
| `src/problem/` | 29（parser 8、scenarios 6） | 题面结构化：抽取 → IR → 校验/补参 → Config → 答案/格式化 | `ProblemIR`（`types.ts:250`）、`buildSceneConfig`（`builder.ts:19`）、`solveTargets`（`solve.ts:192`）、`ParserChain`（`parser/chain.ts:25`） |
| `src/scene/` | 3 | 旧 `PhysicsScene` 形状与 PHYS-001 默认场景 | `PhysicsScene`（`types.ts:33`）、`buildScene`（`sceneConfig.ts:28`）、`validateScene`（`validate.ts:27`） |
| `src/render/` | 20（adapters 6） | 展示与页面装配；同时容纳旧链路与新链路 | `mountPage`（`pageRenderer.ts:102`）、`mountProblemPage`（`problemPage.ts:82`）、`drawModelScene`（`modelScene.ts:305`）、`registerGeometryAdapter`（`geometryAdapter.ts:41`） |
| `src/server/` | 1 | 静态托管 + `POST /api/chat` 代理，零新运行时依赖 | `buildProxyRequest`（`api.ts:40`）、`handleChat`（`:87`）、`createApiServer`（`:153`） |
| `src/legacy/` | 5 | 兼容尾：旧场景/状态 ↔ 内核配置/状态；PHYS-001 golden 回归 | `legacySceneToModelConfig`（`adapters.ts:252`）、`modelStateToLegacyState`（`:340`）、`simulate`（`simulator.ts:126`） |

两个浏览器入口：`src/main.ts:1-3` → `mountPage()`；`src/problemMain.ts:1-3` → `mountProblemPage()`。对应 HTML 引用 `dist/main.js`（`index.html:108`）与 `dist/problemMain.js`（`problem.html:226`）。构建配置 `tsconfig.build.json:4-10`：`outDir=dist`、`rootDir=src`、`exclude=["src/server/**/*.ts"]`。两个 HTML 的 `<script>` 与构建路径对应已由静态配置确认；产物是否齐全 UNKNOWN（`B1-01 §十.6`）。

## 二、两条主链路与交汇点

```text
旧链路（index.html）
  index.html:108 → src/main.ts → render/pageRenderer.ts:102 mountPage
    → scene/sceneConfig.ts:28 buildScene()
    → legacy/simulator.ts:126 simulate() → :90 runModelSimulation()
    → legacy/adapters.ts:252 legacySceneToModelConfig()
    → model/simulator.ts:160 simulateConfig()
    → render/staticScene.ts + dynamicScene.ts + playback.ts

新链路（problem.html）
  problem.html:226 → src/problemMain.ts → render/problemPage.ts:82 mountProblemPage
    → parser/{rule,llm,chain}.ts → ProblemIR（problem/types.ts:250）
    → problem/builder.ts:19 buildSceneConfig() → recipe.build()
    → model/simulator.ts:281 runModelConfigSimulation()
    → problem/solve.ts:192 solveTargets() + render/eventTable.ts:99 renderEventTableHtml()
    → render/modelScene.ts:305 drawModelScene() + modelPlayback.ts:25 ModelPlaybackController
```

交汇点：`src/render/problemPage.ts:594 loadPhys001()` → `:597 legacySceneToModelConfig(buildScene())` → `:598 applyConfig()`，把旧 PHYS-001 场景送入新渲染管线；源码注释 `:590-592` 声明两条管线共用 `runModelConfigSimulation` 内核（`B1-01 §七.2`、`B1-04 §三`）。旧页面 `pageRenderer.ts:110` 仍调用 legacy `simulate()`。

## 三、依赖方向（静态证据）

`B1-04 §2.1` 的模块级边（运行期 / 仅类型）：

| 起点 → 终点 | 总边 | 运行期 | 仅类型 | 证据示例 |
|---|---:|---:|---:|---|
| `(src-root)` → `render` | 2 | 2 | 0 | `main.ts:1`、`problemMain.ts:1` |
| `problem` → `model` | 11 | 1 | 10 | `bridge.ts:11`、`builder.ts:7`、`solve.ts:12`；运行期 `scenarios/inclineEvents.ts:8` |
| `legacy` → `model` | 4 | 1 | 3 | `simulator.ts:9` 运行期 `simulateConfig` |
| `legacy` → `scene` | 4 | 0 | 4 | `adapters.ts:1`、`simulator.ts:8` |
| `render` → `model` | 13 | 1 | 12 | `problemPage.ts:7` 运行期 `runModelConfigSimulation` |
| `render` → `problem` | 2 | 2 | 0 | `problemPage.ts:11`、`eventTable.ts:10` |
| `render` → `legacy` | 7 | 2 | 5 | `pageRenderer.ts:2` 运行期 `simulate`；`problemPage.ts:8` 运行期 `legacySceneToModelConfig` |
| `render` → `scene` | 8 | 2 | 6 | `pageRenderer.ts:1`、`problemPage.ts:9` 运行期 `buildScene` |
| `server` → `problem` | 1 | 1 | 0 | `api.ts:15` → `problem/parser/llm.ts:67 buildUserContent` |
| `server` → Node 内建 | 3 | 3 | 0 | `api.ts:12-14` |

**零边事实**：`model → 其他业务模块`、`scene → 其他业务模块`、`problem → scene/legacy/render/server`、`legacy → problem/render/server`、`server → render/legacy` 均为 0（`B1-04 §2.1`）。`src/model/**` 不依赖外部业务模块由 `tests/legacyBoundary.test.ts:30-41` 的 LEG-1 固化为回归门。

## 四、环与注册副作用

- 模块级 SCC：**0 个**（六个模块 + 根入口 + server 构成 DAG）；文件级 SCC（含 type-only）**3 个**；仅运行期边 **1 个**（`B1-04 §四`）。
- 唯一运行期文件级环：`src/problem/answerFormat.ts:17` ↔ `src/problem/answerFormatters.ts:13-18`（`formatTypedAnswer` 与 `formatExactAnswer` 互调）。是否已造成可观察问题 UNKNOWN。
- 两个 type-only 环：`problem/scenarios/{connection,incline,projectile,spring}.ts ↔ registry.ts`（recipe 只 `import type`，`registry.ts:122` 注释明确）；`problem/index.ts ↔ problem/parser/index.ts ↔ rule.ts`（`rule.ts:1` type-only import 上层 barrel）。编译擦除与初始化顺序 UNKNOWN（未执行 build）。
- 未发现 `import(...)` 动态导入或 `require(...)`；7 条 side-effect import 全部用于注册：`render/geometryAdapters.ts:7-12`、`problemPage.ts:41`、各 adapter 的 `registerGeometryAdapter()`（`B1-04 §2.2`）。
- 场景注册副作用：`scenarios/registry.ts:122-129` 导入并 `registerScenario(...)`；`inclineEvents.ts:8` 在 import 期调用 `src/model/events.ts:807 registerEventModel()`。方向是上层 → 内核，但控制方向反转；时机/重复注册行为 UNKNOWN（`B1-04 §五`）。

## 五、当前应维持的边界

以下来自 `B1-04 §八`，仅描述已存在结构，不提出新架构：

1. **内核边界**：`src/model/**` 不出模块依赖，继续满足 LEG-1。
2. **题面层边界**：`problem → model` 以 `model/types` 为主；recipe 对 registry 保持 type-only 依赖。
3. **展示层聚合点**：只有 `render` 同时接触 `model`、`problem`、`scene`、`legacy`；新旧链路汇合留在 `problemPage.ts:594 loadPhys001()` 一类显式函数内。
4. **服务端窄依赖**：`server/api.ts:15` 只导入 `problem/parser/llm.js` 的 `buildUserContent`。
5. **副作用注册集中**：场景注册在 `registry.ts:122-129`，事件原语在 `inclineEvents.ts:8`，几何 adapter 在 `geometryAdapters.ts:7-12` + `problemPage.ts:41`。
6. **Legacy 出口**：兼容代码集中在 `src/legacy/`，`legacy/adapters.ts` 承担旧/新形状的唯一显式转换点。

## 六、跨模块重复职责（已证实的结构事实）

`B1-04 §六` 登记：状态/帧/事件两套形状（`legacy/types.ts` vs `model/types.ts`）；旧/新两套 frame/playback/scene 渲染组件；两份 RK4（`legacy/integrator.ts:5 rk4Step` 与 `model/motions.ts:47 rk4Step`，仓库内未见前者调用者）；答案格式化分散在 `answerFormat.ts` 与 `answerFormatters.ts` 且互为运行期环；`TargetSpec` 从两处再导出；问项映射双实现（`ScenarioRecipe.outputs()` 与 `build().outputs`）；同一 Config 两次仿真；事件类型三套词表。

这些是**并存事实**，不自动判定为缺陷或要求合并；处置见 `DECISIONS.md` 的 `T-3`、`T-4`。

## 七、矛盾与待判定

- `T-1`：B1-01 记「未执行 npm scripts / 未确认脚本结果」；B1-02、B1-05 留有真实 `npm test` 251/251 日志。本文件不据此推断 build/serve 结果。
- `T-3`：`src/legacy/index.ts:1` 自述「旧 PhysicsScene 链路与 golden 回归专用」，但 `pageRenderer.ts:2,110` 与 `problemPage.ts:8,597` 都在运行期使用 legacy 文件（`B1-04 §七`）。声明范围与实际用途不一致，待人工判定。
- `T-4`：同一 Config 在一次 solve 中被仿真两次（`problemPage.ts:507` 与 `:414`，`B1-04 §三`；B1-02 §4.2 记 `:503-508` / `:509`）。B1-02 标为潜在一致性风险，B1-04 对后果标【假设】。风险分级口径差异待判定，本文件不提出合并方案。
- `T-5`：`ProblemIR` 对外契约口径与 incline recipe 硬编码声明的差异（见 `DOMAIN.md` §五）。

## 八、UNKNOWN

- `dist/` 产物是否满足两个 HTML 引用（未 build）。
- type-only 环在编译产物中是否完全擦除、运行期环是否稳定（未 build / 未运行期观测）。
- `legacy/integrator.ts:5 rk4Step` 是否为仓库外 API。
- `render` 内旧/新两套 frame/playback/scene 组件的并存期边界。
- 页面装配层 DOM 行为（`B1-05 §4`）。

上述 UNKNOWN 不构成本文件的事实结论；不得以本文件作为「已验证」依据。
