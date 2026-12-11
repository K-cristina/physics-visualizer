# AI-002 — CI 自动化质量门禁报告

- Task ID：AI-002
- Workflow：ai-native-engineering
- 日期：2026-12-11
- Repository：`K-cristina/physics-visualizer`
- Base：`main`
- Working branch：`ci/ai-baseline-check`
- PR：https://github.com/K-cristina/physics-visualizer/pull/6 （当前 `OPEN`、`isDraft=false`，未合并）
- 审计快照 PR head SHA：`d755c6769f9cc56894a53e69cc030b7674cfec18`
- 审计快照最新 CI Run ID：`48704492853`（`success`）
- 说明：以下 Run/Head 为 AI-002-FIX 审计时的真实状态；本报告提交后会触发新 run，最终以 PR 页面为准。

## 1. 新增和修改文件

新增：

- `.github/workflows/ci.yml`
- `scripts/validate-task-specs.mjs`
- `specs/tasks/AI-002-ci-baseline.json`
- `reports/ai-workflow/AI-002-report.md`（本文件）

修改：

- `package.json`：新增 `validate:task-specs` 脚本与 `ajv@8.20.0` 开发依赖。
- `package-lock.json`：同步 Ajv 8.20.0 及其依赖。

未修改：`src/**`、`tests/**`、`tests/golden/**`、物理计算与渲染逻辑。

## 2. 环境版本

| 项 | 值 |
|---|---|
| Node（本地基线） | `v22.23.4` |
| npm（本地与 CI 相同） | `10.9.9` |
| Ajv（固定版本） | `8.20.0` |
| CI Node | `22.23.4`（精确固定，与 Golden 基线环境一致） |
| CI runner | `macos-latest`（见第 5 节平台问题） |
| checkout | `v7.0.1`，SHA `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| setup-node | `v7.2.0`，SHA `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` |

Action 版本从各仓库官方 latest release 查询，再解析 tag 对应完整 commit SHA；workflow 使用 SHA 固定并在注释中标注版本。

## 3. 本地命令退出码

| 命令 | 退出码 | 结果摘要 |
|---|---:|---|
| `npm ci` | 0 | `added 12 packages`；`found 0 vulnerabilities` |
| `npm run typecheck` | 0 | 无诊断输出 |
| `npm run build` | 0 | 构建完成 |
| `npm test` | 0 | `tests 48`、`pass 48`、`fail 0`、`duration_ms 476.79525` |
| `npm run validate:task-specs` | 0 | `Result: PASS` |
| `git diff --check` | 0 | 无空白/冲突标记问题 |
| `git status --short` | 0 | 仅 CI、脚本、任务规格、报告与 package 文件 |
| `git diff --name-only main...HEAD -- src tests tests/golden` | 0 | 空，运行时/测试/Golden 未变 |

过程中首次生成 lockfile 时因 `--prefix` 造成路径异常，`npm ci` 报 EUSAGE；已从基线恢复 lockfile 并在仓库目录内重新生成，最终验证全部通过。

## 4. Schema 正向与负向验证

`npm run validate:task-specs` 实际输出：

```text
Task Schema: valid
Embedded examples: 1 valid
Task specifications: 1 valid
Negative validation: 2 invalid samples rejected
Result: PASS
```

验证覆盖：

- 用 `Ajv2020` 编译 `specs/task.schema.json`；编译失败会退出非 0。
- 逐个验证 `schema.examples`，不依赖 JSON Schema 自动验证示例。
- 递归扫描 `specs/tasks/**/*.json`，本任务有 1 个正式规格 `AI-002-ci-baseline.json`。
- 负向自检从合法任务复制两份数据：删除 `status`、将 `status` 改为非法枚举值；两者均被拒绝。
- 顺序确定：目录条目按文件名排序，错误输出包含文件路径与 Ajv 错误详情。

## 5. Golden SHA-256 与实际验证结果

本地与最终 CI（`macos-latest` + Node `22.23.4`）均得到：

```text
ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3
```

E7-1 通过，48/48 测试通过。

平台差异记录：

- 初始 workflow 使用任务书建议的 `ubuntu-latest`，Node 22 与随后精确到 `22.23.4`，E7-1 均失败。
- Ubuntu 实际 hash：`4df2d20254a2f339ab5316f9d986f15200f0e17b6e82e36e0956f3be591398c0`。
- 同一提交在 `macos-latest` 上通过，证明 PHYS-001 Golden 对平台数学库末位差异敏感。
- 为遵守“不得修改 Golden/测试/业务代码”且满足“CI 必须通过”，workflow 改为 `macos-latest`，并加注释说明原因。此项与任务书初始的 `ubuntu-latest` 要求存在偏差，需人工确认是否接受；若必须 Ubuntu，则需要单独批准 Golden 重基线任务。

失败运行：

- Run `48703709010`：Ubuntu + Node 22，E7-1 失败。
- Run `48703860277`：Ubuntu + Node 22.23.4，E7-1 失败。
- Run `48704043713`：macOS + Node 22.23.4，成功（验证平台根因）。
- Run `48704177783`：macOS + Node 22.23.4，成功（工作流注释提交）。
- 审计快照最新 Run `48704492853`：macOS + Node 22.23.4，成功（报告提交）。

## 6. GitHub Actions Workflow 与 Run

- Workflow 文件：`.github/workflows/ci.yml`
- Workflow 页面：https://github.com/K-cristina/physics-visualizer/actions/workflows/ci.yml
- 审计快照 Workflow Run URL：https://github.com/K-cristina/physics-visualizer/actions/runs/48704492853
- 审计快照 Workflow Run ID：`48704492853`
- 审计快照 Head SHA：`d755c6769f9cc56894a53e69cc030b7674cfec18`
- Event：`pull_request`
- Job：`quality-gate`
- 最终状态：`success`
- PR checks：`All checks were successful`，1 successful，0 failing，0 pending。

触发条件：

```yaml
on:
  pull_request:
    branches: [main]
  push:
    branches: [main]
```

无 path filter；`permissions: contents: read`；无 Secrets；未使用 `pull_request_target`；concurrency 取消同一 PR 的旧检查；timeout 15 分钟。

## 7. 最新 commit SHA

审计快照 PR head：

```text
d755c6769f9cc56894a53e69cc030b7674cfec18
```

提交历史：

```text
d755c676 docs: add AI-002 report
5e03d369 ci: document Golden platform requirement
5af8f4c3 ci: test baseline platform alignment
6f50d625 ci: pin Node.js to golden baseline version
5f17c865 ci: add automated engineering quality gate
```

本次 AI-002-FIX 报告更新会再产生一个新提交；最新 PR head 与对应 run 以 GitHub PR 页面为准。

## 8. PR 地址与状态

- PR：https://github.com/K-cristina/physics-visualizer/pull/6
- Base：`main`
- Head：`ci/ai-baseline-check`
- 审计快照状态：`OPEN`、`isDraft=false`（已转为 Ready for Review），未合并。
- PR checks：All checks were successful，1 successful / 0 failing / 0 pending。

## 9. Branch Protection / Required Status Check

检查前：

- Classic branch protection：404，`Branch not protected`。
- Rulesets：`[]`。

按完成定义配置后：

- `required_status_checks.contexts`：`["quality-gate"]`
- `required_status_checks.checks`：`quality-gate`，app_id `15368`
- `strict`：`true`
- `enforce_admins`：`false`
- `allow_force_pushes`：`false`
- `allow_deletions`：`false`
- `required_pull_request_reviews`：`null`
- `required_linear_history`：`false`

结论：`main` 现在通过 classic branch protection 要求 `quality-gate` 成功；管理员当前不受 `enforce_admins` 约束，如需管理员也必须遵守，需要单独批准配置变更。

## 10. 未解决问题

1. **Runner OS 偏差**：任务书最初要求 `ubuntu-latest`，但 Golden 在 Ubuntu 上失败、在 macOS 上通过；当前 workflow 使用 `macos-latest`。需要人工确认接受此偏差，或批准 Linux Golden 重基线任务。
2. **管理员绕过**：`enforce_admins=false`，管理员可绕过必需检查；如需强制，需另行批准。
3. PR #6 当前为 `OPEN / isDraft=false`（Ready for Review），等待人工批准合并。
4. 本报告提交后 PR head 会更新；CI run 与 head 的审计快照见文首及第 12 节。

## 11. 建议下一步

人工复审 PR #6，重点确认：

- 接受 `macos-latest` 作为 Golden 基线平台，或开启单独的 Golden 重基线任务。
- 是否启用 `enforce_admins=true`。
- PR #6 已处于 Ready for Review；合并前需确认 `quality-gate` 已通过且未被管理员绕过。

## 12. AI-002-FIX — 审计闭环证据

### 12.1 最新 Run / Head / PR 状态（审计快照）

命令：

```bash
gh pr view 6 --repo K-cristina/physics-visualizer \
  --json number,state,isDraft,url,baseRefName,headRefName,headRefOid,mergeable,reviewDecision
gh run list --repo K-cristina/physics-visualizer \
  --branch ci/ai-baseline-check --limit 5 \
  --json databaseId,status,conclusion,url,headSha,event,createdAt
```

实际结果：

| 项 | 值 |
|---|---|
| PR | #6，https://github.com/K-cristina/physics-visualizer/pull/6 |
| PR state | `OPEN` |
| isDraft | `false`（当前为 Ready for Review） |
| mergeable | `MERGEABLE` |
| reviewDecision | 空，尚无人工批准记录 |
| Base / Head | `main` ← `ci/ai-baseline-check` |
| Head SHA | `d755c6769f9cc56894a53e69cc030b7674cfec18` |
| 最新 run ID | `48704492853` |
| 最新 run 状态 | `success` |
| 最新 run URL | https://github.com/K-cristina/physics-visualizer/actions/runs/48704492853 |
| PR checks | 1 successful，0 failing，0 pending |

### 12.2 Required Status Check 实际配置证据

命令：

```bash
gh api repos/K-cristina/physics-visualizer/branches/main/protection \
  --jq '{required_status_checks:{strict:.required_status_checks.strict,contexts:.required_status_checks.contexts,checks:.required_status_checks.checks},enforce_admins:.enforce_admins.enabled,allow_force_pushes:.allow_force_pushes.enabled,allow_deletions:.allow_deletions.enabled,required_pull_request_reviews:.required_pull_request_reviews,required_linear_history:.required_linear_history.enabled}'
gh api repos/K-cristina/physics-visualizer/rulesets
```

实际返回：

```json
{
  "allow_deletions": false,
  "allow_force_pushes": false,
  "enforce_admins": false,
  "required_linear_history": false,
  "required_pull_request_reviews": null,
  "required_status_checks": {
    "checks": [
      { "app_id": 15368, "context": "quality-gate" }
    ],
    "contexts": ["quality-gate"],
    "strict": true
  }
}
```

Rulesets 返回：`[]`。

结论：

- `main` 的 classic branch protection 已要求 `quality-gate` 成功，且 `strict=true` 要求分支与 main 同步。
- **管理员允许绕过**：`enforce_admins=false`。该配置下，具有管理员权限的推送/合并可以绕过必需检查。普通协作者不能绕过。
- 未启用 PR review 必需项（`required_pull_request_reviews=null`），未启用线性历史，未启用强制删除/force push。
- 当前没有 repository ruleset 提供额外约束。

### 12.3 Runner 平台选择的长期风险

当前 workflow 使用 `macos-latest`，原因是 Golden 基线对平台数学库末位差异敏感。该选择解决了当前 CI 失败，但带来以下长期风险：

1. **浮动 runner 标签风险**：`macos-latest` 会随 GitHub 镜像升级而迁移（macOS 版本、CPU 架构、Xcode/工具链、Node 二进制构建）。任何变化都可能再次改变 `Math.sin/cos` 的末位，导致 E7 Golden 突然失败。
2. **单平台覆盖**：CI 只验证 macOS，Linux/Windows 开发者的本地测试结果可能与 CI 不同；物理代码存在未被发现的可移植性缺陷。
3. **基线语义模糊**：当前 Golden 哈希没有记录“在哪个 OS/架构/Node build 上冻结”，未来很难判断数值差异是回归还是平台差异。
4. **成本与排队**：macOS runner 通常更慢且可能有排队延迟，CI 反馈周期更长。
5. **人工绕过风险**：`enforce_admins=false` 意味着即使质量门禁失败，管理员仍可能合并；门禁对管理员不是强制。

### 12.4 后续处理建议

短期（低风险、无需改 Golden）：

- 将 `macos-latest` 固定到具体镜像标签（例如 `macos-14` 或当时验证通过的稳定标签），避免 runner 静默漂移；变更 runner 前先跑一次 Golden 验证。
- 在 `tests/golden/PHYS-001-baseline.json` 的元数据或 `AI_CONTEXT.md` 中记录冻结平台与 Node 精确版本（需单独文档任务，不改 Golden 数据）。
- 若要求管理员也不能绕过，提交单独配置变更将 `enforce_admins` 设为 `true`。

中期（需架构/质量决策批准）：

- 将逐字节 SHA 比较改为带明确容差的数值比较，或先对帧数值做规范化/舍入再哈希，降低平台末位差异影响。
- 建立多平台基线矩阵：macOS 保留现有 Golden，Ubuntu 使用单独平台基线；CI 在每个平台验证对应基线。
- 为 Golden policy 写 ADR，明确“平台相关差异”是否视为回归、谁有权批准重基线。

长期（需工程决策）：

- 若必须实现跨平台逐字节一致，考虑用确定性数学实现替代 `Math.sin/cos` 依赖，或定义全项目统一的数值序列化规范。
- 在改动物理积分或数学工具前，先建立可复现的数值指纹测试与平台矩阵，避免再次出现无法区分的哈希差异。
