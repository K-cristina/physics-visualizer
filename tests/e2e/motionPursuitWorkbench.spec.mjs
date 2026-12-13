import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const BASE = process.env.MOTION_PURSUIT_E2E_BASE ?? "http://127.0.0.1:8765/motion-pursuit.html";
const SHOT = resolve(
  process.env.MOTION_PURSUIT_E2E_SHOT_DIR ?? "reports/motion-pursuit/screenshots",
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
  if (/favicon/i.test(text) || /404 \(File not found\)/.test(text)) return;
  consoleErrors.push(text);
});
page.on("pageerror", (err) => consoleErrors.push(String(err)));

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(250);

const state = () =>
  page.evaluate(() => ({
    clock: (document.querySelector("#globalClock")?.textContent ?? "").match(/[\d.+-]+/)?.[0] ?? "",
    hudText: document.querySelector("#motionHud")?.innerText ?? "",
    topLeftHudText: document.querySelector("#motionHud .hud-corner--tl")?.innerText ?? "",
    currentEventText: document.querySelector("#motionCurrentEvent")?.innerText ?? "",
    solutionText: document.querySelector("#motionSolutionPanel")?.innerText ?? "",
    problemKatex: document.querySelectorAll("#motionProblemStatement .katex").length,
    channelCPresent: document.querySelector("#channelC") !== null,
    canvasFontPx: Number(document.querySelector("#motionScene")?.dataset.sceneFontPx ?? 0),
    derivedText: document.querySelector("#motionDerived")?.innerText ?? "",
    previewLabel: document.querySelector("#motionPreviewLabel")?.textContent ?? "",
    chartTime: document.querySelector("#motionCharts .chart-wrap")?.getAttribute("data-chart-time") ?? "",
  }));

const initial = await state();
check("页面标题与预览标签使用工程验收说明", initial.previewLabel.includes("非产品默认案例"), initial.previewLabel);
const domHasEnglishEvents = await page.evaluate(() =>
  /MEETING|RELATIVE_VELOCITY_ZERO|DISTANCE_MINIMUM|DISTANCE_MAXIMUM/.test(document.body.innerText),
);
check("可见事件名称全部为中文", !domHasEnglishEvents);

const editor = await page.evaluate(() => ({
  exactInputs: document.querySelectorAll('#motionParameterFields input[data-param][type="number"]').length,
  sliderInputs: document.querySelectorAll('#motionParameterFields input[data-param][type="range"]').length,
  derivedInputs: document.querySelectorAll('#motionDerived input').length,
}));
check(
  "精确输入模式提供 8 个可编辑参数且派生量只读",
  editor.exactInputs === 8 && editor.sliderInputs === 0 && editor.derivedInputs === 0,
  JSON.stringify(editor),
);

const notation = await page.evaluate(() => ({
  clockKatex: document.querySelector("#globalClock .katex") !== null,
  hudKatex: document.querySelectorAll("#motionHud .katex").length,
  derivedKatex: document.querySelectorAll("#motionDerived .katex").length,
  hasSignedR: (document.querySelector("#motionHud")?.textContent ?? "").includes("r"),
  hasDistanceD: (document.querySelector("#motionHud")?.textContent ?? "").includes("d"),
}));
check(
  "HUD 与时钟使用标准物理符号并同时展示 r/d",
  notation.clockKatex && notation.hudKatex >= 8 && notation.derivedKatex >= 4 && notation.hasSignedR && notation.hasDistanceD,
  JSON.stringify(notation),
);

check("题干相对位置与实际距离使用 KaTeX 排版", initial.problemKatex >= 2, String(initial.problemKatex));
check("C 事件区已移除，不再与 HUD 重叠", !initial.channelCPresent, String(initial.channelCPresent));
check("中央动画字号放大到易读尺寸", initial.canvasFontPx >= 20, String(initial.canvasFontPx));
check(
  "左上 HUD 仅显示时间，不重复题目、事件或相对量文本",
  initial.topLeftHudText.length > 0 &&
    !/当前事件|相对位置|相对速度|实际距离/.test(initial.topLeftHudText),
  initial.topLeftHudText,
);

await page.locator("#seekMeeting").click();
await page.waitForTimeout(120);
const atMeeting = await state();
const meetingClock = Number(atMeeting.clock);
check("跳到首次相遇后时钟为 2.50 s", Math.abs(meetingClock - 2.5) < 1e-2, atMeeting.clock);
check("相遇帧当前事件与解题说明均显示中文事件", atMeeting.currentEventText.includes("相遇") && atMeeting.currentEventText.includes("距离极小") && atMeeting.solutionText.includes("2.50"), atMeeting.currentEventText);

await page.locator("#motionChartDisclosure").evaluate((el) => {
  if (!el.open) el.open = true;
});
await page.waitForFunction(() => document.querySelectorAll("#motionCharts .chart-panel").length >= 2);
const charts = await page.evaluate(() => {
  const panels = Array.from(document.querySelectorAll("#motionCharts .chart-panel"));
  const titles = panels.map((panel) => panel.querySelector(".chart-panel__title").getBoundingClientRect());
  const svgs = panels.map((panel) => panel.querySelector("svg").getBoundingClientRect());
  const legend = document.querySelector("#motionCharts .chart-legend").getBoundingClientRect();
  const eventTag = document.querySelector("#motionCharts .chart-event-tag").getBoundingClientRect();
  return {
    panelCount: panels.length,
    titleAboveSvg: titles.every((title, i) => title.bottom <= svgs[i].top + 1),
    legendAboveEvent: legend.bottom <= eventTag.top + 1,
    eventLines: document.querySelectorAll("#motionCharts .event-line").length,
    cursorDots: document.querySelectorAll("#motionCharts .cursor-dot").length,
  };
});
check(
  "相对位置与距离曲线分层展示且事件标记不重叠",
  charts.panelCount === 2 && charts.titleAboveSvg && charts.legendAboveEvent && charts.eventLines > 0 && charts.cursorDots === 2,
  JSON.stringify(charts),
);
await page.screenshot({ path: resolve(SHOT, "MOT-003-workbench.png"), fullPage: true });

await page.locator("#toggle").click();
await page.waitForTimeout(250);
await page.locator("#toggle").click();
const afterPlay = await state();
check("播放推进时间并停止", Number(afterPlay.clock) > 2.5, afterPlay.clock);
check("图表时间与时钟保持同步", afterPlay.chartTime.length > 0 && Math.abs(Number(afterPlay.chartTime) - Number(afterPlay.clock)) < 1e-2, `${afterPlay.clock} / ${afterPlay.chartTime}`);
check("浏览器无未忽略脚本错误", consoleErrors.length === 0, consoleErrors.join(" | "));

await browser.close();
const failed = results.filter((item) => !item.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length > 0) process.exitCode = 1;
