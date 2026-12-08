# Step P4 报告：页面补参输入框 + LLM 解析器

> 目标：把"题面缺参"和"解析器可替换"这两件事落到页面上。
> 结论：补参闭环打通（补参与原生题面答案完全一致）；LLM 解析器实现同一 `ProblemParser` 接口，带规则版兜底；测试 140/140 通过，PHYS-001 golden 不变。

---

## 1. 交付内容

| 模块 | 文件 | 作用 |
|---|---|---|
| 补参表单逻辑 | `src/problem/unknowns.ts` | `unknowns[]` → 表单字段；表单输入 → `UserCorrection[]` |
| 共享装配 | `src/problem/parser/assemble.ts` | 解析器只抽事实，场景骨架统一拼装 |
| 单位换算 | `src/problem/parser/units.ts` | 规则版与 LLM 版共用同一张换算表 |
| 场景/问项词表 | `src/problem/parser/catalog.ts` | 问项 id、单位、必抽字段的唯一事实来源 |
| LLM 解析器 | `src/problem/parser/llm.ts` | `LlmProblemParser` + 可注入 transport + 提示词 + 输出校验 |
| 回退链 | `src/problem/parser/chain.ts` | AI 失败自动落规则版，并记录每次尝试 |
| 页面 | `src/render/problemPage.ts`、`problem.html` | 补参表单、解析器选择、AI 设置面板 |

---

## 2. 补参闭环（P4-1）

题面缺 `g` 时 `assessProblemIR` 产出 `missing_information` + `unknowns=[{field:"givens.g", importance:"required"}]`。页面据此渲染表单：

```
重力加速度  [ 请提供参数 g ]  m/s^2
[应用并求解]
```

提交后走 `parseUnknownInputs` → `applyUserCorrections` → 重新评估 → 能算就构建仿真。

**关键设计：不替用户猜默认值。** 题面没给的量绝不填默认（如 g=10），只提问。这也是 `ProblemIR` 契约里 `givens` 的既有约定。

验证（P4-8）：补 `g=10` 后的题面与原生带 `g=10` 的题面，三个问项答案**逐位相同**。

### 顺带修掉的缺陷

`assessProblemIR` 在补参后会被再次调用，但它从 `[...ir.unknowns]` 起步、只对 `givens.*` 做了去重检查，`targets.*` / `assumptions.*` 会被重复追加。实测：

```
只补 g 后仍缺：givens.v0、targets.horizontal_range、targets.impact_speed、targets.horizontal_range、targets.impact_speed
```

改为统一按 `field` 去重后：

```
只补 g 后仍缺：givens.v0、targets.horizontal_range、targets.impact_speed
```

---

## 3. LLM 解析器（P4-2）

### 3.1 为什么不直接让模型输出 ProblemIR

`ProblemIR` 有 20 多个顶层字段，其中约束、关系、几何、阶段、候选事件属于"场景骨架"，是引擎的输入契约，不该由模型自由发挥。让模型输出完整 IR 会导致大量结构性校验失败。

所以分工是：

- **模型只抽事实**（`ProblemExtraction`）：场景类型、已知量、问项、假设、答案格式、把握度、原文依据；
- **骨架由 `assembleProblemIR` 统一装配**：坐标系、物体、几何、约束、受力、阶段、候选事件；
- 装配完仍走 `assessProblemIR` + `validateProblemIR`，两条路径口径一致。

规则版也改成"只抽取 + 调用同一装配器"，消掉了原来那份 100 多行的骨架副本。

### 3.2 传输层可注入

```ts
export type LlmTransport = (request: { system: string; user: string }) => Promise<string>;
```

- 测试用 mock，完全离线；
- 浏览器用 `createFetchTransport({endpoint, apiKey, model})`，OpenAI Chat Completions 兼容；
- 换供应商只改 transport，不动解析逻辑。

### 3.3 模型输出一律当不可信输入

1. **抠 JSON**：容忍 ```` ```json ```` 围栏、前后解释文字、嵌套花括号；字符串里出现 `{` `}` 不会破坏配对（P4-10）。
2. **逐字段运行时校验**：`givens[].id` 必须是本场景认识的参数，`targets[].id` 必须命中词表，否则直接 `parse_failed`——不让下游拿到它不认识的 target（P4-16）。
3. **单位走确定性换算表**：模型给 `rawValue=80, rawUnit="cm"` 时按表换算成 `0.8 m`，同时保留原值；不认识的单位退回默认而不瞎换算（P4-13）。
4. **问项标签与单位以词表为准**，模型写错单位也不影响下游。
5. **`confidence` 夹紧到 [0,1]**；缺问项进 `warnings`（P4-23）。

### 3.4 提示词必须讲清"字段名"

第一版提示词只列了问项词表，没列**假设字段名**。模型写 `field: "air_resistance"`，而校验器要求 `no_air_resistance`，于是 `assessProblemIR` 永远报缺假设，`status` 卡在 `missing_information`。

修法：把 `SCENARIO_REQUIREMENTS` 从 `validate.ts` 导出，提示词直接由它生成必抽已知量、问项、假设字段名——**校验器要求什么，提示词就说什么**，避免两处漂移。

### 3.5 回退链

```ts
new ParserChain([new LlmProblemParser(...), new RuleProblemParser()])
```

`parseWithReport()` 返回 `{ ir, used, attempts }`，页面据此显示"AI 解析失败（parse_failed：…），已回落到规则解析"。AI 成功时规则版不会被调用（P4-20）。

---

## 4. 页面接入（P4-3）

新增控件：

- **解析器**：`规则解析（离线，仅水平抛体）` / `AI 解析（失败自动回落规则）`
- **AI 设置**：接口地址、API Key、模型；只存本机 `localStorage`，不经任何第三方
- 未配置接口时选 AI 模式会直接退回规则版，并提示"未配置接口"

另加 `?q=<URL 编码题面>` 便于分享/复现某个题面（与既有 `?scene=phys001` 并列）。

---

## 5. 测试

新增 23 条（P4-1 ~ P4-9 补参、P4-10 ~ P4-23 LLM 与回退链），合计 **140/140 通过**。

| 编号 | 用例 |
|---|---|
| P4-1 | 缺参题面产出 `missing_information` 与 required 未知量 |
| P4-2 | 表单字段由 unknowns 派生，带中文标签与默认单位 |
| P4-3 | 完整题面无补参字段 |
| P4-4 | 空串/纯空格视为未填 |
| P4-5 | 输入解析为 `UserCorrection`，空值跳过 |
| P4-6 | 非数字输入报 `UnknownInputError` 并列出字段 |
| P4-7 | 补参后转 `ready_for_simulation` 且写 `revisions` |
| P4-8 | 补参与原生题面答案逐位一致 |
| P4-9 | 部分补参仍缺参时保持 `missing_information`（无重复项） |
| P4-10 | 抠 JSON：围栏/闲聊/嵌套/字符串内花括号 |
| P4-11 | 无 JSON / JSON 不完整 → `parse_failed` |
| P4-12 | LLM 产出与规则版一致的 ProblemIR |
| P4-13 | `80cm → 0.8m` 且保留 `rawValue` |
| P4-14 | LLM 结果跑出与规则版相同答案 |
| P4-15 | 未知场景 → `unsupported_scenario` |
| P4-16 | 词表外 target id → `parse_failed` |
| P4-17 | givens 为空 → `no_parameters` |
| P4-18 | 漏抽 g 不兜默认值，仍 `missing_information` |
| P4-19 | AI 失败自动落规则版并记录原因 |
| P4-20 | AI 成功时规则版未被调用 |
| P4-21 | 全链失败 → `parse_failed` |
| P4-22 | 提示词含场景/必抽已知量/问项词表/假设字段名 |
| P4-23 | `confidence` 夹紧，缺问项进 warnings |

PHYS-001 golden 仍逐字节一致：SHA-256 `ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3`，3336 帧 / 4 事件。

---

## 6. 已知边界

1. **场景仍只有水平抛体**。`assembleProblemIR` 遇到其他 `scenarioKind` 直接抛错，上层映射成 `unsupported_scenario`。LLM 能识别出"这是斜面题"，但引擎还接不住。
2. **API Key 存在 localStorage**。这是纯静态页面的无奈之举：没有后端就没有安全的密钥托管。生产形态应改为后端代理，密钥不下发浏览器。
3. **AI 模式的补参不会重新调用模型**。补参走 `applyUserCorrections` 在本地重算，不消耗 token，也不会因补参引入新的抽取错误。
4. **没有做 30 题标注集与准确率评估**（`StepP05` 报告里列的验收项），需要真实模型与真实题面，留到有 API 可用时做。

---

# 补充一：P5-1 图片输入（多模态解析）

P4 已知边界里提过"场景仍只有水平抛体"和"图片输入"没做。本次把 `ParseRequest.images`（从 v1 契约起就预留）真正接通。

## A. 改动

| 层 | 改动 |
|---|---|
| 传输契约 | `LlmRequest` 增加 `images?: readonly string[]`（data URL）；新增 `isImageDataUrl()` 与 `buildUserContent()` |
| fetch transport | 有图片时把 user message 从字符串改为 OpenAI 兼容的 `content: [{type:"text"},{type:"image_url"},...]` |
| LLM 解析器 | 透传 `request.images`；非法格式在发请求前拒绝；仅图片无文字时用兜底提示；提示词加第 8 条"文字与图片冲突时以文字为准" |
| 装配器 | `ProblemIR.source.images` 本来就是预留字段，现在真正写入；纯图片时 `text` 用占位符 `[题面截图]`（契约要求非空） |
| 页面 | 题面截图选择（多选）+ 缩略图预览 + 移除按钮；规则版忽略图片 |

## B. 两个坑

1. **`??` 挡不住空字符串**：仅图片输入时 `text = ""`，`text ?? "请从图片中抽取题面信息"` 仍得到 `""`，导致 `$.source.text 必须是非空字符串`。改用 `||`。
2. **装配器没把 images 写进 source**：`source.images` 是契约预留字段但一直没被赋值，图片只到了模型、没进入 IR，追溯链断了。补上。

## C. 测试

新增 9 条（P5-1 ~ P5-9），合计 **149/149 通过**：

| 编号 | 用例 |
|---|---|
| P5-1 | data URL 校验：png/jpeg/webp/gif 接受，路径与 http 链接拒绝 |
| P5-2 | 无图片保持纯文本，有图片生成 text + image_url parts |
| P5-3 | LLM 解析器透传图片，提示词含优先级规则 |
| P5-4 | 仅图片无文字可用（兜底提示） |
| P5-5 | 文字图片都空 → invalid_text |
| P5-6 | 非法图片格式在发请求前拒绝 |
| P5-7 | mock fetch 校验请求体与 Authorization 头 |
| P5-8 | 规则版收到图片行为不变 |
| P5-9 | ParserChain 透传图片 |

全部离线，用 mock transport / mock fetch，不消耗 token。golden 仍为 `ceeea14e…f4bb1e3`。

## D. 尚未做

- **后端 API 代理**（P5-2）：让 API Key 不进浏览器。PRD 写的是 Python + FastAPI，与当前 TS-first 栈不同，需要先定架构再动手。→ 已在补充二完成，选 Node/TS 方案。
- **30 题标注集与准确率验收**：需要真实模型 Key。
- **更多场景**：LLM 能识别"这是斜面题"，但 `assembleProblemIR` 只支持水平抛体，引擎接不住。

---

# 补充二：P5-2 后端 API 代理（Node/TS）

PRD 原本写 Python + FastAPI，但当前栈是 TS-first（解析器、装配器、引擎、测试全是 TS），用户选择 Node/TS 代理。目标：**API Key 永不进浏览器**，同时一条命令把页面和代理一起跑起来。

## A. 架构决定

| 层 | 改动 |
|---|---|
| 服务端 | 新增 `src/server/api.ts`，零新依赖，只用 `node:http` / `node:fs/promises` / Node 内建 `fetch` |
| 配置 | `LLM_ENDPOINT` / `LLM_MODEL` / `LLM_API_KEY` / `PORT` 从环境变量读；`.env.example` 给样例，`.gitignore` 忽略 `.env` / `.env.local` |
| 前端 | 解析器下拉新增 `proxy` 模式；`createFetchTransport({ endpoint: "/api/chat", model: "server" })` + 规则版兜底 |
| 解析链 | 解析、校验、回退、补参全留在浏览器；服务端**只做鉴权转发**，响应保持 OpenAI 原形状 |
| 静态托管 | 同一进程托管项目根目录，防路径穿越；`npm run serve` 启动 |
| 构建 | `tsconfig.build.json` 排除 `src/server/**/*.ts`（Node `process` 不进浏览器 bundle）；服务端用 `node --import tsx` 直接运行 |

契约上 `/api/chat` 接收 `{system, user, images?}`，服务端拼成 OpenAI `messages`，`images` 复用 `buildUserContent()` 生成 text + image_url parts。Key 只出现在上游请求的 `Authorization` 头。

## B. 关键实现点

1. **错误分层**：非法 JSON → 400；缺 endpoint/model → 503；上游失败 → 502；成功原样透传上游状态码与响应体。
2. **静态文件安全**：`normalize(decodeURIComponent(pathname))` 后 `resolve(root, "." + path)`，必须落在 root 内，否则 403。
3. **代理与直连共存**：`llm` 模式仍可在浏览器直连（调试用），`proxy` 模式是生产形态；两种模式都挂 `ParserChain`，AI 失败自动回规则版。

## C. 测试与验证

新增 6 条（P5-10 ~ P5-15），合计 **155/155 通过**：

| 编号 | 用例 |
|---|---|
| P5-10 | Key 只在 Authorization 头，模型与消息体正确 |
| P5-11 | 缺配置返回 503 |
| P5-12 | 非法 JSON 返回 400 |
| P5-13 | 上游抛错返回 502 |
| P5-14 | 真实 HTTP 端到端：代理透传图片与 Key，响应原样回传 |
| P5-15 | 静态托管 200，路径穿越 403 |

另外：

```bash
npx tsc --noEmit   # OK
npm run build      # OK
PORT=8936 npm run serve
curl /problem.html              # 200
curl /dist/problemMain.js       # 200
curl -X POST /api/chat          # 503 {"error":"服务端未配置 LLM_ENDPOINT / LLM_MODEL"}
```

PHYS-001 golden 仍逐字节一致：SHA-256 `ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3`。

## D. 下一步

用真实 Key 配 `.env` 后跑一次真实 AI 解析验收，再做 30 题标注集准确率评估。
