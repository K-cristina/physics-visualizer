# B2-01 — Open Questions

- 任务：B2-01 ProblemIR 字段消费审计
- 基线：`f65a4134318f443710f787bc33c5cadd55c4de2b`（分支 `batch2`）
- 状态：全部为 `TO BE DECIDED` / `UNKNOWN` 登记；本任务不作裁决、不修改代码
- 关联：`B2-01-problemir-field-consumer-map.md` §9、`docs/project-context/DECISIONS.md`（T-5 等）

## OQ-1 — incline 场景的 IR 声明角色（延续 T-5）

- 现象：三个 incline recipe 的 `assemble()` 产出 `geometry/constraints/forces/candidateEvents`，`inspectBridge()` 会校验这些声明；但 `build()` 使用硬编码 ID/词表与由 `givens` 重建的几何，不读取声明内容。
- 证据：`src/problem/scenarios/incline.ts:223,249-250,327,331-332,343-347,408-411`；`src/problem/bridge.ts:181-204`。
- 待判定：这些声明应作为真实契约驱动物理，还是仅作为桥接校验/文档化元数据。
- 状态：`TO BE DECIDED`；不在 B2-01 修复。

## OQ-2 — `ScenarioRecipe.outputs(ir)` 是否为对外 API

- 现象：接口声明存在（`registry.ts:66`），六个 recipe 均赋值该方法，但 `src/**` 中 `.outputs(` 调用命中 0（仅 `capability.ts:86` 注释），运行时使用 `build().outputs`。
- 证据：`reports/audit/batch2/logs/consumer-search.log:945-948`；`src/problem/scenarios/projectile.ts:461` 等。
- 待判定：保留为对外扩展点，还是认定为接口冗余。
- 状态：`TO BE DECIDED`；本审计只覆盖 `src` 运行时，不否定测试直接调用。

## OQ-3 — `ModelOutputSource.order` 的部分生效

- 现象：`order` 在 `event_time`/`scalar`/`state_q`/`body_state` 传入 `eventOf`/`frameOf`；在 `event_position`/`event_speed`/`event_acceleration_magnitude` 未传入。
- 证据：`src/model/types.ts:171-210`；`src/problem/solve.ts:108,112,127,137,142,154,166`。
- 待判定：三个分支的 `order` 是否属于待实现语义，或应从接口声明移除。
- 状态：`TO BE DECIDED`。

## OQ-4 — `initialConditions` 与 `bodies[].initial` 双轨

- 现象：六个 recipe 同时产出两套初始条件；补参流程回写 `initialConditions[ball_001].velocity`，但所有 `build()` 都不读 `initialConditions`，projectile 只读 `bodies[].initial.velocity`。
- 证据：`src/problem/corrections.ts:113-130`；`src/problem/scenarios/projectile.ts:233-238`；`consumer-search.log:949-955`。
- 待判定：哪一套是权威来源；若统一，补参链与 recipe 骨架需同步调整。
- 状态：`TO BE DECIDED`；当前不可推断“已修复”。

## OQ-5 — incline 场景 id 与项目文档不一致

- 现象：`PRODUCT.md:50-54` 写 `incline.smooth` / `incline.friction` / `incline.applied`；代码实际为 `incline.block_slide` / `incline.block_slide_with_friction_reversal` / `incline.block_slide_with_applied_force`。
- 证据：`src/problem/scenarios/incline.ts:35-37,422-530`；`registry.ts:127-132`。
- 待判定：文档是否过期，或是否存在未实现的兼容别名。
- 状态：`UNKNOWN`（是否有仓库外消费方无证据）。

## OQ-6 — `geometry[].params` 的真实契约范围

- 现象：IR 骨架写入 `edgeAt/y/angle/angleUnit/length/anchor/axis/restLength/orientation/fixed/center/radius` 等键；但 `projectile.ts:295-296` 只用 `y`，`spring.ts:216-222` 与 `connection.ts:229-238` 在 build 中重写几何参数，incline 由 `givens` 重建。
- 证据：`projectile.ts:125-138,219-231,295-297`；`spring.ts:100-112,216-222`；`connection.ts:113-126,229-238`；`incline.ts:136-147,224-228,291-303,380-387`。
- 待判定：哪些 params 键应视为会被消费的契约，哪些只是骨架元数据。
- 状态：`TO BE DECIDED`。

## 通用边界

- 以上问题全部只登记，不改变 B2-01 的字段状态结论；任何后续改动都必须重跑审计脚本并同步更新 Markdown 与 JSON。
- 未取得运行期/DOM/真实浏览器证据前，不把静态推断写成已验证事实。
- PHYS-001 Canonical SHA 漂移与 `answerFormat ↔ answerFormatters` 运行期环按既有登记保留，本任务未触碰。
