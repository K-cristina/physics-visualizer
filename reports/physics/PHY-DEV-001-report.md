# PHY-DEV-001 — PhysicsProblemInput v1 交付报告

- Task ID：PHY-DEV-001
- Primary Workflow：EXE-001
- 日期：2026-12-11
- Repository：`K-cristina/physics-visualizer`
- Base：`main`
- Baseline commit：`ce8d7e7255a3d291b609d14183b6511615b3ba20`
- Working branch：`feat/physics-problem-input-v1`
- 授权：用户于 2026-12-11 确认将本规格视为已批准并执行
- PR：见本分支提交后创建的 Draft PR；本文不硬编码 Run ID

## 1. 审计结论

实施前只读审计了 `src/scene/types.ts`、`src/scene/sceneConfig.ts`、`src/scene/validate.ts`、`src/physics/simulator.ts` 与 `src/model/adapters.ts`。

关键事实：

- `PhysicsScene` 已经集中表达重力、物体质量、斜面、圆弧、环境、初速度与派生几何。
- `buildScene(overrides)` 已经合并 `DEFAULT_PARAMETERS`、把角度从度转成弧度、派生几何并调用 `validateScene()`。
- `validateScene()` 已经覆盖正数/有限性、角度范围、方向枚举、几何切线、法向和斜面末端在圆弧上的一致性。
- `simulate(scene, options)` 委托 `simulateModel()`；公共入口不重复实现物理。
- `airResistance` 字段存在，但当前引擎没有实现空气阻力模型，因此 v1 必须返回结构化的 `unsupported`。
- PHYS-001 的输入角字段采用度；进入 `PhysicsScene` 时由 `buildScene()` 统一转成弧度。
- Golden 基线 `tests/golden/PHYS-001-baseline.json` 的哈希输入为 `JSON.stringify({ frames, events })`。

结论：输入层只应做**结构化验证、来源记录和 SI 参数映射**，不应重新实现几何派生、物理积分或事件判定。

## 2. PhysicsProblemInput v1 契约

新增 `src/problem/types.ts`，定义 v1 输入结构：

| 字段 | 含义 |
|---|---|
| `schemaVersion` | 固定为 `1` |
| `problemId` | 当前只允许 `PHYS-001` |
| `units` | 固定为 `SI` |
| `assumptions` | 必须显式声明的假设列表 |
| `parameters` | 部分参数对象；未提供的字段不会静默填充 |
| `defaults` | 允许使用默认值的参数名列表 |
| `unsupported` | 明确声明不支持的物理概念或场景 |

参数与单位：

| 输入字段 | 单位 | 约束 |
|---|---|---|
| `gravity` | m/s² | 大于 0 的有限数 |
| `mass` | kg | 大于 0 的有限数 |
| `inclineLength` | m | 大于 0 的有限数 |
| `inclineAngleDeg` | degree | 大于 0 且小于 90 |
| `friction` | 无量纲 | 大于等于 0 |
| `radius` | m | 大于 0 的有限数 |
| `center` | m | 含有限 x/y 的世界坐标 |
| `startAngleDeg` | degree | 有限数 |
| `endAngleDeg` | degree | 有限数 |
| `direction` | 枚举 | `1` 或 `-1` |
| `airResistance` | boolean | `true` 当前不受支持 |
| `groundY` | m | 有限数 |
| `initialSpeed` | m/s | 大于等于 0 |
| `displayEndAngleDeg` | degree | 有限数，显示用途 |

必须声明的假设：

- `si_units`
- `single_body_point_mass`
- `world_xy_y_up`
- `unilateral_track_contact`

## 3. 状态机与来源记录

新增 `src/problem/validateProblemInput.ts`，返回四种状态：

| 状态 | 触发条件 | 是否生成 `resolved` |
|---|---|---|
| `ready` | 参数齐全、来源明确、无不支持能力 | 是 |
| `needs_input` | 缺少参数或缺少必须假设，且未声明默认值 | 否 |
| `invalid` | schema、枚举、类型、数值范围或未知 token 非法 | 否 |
| `unsupported` | 声明不支持概念，或 `airResistance=true` | 否 |

来源规则：

- 参数出现在 `parameters` 中：来源记为 `user`。
- 参数缺失且名字出现在 `defaults` 中：使用 `DEFAULT_PARAMETERS`，来源记为 `default`。
- 参数缺失且未声明默认值：进入 `missing`，状态为 `needs_input`。
- 每个成功解析结果都保留 `sources` 与 `defaultsApplied`，默认值和假设可追溯。

## 4. 转换链路与模块边界

新增 `src/problem/toPhysicsScene.ts`：

```text
PhysicsProblemInput
  -> validateProblemInput()
  -> ProblemInputValidationResult(resolved)
  -> toPhysicsScene()
  -> buildScene(overrides)
  -> validateScene()（由 buildScene 内部调用）
  -> PhysicsScene
  -> simulate()
  -> SimulationResult
```

边界：

- `src/problem/` 只负责输入契约、验证和参数映射。
- `src/scene/` 继续负责场景构造、几何派生和场景验证。
- `src/physics/` 与 `src/model/` 继续负责仿真；本任务未修改。
- 没有新增依赖。
- 没有新增 UI、API、数据库或 LLM 解析。

## 5. 样例与测试矩阵

新增 fixtures：

| 文件 | 用途 | 预期 |
|---|---|---|
| `fixtures/problems/phys-001-default.json` | PHYS-001 完整有效输入 | `ready`，可转换并进入 `simulate` |
| `fixtures/problems/phys-001-missing.json` | 缺少 `gravity` 与 `radius` | `needs_input`，不静默填默认值 |
| `fixtures/problems/phys-001-unsupported.json` | 声明空气阻力 | `unsupported` |

新增 `tests/problemInput.test.ts`，共 7 项：

| 测试 | 验证点 |
|---|---|
| P1-1 | 默认有效输入的来源全部为 `user`，无 missing/default/unsupported |
| P1-2 | 转换器复用 `buildScene()`，结果与 `buildScene()` 深相等 |
| P1-3 | 转换后的场景进入 `simulate()`，哈希匹配 Golden |
| P1-4 | 缺失参数返回 `needs_input`，转换器抛出结构化错误 |
| P1-5 | 非法 `inclineAngleDeg=90` 被拒绝 |
| P1-6 | `air_resistance` 返回 `unsupported` |
| P1-7 | 显式声明 `defaults=["gravity"]` 时来源记录为 `default`，结果仍等于默认场景 |

## 6. 验证结果

| 命令 | 退出码 | 结果摘要 |
|---|---:|---|
| `npm ci` | 0 | `found 0 vulnerabilities` |
| `npm run typecheck` | 0 | 无诊断输出 |
| `npm run build` | 0 | 构建完成 |
| `npm test` | 0 | `tests 55`、`pass 55`、`fail 0`、`skipped 0` |
| `npm run validate:task-specs` | 0 | 任务规格校验通过 |
| `npm run validate:workflow-specs` | 0 | 六份 Workflow 校验通过 |
| `git diff --check` | 0 | 无空白或冲突标记问题 |
| `git diff --name-only main...HEAD -- src tests tests/golden` | 0 | 仅列出新增的 `src/problem/*.ts` 与 `tests/problemInput.test.ts`；未修改已有源码或测试 |
| `git diff --name-only main...HEAD -- tests/golden` | 0 | 输出为空，既有 Golden 未改动 |

新增测试后总测试数从 48 增至 55，原有 48 项全部保留并通过。

## 7. Golden 一致性

P1-3 使用 `toPhysicsScene(phys-001-default.json)` 生成场景，再调用：

```ts
simulate(scene, { dt: 0.001 })
```

并计算：

```ts
sha256(JSON.stringify({ frames, events }))
```

实际结果：

```text
ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3
```

与 `tests/golden/PHYS-001-baseline.json` 的 `integrity.sha256` 一致。Golden 文件未修改。

## 8. 变更文件清单

新增：

- `src/problem/types.ts`
- `src/problem/validateProblemInput.ts`
- `src/problem/toPhysicsScene.ts`
- `fixtures/problems/phys-001-default.json`
- `fixtures/problems/phys-001-missing.json`
- `fixtures/problems/phys-001-unsupported.json`
- `tests/problemInput.test.ts`
- `specs/tasks/PHY-DEV-001.json`
- `reports/physics/PHY-DEV-001-report.md`

修改：

- 无现有源码文件。
- 无现有测试文件。
- 无 Golden 文件。
- 无 `package.json` / `package-lock.json`。
- 无 CI 配置。

## 9. 限制与明确不支持

当前不提供：

- 自然语言到场景的解析。
- LLM / 模型 API / 后端 / 数据库。
- UI、参数编辑器、多题目切换。
- 多物体、一般碰撞、任意约束求解。
- 弹簧、拉力、空气阻力等未实现模型。
- 从不支持概念到近似替代模型的静默降级。

`airResistance=true` 被明确视为 `unsupported`，因为仓库内的字段不对应已实现的阻力模型。

## 10. 未解决问题与下一步建议

1. v1 只支持 PHYS-001；若增加新场景，需要扩展 `problemId` 联合类型、`validateProblemInput()` 与 fixtures，并单独批准。
2. `defaults` 机制目前只允许使用 `DEFAULT_PARAMETERS` 中已经存在的值；业务侧自定义默认值尚未设计。
3. 当前没有把输入契约暴露到 UI；需要先完成产品设计任务。
4. 当前没有自然语言解析；LLM 任务应把本契约作为下游输出目标，而不是绕过验证直接构造场景。
5. 若未来实现空气阻力，应新增明确模型规格、测试和独立 Golden 策略，不能仅把 `airResistance` 改为 `true`。
6. 本 PR 保持 Draft，等待人工审查输入契约边界、状态语义与测试覆盖。
