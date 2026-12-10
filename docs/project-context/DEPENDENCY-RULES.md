# DEPENDENCY-RULES.md — 依赖方向与边界

- 生成日期：2026-12-10
- 主要证据：`reports/audit/batch1/B1-04-module-dependencies.md` 与 `B1-04-module-dependencies.json`（`logs/B1-04-evidence.log`：230 条 `src` import 边、SCC 检测、Legacy 引用扫描）；交叉参考 `B1-01`、`tests/legacyBoundary.test.ts`
- 代码基线：`b41dff8d3990637380f1171033a26d1ae007cf9d`

## 适用范围

记录**当前代码中已存在**的依赖方向与边界，作为改动时「不应轻易打破」的约束清单。不引入外部架构偏好，不提出重写方案。

不适用：运行期依赖注入、构建产物中的实际加载顺序（未执行 build）、`tests/**` 自身的依赖（不计入 `src` 模块边）。

## 一、当前模块级依赖边

静态扫描解析相对路径到真实 `.ts` 文件（B1-04 §2.1）：

| 起点 → 终点 | 总边 | 运行期边 | 仅类型边 | 证据示例 |
|---|---:|---:|---:|---|
| `(src-root)` → `render` | 2 | 2 | 0 | `main.ts:1`、`problemMain.ts:1` |
| `problem` → `model` | 11 | 1 | 10 | `bridge.ts:11`、`builder.ts:7`、`solve.ts:12`；运行期 `scenarios/inclineEvents.ts:8` |
| `legacy` → `model` | 4 | 1 | 3 | `legacy/simulator.ts:9` 运行期 `simulateConfig` |
| `legacy` → `scene` | 4 | 0 | 4 | `legacy/adapters.ts:1`、`legacy/simulator.ts:8` |
| `render` → `model` | 13 | 1 | 12 | `problemPage.ts:7` 运行期 `runModelConfigSimulation` |
| `render` → `problem` | 2 | 2 | 0 | `problemPage.ts:11`、`eventTable.ts:10` |
| `render` → `legacy` | 7 | 2 | 5 | `pageRenderer.ts:2` 运行期 `simulate`；`problemPage.ts:8` 运行期 `legacySceneToModelConfig` |
| `render` → `scene` | 8 | 2 | 6 | `pageRenderer.ts:1`、`problemPage.ts:9` 运行期 `buildScene` |
| `server` → `problem` | 1 | 1 | 0 | `api.ts:15` → `problem/parser/llm.ts:67 buildUserContent` |
| `server` → Node 内建 | 3 | 3 | 0 | `api.ts:12-14` |

**零边事实**（已证实）：`model → 其他业务模块`、`scene → 其他业务模块`、`problem → scene/legacy/render/server`、`legacy → problem/render/server`、`server → render/legacy` 全部为 0。`src/model/**` 的 35 条边均为模块内 `./`。

## 二、仓库自身约定的边界来源

不引入外部规则；约定来自测试文件与源码注释：

1. `tests/legacyBoundary.test.ts:1-5` 明确「兼容尾集中在 `src/legacy/`，内核 `src/model/` 只依赖自己」；`:30-41` 的 **LEG-1** 用回归测试固化「内核不 import physics 或 legacy」。
2. `src/model/simulator.ts:5` 注释明确内核不依赖 legacy（B1-01 §七.3）。
3. `src/legacy/index.ts:1` 自述「旧 PhysicsScene 链路与 golden 回归专用」——与实际引用状态存在差异，见 `T-3`。
4. `src/problem/builder.ts:1-5` 区分 `assembleProblemIR`（产 IR）与 `buildSceneConfig`（产 Config），前者不直接产出模型配置。
5. `src/scenarios/registry.ts:122` 注释说明 recipe 对 registry 只有 type-only 依赖，不构成运行期循环。

## 三、循环依赖现状

扫描方法：230 条边分别按「全部边」与「仅运行期边（排除 `import type` / `export type`）」建图，用 Tarjan 求 SCC（B1-04 §四）。

| 检查项 | 结果 | 分级 |
|---|---|---|
| 模块级 SCC | **0 个**；九个节点（六模块 + 根入口 + server）构成 DAG | 已证实 |
| 文件级 SCC（含 type-only） | **3 个** | 已证实 |
| 文件级 SCC（仅运行期） | **1 个** | 已证实 |

三个静态 SCC：

1. `problem/scenarios/{connection,incline,projectile,spring}.ts ↔ scenarios/registry.ts`：recipe 只 `import type`（如 `connection.ts:27`、`incline.ts:22`），registry 在 `:123-126` 运行期导入 recipe；运行期图中消失。
2. `problem/answerFormat.ts ↔ problem/answerFormatters.ts`：`answerFormat.ts:17` 运行期导入 `formatTypedAnswer`；`answerFormatters.ts:13-18` 运行期导入 `formatExactAnswer` 等。**唯一运行期文件级环**。
3. `problem/index.ts ↔ problem/parser/index.ts ↔ problem/parser/rule.ts`：`rule.ts:1` 以 `import type` 指向上层 barrel；`index.ts:12` 再导出 `parser/index.js`，后者 `:5` 再导出 `rule.ts`；运行期图中消失。

【假设】type-only 环在编译产物/打包后是否完全擦除、是否影响初始化顺序未验证；运行期环是否已造成可观察问题未验证。本文件据此不作「安全」或「有害」结论。

## 四、非静态绑定与副作用边

- 未发现 `import(...)` 动态导入或 `require(...)`（B1-04 §2.2）。
- 7 条 side-effect import 全部用于注册：
  - `src/render/geometryAdapters.ts:7-12` 加载 `adapters/{line,circle,ground,spring,pulley,wedge}.ts`；
  - `src/render/problemPage.ts:41` 加载 `./geometryAdapters.js` 触发注册；
  - 各 adapter 内 `registerGeometryAdapter(...)`（如 `adapters/line.ts:2` → `geometryAdapter.ts:41`）。
- 场景注册：`src/problem/scenarios/registry.ts:122-129` 导入并 `registerScenario(...)`。
- 事件原语注册：`src/problem/scenarios/inclineEvents.ts:8` 在 import 期调用 `src/model/events.ts:807 registerEventModel()`。方向是上层 → 内核，符合依赖方向，但控制方向反转；时机与重复注册行为【假设】（B1-04 §五）。

**规则**：新增注册继续走上述集中入口，不散落到绘图/求解热路径（B1-04 §八.5）。这是对当前结构的描述，不是新功能规划。

## 五、违反分层原则的观察与判定

| 观察 | 判定 | 分级 |
|---|---|---|
| `model → 外部业务模块` 为 0，LEG-1 成立 | 不违反 | 已证实（静态扫描 + 测试断言一致） |
| `scene → 其他业务模块` 为 0；`server` 只被测试和直接运行使用 | 不违反 | 已证实 |
| `render` 两个主入口都运行期依赖 legacy：`pageRenderer.ts:2,110`、`problemPage.ts:8,597` | 与 `legacy/index.ts:1` 的「golden 回归专用」声明存在张力 | 事实已证实；风险/口径差异见 `T-3` |
| `inclineEvents.ts:8` 在 import 期修改内核全局注册表 | 方向符合（上层→内核），控制方向反转 | 事实已证实；时机/重复行为【假设】 |
| `problem/parser/rule.ts:1` 以 type-only import 上层 barrel `../index.js` | 模块内「由内向上」引用 | 静态事实已证实；若改为 runtime 会升级为运行期环【风险】 |
| `render → problem/index.js` barrel 取符号（`eventTable.ts:10`、`problemPage.ts:11`） | 符合当前分层 | 已证实；barrel 可见面影响【假设】 |

**未发现**：`model → legacy`、`problem → render`、`server → render/legacy` 等反向依赖；没有跨模块的动态导入绕过静态边界。

## 六、应维持的边界清单

来自 B1-04 §八，仅描述现状：

1. 保持 `src/model/**` 不出模块依赖，继续满足 LEG-1。
2. 保持 `problem → model` 以 `model/types` 为主；recipe 对 registry 保持 type-only 依赖。
3. 保持只有 `render` 同时接触 `model`、`problem`、`scene`、`legacy`；新旧链路汇合留在 `problemPage.ts:594 loadPhys001()` 一类显式函数内。
4. 保持 `server/api.ts:15` 只导入 `problem/parser/llm.js` 的 `buildUserContent`，不引入整套 `problem` barrel 或物理内核。
5. 保持三类注册点集中：场景注册 `registry.ts:122-129`、事件原语 `inclineEvents.ts:8`、几何 adapter `geometryAdapters.ts:7-12` + `problemPage.ts:41`。
6. 保持兼容代码集中在 `src/legacy/`，`legacy/adapters.ts` 是旧/新形状的唯一显式转换点。

## 七、矛盾与待判定

- `T-3`：`legacy/index.ts:1` 的用途声明窄于实际使用（两个浏览器入口运行期引用 legacy 文件）。未获判定前不修改声明、不迁移引用。
- `T-4`：同一 Config 两次仿真（`problemPage.ts:507` 与 `:414`；B1-02 §4.2 记 `:503-508`/`:509`）。结构事实已证实，风险分级口径不同；不自行合并。
- 测试侧依赖不计入 `src` 模块边：`tests/**` 直接导入六个目标模块；`server` 仅被 `tests/milestoneP-step5-proxy.test.ts:5` 导入（B1-04 §2.3）。

## 八、UNKNOWN / TO BE DECIDED

- 【假设】type-only SCC 是否被编译/打包擦除；运行期环 `answerFormat ↔ answerFormatters` 是否稳定（未 build、未运行期观测）。
- 【假设】`legacy/index.ts:1` 声明是否应覆盖两个页面的使用（`T-3`）。
- 【假设】`legacy/integrator.ts:5 rk4Step` 是否为仓库外 API（仓库内未见作为积分器调用）。
- 【假设】render 内旧/新两套 frame/playback/scene 组件的并存期边界。
- 【假设】`render → problem/index.js` barrel 可见面是否长期稳定。
- TO BE DECIDED：`T-3`、`T-4`；未经正式决策，不得以「清理架构」为由改动上述边界。
