# AGENTS.md — 仓库协作约束

- 生成日期：2026-12-10
- 生成依据：`batch1/B1-06-项目上下文文档生成.md`
- 证据基线：分支 `batch1/project-context-audit` @ `b41dff8d3990637380f1171033a26d1ae007cf9d`
- 证据材料：`reports/audit/batch1/B1-01-project-structure.md`、`B1-02-data-flow.md`、`B1-03-contracts.md`、`B1-04-module-dependencies.md`、`B1-05-test-map.md` 及其 `logs/`

## 适用范围

适用于在本仓库中以 AI 身份进行阅读、分析、修改、验证与交付的全部工作。约束对象是「行为方式」，不是架构方案；本文件不授权任何具体重构。

不适用：仓库外系统、运行环境的运维操作、以及用户明确另行授权的范围。

## 一、修改前必须阅读相关上下文

1. 先阅读本文件与 `docs/project-context/DECISIONS.md`（矛盾与待判定登记及文档关联关系）。
2. 再按改动对象阅读对应文档：改入口/页面读 `ARCHITECTURE.md`；改题面解析与求解读 `DATA-FLOW.md`、`DOMAIN.md`、`CONTRACTS.md`；改物理内核读 `DOMAIN.md`、`DEPENDENCY-RULES.md`；改测试读 `TESTING.md`；改模块边界读 `MODULE-RESPONSIBILITY.md`、`DEPENDENCY-RULES.md`。
3. 阅读后必须能指出被改文件的关键符号与证据来源（文件路径 + 符号名）；做不到时先补读，不开始修改。
4. 文档与代码冲突时，以当前 `src/**` 实际代码为事实来源；冲突本身按第六节记录，不自行判定谁应改动。

## 二、必须先明确任务范围与验收标准

1. 动手前用文字写清：允许修改的文件清单、禁止触碰的清单、目标行为、验证命令与预期结果。
2. 范围不清时先询问用户，不用「顺手修一下」扩大解释。
3. 验收标准必须可追溯：命令 + 原始日志 + 退出码；不得只写「测试通过」。
4. 涉及 Golden / Benchmark / 容差时，验收标准必须明确是否属于正式审批范围。
5. 每次任务开始必须读取当前 HEAD 与分支（`git rev-parse HEAD`、`git rev-parse --abbrev-ref HEAD`），并把任务开始时点写入证据日志；同时读取本文件顶部登记的“证据基线”commit。
6. 必须检查当前代码与审计基线的差异（至少 `git diff <审计基线>..HEAD --name-status -- src tests/golden tests/benchmark`），结果写入任务证据日志；发现业务代码或冻结证据变化时先报告，不默认沿用旧结论。
7. 必须识别 Context 是否过时：若 HEAD 相对 Context 登记基线出现业务代码、接口或契约变化，先标记旧文档为“过时/待刷新”，不得把历史文档直接当作当前代码事实。
8. 历史文档只能代表其生成时点；文档与当前代码冲突时以 `src/**` 实际代码为事实来源，按第六节记录冲突，不自行修改架构。
9. 每个开发任务必须有 Task Card（模板见 `docs/project-context/TASK-TEMPLATE.md`），至少写清任务 ID、目标、范围、禁止事项、验收、验证、交付物、风险、回滚与批准。
10. Coding Agent 交付时必须同时提供变更清单、测试/验证日志（命令 + 原始输出 + 退出码）和未解决风险报告；不得用自评代替独立 Review。
11. Reviewer 必须按 `docs/project-context/REVIEW-CHECKLIST.md` 独立检查 Git Diff、实际变更范围、领域约束、接口契约、测试日志、Golden/Benchmark、未解决风险与验收条件。
12. Coding Agent 不允许批准自己的交付；独立 Reviewer 的 PASS 与人工批准是两件事，两者都未完成前不得表述为“已获批准”。

## 三、不得扩大修改范围

1. 只改任务列出的文件；不在同一任务里重构无关模块、改名、移动文件或清理历史材料。
2. 不为「让测试变绿」而修改 Golden、Benchmark、物理公式、容差或测试断言；若认为必须改，先停下来作为待审批事项上报。
3. 不把审计材料、任务文档、内部记忆文件混入业务提交。
4. 生成物只放任务指定路径；本批次生成物为根目录 `AGENTS.md` 与 `docs/project-context/*.md`。

## 四、不得修改 Golden 基线，除非获得正式审批

1. `tests/golden/PHYS-001-baseline.json`、`tests/golden/PHYS-002-baseline.json`、`tests/benchmark/*` 属于冻结证据，未经正式审批不得改写、重生成或调整 `integrity` / `tolerances`。
2. 当前事实：PHYS-001 的 Canonical SHA 实测 `4df2d202…` 与基线 `ceeea14e…` 不一致；数值比较 `equal=true`、`maxAbsDiff=3.552714e-15`、`epsilon=1e-6`。记录为漂移，**不得表述为「SHA 已一致」**，也不得借本次任务更新基线。
3. 任何「重新生成基线」的动作都必须有独立审批记录，并在报告中同时保留漂移前后的原始日志。

## 五、修改完成必须执行对应验证

1. 改 `src/**` 或 `tests/**`：执行 `npm run typecheck` 与 `npm test`，并执行覆盖改动点的最小测试；有构建影响时执行 `npm run build`。
2. 改文档：核对文件路径与符号名是否仍与代码一致，并核验交付清单齐备；文档任务不自动获得「测试通过」的结论。
3. 保存完整命令输出、退出码、时间戳到 `reports/audit/` 下对应任务的日志；日志与报告、JSON 各司其职，不得互相替代。
4. 验证失败时如实写 `FAIL` 或 `CAPTURED_WITH_FAILURES`，不得用文字掩盖失败，也不得删除失败日志。

## 六、发现与架构文档冲突时，先记录证据，不自行修改架构

1. 将冲突写入 `docs/project-context/DECISIONS.md` 的矛盾登记表，注明双方材料、路径、行号/符号与证据日志。
2. 保持代码现状，继续按用户给定范围工作；未获判定前不得「顺手统一」两套实现或口径。
3. 当前已登记的矛盾/待判定项见 `DECISIONS.md`（如 `T-1` 脚本运行状态口径、`T-3` legacy 用途声明与主流程引用、`T-4` 两次仿真的风险分级）。
4. 文档中的 `UNKNOWN` 表示当前证据无法确认；`TO BE DECIDED` 表示需要人工作出取舍。两者都不是授权改代码的理由。

## 七、不允许把尚未验证的推测当成事实

1. 区分「静态扫描证实」「运行日志证实」「风险/假设」「UNKNOWN」四类，并在文档中显式标注。
2. 未执行命令不得声称通过；未读文件不得声称职责；历史报告不得替代当前代码证据。
3. 跨平台浮点末位差异、编译后 type-only 环是否擦除、UI 运行期行为等，未取得对应证据时只能写为待验证项。
4. 未来规划（例如合并两次仿真、补 UI 测试层）一律写在 `TO BE DECIDED` 或建议清单中，不得写成已实现能力。

## 八、不允许 AI 自动提交、合并或推送

1. 未经用户明确指令，不执行 `git add`、`git commit`、`git merge`、`git push` 及任何等价写远端操作。
2. 用户要求提交时，先展示待提交 diff；要求推送时，再次确认后执行，并报告远端与本地的一致性。
3. 不修改 remote 配置来绕过网络问题；网络受阻时报告阻塞与已验证的替代通道，由用户决定。
4. 提交信息不得声称未验证的结果；证据日志按 `.gitignore` 规则需要强制加入时，必须在提交前告知用户。

## Product OS 入口

`product-os/` 提供任务组织与执行接口：Context 索引与新鲜度清单、统一 Task Schema、五层 Physics Playbooks、三个角色 Adapter 与指标口径。入口见 `product-os/README.md`，校验脚本为 `product-os/schema/validate-task.mjs`（仅 Node 内置模块）。

本文件仍是本仓库唯一的行为约束入口。Product OS 不重复、不改写、不豁免上述任何约束；两者冲突时以本文件为准。

## 文档关联

十份项目上下文文档的关联关系集中在 `docs/project-context/DECISIONS.md` 的「文档关联关系」一节；本文件是行为约束入口，不重复各文档内容。
