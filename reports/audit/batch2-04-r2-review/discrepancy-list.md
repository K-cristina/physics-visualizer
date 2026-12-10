# B2-04-01-R2 独立复核 — 差异清单

复核对象：`b7c9ad5d846fcdd32d7824318f27b0fd41f0eda6`（INC-02 契约文档最终收敛）

## 阻塞问题（P0/P1/P2）

无。

## P3 观察项（不阻断）

### D-01 — 执行 Agent 自述的"未 commit"与 commit 已生成并存（文档时点差）
- 证据：`b7c9ad5` 的 commit message 与 `r2-change-report.md:16-18` 写"变更后 HEAD 未变（2d20a8e）"、"未 commit/merge/push"；但复核开始时 HEAD 已是 `b7c9ad5`（该 change report 自身被纳入此 commit）。
- 判断：这是"执行时点"与"复核时点"的自然差异，非失实——change report 记录的是修订完成时、提交前的状态。Reviewer 已在报告 §一/§九以冻结 SHA 明确复核对象，不混淆。
- 建议：后续此类 change report 增加一行"提交后 SHA（回填）"字段，避免读者误判。

### D-02 — `r2-scope-check.log` 的 diff stat 与最终 commit 统计口径不同
- 证据：日志内 `git diff --stat` 为 4 files / 101+/80-（仅当时 4 份 md）；最终 commit `b7c9ad5` 为 6 files / 283+/80-（含新增 change report 与 scope-check log 自身）。
- 判断：日志生成早于两份新增文件落盘，属执行顺序差异，不是数据矛盾。commit message 的 6 文件口径正确。

### D-03 — 探针 `T14-6-lineend-fired` 无法从事件对象直接取 stageId
- 证据：`logs/r2-probe.log:23` 显示事件触发=true，但 `stageId=?`（`buildEvent` 产出的事件对象未暴露字段名为 `toStageId`/`stageId` 的落点字段）。
- 判断：T14 第 6 条的"末帧 `stageId=bottom`"已由 `sim.frames` 末帧实测为 `bottom`（探针 PASS），阶段切换证据充分；此观察只影响"从事件对象读取落点"的便利性，不影响判据成立。属探针取字段口径问题，非设计稿缺陷。

### D-04 — 复核对象尚未推送远端
- 证据：SSH `git ls-remote .../batch2` = `2d20a8e`，本地 HEAD = `b7c9ad5`（见 `logs/baseline.log` 与报告 §九）。
- 判断：不影响设计内容判定；但"可追溯到 commit"目前仅本地成立。人工批准 B2-04-02 或移交下游前，须先按用户授权推送 `b7c9ad5`，否则远端协作者看到的仍是 R1。Reviewer 不代为推送。

## 已核验无残留（统一性搜索结论）

| 检查项 | 结论 |
|---|---|
| 相邻帧位移判据 / `max(1,|pos|)` 是否仍作有效判据 | 否，仅否定性说明中出现 |
| 三层 theta 比对 / `跳过③` / `asin(0.6)` 作权威口径 | 否，G3/G6/OQ-E/OQ-H/DD-7/T5 已统一五项口径 |
| DD-4 事件适配器 id 绑定改造要求 | 否，已删 |
| OQ-G 仍列为待批/阻断 | 否，状态 `DESIGN RESOLVED — retain existing extension` |
| 未实施方案被表述为已实现 | 否，`[TARGET]` 与 `[CURRENT]` 区分保留 |
