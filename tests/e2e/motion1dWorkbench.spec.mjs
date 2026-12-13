import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const BASE = process.env.MOTION_1D_E2E_BASE ?? "http://127.0.0.1:8765/one-dimensional-motion.html";
const SHOT = resolve(
  process.env.MOTION_1D_E2E_SHOT_DIR ?? "reports/motion-1d/screenshots",
);
mkdirSync(SHOT, { recursive: true });

const results = [];
function check(name, ok, detail = "") {
  const value = Boolean(ok);
  results.push({ name, ok: value, detail });
  console.log(`${value ? "PASS" : "FAIL"}  ${name}${detail ? `  | ${detail}` : ""}`);
}

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1360, height: 1100 } });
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
    clock: (document.querySelector("#motion1dClock")?.textContent ?? "").match(/[\d.+-]+/)?.[0] ?? "",
    topLeftHud: document.querySelector("#motion1dHud .hud-corner--tl")?.innerText ?? "",
    hudText: document.querySelector("#motion1dHud")?.innerText ?? "",
    hudKatex: document.querySelectorAll("#motion1dHud .katex").length,
    problemKatex: document.querySelectorAll("#motion1dProblem .katex").length,
    derivedKatex: document.querySelectorAll("#motion1dDerived .katex").length,
    chartTime: document.querySelector("#motion1dCharts .chart-wrap")?.getAttribute("data-chart-time") ?? "",
    chartPanels: document.querySelectorAll("#motion1dCharts .chart-panel").length,
    chartEvent: document.querySelector("#motion1dCharts .chart-event-tag")?.innerText ?? "",
    currentEvent: document.querySelector("#motion1dCurrentEvent")?.innerText ?? "",
    solution: document.querySelector("#motion1dSolutionPanel")?.innerText ?? "",
    feedback: document.querySelector("#motion1dFeedback")?.innerText ?? "",
    validation: document.querySelector("#motion1dValidationMessage")?.textContent ?? "",
    timelineMax: document.querySelector("#motion1dTimeline")?.getAttribute("max") ?? "",
    params: document.querySelectorAll('#motion1dParameterFields input[data-param][type="number"]').length,
    previewLabel: document.querySelector("#motion1dPreviewLabel")?.textContent ?? "",
    canvasFontPx: Number(document.querySelector("#motion1dScene")?.dataset.sceneFontPx ?? 0),
  }));

const initial = await snapshot();
check("页面标题与预览标签使用工程验收说明", initial.previewLabel.includes("非产品默认案例"), initial.previewLabel);
check("题干解析公式使用 KaTeX 排版", initial.problemKatex >= 3, String(initial.problemKatex));
check("参数编辑器提供 4 个数值输入", initial.params === 4, String(initial.params));
check("HUD、时钟与派生量使用标准记号", initial.hudKatex >= 6 && initial.derivedKatex >= 3, JSON.stringify({ hud: initial.hudKatex, derived: initial.derivedKatex }));
check("左上 HUD 仅显示时间", initial.topLeftHud.length > 0 && !/当前事件|位移|路程|方向/.test(initial.topLeftHud), initial.topLeftHud);
check("中央动画字号为易读尺寸", initial.canvasFontPx >= 20, String(initial.canvasFontPx));
check("三张运动学图像与统一游标存在", initial.chartPanels === 3 && Math.abs(Number(initial.chartTime)) < 1e-9, JSON.stringify({ panels: initial.chartPanels, time: initial.chartTime }));
check("事件标记使用中文并显示精确反转时刻", initial.chartEvent.includes("方向反转") && initial.chartEvent.includes("3.00"), initial.chartEvent);

await page.locator("#motion1dSeekReversal").click();
await page.waitForTimeout(120);
const atEvent = await snapshot();
check("跳到方向反转后时钟与事件说明一致", Math.abs(Number(atEvent.clock) - 3) < 1e-2 && atEvent.currentEvent.includes("方向反转"), `${atEvent.clock} / ${atEvent.currentEvent}`);
check("事件时刻三张图游标与时钟同步", Math.abs(Number(atEvent.chartTime) - Number(atEvent.clock)) < 1e-2, `${atEvent.clock} / ${atEvent.chartTime}`);

await page.locator("#motion1dReset").click();
await page.locator("#motion1dToggle").click();
await page.waitForTimeout(260);
await page.locator("#motion1dToggle").click();
const afterPlay = await snapshot();
check("播放推进时间并停止", Number(afterPlay.clock) > 0, afterPlay.clock);
check("播放后图像游标与时钟同步", Math.abs(Number(afterPlay.chartTime) - Number(afterPlay.clock)) < 1e-2, `${afterPlay.clock} / ${afterPlay.chartTime}`);

await page.locator('#motion1dParameterFields input[data-param="initialVelocityMS"]').fill("4");
await page.locator('#motion1dParameterFields input[data-param="initialVelocityMS"]').dispatchEvent("change");
await page.waitForTimeout(180);
const changed = await snapshot();
check("参数修改后解析结果与说明同步刷新", changed.solution.includes("v₀=4.00") && changed.feedback.includes("初速度 v₀"), changed.feedback);
check("参数修改后事件与图像时间归零同步", Math.abs(Number(changed.chartTime)) < 1e-9 && Math.abs(Number(changed.clock)) < 1e-2, `${changed.clock} / ${changed.chartTime}`);

await page.locator('#motion1dParameterFields input[data-param="finalTimeS"]').fill("-1");
await page.locator('#motion1dParameterFields input[data-param="finalTimeS"]').dispatchEvent("change");
await page.waitForTimeout(180);
const invalid = await snapshot();
check("非法输入被拒绝且保留最近有效配置", invalid.validation.includes("T >= 0") && invalid.timelineMax === "5", `${invalid.validation} / max=${invalid.timelineMax}`);

const englishIdVisible = await page.evaluate(() =>
  /DIRECTION_REVERSAL|VELOCITY_ZERO|STATIONARY|FORWARD_/.test(document.body.innerText),
);
check("可见文本不暴露内部英文事件 ID", !englishIdVisible);
check("浏览器无未忽略脚本错误", consoleErrors.length === 0, consoleErrors.join(" | "));

await page.screenshot({ path: resolve(SHOT, "MOT-004-workbench.png"), fullPage: true });

await browser.close();
const failed = results.filter((item) => !item.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length > 0) process.exitCode = 1;
