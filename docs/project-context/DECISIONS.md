# DECISIONS.md — 矛盾登记、待判定项与文档关联

- 生成日期：2026-12-10
- 依据任务：`batch1/B1-06-项目上下文文档生成.md`
- 证据基线：`b41dff8d3990637380f1171033a26d1ae007cf9d`（分支 `batch1/project-context-audit`）
- 输入材料：`B1-01-project-structure.md`、`B1-02-data-flow.md`、`B1-03-contracts.md`、`B1-04-module-dependencies.md`、`B1-05-test-map.md`，均在 `reports/audit/batch1/`

## 适用范围

登记五份审计材料之间**口径不同或互相冲突**的事项，以及无法确认/需要人工取舍的内容；同时给出十份项目上下文文档的关联关系。本文件只登记与索引，不裁决争议、不授权代码改动。

不适用：业务功能说明（见 `PRODUCT.md`）、具体契约明细（见 `CONTRACTS.md`）、测试清单（见 `TESTING.md`）。

## 一、证据材料清单与校验

| 材料 | SHA-256（原始文件，磁盘字节） |
|---|---|
| `reports/audit/batch1/B1-01-project-structure.md` | `eec88e5ab7c92079bf9311d8829d98f42db041bac246e415ef13d3ce208b0919` |
| `reports/audit/batch1/B1-02-data-flow.md` | `fee49ef8457d374d415afd83e4dd42f6f6f1043788ef664e754fdbb8c1d51ab0` |
| `reports/audit/batch1/B1-03-contracts.md` | `9af655e6f7997e921a1105c3ed01058be2a4d0e60a99379fd8a4648eed5017a7` |
| `reports/audit/batch1/B1-04-module-dependencies.md` | `cc7927a0551c081bb00b778f1b54fe1e354fe09cf55f9864d6c2e414e09f0d83` |
| `reports/audit/batch1/B1-05-test-map.md` | `3454bf95ca0aab1277675c2e4c9b319f73a52cb5c0cc953dea5aa7f12d4996fd` |
| `reports/audit/batch1/logs/npm-test-dataflow.log` | `b83e4ce0e55b18516fc21493e77831b943bb5949620856237e29f45860302bd6` |
| `reports/audit/batch1/logs/B1-05-test.tap` | `fa35842d6427fbefabd8a4a00f744edc5e17de8caba39f1f571ad84b01670bce` |
| `reports/audit/batch1/logs/B1-05-test.junit.xml` | `7d4b042f9775c325f10823262e87f91c44cc72075596e87b7a441f60b4a5d494` |

以上是**原始文件字节哈希**，不是程序对 `{frames, events}` 计算的 Canonical SHA；两类哈希不得混用。哈希采集命令：`sha256sum <file>`，执行时点见本文件生成日期。若材料变更，须重新核对本表与引用它的文档。

## 二、矛盾登记表（不自动解决）

状态统一为 `TO BE DECIDED`；下列条目均为**证据并列**，不是本批次作出的裁决。

### T-1 — 脚本运行状态口径不同

| 项 | 内容 |
|---|---|
| 材料 A | `B1-01-project-structure.md` §五注、§十.1：按只读限制未执行 `npm ci`/`build`/`typecheck`/`test`/`serve`；工作区当时未发现 `node_modules/` 与 `dist/`；脚本运行结果未确认 |
| 材料 B | `B1-02-data-flow.md` §0 与 `B1-05-test-map.md` §0：真实执行 `npm test`，251/251 通过，退出码 0，原始日志分别为 `logs/npm-test-dataflow.log`、`logs/B1-05-test.tap`、`logs/B1-05-test.junit.xml` |
| 性质 | 时点/范围差异，但结论口径不一致：一个说「未确认」，一个给出通过结果 |
| 本批处理 | 同时保留两个事实；不写成「始终未运行」或「始终可运行」；不据此推断 `build`/`serve` 结果 |
| 涉及文档 | `PRODUCT.md` §六、`ARCHITECTURE.md` §七、`TESTING.md` §八 |
| 状态 | `TO BE DECIDED`（如需统一表述，需确认以哪一轮日志为当前基线） |

### T-2 — Scene JSON 是否存在

| 项 | 内容 |
|---|---|
| 材料 A | `B1-02-data-flow.md` §3.9、§5 UNKNOWN-1：`src/**` 的 4 处 `JSON.stringify` 均无关，无序列化器/端点/文件，渲染直读内存对象；「Scene JSON」不存在 |
| 材料 B | `B1-03-contracts.md` §2.10、F-16：`src/problem/types.ts:8` 注释称「对外 JSON 直接序列化本结构」，但无对应代码；benchmark schema 与 golden JSON 是测试数据/结果快照 |
| 性质 | 注释声明与实现状态不一致；术语「Scene JSON」也被用于不同载体 |
| 本批处理 | 将「运行时 Scene JSON 不存在」作为已证实的代码事实记录，把注释口径列为 UNKNOWN；不删除注释、不新增 schema |
| 涉及文档 | `PRODUCT.md` §三/§六、`DOMAIN.md` §一/§七、`DATA-FLOW.md` §四、`CONTRACTS.md` §八 |
| 状态 | `TO BE DECIDED`（是否存在计划中的对外 schema 无证据） |

### T-3 — Legacy 用途声明与主流程引用

| 项 | 内容 |
|---|---|
| 材料 A | `src/legacy/index.ts:1` 自述「旧 PhysicsScene 链路与 golden 回归专用」（`B1-01`、`B1-04` §七引用） |
| 材料 B | `B1-04-module-dependencies.md` §七：`pageRenderer.ts:2,110` 与 `problemPage.ts:8,597` 在运行期引用 legacy 文件；`legacy/index.ts` barrel 本身无人 import；测试直接引用具体文件 |
| 性质 | 声明范围窄于实际使用；两个浏览器入口都用到 legacy 的场景适配/仿真门面 |
| 本批处理 | 不改 `legacy/index.ts` 注释，不迁移引用；只记录事实与张力 |
| 涉及文档 | `ARCHITECTURE.md` §七、`MODULE-RESPONSIBILITY.md` §四/§五、`DEPENDENCY-RULES.md` §五/§七 |
| 状态 | `TO BE DECIDED`（需维护者确认声明是否应覆盖主流程引用） |

### T-4 — 同一 Config 两次仿真的风险分级

| 项 | 内容 |
|---|---|
| 共同事实 | `problemPage.ts:503-508` 与 `:509 → applyConfig()`（`:407`）内 `:414` 各调用一次 `runModelConfigSimulation(config,{dt:0.001})`；答案用第一份结果，画面用第二份（`B1-02 §4.2`、`B1-04 §三/§六`） |
| 材料 A | `B1-02-data-flow.md` §4.2 标为「潜在一致性风险」，建议后续合并为一次仿真、两处共用；§5 UNKNOWN-4 记无代码层保证 |
| 材料 B | `B1-04-module-dependencies.md` §六标调用结构【已证实】，一致性后果【假设】；§三仅确认结构，不评价风险 |
| 性质 | 同一事实的风险口径不同（风险 vs 假设） |
| 本批处理 | 并列记录；不提出或执行合并改动；不把建议写成已实现能力 |
| 涉及文档 | `PRODUCT.md` §六、`ARCHITECTURE.md` §七、`DATA-FLOW.md` §五、`MODULE-RESPONSIBILITY.md` §三、`DEPENDENCY-RULES.md` §七、`TESTING.md` §八 |
| 状态 | `TO BE DECIDED` |

### T-5 — ProblemIR 契约覆盖口径

| 项 | 内容 |
|---|---|
| 材料 A | `B1-02-data-flow.md` §3.3：`ProblemIR` 是唯一对外契约，源码注释称对外 JSON 直接序列化本结构 |
| 材料 B | `B1-03-contracts.md` §3：`geometry/forces/constraints/candidateEvents` 只对 projectile/connection/spring 是真实输入；incline 三个 recipe 经 `inspectBridge()` 校验后使用硬编码声明，非全链路等价契约 |
| 性质 | 「对外契约唯一」与「重点字段并非全链路消费」两种口径并存；讨论层级不同但结论易被误读 |
| 本批处理 | 两种说法并列引用；不把 incline 硬编码写成已修复，也不改动 recipe |
| 涉及文档 | `PRODUCT.md` §六、`DOMAIN.md` §五、`CONTRACTS.md` §八 |
| 状态 | `TO BE DECIDED` |

## 三、UNKNOWN 汇总（不自行补全）

- 脚本：`build` / `serve` 运行结果、`.env` 注入方式、独立 CLI 是否存在、`dist/` 与 HTML 构建后一致性（B1-01 §十）。
- 数据：运行时 Scene JSON schema、`source.images` 语义、`SceneStatus` 中 `parsed`/`validation_failed` 无生产者、`CandidateEventIR.trigger` 无消费者、`ModelFrame.candidates` 无生产/消费、benchmark `centripetal` 映射是否走到 builder（B1-02 §5、B1-03 §5.4）。
- 架构：type-only SCC 是否被编译擦除、`answerFormat ↔ answerFormatters` 运行期环是否稳定、`legacy/integrator.ts:5 rk4Step` 是否为外部 API、render 旧/新组件并存期边界（B1-04 §四/§九）。
- 测试：页面装配层的 DOM 行为、`mountProblemPage()` 的 `ProblemPageHandle`、UI/HTTP/LLM 失败路径、仿真器边界（B1-02 UNKNOWN-2、B1-05 §4）。
- 数值：PHYS-001 Canonical SHA 漂移仍存在（`shaMatch=false`，`numericCompare equal=true`）；不得表述为已一致（B1-05 §0/§9.3）。

所有 UNKNOWN 在上述文档中均保留原标记，未转化为事实结论。

## 四、十份文档清单

| # | 文件 | 核心内容 |
|---:|---|---|
| 1 | `AGENTS.md`（仓库根） | AI 协作八条强制约束：先读上下文、先定范围与验收、不扩大修改、Golden 审批制、执行验证、冲突先记录、不把推测当事实、不自动提交/合并/推送 |
| 2 | `docs/project-context/PRODUCT.md` | 用户可见能力、入口、输入/输出、已注册场景、当前不支持/未证实项 |
| 3 | `docs/project-context/DOMAIN.md` | 领域对象真实符号、命名陷阱、单位/坐标/默认值、IR 消费范围、Golden 口径 |
| 4 | `docs/project-context/ARCHITECTURE.md` | 模块与入口、两条主链路与交汇点、依赖方向、SCC、注册副作用、应维持的边界 |
| 5 | `docs/project-context/DATA-FLOW.md` | 题面驱动链路九节点、分支旁路、Scene JSON 不存在、已证实局部问题、隐式默认值 |
| 6 | `docs/project-context/MODULE-RESPONSIBILITY.md` | 六模块职责矩阵、关键调用链、跨模块重复职责、Legacy 实际引用 |
| 7 | `docs/project-context/CONTRACTS.md` | 类型生产者/消费者、ProblemIR/ModelSceneConfig 字段、状态与答案取值、帧/事件/Golden 形状、硬断言与默认值 |
| 8 | `docs/project-context/DEPENDENCY-RULES.md` | 模块级依赖边、零边事实、SCC、副作用边、违反分层观察、应维持边界 |
| 9 | `docs/project-context/TESTING.md` | 251 测试分类、覆盖矩阵、缺口、重复验证、环境依赖、Golden 表述口径 |
| 10 | `docs/project-context/DECISIONS.md`（本文件） | 矛盾登记 `T-1`~`T-5`、UNKNOWN 汇总、证据哈希、文档关联关系 |

## 五、文档之间的关联关系

```text
                         AGENTS.md
                     （行为约束入口）
                             │ 阅读顺序
                             ▼
                       DECISIONS.md
              （矛盾登记 T-1..T-5 / UNKNOWN / 索引）
                             │
        ┌────────────────────┼────────────────────┐
        ▼                    ▼                    ▼
   PRODUCT.md          ARCHITECTURE.md       TESTING.md
   （用户可见能力）     （模块/链路/边界）     （验证口径）
        │                    │                    │
        ▼                    ▼                    ▼
   DOMAIN.md  ──────►  MODULE-RESPONSIBILITY.md
   （术语/对象）        （谁负责什么）
        │                    │
        ▼                    ▼
   CONTRACTS.md  ◄──── DATA-FLOW.md
   （字段契约）        （运行时链路）
        └────────┬───────────┘
                 ▼
         DEPENDENCY-RULES.md
         （改动时不可越过的边界）
```

表格形式的对应关系：

| 文档 | 上游（读它前建议先读） | 下游（它支撑） |
|---|---|---|
| `AGENTS.md` | — | 全部文档与全部改动行为 |
| `DECISIONS.md` | `AGENTS.md` | 全部文档的矛盾引用与 UNKNOWN 标记 |
| `PRODUCT.md` | `DECISIONS.md` | `DOMAIN.md`、`DATA-FLOW.md` |
| `ARCHITECTURE.md` | `DECISIONS.md`、`PRODUCT.md` | `MODULE-RESPONSIBILITY.md`、`DEPENDENCY-RULES.md` |
| `DOMAIN.md` | `PRODUCT.md` | `CONTRACTS.md`、`DATA-FLOW.md` |
| `DATA-FLOW.md` | `DOMAIN.md`、`PRODUCT.md` | `CONTRACTS.md`、`DEPENDENCY-RULES.md`、`TESTING.md` |
| `MODULE-RESPONSIBILITY.md` | `ARCHITECTURE.md`、`DOMAIN.md` | `DEPENDENCY-RULES.md`、`TESTING.md` |
| `CONTRACTS.md` | `DOMAIN.md`、`DATA-FLOW.md` | `MODULE-RESPONSIBILITY.md`、`TESTING.md` |
| `DEPENDENCY-RULES.md` | `ARCHITECTURE.md`、`MODULE-RESPONSIBILITY.md`、`CONTRACTS.md` | 实际代码改动前的边界检查 |
| `TESTING.md` | 全部上述文档 | 改动后的验证与日志归档 |

矛盾编号的跨文档引用：

- `T-1` → `PRODUCT`、`ARCHITECTURE`、`TESTING`
- `T-2` → `PRODUCT`、`DOMAIN`、`DATA-FLOW`、`CONTRACTS`
- `T-3` → `ARCHITECTURE`、`MODULE-RESPONSIBILITY`、`DEPENDENCY-RULES`
- `T-4` → `PRODUCT`、`ARCHITECTURE`、`DATA-FLOW`、`MODULE-RESPONSIBILITY`、`DEPENDENCY-RULES`、`TESTING`
- `T-5` → `PRODUCT`、`DOMAIN`、`CONTRACTS`

## 六、使用原则

1. 改动前按 `AGENTS.md` 第一节读取相关文档；本文是矛盾与索引入口，不代替具体文档。
2. 发现新矛盾时先登记到第二节，沿用 `T-n` 编号，不自行解决；同时更新涉及文档列表。
3. 未登记为已证实的事实不得写入文档；引用日志须精确到文件与轮次。
4. 本批任务不修改 `src/**` 与 `tests/**`，不执行提交、合并或推送。
