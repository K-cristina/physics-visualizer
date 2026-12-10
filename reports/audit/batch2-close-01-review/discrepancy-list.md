# B2-03-CLOSE-01 独立复核 — 差异与问题清单

- 定级：P0 物理核心错误/契约整体失效；P1 关键字段静默丢失/错误映射；P2 边界/测试/回归实质缺陷；P3 非阻断观察/文档/格式。
- Review Target：`e3c1307a08415cf037a372466ee49382edf6dc57`

| ID | 问题 | 等级 | 代码证据 | 影响与判定 |
|---|---|---|---|---|
| D-01 | Reviewer 独立探针首次运行 `F01-no-silent-drop` FAIL，系探针断言逻辑取反错误，非产品缺陷 | P3（观察，已澄清） | `logs/independent-probe.attempt1.log` 原始 FAIL；断言修正见 `logs/independent-probe.mts`；修正后 `logs/independent-probe.log` 该 PASS；同一 IR 的 `F01-friction` 已证 build 正确抛 `unsupported_force` | 不阻断；如实披露，保留失败日志未删除 |
| D-02 | `buildSmooth()` 用 `inclineGeometry("geometry.incline",…)` 取 tangent/normal，形状 helper 的 id 字面与实际 geometryId 不同 | P3（非缺陷） | `incline.ts:464` 该字面 id 仅用于取与 id 无关的 tangent/normal/slopeAngle；`buildSmoothGeometry` 内 `:311` 用真实 geometryId 重建形状；探针 `D03-geometry-to`/`D03-theta45` 实测几何数值正确 | 不阻断；建议后续统一 id 来源，避免误读为两份形状权威 |
| D-03 | origin 非原点时 `geometry.to = origin + length×tangent`，与旧 `inclineGeometry()` 绝对终点不同 | P3（预期行为） | 任务卡 §2-C 明确要求该式；探针 `D03-geometry-to`（(6.732,6)）、`D03-theta45`（(6.414,5.586)）实测符合 | 不阻断；符合任务卡，非回归 |

## 无 P0 / P1 / P2

- 原 B2-03 两个阻断项均已修复并有独立实测：D-03 位置链三处 + 仿真首帧均 `(5,7)`；F-01 的 friction/applied/重复/缺失 gravity 全部显式 `unsupported_force`，无静默丢弃。
- 全量 274/274、针对性 14/14、Reviewer 独立探针 14/14、typecheck、build、Golden 数值回归、`git diff --check`、禁改范围检查全部 PASS。

## 与执行 Agent Change Report 的对照

独立核查与 `reports/audit/batch2-close-01/change-report.md` 的声明一致：生产代码 2 处修复、T9~T14 新增、禁改清单为空、测试 268→274（本报告实测 274）、INC-01/02/03 无回归。差异仅在 D-01~D-03 的 Reviewer 观察层，均 P3，不改变 PASS 判定。
