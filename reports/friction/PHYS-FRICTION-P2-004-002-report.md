# PHYS-FRICTION-P2-004-002 执行报告：KaTeX 与 LaTeX 统一公式渲染

- 任务卡：`specs/tasks/phys-friction-p2-004-002.json`（`status: ready`、审批已通过）
- 工作流：`phys-friction-p2-004-workbench-math`
- 目标分支：`feat/phys-friction-p2-004-002-katex`
- 日期：2026-12-12
- 范围：仅公式渲染展示层；不改求解器、ViewModel、案例参数、数值计算或 Golden

## A. implementation_plan 对照

| 步骤 | 内容 | 状态 |
|---|---|---|
| Step 1 | 读取 `solutionSteps.ts` / `solutionRenderer.ts` / 构建配置 / 锁文件，确认 KaTeX 0.19.1 ESM + 类型声明与 TS 5.7 / Node 22 兼容 | 完成 |
| Step 2 | 安装 `katex@0.19.1` 为生产依赖并锁定；新增 postbuild 复制本地 ESM/CSS/字体 | 完成 |
| Step 3 | 在 `types.ts` 定义 `MathFormula` / `MathRenderResult`；新增 `mathRenderer.ts`，支持 inline/display、白名单校验与安全降级 | 完成 |
| Step 4 | 五步公式源迁移为 LaTeX；临界静止侧与滑动右极限读数纳入统一公式入口 | 完成 |
| Step 5 | 新增 8 项公式渲染测试 + 5 项解题面板公式测试；typecheck/build/test 全绿 | 完成 |
| Step 6 | 生成依赖、锁文件、公式清单、本地资源与测试证据报告 | 完成 |

## B. 文件变更

### 新增（4）

| 文件 | 说明 |
|---|---|
| `src/friction/mathRenderer.ts` | 统一 LaTeX renderer：白名单校验、KaTeX 严格安全选项、MathML + aria、失败降级 |
| `tests/frictionMathRenderer.test.ts` | MR-1～MR-8：分式/上下标/希腊字母/根式/单位/行内块级/注入安全/依赖与纯函数性 |
| `scripts/copy-katex-assets.mjs` | 仅用 Node 内置模块复制 KaTeX 本地运行时、样式与字体到 `dist/vendor/katex/` |
| 本报告 | 依赖版本、公式清单、验证证据与范围说明 |

### 修改（7）

| 文件 | 变更 |
|---|---|
| `package.json` | 新增 `dependencies.katex = "0.19.1"`；新增 `postbuild` 复制本地资源脚本 |
| `package-lock.json` | 同步 katex 0.19.1（精确版本）及其传递依赖 commander 的解析信息 |
| `friction.html` | 引入本地 `katex.min.css`；添加 importmap 将 `katex` 映射到 `./dist/vendor/katex/katex.mjs`；补充 `.math--inline/.math--display/.math--fallback` 样式 |
| `src/friction/types.ts` | 新增 `MathDisplayMode`、`MathFormula`、`MathRenderResult` |
| `src/friction/solutionSteps.ts` | `formulas` 改为 LaTeX 源；新增 `formulaTexts`（仅 aria/降级文本）、`formulaLatex`、临界双侧 `staticFormula` / `slidingFormula` |
| `src/friction/solutionRenderer.ts` | 五步公式与边界读数改由 `renderFormula()` 输出；不再把普通文本公式作为可见 UI |
| `tests/frictionSolutionRenderer.test.ts` | 追加 SR-12～SR-16，覆盖 KaTeX 输出、inline/display、同源更新、单条降级与无 CDN |

### 明确未改

`src/friction/{solver,frames,playback,events,config,teachingViewModel}.js/ts` 的物理逻辑、`src/friction/mathRenderer.ts` 之外的通用引擎、`src/model/**`、`src/physics/**`、`src/render/**`、`tests/golden/PHYS-001-baseline.json`。

## C. 依赖与本地资源

- 生产依赖：`katex@0.19.1`（精确锁定，`npm view katex version` 核对为当前版本；自带 `types/katex.d.ts`，无需新增 `@types`）。
- `npm ci`：`added 14 packages`、`found 0 vulnerabilities`。
- `npm run build` 自动触发 postbuild，产物验证：
  - `dist/vendor/katex/katex.mjs`（约 603 KB，独立 ESM，无外部 import）；
  - `dist/vendor/katex/katex.min.css`（约 24 KB）；
  - `dist/vendor/katex/fonts/` 共 60 个字体文件（CSS 相对路径可直接解析）。
- 页面通过 importmap 加载本地 ESM，无 `cdn.jsdelivr.net` / `unpkg` / `cdnjs` 等运行时 CDN。

## D. 公式清单（LaTeX 源，数值占位符由 ViewModel 填充）

| 步骤 | 公式 |
|---|---|
| S1 | `N - mg = 0`；`N = mg = {normalForce} \mathrm{N}` |
| S2 | `f_s = F`；`0 \le f_s \le f_{s,\max}` |
| S3 | `F = f_{s,\max} = \mu_s N = \mu_s mg = {fMax} \mathrm{N}`；`t_c = \frac{f_{s,\max}}{k} = {tc} \mathrm{s}` |
| S4 | `f_k = \mu_k N = \mu_k mg = {fk} \mathrm{N}` |
| S5 | `F - f_k = m a`；`a = \frac{F - f_k}{m}` |
| 临界静止侧 | `f_s = {fStatic} \mathrm{N}, \quad a = {aStatic} \mathrm{m/s^2}` |
| 临界滑动右极限 | `f_k = {fRight} \mathrm{N}, \quad a(t_c^+) = {aRight} \mathrm{m/s^2}` |

合计 9 条步骤公式（display）+ 2 条边界公式（inline）；标准时刻实测 11 个 KaTeX 渲染节点、11 份 MathML、0 个降级节点。

## E. 安全措施

- 公式源白名单：只允许列出的 LaTeX 命令、ASCII 字符与平衡花括号；拒绝 `$ # % \` ~ " '`、中文、未知命令、超长源与未闭合括号。
- KaTeX 选项：`throwOnError: true`、`strict: "error"`、`trust: false`、`macros: {}`、`maxExpand: 100`、`maxSize: 200`、`output: "htmlAndMathml"`。
- 动态数值只经 `fillFormulaSource()` 以有限数值填入 `latexNumber()` 结果；非数值输入填入 `?`，不可信文本永远不进入 LaTeX 源。
- 可读文本进入 `aria-label` 与降级节点前统一 HTML 转义；`role="math"` 保留可访问语义。
- 任一公式非法或解析失败只降级该条公式，不影响其余步骤与五步结构。

## F. 验证结果（实际执行）

| 命令 | 退出码 | 结果 |
|---|---:|---|
| `npm ci` | 0 | added 14 packages，0 vulnerabilities |
| `npm run validate:task-specs` | 0 | Task specifications: 9 valid；Result: PASS |
| `npm run typecheck` | 0 | 无错误 |
| `npm run build` | 0 | tsc 产物 + postbuild 本地 KaTeX 资源（60 字体） |
| `npm test` | 0 | **tests 187 / pass 187 / fail 0 / skipped 0**，duration_ms ≈ 1007 |
| Golden | — | SHA-256 `754881f83b536ecc251817e74d8e194b77b3088cee96c8e903536e9d8828e1e5`，与任务开始前快照逐字节一致 |
| `git diff --check` | 不可用 | 本地目录无 `.git`（`fatal: not a git repository`）；新增/修改文件行尾空白扫描无匹配，等价检查通过 |

说明：首轮 `npm run typecheck` 曾因新增测试中 `readonly MathFormula[]` 断言的 TS2352 转换错误退出 2；已改为经 `unknown` 中转后重跑通过。上表为最终实跑结果。

## G. 范围保护与并发变更

- 未修改 solver、ViewModel、案例参数、数值计算、PHYS-001 Golden，也未新增其他依赖或通用 CAS。
- 执行期间检测到其他并行任务修改了 `src/friction/casePage.ts`、`src/friction/renderer.ts`、`tests/frictionThreshold.test.ts`、`tests/frictionWorkbench.test.ts`、`tests/e2e/frictionTeachingWorkbench.spec.mjs` 及 P2-004-001 报告/截图；这些改动非本任务所为，已按现状纳入最终测试（全绿），未回滚或覆盖。
- 页面装配（顶部题目区公式、B/C HUD 公式）与端到端验收仍属 P2-004-003/004 范围；本任务提供统一渲染入口与已迁移的五步/临界公式。

## H. 结论

KaTeX 0.19.1 已作为本地生产依赖锁定并打包；统一 LaTeX renderer 支持 inline/display、安全降级与可访问文本；五步解题与临界双侧读数均不再以原始文本作为可见 UI。全部规定验证命令实际执行通过，Golden 无变化。
