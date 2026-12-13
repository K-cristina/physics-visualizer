import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const BASE = process.env.MOTION_VERTICAL_E2E_BASE ?? "http://127.0.0.1:8765/free-fall-vertical-throw.html";
const SHOT = resolve(
  process.env.MOTION_VERTICAL_E2E_SHOT_DIR ?? "reports/motion-vertical/screenshots",
);
mkdirSync(SHOT, { recursive: true });

const results = [];
function check(name, ok, detail = "") {
  const value = Boolean(ok);
  results.push({ name, ok: value, detail });
  console.log(`${value ? "PASS" : "FAIL"}  ${name}${detail ? `  | ${detail}` : ""}`);
}

function numeric(text) {
  const match = String(text).replaceAll(",", "").match(/[-+]?\d*\.?\d+(?:e[-+]?\d+)?/i);
  return match ? Number(match[0]) : Number.NaN;
}

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1360, height: 1180 } });
const consoleErrors = [];
page.on("console", (msg) => {
  if (msg.type() !== "error") return;
  const text = msg.text();
  if (/favicon|404/i.test(text)) return;
  consoleErrors.push(text);
});
page.on("pageerror", (err) => consoleErrors.push(String(err)));

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(250);

const snapshot = () =>
  page.evaluate(() => ({
    clock: (document.querySelector("#verticalClock")?.textContent ?? "").match(/[-+]?\d*\.?\d+(?:e[-+]?\d+)?/i)?.[0] ?? "",
    topLeftHud: document.querySelector("#verticalHud .hud-corner--tl")?.innerText ?? "",
    hudText: document.querySelector("#verticalHud")?.innerText ?? "",
    hudKatex: document.querySelectorAll("#verticalHud .katex").length,
    problemKatex: document.querySelectorAll("#verticalProblem .katex").length,
    derivedKatex: document.querySelectorAll("#verticalDerived .katex").length,
    parameterKatex: document.querySelectorAll("#verticalParameterFields .parameter-field__label .katex").length,
    chartTime: document.querySelector("#verticalCharts .chart-wrap")?.getAttribute("data-chart-time") ?? "",
    chartPanels: document.querySelectorAll("#verticalCharts .chart-panel").length,
    chartEvent: document.querySelector("#verticalCharts .chart-event-tag")?.innerText ?? "",
    currentEvent: document.querySelector("#motionVerticalCurrentEvent")?.innerText ?? "",
    solution: document.querySelector("#verticalSolutionPanel")?.innerText ?? "",
    feedback: document.querySelector("#verticalFeedback")?.innerText ?? "",
    validation: document.querySelector("#verticalValidationMessage")?.textContent ?? "",
    timelineMax: document.querySelector("#verticalTimeline")?.getAttribute("max") ?? "",
    params: document.querySelectorAll('#verticalParameterFields input[data-param][type="number"]').length,
    scene: document.querySelector("#verticalSceneControl select")?.value ?? "",
    sceneText: document.querySelector("#verticalSceneControl select")?.innerText ?? "",
    fixedVelocity: document.querySelector("#verticalParameterFields .parameter-field--fixed")?.innerText ?? "",
    previewLabel: document.querySelector("#verticalPreviewLabel")?.textContent ?? "",
    canvasFontPx: Number(document.querySelector("#verticalSceneCanvas")?.dataset.sceneFontPx ?? 0),
  }));

const initial = await snapshot();
check("页面标题与预览标签使用工程验收说明", initial.previewLabel.includes("非产品默认案例"), initial.previewLabel);
check("题干解析公式使用 KaTeX 排版", initial.problemKatex >= 3, String(initial.problemKatex));
check("竖直上抛模式提供 4 个数值输入", initial.params === 4, String(initial.params));
check("参数变量与单位使用 KaTeX 排版", initial.parameterKatex >= 8, String(initial.parameterKatex));
check("场景选择使用中文标签", initial.scene === "VERTICAL_UPWARD_THROW" && initial.sceneText.includes("竖直上抛"), initial.sceneText);
check("HUD、时钟与派生量使用标准记号", initial.hudKatex >= 6 && initial.derivedKatex >= 2, JSON.stringify({ hud: initial.hudKatex, derived: initial.derivedKatex }));
check("左上 HUD 仅显示时间", initial.topLeftHud.length > 0 && !/最高点|速度|加速度|阶段|返回/.test(initial.topLeftHud), initial.topLeftHud);
check("中央动画字号为易读尺寸", initial.canvasFontPx >= 20, String(initial.canvasFontPx));
check("三张运动学图像与统一游标存在", initial.chartPanels === 3 && Math.abs(numeric(initial.chartTime)) < 1e-9, JSON.stringify({ panels: initial.chartPanels, time: initial.chartTime }));
check("事件标记使用中文并显示最高点与地面事件", initial.chartEvent.includes("最高点") && initial.chartEvent.includes("到达地面"), initial.chartEvent);
check("默认竖直上抛终止时间为 4 s", Math.abs(numeric(initial.timelineMax) - 4) < 1e-6, initial.timelineMax);

await page.locator("#verticalSeekTop").click();
await page.waitForTimeout(150);
const atTop = await snapshot();
check("跳到最高点后时钟为 2 s", Math.abs(numeric(atTop.clock) - 2) < 1e-2, atTop.clock);
check("最高点当前事件与说明使用中文", atTop.currentEvent.includes("最高点") && atTop.solution.includes("v=0"), atTop.currentEvent);
check("最高点 HUD 显示瞬时静止且加速度仍向下", atTop.hudText.includes("瞬时静止") && atTop.solution.includes("加速度仍向下"), atTop.hudText);
check("最高点三张图游标与时钟同步", Math.abs(numeric(atTop.chartTime) - numeric(atTop.clock)) < 1e-2, `${atTop.clock} / ${atTop.chartTime}`);

await page.locator("#verticalSeekGround").click();
await page.waitForTimeout(150);
const atGround = await snapshot();
check("地面事件时钟为 4 s", Math.abs(numeric(atGround.clock) - 4) < 1e-2, atGround.clock);
check("返回初始高度与地面到达合并为一个终止节点", atGround.currentEvent.includes("返回初始高度并到达地面") && atGround.solution.includes("单一终止节点"), atGround.currentEvent);
check("地面时刻三张图游标同步", Math.abs(numeric(atGround.chartTime) - numeric(atGround.clock)) < 1e-2, `${atGround.clock} / ${atGround.chartTime}`);

await page.locator("#verticalReset").click();
await page.locator("#verticalToggle").click();
await page.waitForTimeout(260);
await page.locator("#verticalToggle").click();
const afterPlay = await snapshot();
check("播放推进时间", numeric(afterPlay.clock) > 0, afterPlay.clock);
check("播放后图像游标与时钟同步", Math.abs(numeric(afterPlay.chartTime) - numeric(afterPlay.clock)) < 1e-2, `${afterPlay.clock} / ${afterPlay.chartTime}`);

await page.locator('#verticalParameterFields input[data-param="initialVelocityMS"]').fill("15");
await page.locator('#verticalParameterFields input[data-param="initialVelocityMS"]').dispatchEvent("change");
await page.waitForTimeout(220);
const changed = await snapshot();
check("有效参数更新后 T 与说明同步重算", Math.abs(numeric(changed.timelineMax) - 3) < 1e-6 && changed.solution.includes("v₀≈15.0"), `${changed.timelineMax} / ${changed.solution.slice(0, 80)}`);
check("有效参数更新后游标归零并显示前后对照", Math.abs(numeric(changed.clock)) < 1e-2 && changed.feedback.includes("初速度"), `${changed.clock} / ${changed.feedback}`);

await page.selectOption("#verticalSceneControl select", "FREE_FALL");
await page.waitForTimeout(220);
const freeFall = await snapshot();
check("切换自由落体后初速度固定且不可编辑", freeFall.params === 3 && freeFall.fixedVelocity.includes("固定"), `${freeFall.params} / ${freeFall.fixedVelocity}`);
check("自由落体自动计算正时长并重绘图像", Math.abs(numeric(freeFall.timelineMax) - 2) < 1e-6 && freeFall.chartPanels === 3, freeFall.timelineMax);
check("自由落体说明不包含上抛返回事件", freeFall.solution.includes("自由落体") && !freeFall.solution.includes("返回初始高度并到达地面"), freeFall.solution.slice(0, 120));

await page.locator('#verticalParameterFields input[data-param="gravityMS2"]').fill("0");
await page.locator('#verticalParameterFields input[data-param="gravityMS2"]').dispatchEvent("change");
await page.waitForTimeout(220);
const invalid = await snapshot();
check("非法 g 被拒绝且保留最近有效配置", invalid.validation.includes("g 必须严格大于 0") && Math.abs(numeric(invalid.timelineMax) - 2) < 1e-6, `${invalid.validation} / max=${invalid.timelineMax}`);
check("非法参数不污染场景与图像", invalid.scene === "FREE_FALL" && invalid.chartPanels === 3, `${invalid.scene} / ${invalid.chartPanels}`);

const englishIdVisible = await page.evaluate(() =>
  /FREE_FALL|VERTICAL_UPWARD_THROW|MAX_HEIGHT|RETURN_TO_INITIAL_HEIGHT|GROUND_IMPACT|RELEASE|THROW/.test(document.body.innerText),
);
check("可见文本不暴露内部英文事件 ID", !englishIdVisible);
check("浏览器无未忽略脚本错误", consoleErrors.length === 0, consoleErrors.join(" | "));

await page.screenshot({ path: resolve(SHOT, "MOT-005-workbench.png"), fullPage: true });

await browser.close();
const failed = results.filter((item) => !item.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length > 0) process.exitCode = 1;
