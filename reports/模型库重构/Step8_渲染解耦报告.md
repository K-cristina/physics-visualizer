# Milestone E 7.2 第 8 步 — 渲染解耦报告

> 状态：**待检查**。本步把展示配置和页面装配拆开，`main.ts` 只剩一行装配；物理结果与 golden 不变。

## 1. 做了什么

新增：
- `src/render/renderConfig.ts`：静态标签格式、颜色、箭头样式、最大箭头长度、倍速白名单、阶段/事件中文标签。
- `src/render/pageRenderer.ts`：原 `main.ts` 的绘图函数、事件标记、控件绑定和动画循环。

修改：
- `src/render/staticScene.ts`：`buildStaticDrawPlan()` 接受可选 `RenderConfig`，标签由场景几何派生，不再写死字符串。
- `src/render/dynamicScene.ts`：`buildArrows()` / `drawDynamicScene()` 接受可选 `RenderConfig`，颜色、缩放、标签、最大长度均来自配置。
- `src/render/playback.ts`：`PlaybackController` 接受可选 `allowedSpeeds`，默认 `[0.5, 1, 2]`。
- `src/main.ts`：仅保留 `mountPage()`。

## 2. 默认配置保持原页面外观

默认标签实测仍为：
```text
Pi (-3.464, 2)
P0 (0, 0)
C (1, 1.732)
```

默认箭头仍为：
- 速度 `#3370ff` / `v` / scale 12
- 加速度 `#ff8800` / `a` / scale 8
- 重力 `#f53f3f` / `mg` / scale 4
- 支持力 `#00b42a` / `N` / scale 4
- 摩擦力 `#86909c` / `f` / scale 4

倍速白名单默认仍为 `[0.5, 1, 2]`；页面上的选项现在由配置生成。

## 3. 验证结果

| 检查项 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `npm run build` | 通过 |
| 原有 29 条测试 | 通过 |
| E3/E4/E5/E6/E7 共 16 条 | 通过 |
| 新增 E8 | 3/3 |
| 合计 | **48/48 通过，0 失败** |
| golden SHA-256 | `ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3`，与基线一致 |
| 页面 | `http://localhost:4173/physics-visualizer/index.html` 返回 200 |
| 脚本 | `dist/main.js` 返回 200 |

E8 实测：
- 静态标签由几何派生，字符串与旧页面一致；
- 默认 `buildArrows()` 得到 `v / a / mg / N` 四个箭头，自定义速度样式后 label 和颜色均变化；
- 自定义倍速 `[1,4]` 与默认 `[0.5,1,2]` 均按配置生效。

## 4. 当前工作区状态

未提交 Git。7.2 第 1–8 步全部完成，所有报告与新增代码均未入库。

## 5. 后续建议

按任务书约束，此时应先提交设计和验证结果，等待确认后再开始批量重构。当前模型层与旧实现是**并行 + 已接入主循环**的过渡状态：`legacyScene` 桥仍在，三个 stage 文件也还在。下一步是否清理旧文件、是否提交 GitHub，请你决定。
