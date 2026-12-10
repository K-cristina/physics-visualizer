# Adapter — Test Runner

统一输入：任务卡 Verification 表（命令、预期结果、日志路径）+ 当前仓库与运行环境。

## 职责

按任务卡**真实执行**命令并保存原始证据；不对结果做解释性美化，不决定验收是否通过。

## 输入

- `task.json` 的 `verification[]`：`command`、`expected`、`log_path`、`exit_code`。
- 当前 `package.json` 脚本定义（如 `typecheck` / `test` / `build`）。
- 需要执行的命令清单；未列出的命令不擅自扩大执行范围。

## 输出（交付接口）

1. 原始日志：完整 stdout/stderr，写入 `log_path`，包含时间戳与退出码。
2. 结果摘要：命令 → exit code → tests/pass/fail/duration（若命令输出含这些字段）。
3. 失败项清单：原样保留失败输出，不删除、不裁剪关键上下文。
4. 未执行命令清单：保持 `NOT_RUN`，不填 PASS。

## 执行规则

- 命令逐条执行，一条一日志；管道会改变退出码时使用 `${PIPESTATUS[0]}` 等方式捕获真实退出码。
- 改 `src/**` 或 `tests/**` 时至少执行 `npm run typecheck` 与 `npm test`；有构建影响时执行 `npm run build`。
- 文档/配置任务至少执行 `git diff --check`；不得声称执行过未运行的业务测试。
- 网络依赖失败要记录原始错误（如代理 502、schannel 错误），并报告已验证的替代通道，由用户决定。
- 不修改 Golden / Benchmark / 容差 / 测试断言来影响结果。

## 停止条件

- 命令需要交互输入或打开编辑器 → 停止并报告，不伪装成功。
- 日志路径不可写 → 停止并报告，不把输出只留在对话里。
- 结果失败 → 如实写 FAIL / CAPTURED_WITH_FAILURES，移交 Reviewer，不自行修复业务代码。
