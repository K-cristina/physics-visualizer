# PHYS-FRICTION-P2-004-003 执行报告：高考规范精确数值表达

- 任务卡：`specs/tasks/phys-friction-p2-004-003.json`（审批 `approved`；因 002 已合并，本次由 `blocked` 解锁为 `ready`）
- 设计基线：`specs/design/PHYS-FRICTION-P2-004-WORKBENCH-MATH-DESIGN-01.md` §5、§6、§8
- 前置：PR #29（001）与 PR #30（002）均已合并；基线 `main` 为 `497cf6c`（Merge PR #30）
- 工作分支：`feat/phys-friction-p2-004-003-exact-numeric`
- 日期：2026-12-12

---

## A. 范围与原则

- 本任务只做展示层精确表达，不改变 solver、物理模型、案例参数、Golden、播放控制或 KaTeX 依赖版本。
- 精确表达只来自 ViewModel 的显式参数与解析读数，经受控十进制构造与符号算术派生；**不从 IEEE-754 浮点反推分数或根式**。
- 无法证明精确形式的 solver 动态读数统一标记为 `≈`，按 3 位小数显示，不再无意义补齐六位小数。
- 沿用 P2-004-002 的 `renderFormula` / `fillFormulaSource`；本任务扩展插值类型，使 formatter 产出的 LaTeX 片段仍经过 002 白名单校验后才进入 KaTeX。
- 保留单一数据流：`controller.snapshot() → selectTeachingViewModel(result, snapshot) → A/B/C/D/E`；格式化不创建第二物理计算。

---

## B. 完成内容

| 步骤 | 内容 | 状态 |
|---|---|---|
| Step 1 | 同步含 001/002 的最新 main，核对 `mathRenderer` API 与全部学生可见数值输出 | 完成 |
| Step 2 | 实现受控 `ExactValue`、有理数规范化、受控根式、有限小数与近似值 | 完成 |
| Step 3 | 建立 PHYS-FRICTION-001 精确来源映射与符号派生 | 完成 |
| Step 4 | 实现统一文本/LaTeX formatter、单位与公式插值接口 | 完成 |
| Step 5 | B/C、E 五步、临界双侧与全局时钟接入统一格式化 | 完成 |
| Step 6 | 新增精确值与 formatter 测试，更新工作台/E2E 断言 | 完成 |
| Step 7 | 全量门禁、真实浏览器 E2E、截图与本报告 | 完成 |

---

## C. 文件变更

### 新增

| 文件 | 内容 |
|---|---|
| `src/friction/exactValue.ts` | `ExactSource`、`Rational`、`ExactValue`（integer/rational/radical/decimal/approximate）；有理数约分与正分母；有限小数判定；受控平方根化简；精确四则与近似隔离。 |
| `src/friction/numericFormatter.ts` | `formatExactNumber` / `formatExactText` / `formatExactLatex` / `toMathFill` / `exactMatchesSolver`；规范单位正体 LaTeX；近似值 `≈` 标记。 |
| `src/friction/exactFrictionCase.ts` | `buildExactFrictionCase` 与 `caseDisplayValues`；把参数、解析边界和关键检查点映射为可追溯 ExactValue。 |
| `tests/frictionExactValue.test.ts` | EV-1～EV-6：有理数、有限小数、1/3、受控根式、近似隔离、纯函数性。 |
| `tests/frictionNumericFormatter.test.ts` | NF-1～NF-6：文本/LaTeX/单位、公式插值安全、案例与 solver 一致性、解析点与近似点语义、来源可追溯。 |
| 本报告与 `P2-004-003-e2e-output.txt`、6 张 `P2-004-003-*.png` | 实现证据。 |

### 修改

| 文件 | 内容 |
|---|---|
| `specs/tasks/phys-friction-p2-004-003.json` | `status` 从 `blocked` 改为 `ready`，依据 002 已合并。 |
| `src/friction/types.ts` | 新增 `MathFillValue` / `MathFill`，只允许 formatter 产物进入公式插值。 |
| `src/friction/mathRenderer.ts` | `fillFormulaSource` 接受 `MathFill`；数值、formatter 对象之外的字符串仍替换为 `?`；最终 source 仍由 `renderFormula` 白名单校验。 |
| `src/friction/solutionSteps.ts` | 五步文案、公式 LaTeX、临界公式、数值证据与终点总结改用同一 ExactValue；保留 `value: number` 兼容字段，新增 `exact` 与 `display`。 |
| `src/friction/solutionRenderer.ts` | 临界双侧展示文本改用模型中的 ExactValue；不再自带 `toFixed(6)`。 |
| `src/friction/casePage.ts` | B/C 四角 HUD、全局时钟、临界边界行和事件标记统一使用 `formatExactText`。 |
| `friction.html` | 初始静态全局时钟由 `0.000000` 改为 `0`。 |
| `tests/frictionSolutionSteps.test.ts` / `tests/frictionSolutionRenderer.test.ts` / `tests/frictionWorkbench.test.ts` / `tests/e2e/frictionTeachingWorkbench.spec.mjs` | 适配精确值来源与显示规则；更新六位小数断言；新增近似标记、精确解析点与双侧独立性检查。 |

### 明确未改

`src/model/**`、`src/physics/**`、`src/render/**`、`src/friction/solver.ts`、`playback.ts`、`teachingViewModel.ts`、`frames.ts`、`chart*`、`tests/golden/PHYS-001-baseline.json`、`package.json` / lockfile、KaTeX 版本。未新增除本任务 three modules 以外的运行时依赖。

---

## D. 精确表达来源映射表

| 类别 | 表达 | 来源 / 类型 | 学生可见文本 |
|---|---|---|---|
| 固定参数 | `m=1 kg`、`g=9.8 m/s²`、`μs=0.4`、`μk=0.3`、`k=2 N/s`、`t∈[0,4] s` | `parameter` 有限十进制/整数 | `1`、`9.8`、`0.4`、`0.3`、`2`、`0–4` |
| 解析派生 | `N=mg=9.8 N` | `derived-symbolic` | `9.8 N` |
| 解析派生 | `f_s,max=μs·mg=3.92 N` | `derived-symbolic` | `3.92 N` |
| 解析派生 | `f_k=μk·mg=2.94 N` | `derived-symbolic` | `2.94 N` |
| 解析派生 | `t_c=f_s,max/k=1.96 s` | `derived-symbolic` | `1.96 s` |
| 解析派生 | `a(t_c^+)=(f_s,max−f_k)/m=0.98 m/s²` | `derived-symbolic` | `0.98 m/s²` |
| 终点解析积分 | `v(4)=6.1608 m/s`、`x(4)=4.869072 m` | `derived-symbolic`（符号公式求值时延 τ=4−tc） | `6.1608`、`4.869072` |
| 临界当前帧 | `static` 侧 `f=3.92 N`、`a=0 m/s²` | `derived-symbolic` | 不带 `≈` |
| 临界右极限 | `sliding` 侧 `f=2.94 N`、`a=0.98 m/s²` | `derived-symbolic` | 不带 `≈`，与 static 侧独立 |
| 任意拖动/播放读数 | `t/x/v/a/F` | `solver-approximate`，3 位小数 | 带 `≈`，如 `≈ 2.5 s`、`≈ 0.821 m/s` |

通用 formatter 测试中的 `1/3`、`√2`、`2√2`、`≈ 3.23` 等**只是格式化单元测试样例**，不代表本案例物理输出；本案例所有精确结果均为有限十进制，没有声称产生分数或根式物理量。

---

## E. 验证结果

### 自动化门禁（任务分支实际执行）

| 命令 | 结果 |
|---|---|
| `npm ci` | 通过：`added 14 packages`，`0 vulnerabilities` |
| `npm run validate:task-specs` | 通过：`20 valid`，2 个负向样例被拒 |
| `npm run typecheck` | 通过 |
| `npm run build` | 通过（含本地 KaTeX 资源复制） |
| `npm test` | **199 / 199 pass**（基线 187 + 新增 12） |
| `git diff --check` | 通过 |
| `git diff --exit-code main...HEAD -- tests/golden/PHYS-001-baseline.json` | 通过，Golden 无变化 |

### 真实浏览器 E2E

`FRICTION_E2E_SHOT_PREFIX=P2-004-003 node tests/e2e/frictionTeachingWorkbench.spec.mjs` → **97 pass / 0 fail / 97 total**。

- 新增：初始无六位小数尾噪；临界解析点无 `≈`；非解析点带 `≈`；事件跳转显示 `1.96`；终点显示 `v=6.1608`、`x=4.869072`。
- 保留：A/E 布局、HUD 四角、中央安全区、D 折叠/展开、跨通道同步、播放/拖动/滚动/resize、窄屏与无运行时错误。
- 首轮 95/97 的两项失败来自 E 面板按全文切片时先命中说明句里的“滑动侧右极限”，不是数值错误；改用 `.solution-boundary__side--static/--sliding` 定位后复跑 97/97。

### 截图

`P2-004-003-desktop-first-screen.png`、`before-critical.png`、`at-critical.png`、`after-critical.png`、`end-4s.png`、`narrow.png` 共 6 张。人工核对：`at-critical.png` 显示 `1.96/3.92/0/2.94/0.98` 且公式经 KaTeX 排版；`after-critical.png` 显示 `≈ 0.195`、`≈ 0.821`、`≈ 2.06` 等近似读数。

---

## F. 边界与后续

- solver 数值基准与 Golden 未改；精确显示值仅经容差验证与 solver 对齐，容差不参与生成精确形式。
- 根式 formatter 支持受控 `a√b` 形式并提取完全平方因子，不做通用 CAS；本案例未产生根式物理输出。
- `approximate` 不参与精确四则，避免把近似值提升为伪精确值。
- 任务卡 `status` 保持 `ready`，等待人工验收；本报告不记录提交 SHA，避免报告回填造成提交头循环。
- 004 统一集成与端到端验收仍需在本任务验收合并后进行。
