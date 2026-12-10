# B1-05：测试体系审计报告

> 审计对象：`tests/**` 全部测试文件（2026-12-10）。
> 审计性质：只读审计。未修改任何测试、Golden、Benchmark、业务代码、容差或测试脚本；未提交推送。
> 输出原则：只记录事实与待处理建议。

## 0. 证据与当前状态

| 项目 | 事实 |
| --- | --- |
| 当前 HEAD | `b41dff8`（`git rev-parse --short HEAD`） |
| 测试命令 | `node --import tsx --test tests/*.test.ts --test-reporter=tap` |
| 完整测试运行结果 | `exit_code=0`；`tests 251` / `pass 251` / `fail 0` / `skipped 0` / `duration_ms 7167.7568` |
| JUnit 复核 | 同一命令换用 `junit` reporter，`exit_code=0`，`251` 个 `testcase` |
| TAP 原始日志 | `reports/audit/batch1/logs/B1-05-test.tap` |
| JUnit 原始日志 | `reports/audit/batch1/logs/B1-05-test.junit.xml` |
| Golden 实际比对结果 | `GOLDEN-1` 与 `E7-1`：PHYS-001 `shaMatch=false`（实际 `4df2d202…`，基线 `ceeea14e…`），但 `numericCompare equal=true`、`diffs=0`、`maxAbsDiff=3.552714e-15`、`epsilon=1e-6`；PHYS-002 `shaMatch=true` |
| 与既有基线记录的关系 | 本轮 251 条全部通过；Canonical SHA 仍只记录不参与 pass/fail。不能据此声称“SHA 漂移已消失” |

分类口径：

- **Unit**：单模块 / 纯函数 / 解析公式断言，不依赖跨层链路。
- **Contract**：校验接口、注册表、词表、能力声明、结构不变量或静态源码约束。
- **Integration**：跨层链路（题面→IR→Config→仿真→答案、HTTP 代理、播放控制与页面数据装配）。
- **Golden**：冻结基线或 Golden 比较器自身。
- **Benchmark**：基准数据集结构、一致性或题库抽查。

多属性测试按主用途归类，交叉属性写入“局限/备注”。

## 1. 测试文件与数量

共 **39** 个 `.test.ts` 文件，**251** 条测试。

| 测试文件 | 数量 | 主类型 |
| --- | ---: | --- |
| `answerValues.test.ts` | 4 | Unit |
| `batch0.test.ts` | 5 | Unit |
| `benchmark.test.ts` | 6 | Benchmark |
| `bridgeContract.test.ts` | 4 | Contract |
| `capabilityContract.test.ts` | 3 | Contract |
| `generatedContracts.test.ts` | 4 | Contract |
| `geometryAdapter.test.ts` | 4 | Contract |
| `golden.test.ts` | 2 | Golden |
| `goldenCompare.test.ts` | 11 | Golden |
| `inclineEndToEnd.test.ts` | 4 | Integration |
| `legacyBoundary.test.ts` | 3 | Contract |
| `llmTwoStage.test.ts` | 5 | Integration |
| `milestoneA.test.ts` | 9 | Unit |
| `milestoneB.test.ts` | 10 | Unit |
| `milestoneC.test.ts` | 10 | Unit |
| `milestoneE-step3.test.ts` | 3 | Unit |
| `milestoneE-step4.test.ts` | 3 | Unit |
| `milestoneE-step5.test.ts` | 3 | Unit |
| `milestoneE-step6.test.ts` | 5 | Unit |
| `milestoneE-step7.test.ts` | 2 | Golden(1) / Integration(1) |
| `milestoneE-step8.test.ts` | 3 | Unit |
| `milestoneP-step0.test.ts` | 10 | Contract |
| `milestoneP-step1.test.ts` | 6 | Integration |
| `milestoneP-step15.test.ts` | 4 | Integration |
| `milestoneP-step2.test.ts` | 7 | Integration |
| `milestoneP-step3.test.ts` | 42 | Unit(25) / Integration(16) / Golden(1) |
| `milestoneP-step4-llm.test.ts` | 14 | Unit(4) / Integration(10) |
| `milestoneP-step4.test.ts` | 9 | Unit(4) / Integration(5) |
| `milestoneP-step5-image.test.ts` | 9 | Unit(2) / Integration(7) |
| `milestoneP-step5-proxy.test.ts` | 6 | Unit(1) / Integration(5) |
| `outputSources.test.ts` | 4 | Unit |
| `p1a.test.ts` | 6 | Unit |
| `p1b-contact.test.ts` | 4 | Unit |
| `p1b-rope.test.ts` | 4 | Unit |
| `p1b-spring.test.ts` | 6 | Unit |
| `p1b-xtra.test.ts` | 3 | Unit |
| `primitiveRegistry.test.ts` | 5 | Contract |
| `scenarioContract.test.ts` | 6 | Contract |
| `scenarioEndToEnd.test.ts` | 3 | Integration |
| **合计** | **251** | Unit 108 / Contract 45 / Integration 75 / Golden 18 / Benchmark 5 |

分类计数按第 2 节逐条映射表中的类型列统计；第 1 节文件行展示的是该文件的主类型，多类型文件以括号标注。

辅助文件（非 `.test.ts`，不计入测试数）：`tests/benchmarkSupport.ts`、`tests/goldenCompare.ts`、`tests/goldenScenarios.ts`、`tests/fixtures/extensionPrimitives.ts`；资源：`tests/golden/*.json`、`tests/benchmark/*`；历史日志：`tests/milestone*-raw.log`。

## 2. 逐测试映射

### 2.1 `answerValues.test.ts`（4）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| AV-1 答案值种类可判别，cast 由输出声明显式给出 | `problem/answerValue` | Unit | 类型化答案 | 稳定 | 只覆盖合法 cast，未测未知 cast kind |
| AV-2 formatter registry 覆盖四种值且拒绝重复注册 | `problem/answerFormatters` | Contract | 答案格式化扩展点 | 稳定 | 只测 `number` 重复注册 |
| AV-3 formatAnswers 按值类型分派，数值答案保留精确形式 | `problem/answerFormat` | Unit | 答案格式化 | 稳定 | 固定 `FORMAT` 夹具，未遍历精度组合 |
| AV-4 solveTargets 按输出声明产出布尔与符号答案并正确展示 | `problem/solve` + `answerFormat` | Unit | 类型化输出取值 | 稳定 | 单帧夹具，未覆盖事件帧/缺失标量 |

### 2.2 `batch0.test.ts`（5）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| B0-01 几何 id 改名后力、约束、运动模型仍按配置工作 | `legacy/adapters`, `model/forces`, `model/constraints`, `model/motions` | Unit | B0 去特化 | 稳定 | 只验证有限值与法向方向，不做端到端仿真 |
| B0-02 事件注册表由场景 events 配置驱动 | `model/events` | Contract | 事件配置化 | 稳定 | 只断言 id 列表，不验证触发时序 |
| B0-03 终止阶段由 stageGraph 声明，帧数据与坐标框架显式化 | `legacy/adapters`, `scene/sceneConfig` | Contract | 阶段图/坐标框架 | 稳定 | 固定 PHYS-001 配置 |
| B0-04 状态补丁可按 bodyId 更新多物体扩展位 | `model/simulator` | Unit | 多体状态补丁 | 稳定 | 只验证速度与不可变性，未测未知 bodyId |
| B0-05 能量校验器只读结果且守恒场景漂移为零 | `model/energy`, `model/simulator` | Unit | 能量守恒校验 | 稳定 | 单一抛体场景，容差 `1e-5` |

### 2.3 `benchmark.test.ts`（6）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| B-01 benchmark 结构、状态与题号分布 | `tests/benchmarkSupport` + JSONL | Benchmark | V1.0 基准完整性 | 稳定（文件依赖） | 硬编码 32 条与状态分布 |
| B-02 每题 targets/answers 一致且 exact 与 value 不冲突 | `tests/benchmarkSupport.assertGoldConsistency` | Benchmark | 基准答案一致性 | 稳定（文件依赖） | `evaluateExact` 仅识别固定模式 |
| B-03 数据词汇可被 Builder 映射覆盖 | `problem/bridge` + benchmark | Benchmark | 词汇映射覆盖 | 稳定（文件依赖） | 只检查词汇存在，不检查翻译后物理正确性 |
| B-04 精确式求值支持数值式并识别符号式 | `tests/benchmarkSupport.evaluateExact` | Benchmark | 精确式解析 | 稳定 | 符号式返回 `undefined`，无异常输入测试 |
| B-05 符号答案题保持符号，不伪造数值 | benchmark `PRO-04` | Benchmark | 符号答案保护 | 稳定（文件依赖） | 仅一题 |
| B-06 PRO-01 可用基准 gold 端到端求解并对齐答案 | `parser/assemble`, `builder`, `model/simulator`, `solve` | Integration | 基准题端到端 | 稳定 | 仅 PRO-01 一题做端到端 |

### 2.4 `bridgeContract.test.ts`（4）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| BR-1 IR 封闭词表在桥中都有明确映射或明确不支持 | `problem/bridge` | Contract | IR→Config 词表封闭性 | 稳定 | 只检查键存在 |
| BR-2 benchmark 词汇映射已并入正式桥，且落点都在 IR 词表内 | `problem/bridge` + benchmarkSupport | Contract | 词汇桥统一 | 稳定 | 显式跳过 `centripetal` 与 `undefined` 映射 |
| BR-3 Builder 从 IR 声明取 id 与 kind，不再写死 geometry.ground | `parser/rule`, `builder` | Integration | Builder 消费 IR 声明 | 稳定 | 只改 id，不改 kind/参数 |
| BR-4 无法翻译的 IR 声明被显式拒绝，不静默丢弃 | `problem/bridge`, `builder` | Contract | 显式失败 | 稳定 | 只注入未知 `geometry.kind` |

### 2.5 `capabilityContract.test.ts`（3）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| CAP-1 defineCapability 补齐所有维度且复制数组，防止清单被外部改动 | `problem/capability` | Contract | 能力清单不可变 | 稳定 | 只抽查部分数组字段 |
| CAP-2 多场景 extensions 合并去重，不污染原始清单 | `problem/capability` | Contract | 扩展合并 | 稳定 | 用探针清单，非真实场景 |
| CAP-3 recipe 声明的 extensions 会放行运行时校验，核心联合不必放宽 | `capability`, `validate`, `scenarios/registry` | Contract | 扩展种类校验 | 稳定 | 修改全局注册表（文件内探针） |

### 2.6 `generatedContracts.test.ts`（4）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| GEN-1 注册表每个场景自动生成一组完整契约用例 | `problem/contractCases`, `scenarios/registry` | Contract | 契约自动生成 | 稳定 | 依赖当前注册表场景集合 |
| GEN-2 内置场景契约完备：没有无法自动生成测试的缺口 | `problem/contractCases` | Contract | 契约完备性 | 稳定 | 同上 |
| GEN-3 新增场景成本：一条新 capability 描述即自动产出全套契约，测试零改动 | `problem/capability`, `contractCases` | Contract | 新增场景成本 | 稳定 | 探针不参与真实装配 |
| GEN-4 自动生成的样例题面都能走通解析→构建→仿真 | `parser/rule`, `builder`, `model/simulator` | Integration | 样例题面可用性 | 稳定 | 只断言 `frames.length > 0`，不校验答案数值 |

### 2.7 `geometryAdapter.test.ts`（4）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| GA-1 内置几何 adapter 由启动入口一次 import 完成注册 | `render/geometryAdapter`, `geometryAdapters` | Contract | adapter 注册 | 稳定 | 只检查样式字段存在 |
| GA-2 所有内置几何都能经统一入口绘制，核心不含 kind 分支 | `render/modelScene` | Unit | 几何统一绘制 | 稳定（mock canvas） | mock ctx 只记录调用名，不校验像素与参数 |
| GA-3 新几何只需独立注册即可被统一入口绘制 | `render/geometryAdapter`, `modelScene` | Contract | 几何扩展点 | 稳定（mock canvas） | 注册全局状态，依赖文件级隔离 |
| GA-4 capability 声明的 rendererKinds 都有可用 adapter | `capability`, `geometryAdapter` | Contract | 渲染声明一致性 | 稳定 | 只检查存在性 |

### 2.8 `golden.test.ts`（2）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| GOLDEN-0 场景组固定包含 PHYS-001 与 PHYS-002 | `tests/goldenScenarios` | Golden | 基线集合 | 稳定 | 硬编码两个 id |
| GOLDEN-1 PHYS-001 与 PHYS-002 必须同时在数值容差内对齐 golden | `goldenScenarios`, `goldenCompare`, legacy/model simulator | Golden | 冻结基线回归 | 稳定（文件依赖，浮点敏感） | SHA 只记录不判定；PHYS-001 当前 `shaMatch=false`；答案断言用 `1e-9` |

### 2.9 `goldenCompare.test.ts`（11）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| C-01 两个数值完全相等时通过 | `tests/goldenCompare` | Golden | 比较器基础 | 稳定 | 标量 |
| C-02 浮点误差小于 epsilon 时通过 | `tests/goldenCompare` | Golden | 容差内通过 | 稳定 | 未测恰好等于 epsilon 的边界 |
| C-03 浮点误差超过 epsilon 时失败 | `tests/goldenCompare` | Golden | 容差越界失败 | 稳定 | 只检查首个 diff |
| C-04 NaN 与有限数值不相等，NaN 与 NaN 也不相等 | `tests/goldenCompare` | Golden | 非有限值规则 | 稳定 | — |
| C-05 Infinity 与 -Infinity 不相等，Infinity 与有限数值不相等 | `tests/goldenCompare` | Golden | 非有限值规则 | 稳定 | — |
| C-06 null 与 undefined 不相等 | `tests/goldenCompare` | Golden | 特殊值规则 | 稳定 | — |
| C-07 对象字段缺失必须失败 | `tests/goldenCompare` | Golden | 结构完整性 | 稳定 | — |
| C-08 数组长度不同必须失败 | `tests/goldenCompare` | Golden | 结构完整性 | 稳定 | — |
| C-09 数组顺序不同必须失败 | `tests/goldenCompare` | Golden | 结构完整性 | 稳定 | — |
| C-10 嵌套结构递归比较：容差内通过，越界失败并给出路径 | `tests/goldenCompare` | Golden | 递归 diff 路径 | 稳定 | — |
| C-11 epsilon 来源保持 1e-6，不因补充任务被放宽 | `tests/goldenCompare.goldenEpsilon` | Golden | 容差不可放宽 | 稳定 | 未测非数字字符串等非法输入 |

### 2.10 `inclineEndToEnd.test.ts`（4）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| INC-E2E-1 光滑斜面下滑：a=5、t=2√5/5、v=2√5 | `parser/rule`, `builder`, `simulator`, `solve` | Integration | INC-01 端到端 | 稳定 | 单一题面 |
| INC-E2E-2 粗糙斜面摩擦换向：max=5、returns=true、v=2√5 | 同上 | Integration | INC-02 端到端 | 稳定 | 布尔答案只查 `typed` |
| INC-E2E-3 受外力斜面：a=5（沿斜面向上） | 同上 | Integration | INC-03 端到端 | 稳定 | 单一题面 |
| INC-E2E-4 三条 recipe 的能力声明与真实产出一致 | `scenarios/registry`, `builder` | Contract | 能力声明一致性 | 稳定 | 只比对力原语 kind |

### 2.11 `legacyBoundary.test.ts`（3）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| LEG-1 内核 src/model/ 不 import physics 或 legacy | 源码目录扫描 | Contract | 依赖方向 | 稳定（目录依赖） | 静态文本匹配，不覆盖动态 import/路径拼接 |
| LEG-2 src/physics/ 已移除，兼容尾全部在 src/legacy/ | 源码目录扫描 | Contract | 兼容层边界 | 稳定（目录依赖） | 只检查五个文件名 |
| LEG-3 legacy 入口与内核入口都可用，仿真结果形状一致 | `legacy/simulator`, `model/simulator` | Integration | 双入口可用 | 稳定 | 只断言帧非空，不逐帧比对 |

### 2.12 `llmTwoStage.test.ts`（5）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| TS-1 分类提示词短且不含任何参数/问项词表 | `parser/llm.buildClassificationPrompt` | Unit | 两阶段提示词隔离 | 稳定 | 长度阈值 `800` 为硬编码 |
| TS-2 抽取提示词只加载目标场景的词表 | `parser/llm.buildExtractionPrompt` | Unit | 定向词表 | 稳定 | 只比对若干关键词 |
| TS-3 两次调用按分类→定向抽取顺序进行，结果仍能直出答案 | `LlmProblemParser` | Integration | 两阶段链路 | 稳定（mock transport） | 不接真实模型 |
| TS-4 分类阶段报未知场景 / 坏 JSON 时按既有错误口径失败 | `LlmProblemParser` | Integration | 分类失败路径 | 稳定（mock transport） | 只覆盖两类失败 |
| TS-5 twoStage:false 保留单次调用的旧行为 | `LlmProblemParser` | Integration | 兼容开关 | 稳定（mock transport） | 只断言调用次数与状态 |

### 2.13 `milestoneA.test.ts`（9）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| A1 圆弧入口 P0 为 (0, 0) | `scene/sceneConfig` | Unit | PHYS-001 几何 | 稳定 | 默认参数 |
| A2 物体初始位置 Pi = (-4cos30°, 4sin30°) | `scene/sceneConfig` | Unit | PHYS-001 几何 | 稳定 | 默认参数 |
| A3 连接处切线完全匹配斜面方向 | `scene/sceneConfig` | Unit | 几何连续性 | 稳定 | 默认参数 |
| A4 斜面长度与法向正确 | `scene/sceneConfig` | Unit | 几何不变量 | 稳定 | 默认参数 |
| A5 P0 到圆心距离等于半径 | `scene/sceneConfig` | Unit | 几何不变量 | 稳定 | 默认参数 |
| A6 圆心内部使用 √3 而非 1.732 | `scene/sceneConfig` | Unit | 精确常数 | 稳定 | 默认参数 |
| A7 非法参数被拒绝 | `scene/sceneConfig` + `scene/validate` | Unit | 参数校验 | 稳定（间接覆盖） | 只测 4 类非法值；`validateScene` 无直接测试 |
| A8 静态绘制计划：坐标变换与圆弧角度 | `render/staticScene` | Unit | 静态绘制数据 | 稳定 | 固定画布尺寸 |
| A9 界面初始位置与静态图层数据一致 | `render/staticScene` | Unit | 初始渲染一致性 | 稳定 | 不接触真实 DOM |

### 2.14 `milestoneB.test.ts`（10）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| B1 斜面运动与解析解一致 | `model/motions` | Unit | 斜面解析解 | 稳定 | 单段积分 |
| B2 入弧速度 = √(2gL sinα) | `legacy/simulator` | Unit | 事件速度 | 稳定 | 依赖 `dt=0.001` 结果 |
| B3 圆弧帧始终满足几何约束 | `legacy/simulator` | Unit | 圆弧约束 | 稳定 | 全帧扫描，计算量较大 |
| B4 支持力与径向动力学一致 | `model/forces`, legacy frames | Unit | 支持力解析式 | 稳定 | 全帧扫描 |
| B5 脱离点与规格书黄金数据对照 | `legacy/simulator` | Golden | 脱离点黄金值 | 稳定 | 硬编码规格书数值 |
| B6 事件交接位置/速度连续 | `legacy/simulator` | Unit | 事件连续性 | 稳定 | 只检查脱离→抛体首帧 |
| B7 抛体段与解析解一致 | `legacy/simulator` | Unit | 抛体解析解 | 稳定 | 全帧扫描 |
| B8 重新接触轨道后沿轨道滑回，不再直接落地 | `legacy/simulator` | Unit | 撞回行为 | 稳定 | 固定场景 |
| B9 分段机械能守恒，碰撞损失集中在重新接触点 | `legacy/simulator` | Unit | 能量分段守恒 | 稳定 | 损失区间硬编码 `(0.4, 0.5)` |
| B10 事件时间与脱离点随 dt 收敛 | `legacy/simulator` | Unit | 数值收敛 | 稳定（计算较重） | 只比较首末两档 dt 的误差单调性 |

### 2.15 `milestoneC.test.ts`（10）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| C1 时间轴起点与终点帧 | `render/frameInterpolation`, `playback` | Unit | 时间轴边界 | 稳定 | legacy 结果夹具 |
| C2 帧间线性插值 | `render/frameInterpolation` | Unit | 插值 | 稳定 | 只测中点 |
| C3 脱离事件帧精确可回放 | `render/frameInterpolation` | Golden | 事件帧回放 | 稳定 | 硬编码黄金位置/速率 |
| C4 seekToEvent 暂停在脱离瞬间 | `render/playback` | Unit | 事件定位 | 稳定 | 单事件 |
| C5 逐帧、拖动与倍速控制 | `render/playback` | Unit | 播放控制 | 稳定 | 不测 DOM 事件绑定 |
| C6 矢量方向与大小与状态一致 | `render/dynamicScene` | Unit | 箭头渲染数据 | 稳定 | 手造帧，不接画布 |
| C7 图层开关与零支持力 | `render/dynamicScene`, `frameInterpolation` | Unit | 图层开关 | 稳定 | 只断言 label 列表 |
| C8 轨迹绘制数据与当前帧一致 | `render/dynamicScene` | Unit | 轨迹数据 | 稳定 | 单一帧索引 |
| C9 事件标记落在时间轴范围内 | `render/playback` | Unit | 事件范围 | 稳定 | — |
| C10 C 阶段验收清单 | `render/playback` | Golden | 阶段验收 | 稳定 | 与 C3/C4 数值重复 |

### 2.16 `milestoneE-step3.test.ts`（3）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| E3-1 参数化二分定位与独立参考实现一致 | `model/eventSystem` | Unit | 事件二分定位 | 稳定 | 只测有事件与全无事件两路 |
| E3-2 事件记录构建保持旧格式 | `model/eventSystem.buildEvent` | Unit | 事件结构兼容 | 稳定 | 固定输入 |
| E3-3 guard 与 condition 组合决定是否触发 | `model/eventSystem` | Unit | guard/estimateTime | 稳定 | 不测 locate 失败路径 |

### 2.17 `milestoneE-step4.test.ts`（3）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| E4-1 斜面三力与模型解析公式一致 | `model/forces`, `motions` | Unit | 力模型 | 稳定 | 单一场景 |
| E4-2 圆弧支持力与模型解析公式一致 | `model/forces`, `motions` | Unit | 圆弧支持力 | 稳定 | 单一 θ/speed |
| E4-3 注册表按场景力定义构建 | `model/forces` | Contract | 力注册表 | 稳定 | 只测未知力 id 抛错 |

### 2.18 `milestoneE-step5.test.ts`（3）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| E5-1 直线约束与场景几何派生一致 | `model/constraints` | Unit | 直线约束 | 稳定 | 单点 `{s:1}` |
| E5-2 圆弧约束与圆方程一致 | `model/constraints` | Unit | 圆弧约束 | 稳定 | 单点 θ |
| E5-3 抛体运动位置由模型层圆残差一致描述 | `model/motions`, `constraints` | Unit | 运动/约束一致 | 稳定 | 三个时刻点 |

### 2.19 `milestoneE-step6.test.ts`（5）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| E6-1 入弧事件判定与约束切换 | `model/events`, `eventSystem` | Unit | 入弧事件 | 稳定 | 基于 legacy 帧反推 q |
| E6-2 脱离事件判定与约束解除 | `model/events` | Unit | 脱离事件 | 稳定 | 手动改写 `q.theta` |
| E6-3 撞回事件判定与冲量动作 | `model/events` | Unit | 撞回冲量 | 稳定 | 手动构造 `previous` |
| E6-4 轨道末端与落地事件 | `model/events` | Unit | 终止事件 | 稳定 | LANDING 用手造上下文 |
| E6-5 事件注册表按阶段提供定义 | `model/events` | Contract | 事件注册表 | 稳定 | 默认五个事件 |

### 2.20 `milestoneE-step7.test.ts`（2）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| E7-1 模型驱动主循环与冻结基线在数值容差内一致 | `legacy/simulator`, `goldenCompare` | Golden | 主循环基线 | 稳定（文件依赖，浮点敏感） | SHA 不参与断言；当前 `shaMatch=false` |
| E7-2 stageGraph 决定阶段到运动模型的路由 | `model/motions`, `legacy/simulator` | Integration | 阶段路由 | 稳定 | 两条模型路径同运行时逐位 hash 相等 |

### 2.21 `milestoneE-step8.test.ts`（3）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| E8-1 静态标签由场景几何派生 | `render/staticScene`, `renderConfig` | Unit | 标签派生 | 稳定 | 固定画布与默认场景 |
| E8-2 箭头样式来自配置 | `render/dynamicScene`, `renderConfig` | Unit | 样式配置化 | 稳定 | 不验证真实绘制 |
| E8-3 倍速白名单来自配置 | `render/playback` | Unit | 倍速配置 | 稳定 | 不验证 UI 下拉项 |

### 2.22 `milestoneP-step0.test.ts`（10）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| P0-1 高考题解析结果通过参数契约校验 | `problem/validate` | Contract | IR 契约 | 稳定 | 手造完整 IR 夹具 |
| P0-2 缺少场景必需量 h 时进入 missing_information 而非抛异常 | `problem/validate` | Contract | 缺参状态 | 稳定 | 单一必填量 |
| P0-3 accelerationMode 非 magnitude 时拒绝 | `problem/validate` | Contract | 输出声明校验 | 稳定 | 单字段 |
| P0-4 置信度越界时拒绝 | `problem/validate` | Contract | 置信度边界 | 稳定 | 只测 >1 |
| P0-5 LLM 解析器输出使用同一契约 | `problem/validate` | Contract | 解析器同契约 | 稳定 | 只改 `parseMeta` |
| P05-1 关系的 contacts side 与引擎对齐，非法引用被拒绝 | `problem/validate` | Contract | 关系校验 | 稳定 | 两类非法输入 |
| P05-2 ready_for_simulation 不能带 required 未知量 | `problem/validate` | Contract | 状态一致性 | 稳定 | — |
| P05-3 单位原值双保留与图片区域可追溯 | `problem/validate` | Contract | 原始值/bbox | 稳定 | 只测 bbox 长度非法 |
| P05-4 候选事件必须是 pending_physics | `problem/validate` | Contract | 候选事件状态 | 稳定 | 单字段 |
| P05-5 绳连接关系可表达但不伪装成已支持 | `problem/validate` | Contract | 未支持能力声明 | 稳定 | 只验证契约表达，不验证引擎支持 |

### 2.23 `milestoneP-step1.test.ts`（6）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| P1-1 真实高考题文本解析为完整 ProblemIR | `parser/rule` | Integration | PHYS-002 题面解析 | 稳定 | 单一题面 |
| P1-2 纯文本单位与 cm 换算保留原始值 | `parser/rule`, `parser/units` | Integration | 单位换算 | 稳定 | cm/cm·s⁻¹ 两种 |
| P1-3 缺少 g 时产出 missing_information 与 required unknown | `parser/rule`, `validate` | Integration | 缺参路径 | 稳定 | 只测缺 g |
| P1-4 非水平抛体场景明确拒绝 | `parser/rule` | Integration | 不支持场景 | 稳定 | 单一反例 |
| P1-5 题面为空时拒绝 | `parser/rule` | Integration | 空输入 | 稳定 | 纯空格 |
| P1-6 规则版实现统一 ProblemParser 接口且保留原文依据 | `parser/rule`, `parser/index` | Contract | 解析器接口 | 稳定 | 只检查 span/evidence 存在 |

### 2.24 `milestoneP-step15.test.ts`（4）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| P1.5-1 用户补 g 后进入 ready_for_simulation 并保留修正记录 | `problem/corrections` | Integration | 用户补参 | 稳定 | 固定时间戳 |
| P1.5-2 补 h 后联动更新地面坐标 | `problem/corrections` | Integration | 几何联动 | 稳定 | 只测 h→ground.y |
| P1.5-3 修正已有值保留原始识别值 | `problem/corrections` | Integration | 修正留痕 | 稳定 | 单字段 v0 |
| P1.5-4 未知参数需显式提供单位 | `problem/corrections` | Integration | 单位必填 | 稳定 | 只测 mass |

### 2.25 `milestoneP-step2.test.ts`（7）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| P2-1 ProblemIR 构建出可执行的 ModelSceneConfig | `builder` | Integration | IR→Config | 稳定 | 单一 PHYS-002 IR |
| P2-2 引擎结果与解析解一致：t=0.4s / x=0.8m / \|v\|=√20 | `model/simulator` | Integration | PHYS-002 解析解 | 稳定 | 与 Golden/B-06 数值重复 |
| P2-3 问项答案由模拟结果映射，加速度取绝对值 | `problem/solve` | Integration | 答案映射 | 稳定 | 三问项 |
| P2-4 缺参数时不构建，抛 missing_parameter | `builder` | Integration | 构建失败路径 | 稳定 | 缺 g |
| P2-5 用户补参后可正常构建并求解 | `corrections`, `builder`, `solve` | Integration | 补参后链路 | 稳定 | 数值与 P2-2 重复 |
| P2-6 非水平抛体场景拒绝构建 | `builder` | Integration | 场景支持边界 | 稳定 | 手造 fake IR |
| P2-7 单位换算后构建的配置与解析解一致 | `parser/units`, `builder`, `simulator` | Integration | 换算后端到端 | 稳定 | 与 P1-2/P2-2 重复 |

### 2.26 `milestoneP-step3.test.ts`（42）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| P3-1 模型帧插值：端点命中、中点线性 | `render/modelFrame` | Integration | 模型帧插值 | 稳定 | 只测中点 |
| P3-2 事件时刻可精确回放，位置与速度一致 | `render/modelFrame` | Integration | 事件帧回放 | 稳定 | 单事件 LANDING |
| P3-3 播放控制：逐帧、拖动、倍速、跳到事件 | `render/modelPlayback` | Integration | 模型播放控制 | 稳定 | 不测 DOM 绑定 |
| P3-4 视图自动适配：全部帧与事件都落在画布内 | `render/modelScene` | Integration | 视图适配 | 稳定 | 固定画布 |
| P3-5 视图坐标方向正确：y 向上、x 向右 | `render/modelScene` | Integration | 坐标方向 | 稳定 | — |
| P3-6 矢量箭头：标签、方向与长度 | `render/modelScene` | Integration | 箭头数据 | 稳定 | 不接触画布 |
| P3-7 图层开关与零矢量不绘制 | `render/modelScene` | Unit | 图层开关 | 稳定 | 只断言 label |
| P3-8 轨迹点数与当前帧一致 | `render/modelScene` | Integration | 轨迹数据 | 稳定 | 单索引 |
| P3-9 事件表数据：坐标与 \|a\| 全部来自引擎 | `problem/solve`, `model/simulator` | Integration | 事件表数据源 | 稳定 | 与 P2-2 数值重复 |
| P3-10 空结果场景不抛错（视图最小跨度保护） | `render/modelScene` | Unit | 退化输入 | 稳定 | 手造单帧结果 |
| P3-11 新管线重跑 PHYS-001：帧数与事件数与 legacy 完全一致 | `model/simulator`, `legacy/simulator` | Integration | 新旧管线一致性 | 稳定（计算较重） | 硬编码 3336/4 |
| P3-12 新管线重跑 PHYS-001：时间/位置/速度逐帧偏差为 0 | 同上 | Integration | 逐帧一致性 | 稳定（计算较重） | 逐位相等，跨平台浮点敏感 |
| P3-12b 加速度仅在初始帧不同：legacy 为 0，新管线给出真实值 | 同上 | Integration | 已知差异固化 | 稳定 | 依赖 legacy 初始加速度瑕疵 |
| P3-13 新管线重跑 PHYS-001：初始帧受力记录完整（含 N 与 f） | 同上 | Integration | 初始受力 | 稳定 | 只查键存在 |
| P3-14 新管线重跑 PHYS-001：四个事件时刻与阶段序列一致 | 同上 | Integration | 事件序列 | 稳定 | 与 B5/C9 重复 |
| P3-15 新管线重跑 PHYS-001：视图覆盖斜面、圆弧与全部事件 | `render/modelScene` | Integration | 视图覆盖 | 稳定 | 允许 ±1px 容差 |
| P3-16 新管线重跑 PHYS-001：播放控制可定位四个事件 | `render/modelPlayback` | Integration | 事件跳转 | 稳定 | 硬编码 duration |
| P3-17 新管线重跑 PHYS-001：脱离瞬间支持力为零、撞回后法向速度归零 | `render/modelFrame`, `simulator` | Golden | 脱离/撞回回归 | 稳定 | 与 B5/C3/C10 数值重复 |
| P3-18 新管线视图为等距映射：几何不变形、方向不翻转 | `render/modelScene` | Integration | 等距映射 | 稳定 | 只验两点距离与方向 |
| P3-19 有效数字计数符合规则：整数末尾 0 不计，小数部分全计 | `problem/answerFormat` | Unit | 有效数字 | 稳定 | — |
| P3-20 答案格式由已知量推断：最少 1 位 → 按高考习惯取 2 位 | `problem/answerFormat.resolveAnswerFormat` | Unit | 格式推断 | 稳定 | 单一 IR |
| P3-21 标准题答案按规范显示：= 0.4 s / = 0.8 m / = 2√5 m/s | `problem/answerFormat` | Unit | 答案展示 | 稳定 | 与 P2-3 答案重复 |
| P3-22 题目显式要求被解析并优先采用 | `parser/rule`, `answerFormat` | Unit | 显式精度要求 | 稳定 | 2/3 位两种 |
| P3-23 小数位要求优先于有效数字（仅影响参考小数值） | `parser/rule`, `answerFormat` | Unit | 精度优先级 | 稳定 | — |
| P3-24 大数按有效数字进位并转科学计数法 | `problem/answerFormat` | Unit | 科学计数法 | 稳定 | 三个样本 |
| P3-25 精度不同只影响参考小数，不改变精确形式与精确值 | `problem/answerFormat` | Unit | 精确值稳定 | 稳定 | 2/3 位两种 |
| P3-26 事件跳转按钮按实际事件生成：抛体 1 个，PHYS-001 4 个 | `render/labels` | Unit | 事件标签 | 稳定 | 不生成真实按钮 |
| P3-27 每个事件都能被播放控制器定位（不依赖特定事件存在） | `render/modelPlayback` | Unit | 事件定位失败路径 | 稳定 | — |
| P3-28 阶段标签覆盖 PHYS-001 与抛体的全部阶段 | `render/labels` | Unit | 阶段标签 | 稳定 | 只覆盖两场景 |
| P3-29 根号化到最简：√20 → 2√5、√12 → 2√3 | `problem/exactForm` | Unit | 精确形式 | 稳定 | 五个样本 |
| P3-30 除不尽的分式保持分式，不化成小数 | `problem/exactForm` | Unit | 分式保留 | 稳定 | — |
| P3-31 负号不丢失 | `problem/exactForm` | Unit | 符号处理 | 稳定 | — |
| P3-32 根号开得尽时降为整数或分式 | `problem/exactForm` | Unit | 根式化简 | 稳定 | — |
| P3-33 精确形式必须数值忠实（还原后与原值一致） | `problem/exactForm` | Unit | round-trip | 稳定 | 测试内自带求值器 |
| P3-33b 无理常数不被硬凑成根式 | `problem/exactForm` | Unit | 回退策略 | 稳定 | π/e/ln2 三样本 |
| P3-34 最终答案与事件表都用精确形式，仅实时读数用纯小数 | `problem/answerFormat` | Unit | 展示口径 | 稳定 | 事件表用同一函数复现 |
| P3-35 三个问项答案全部为精确形式且带单位 | `problem/answerFormat` | Unit | 最终答案 | 稳定 | 与 P3-21 重复 |
| P3-36 事件表按精确形式规则显示：能精确表达的给精确形式 | `render/eventTable` | Unit | 事件表精度 | 稳定 | 硬编码四个事件预期 |
| P3-37 事件坐标的近零残差吸附为 0，不外泄浮点噪声 | `render/eventTable`, `answerFormat` | Unit | 零残差吸附 | 稳定 | 固定残差样本 |
| P3-38 事件表 HTML 不出现非物理残差与长串小数 | `render/eventTable` | Unit | HTML 文本质量 | 稳定（字符串，非 DOM） | 只做正则检查 |
| P3-39 事件表比最终答案多保留一位有效数字 | `render/eventTable` | Unit | 精度口径差异 | 稳定 | 手造值 |
| P3-40 精确形式单元格附参考小数，小数单元格不重复 | `render/eventTable.eventCellText` | Unit | 单元格格式 | 稳定 | 含 HTML 片段断言 |

### 2.27 `milestoneP-step4-llm.test.ts`（14）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| P4-10 抠 JSON：容忍代码围栏、前后解释文字与嵌套花括号 | `parser/llm.extractJsonObject` | Unit | JSON 容错 | 稳定 | 字符串内花括号样本单一 |
| P4-11 模型输出非法 JSON 或缺少 JSON 时报 parse_failed | `parser/llm.extractJsonObject` | Unit | JSON 失败路径 | 稳定 | — |
| P4-12 LLM 解析产出与规则版一致的 ProblemIR | `LlmProblemParser`, `parser/rule` | Integration | LLM/规则同 IR | 稳定（mock transport） | 固定 payload |
| P4-13 原文单位走确定性换算：80cm → 0.8m，且保留 rawValue | `LlmProblemParser`, `parser/units` | Integration | 单位换算 | 稳定（mock transport） | rawValue 与题面文本不一致仍被接受 |
| P4-14 LLM 结果能直接跑出与规则版相同的答案 | 全链路 | Integration | LLM 答案一致 | 稳定（mock transport） | 与 P2-2 数值重复 |
| P4-15 不支持的场景报 unsupported_scenario | `LlmProblemParser` | Integration | 场景失败路径 | 稳定（mock transport） | — |
| P4-16 模型编造问项 id 时报 parse_failed（不让下游拿到不认识的 target） | `LlmProblemParser` | Integration | 词表防御 | 稳定（mock transport） | 单问项 |
| P4-17 模型没抽到已知量时报 no_parameters | `LlmProblemParser` | Integration | 空参数失败 | 稳定（mock transport） | — |
| P4-18 模型漏抽 g 时不兜默认值，仍走 missing_information | `LlmProblemParser` | Integration | 不猜默认值 | 稳定（mock transport） | 与 P1-3 重复 |
| P4-19 回退链：AI 失败自动落到规则版，并记录尝试原因 | `ParserChain` | Integration | 回退链 | 稳定（mock transport） | 只测两次调用 |
| P4-20 回退链：AI 成功时不触发规则版 | `ParserChain` | Integration | 回退链短路 | 稳定（mock transport） | — |
| P4-21 全链失败时报 parse_failed 并汇总原因 | `ParserChain` | Integration | 全链失败 | 稳定（mock transport） | 失败汇总只断言 `parse_failed` |
| P4-22 系统提示词包含场景、必抽已知量与问项词表 | `parser/llm.buildSystemPrompt` | Unit | 提示词词表 | 稳定 | 与 SC-4 重叠 |
| P4-23 toExtraction 对非法 confidence 做夹紧，缺省问项进 warnings | `parser/llm.toExtraction` | Unit | 字段夹紧 | 稳定 | 只测 confidence=7 与空 targets |

### 2.28 `milestoneP-step4.test.ts`（9）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| P4-1 缺参题面产出 missing_information 与 required 未知量 | `parser/rule`, `unknowns` | Integration | 缺参识别 | 稳定 | 与 P1-3 重复 |
| P4-2 补参表单字段由 unknowns 派生，带中文标签与默认单位 | `problem/unknowns.buildUnknownFields` | Unit | 表单字段派生 | 稳定 | 单字段 |
| P4-3 完整题面没有补参字段 | `problem/unknowns` | Integration | ready 状态 | 稳定 | — |
| P4-4 表单空值判断：必填项未填时返回 true | `problem/unknowns.hasRequiredBlanks` | Unit | 空值判定 | 稳定 | 只测空格字符串 |
| P4-5 用户输入解析为 UserCorrection，空值跳过 | `problem/unknowns.parseUnknownInputs` | Unit | 输入解析 | 稳定 | — |
| P4-6 非数字输入被拒绝并列出字段 | `problem/unknowns` | Unit | 非法输入 | 稳定 | 单字段 |
| P4-7 补参后状态转为 ready_for_simulation 且写入 revisions | `problem/corrections` | Integration | 补参状态 | 稳定 | 与 P1.5-1 重复 |
| P4-8 补参后的题面与原生题面算出完全相同的答案 | `corrections`, `builder`, `simulator`, `solve` | Integration | 补参等价性 | 稳定 | 与 P2-5 重复 |
| P4-9 部分补参仍缺参时保持 missing_information | `parser/rule`, `corrections` | Integration | 部分补参 | 稳定 | 只补 g |

### 2.29 `milestoneP-step5-image.test.ts`（9）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| P5-1 图片 data URL 校验：支持 png/jpeg/webp/gif，拒绝路径与普通文本 | `parser/llm.isImageDataUrl` | Unit | 图片格式校验 | 稳定 | base64 合法性与 MIME 探测较弱 |
| P5-2 多模态 content part：无图片时保持纯文本，有图片时追加 image_url | `parser/llm.buildUserContent` | Unit | 多模态请求体 | 稳定 | 无图片数量上限测试 |
| P5-3 LLM 解析器把图片透传给 transport | `LlmProblemParser` | Integration | 图片透传 | 稳定（mock transport） | 不接真实视觉模型 |
| P5-4 没有文字只有图片时允许解析（user 用兜底提示） | `LlmProblemParser` | Integration | 纯图片输入 | 稳定（mock transport） | — |
| P5-5 文字与图片都为空报 invalid_text | `LlmProblemParser` | Integration | 空输入 | 稳定（mock transport） | — |
| P5-6 非法图片格式在发请求前就被拒绝 | `LlmProblemParser` | Integration | 请求前校验 | 稳定（mock transport） | 只测文件路径 |
| P5-7 fetch transport 构造 OpenAI 兼容的多模态请求体 | `parser/llm.createFetchTransport` | Integration | fetch 请求体 | 稳定（fake fetch） | 只测成功响应 |
| P5-8 规则版忽略图片，行为不变 | `parser/rule` | Integration | 规则版图片兼容 | 稳定 | — |
| P5-9 回退链同样透传图片给 AI 解析器 | `ParserChain` | Integration | 回退链图片透传 | 稳定（mock transport） | 只测成功路径 |

### 2.30 `milestoneP-step5-proxy.test.ts`（6）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| P5-10 代理请求：Key 只进 Authorization，模型由环境变量决定 | `server/api.buildProxyRequest` | Unit | Key 隔离 | 稳定 | 不测无 apiKey 分支 |
| P5-11 未配置上游时返回 503，不把请求发出去 | `server/api.handleChat` | Integration | 缺配置失败 | 稳定（mock fetch） | — |
| P5-12 非法 JSON 返回 400 | `server/api.handleChat` | Integration | 请求体校验 | 稳定（mock res） | — |
| P5-13 上游失败返回 502 并带原因 | `server/api.handleChat` | Integration | 上游异常 | 稳定（mock fetch） | 只测 throw，不测 HTTP 5xx 响应 |
| P5-14 端到端：本地 mock 上游 + 真实 HTTP 代理 + 图片透传 | `server/api.createApiServer` | Integration | 代理端到端 | 环境相关（127.0.0.1 随机端口） | 依赖本地监听权限与 `process.cwd()` |
| P5-15 静态托管：/problem.html 可访问，目录穿越被拒绝 | `server/api.createApiServer` | Integration | 静态托管安全 | 环境相关（本地端口 + cwd） | 只测一种穿越字符串 |

### 2.31 `outputSources.test.ts`（4）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| OS-1 state_q / scalar / body_state 默认取末帧 | `problem/solve` | Unit | 输出源取值 | 稳定 | 手造仿真结果 |
| OS-2 指定 eventType 时从事件帧取值，含事件 action 写入的标量 | `problem/solve` | Unit | 事件帧取值 | 稳定 | — |
| OS-3 缺失字段与缺失事件分别报出可区分的原因 | `problem/solve` | Unit | 失败原因区分 | 稳定 | 两种失败 |
| OS-4 单体场景 body_state 回退到 state.body，加速度仍取模长 | `problem/solve` | Unit | 单体回退 | 稳定 | — |

### 2.32 `p1a.test.ts`（6）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| P1a-1 外力沿斜面向上时合成加速度为 5 m/s² | `model/motions` | Unit | 外力模型 | 稳定 | 单步积分 |
| P1a-2 圆弧上升在 v=0 处反向，不误判脱离 | `model/simulator`, `events` | Unit | 转折点事件 | 稳定 | 手造 config |
| P1a-3 外侧圆弧在 N=0 处脱离 | `model/simulator`, `events` | Unit | 外侧脱离 | 稳定 | 手造 config |
| P1a-4 抛体落到斜面：到达面事件给出 t=2s、x=20m | `model/simulator`, `events` | Unit | 到达面事件 | 稳定 | 手造 config |
| P1a-5 抛体命中竖直平面：到达面事件给出 t=1s、x=10m | `model/simulator`, `events` | Unit | 到达面事件 | 稳定 | 手造 config |
| P1a-6 新事件可由配置 id 解析，且默认注册表仍为五个旧事件 | `model/events` | Contract | 事件注册表 | 稳定 | 与 REG-1/E6-5 重复 |

### 2.33 `p1b-contact.test.ts`（4）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| P1b-11 CON-03 板块相对滑动：共同速度 1、相对位移 5 | `model/contact`, `simulator` | Unit | 相对滑动 | 稳定 | 手造两体 config |
| P1b-12 CON-05 静摩擦临界：不滑动，共同加速度 4 | `model/contact` | Unit | 静摩擦临界 | 稳定 | 单临界值 |
| P1b-13 弹性碰撞：等质量速度交换，恢复系数 e=1 | `model/simulator`, `events` | Unit | 弹性碰撞 | 稳定 | 只测 e=1 |
| P1b-14 接触模型注册表与事件解析 | `model/constraints`, `motions`, `events` | Contract | 接触注册表 | 稳定 | 默认五事件重复断言 |

### 2.34 `p1b-rope.test.ts`（4）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| P1b-7 CON-01 水平桌面+悬挂：a=10/3、T=20/3 | `model/simulator`, `solve` | Unit | 连接体解析解 | 稳定 | 与 E2E-2 数值重复 |
| P1b-8 CON-02 斜面+悬挂：a=5、T=10 | `model/simulator` | Unit | 连接体解析解 | 稳定 | 手造 config |
| P1b-9 CON-04 缺悬挂质量：missing_information 与未知量 m_B | benchmark 数据 | Unit | 缺参基准 | 稳定（文件依赖） | 只检查 benchmark 记录 |
| P1b-10 绳/滑轮注册表可构造，默认事件仍为五个 | `model/forces`, `constraints`, `motions`, `events` | Contract | 绳模型注册表 | 稳定 | 默认五事件重复断言 |

### 2.35 `p1b-spring.test.ts`（6）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| P1b-1 SPR-01 竖直弹簧静平衡：弹力与重力抵消，伸长 0.1m | `model/forces`, `constraints` | Unit | 静平衡 | 稳定 | 手造状态 |
| P1b-2 SPR-02 水平弹簧振子：ω=10、T=0.2π、vmax=1 | `model/simulator`, `events` | Unit | 弹簧振子 | 稳定 | 手造 config |
| P1b-3 SPR-03 压缩 0.2m 释放：原长处脱离，vmax=√2 | `model/simulator`, `events` | Unit | 弹簧脱离 | 稳定 | 手造 config |
| P1b-4 SPR-04 竖直下落：平衡位置 x=0.1、最低点 x=0.2 | `model/simulator`, `energy`, `solve` | Unit | 竖直弹簧 | 稳定 | 含答案层垂直切片 |
| P1b-5 MUL-01 自由落体 0.8m 接弹簧：最大压缩 (1+√17)/10 | `model/simulator`, benchmark | Unit | 组合场景 | 稳定 | 手造 config |
| P1b-6 注册表覆盖弹簧模型；SPR-05 缺质量召回仍由 benchmark 守护 | `model/forces`, `constraints`, `motions`, `events`, benchmark | Contract | 弹簧注册表与缺参基准 | 稳定 | 默认五事件重复断言 |

### 2.36 `p1b-xtra.test.ts`（3）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| P1b-15 XTRA-01 活动劈：a_rel=80/13，劈向左加速 | `model/simulator`, `motions` | Unit | 活动劈解析解 | 稳定 | 手造 config |
| P1b-16 XTRA-02 两球竖直相遇：t=1s、h=15m | `model/simulator`, `events` | Unit | 两球相遇 | 稳定 | 手造 config |
| P1b-17 XTRA 注册表与闭式解 | `model/motions`, `events` | Contract | XTRA 注册表 | 稳定 | 默认五事件重复断言 |

### 2.37 `primitiveRegistry.test.ts`（5）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| REG-1 内置原语集合完整，默认事件集合仍是 5 个旧事件 | `model/{forces,constraints,motions,events}` | Contract | 内置原语完整 | 稳定 | 依赖硬编码 id 列表 |
| REG-2 扩展原语由独立文件注册，重复注册被拒绝 | `fixtures/extensionPrimitives`, `model/motions` | Contract | 扩展注册 | 稳定（文件级全局状态） | 只验证 motion 重复注册 |
| REG-3 扩展运动模型经全局注册表进入主循环并产出正确位移 | `model/simulator` | Integration | 扩展模型入主循环 | 稳定（文件级全局状态） | 单一匀速模型 |
| REG-4 能力清单声明的扩展能被校验桥核对 | `model/primitiveExtensions` | Contract | 扩展声明核对 | 稳定 | 只测一个未注册 id |
| REG-5 扩展事件可以被 Config 按 id 解析 | `model/events` | Contract | 扩展事件解析 | 稳定 | — |

### 2.38 `scenarioContract.test.ts`（6）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| SC-1 目录与需求从 capability 派生，不再保存第二份场景清单 | `parser/catalog`, `scenarios/registry` | Contract | 场景清单单一来源 | 稳定 | 依赖当前注册表 |
| SC-2 问项与答案取值逐一对齐，且取值词汇来自 capability | `capability`, `builder`, `solve` | Contract | 输出源声明 | 稳定 | 用同一 IR 替换 `scenario.kind` |
| SC-3 Builder 只做注册分派；用途与行为保持一致 | `builder`, `scenarios/registry` | Contract | Builder 分派 | 稳定 | 单一场景 |
| SC-4 LLM 提示词从 capability 生成，包含场景、已知量、问项与假设词表 | `parser/llm.buildSystemPrompt` | Contract | 提示词派生 | 稳定 | 与 P4-22 重叠 |
| SC-5 场景骨架来自 recipe：缺参仍由统一评估产出 unknowns | `parser/assemble`, `scenarios/registry` | Integration | 骨架派生 | 稳定 | 单一 recipe |
| SC-6 capability 声明的原语、取值与渲染词汇与真实 Config 一致 | `capability`, `builder`, `parser/rule` | Contract | 声明与实现一致 | 稳定 | 逐场景样例题面 |

### 2.39 `scenarioEndToEnd.test.ts`（3）

| 测试名称 | 被测模块 | 类型 | 验收能力 | 稳定性 | 当前局限 |
| --- | --- | --- | --- | --- | --- |
| E2E-1 SPR-01 题面直出弹簧伸长量 0.1 m | `parser/rule`, `builder`, `simulator`, `solve` | Integration | SPR-01 题面直出 | 稳定 | 题面硬编码在测试内 |
| E2E-2 CON-01 题面直出加速度 10/3 与张力 20/3 | 同上 | Integration | CON-01 题面直出 | 稳定 | 与 P1b-7 数值重复 |
| E2E-3 三个已注册场景共用一条目录与提示词 | 同上 | Integration | 场景注册统一 | 稳定 | 只验证抛体答案 0.4 |

## 3. 模块覆盖矩阵（事实）

| 业务模块 | 主要测试文件 | 保护形态 |
| --- | --- | --- |
| `scene/sceneConfig` + `scene/validate` | `milestoneA`, `batch0`, `milestoneB`, `milestoneE-step4/5/7/8` | A1–A7 几何/参数；`validateScene` 经 `buildScene` 间接覆盖 |
| `legacy/simulator` + `legacy/adapters` + `legacy/integrator` | `milestoneB`, `milestoneC`, `goldenScenarios`, `milestoneE-step6/7`, `legacyBoundary` | PHYS-001 事件/能量/收敛、双入口 |
| `model/{forces,constraints,motions,contact,eventSystem,events,energy,simulator,primitiveExtensions}` | `milestoneE-step3/4/5/6`, `milestoneB`, `batch0`, `p1a`, `p1b-*`, `primitiveRegistry` | 解析公式、注册表、扩展点、Golden 回归 |
| `problem/parser/{rule,llm,assemble,catalog,chain,units}` | `milestoneP-step1/4-llm`, `llmTwoStage`, `bridgeContract`, `scenarioContract`, `benchmark` | 规则解析、LLM/回退、两阶段、词表 |
| `problem/{validate,bridge,builder,solve,capability,contractCases,corrections,unknowns,answerFormat,answerValue,answerFormatters,exactForm}` | `milestoneP-step0/1.5/2/3/4`, `bridgeContract`, `capabilityContract`, `generatedContracts`, `outputSources`, `answerValues`, `scenarioContract` | 契约校验、IR→Config、答案取值与格式化 |
| `problem/scenarios/*` | `scenarioContract`, `generatedContracts`, `inclineEndToEnd`, `scenarioEndToEnd` | 能力声明、样例题面、INC/SPR/CON 端到端 |
| `render/{staticScene,frameInterpolation,playback,dynamicScene,modelFrame,modelPlayback,modelScene,labels,eventTable,geometryAdapter,renderConfig}` | `milestoneA`, `milestoneC`, `milestoneE-step8`, `milestoneP-step3`, `geometryAdapter`, `goldenCompare` | 数据层与 HTML 字符串；画布调用为 mock |
| `server/api` | `milestoneP-step5-proxy` | 请求构造、错误状态、真实本地 HTTP 代理、静态托管 |
| `render/{pageRenderer,problemPage}` + `main.ts` / `problemMain.ts` | 无直接测试 | 仅 `P5-15` 验证静态 `problem.html` 可被访问 |

## 4. 只有实现但缺少测试保护的能力

1. **页面装配层**：`src/main.ts`、`src/problemMain.ts`、`src/render/pageRenderer.ts`、`src/render/problemPage.ts` 无直接测试。`mountPage` / `mountProblemPage` 内的 DOM 选择器、按钮事件、`localStorage` 设置、`FileReader` 图片读取、图片预览删除、`?q` / `?scene=phys001` URL 参数、`requestAnimationFrame` 循环均未被测试导入。
2. **静态场景校验器**：`src/scene/validate.ts` 的 `validateScene` 无直接测试；A7 只经 `buildScene` 间接触发四类非法参数。非有限坐标、切线/法向点积、斜面末端是否在圆弧上等分支没有独立断言。
3. **代理服务端边界**：`server/api.handleChat` 未测上游返回非 2xx、上游超时、`Content-Type` 异常、超大请求体、非 POST 方法；`serveStatic` 未测编码穿越变体、缺失文件、目录路径、MIME 回退。
4. **LLM/fetch transport 失败路径**：`createFetchTransport` 只测成功响应；HTTP 4xx/5xx、网络超时、空 `choices`、`choices[0].message.content` 非字符串未测。
5. **Golden 比较器工具边界**：`C-02`/`C-03` 覆盖小于/大于 epsilon，但未测恰好等于 epsilon；`maxDiffs` 截断与 `describeNumericResult` 输出格式未测。
6. **注册表重复注册**：`REG-2` 只覆盖 motion；`GA-1`/`AV-2` 各自覆盖 geometry/formatter；force、constraint、event 的重复注册拒绝没有直接测试。
7. **仿真器边界**：`maxDuration` 在无终止事件时是否按上限停止、非法 `dt`（0/负数/NaN）、空 `bodies`、奇异几何（零半径/零长度）没有直接测试。
8. **答案类型化边界**：`answerValue.castAnswerValue` 的未知 kind、`symbolic` 缺文本、`vector` 分量缺失未测；`exactForm` 未测 `NaN`/`Infinity`/`-0`/超大数/临界舍入。
9. **Benchmark 覆盖广度**：`benchmark.test.ts` 对 32 条仅做结构与词汇检查；端到端数值验证集中在 PRO-01、INC-01/02/03、SPR-01、CON-01 等，其他题号主要由专项 fixture 或基准元数据覆盖。

## 5. 重复验证同一逻辑的情况（不删除，仅登记）

| 重复组 | 相关测试 | 重复内容 |
| --- | --- | --- |
| PHYS-002 抛体数值 | B-06、P2-2、P2-3、P2-5、P2-7、P3-2、P3-9、P3-21、P3-35、P4-8、P4-14、TS-3、E2E-3 | `t=0.4`、`x=0.8`、`\|v\|=√20`（或 `2√5`）反复断言；层次不同但数值 oracle 相同 |
| PHYS-001 脱离点数值 | B5、B6、C3、C4、C10、P3-17、E7-1、GOLDEN-1 | 位置 `(2.992007, 1.910684)`、速率 `1.323105`、`N=0` 多次出现 |
| PHYS-001 帧/事件规模 | P3-11、E7-1、GOLDEN-1、P3-14 | `3336` 帧 / `4` 事件反复断言 |
| 默认五事件注册表 | E6-5、REG-1、P1a-6、P1b-6、P1b-10、P1b-14、P1b-17 | `createEventRegistry().all().length === 5` 多次出现 |
| 播放控制 | C5、C9、P3-3、P3-27、E8-3 | 逐帧/拖动/倍速/事件定位在 legacy 与 model 两套 controller 上重复验证 |
| 补参链路 | P1.5-1/2/3、P4-1/7/8/9、P2-5、P4-18 | `applyUserCorrections` 的状态、revisions、答案等价性反复覆盖 |
| 精确形式 `2√5` | B-04、P3-21、P3-29、P3-33、P3-34、P3-35、P3-40 | 同一根式化简/展示结果多次断言 |
| 提示词词表 | P4-22、SC-4、TS-1、TS-2 | 场景/参数/问项词表在多份提示词测试中出现 |
| capability 声明与 Config 一致 | GEN-2、SC-6、INC-E2E-4 | 声明的 primitives/outputSources 与真实 Config 比对 |
| 几何 id 改名不写死 | B0-01、BR-3 | 同一“从声明取 id/kind”能力分别用模型与 Builder 路径验证 |

补充事实：`goldenCompare.test.ts` 的 C-01～C-11 与 `GOLDEN-1`/`E7-1` 使用同一比较器，但前者验证工具本身、后者验证业务基线，属于分层而非简单重复。

## 6. 测试依赖 UI 或特定运行环境的问题

| 依赖类型 | 涉及测试 | 事实 |
| --- | --- | --- |
| Canvas / 浏览器类型 | GA-2、GA-3 | 通过 `as unknown as CanvasRenderingContext2D` 的 mock ctx，只记录调用名；不验证真实绘制结果 |
| HTML 字符串 | P3-38、P3-40 | 断言 `renderEventTableHtml` 返回字符串，不解析 DOM |
| 本地 HTTP 监听 | P5-14、P5-15 | 绑定 `127.0.0.1:0` 随机端口，依赖本机监听权限、Node `fetch`、服务器关闭逻辑 |
| 当前工作目录 | P5-14、P5-15 | `createApiServer({ root: process.cwd() })`，必须在仓库根目录运行才能访问 `problem.html` |
| 源码目录结构 | LEG-1、LEG-2 | `fileURLToPath(new URL("../src/"))` 后递归扫描，依赖目录与文件名布局 |
| 测试资源文件 | B-01～B-06、GOLDEN-1、E7-1、P1b 系列 | 依赖 `tests/golden/*.json`、`tests/benchmark/*.jsonl` 存在且格式不变 |
| 模块级 `await` / tsx | `milestoneP-step3`、`milestoneP-step4` | 顶层 `await parser.parse(...)` 需要 ESM + `node --import tsx`；不能按普通 CJS 方式加载 |
| 文件级全局注册状态 | REG-*、GA-3、CAP-3 | 通过顶层 import / `register*` 修改进程内注册表；当前 Node test runner 每文件独立进程提供隔离，测试自身未显式清理 |

## 7. 领域逻辑能否独立验证（评估）

- **可以独立验证的部分**：`milestoneA/B/E3/E4/E5/E6/p1a/p1b-*` 直接 import 领域模块，使用解析公式或独立参考实现断言；不依赖 UI、HTTP 或外部服务。Unit 共 108 条，是领域逻辑的主要保护。
- **契约层可独立验证但不等价于物理正确性**：Contract 共 45 条，覆盖注册表、词表、能力声明、依赖方向与失败口径；它们证明“接线正确”，不证明数值正确。
- **跨层验证依赖真实资源**：Integration 共 75 条，多数走 `RuleProblemParser → buildSceneConfig → runModelConfigSimulation → solveTargets`，使用 benchmark/golden 作为 oracle；可脱离 UI，但依赖测试资源与 Node 环境。
- **Golden 保护边界**：Golden 共 18 条，当前 pass 条件为“结构不变量 + 数值容差”，Canonical SHA 只留痕。PHYS-001 的 SHA 漂移仍在日志中可见，不能被解释为已修复。
- **Benchmark 保护边界**：Benchmark 共 5 条，聚焦 V1.0 数据集结构、一致性与 PRO-01 端到端抽查。
- **不可独立验证的部分**：`pageRenderer` / `problemPage` 的 DOM 装配与事件绑定没有对应测试；`server/api` 的真实 HTTP 路径仅两条，且要求本地端口可用。

## 8. 缺少的异常、边界条件与失败路径测试（待补建议）

1. `goldenCompare`：epsilon 恰好相等、`maxDiffs` 截断、`describeNumericResult` 格式。
2. `answerValue` / `exactForm` / `parser/units`：未知 cast kind、空 symbolic、非有限数、非法单位、负数/NaN 输入。
3. `parser/rule` / `parser/llm`：冲突题面（文字 vs 图片）、超长文本、多图片上限、分类结果结构异常、单次调用与两阶段调用结果不一致。
4. `createFetchTransport` / `server/api`：HTTP 4xx/5xx、超时、空响应体、非法上游 JSON、无 apiKey、非 POST、编码路径穿越变体。
5. `model/simulator`：无终止事件时 `maxDuration` 上限、非法 `dt`、空场景、奇异几何；`eventSystem` 的 `locateEventTime` 在窗口内始终无事件的失败路径。
6. 注册表：force/constraint/event 的重复注册拒绝；未知 kind 的统一错误口径（目前仅 force id 有 E4-3）。
7. `scene/validate`：非有限坐标、切线/法向不一致、斜面末端脱离圆弧的直接断言。
8. UI：`mountProblemPage` / `mountPage` 的 DOM 缺失、画布上下文为空、localStorage 不可写、FileReader 失败、图片移除、URL 参数分支。

## 9. 待处理建议（不在本次审计执行）

1. 为 `pageRenderer` / `problemPage` 增加独立 UI 测试层（DOM 模拟或浏览器测试），至少覆盖挂载失败、解析失败、缺参表单、补参重算、图片上传/移除、代理与本地 LLM 设置切换。
2. 将 PHYS-002 的 `0.4 / 0.8 / 2√5` 与 PHYS-001 的脱离点数值抽取为共享 oracle 常量或单一数据源，降低多处硬编码漂移风险；**本次不删除任何重复测试**。
3. 对 PHYS-001 Canonical SHA 漂移单独形成处置记录：明确“数值等价但 SHA 不等”的验收口径，禁止把 `numericCompare equal=true` 写成“SHA 已一致”。
4. 按第 8 节补失败路径矩阵，优先 HTTP/LLM 上游异常与仿真器边界。
5. 为 Golden 比较器补充 epsilon 边界与 diff 截断测试，避免容差语义后续被无意修改。
6. 若未来更换测试 runner 为单进程模式，需先处理 REG/GA/CAP 的全局注册表污染问题；当前 runner 的进程隔离不应被视为测试自身保证。
7. `reports/audit/batch1/logs/` 下的本次 TAP/JUnit 日志应随报告一起归档；后续任何“测试通过”结论必须引用对应轮次的原始日志，不得转述。
