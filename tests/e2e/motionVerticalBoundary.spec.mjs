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
const errors = [];
page.on("pageerror", (error) => errors.push(String(error)));
page.on("console", (message) => {
  if (message.type() !== "error") return;
  if (/favicon|404/i.test(message.text())) return;
  errors.push(message.text());
});
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(200);

const snapshot = () =>
  page.evaluate(() => ({
    clock: (document.querySelector("#verticalClock")?.textContent ?? "").match(/[-+]?\d*\.?\d+(?:e[-+]?\d+)?/i)?.[0] ?? "",
    timelineMax: document.querySelector("#verticalTimeline")?.getAttribute("max") ?? "",
    chartTime: document.querySelector("#verticalCharts .chart-wrap")?.getAttribute("data-chart-time") ?? "",
    toggle: document.querySelector("#verticalToggle")?.textContent ?? "",
    currentEvent: document.querySelector("#motionVerticalCurrentEvent")?.innerText ?? "",
    solution: document.querySelector("#verticalSolutionPanel")?.innerText ?? "",
    scene: document.querySelector("#verticalSceneControl select")?.value ?? "",
  }));

async function setParam(key, value) {
  const input = page.locator(`#verticalParameterFields input[data-param="${key}"]`);
  await input.fill(String(value));
  await input.dispatchEvent("change");
  await page.waitForTimeout(180);
}

await page.selectOption("#verticalSceneControl select", "FREE_FALL");
await page.waitForTimeout(180);
await setParam("initialHeightM", 20);
await setParam("gravityMS2", 10);
await page.selectOption("#verticalSpeed", "2");
await page.locator("#verticalToggle").click();
await page.waitForTimeout(1200);
const freeFallEnd = await snapshot();
check("自由落体完整播放后精确停在地面时刻", Math.abs(numeric(freeFallEnd.clock) - 2) < 1e-2, freeFallEnd.clock);
check("自由落体到地面后播放状态停止", freeFallEnd.toggle === "播放", freeFallEnd.toggle);
check("自由落体终点图像游标与时钟一致", Math.abs(numeric(freeFallEnd.chartTime) - numeric(freeFallEnd.clock)) < 1e-2, `${freeFallEnd.clock} / ${freeFallEnd.chartTime}`);
check("自由落体终点说明包含地面终止", freeFallEnd.solution.includes("到达地面"), freeFallEnd.solution.slice(-160));

await page.selectOption("#verticalSceneControl select", "VERTICAL_UPWARD_THROW");
await page.waitForTimeout(180);
await setParam("initialHeightM", 0);
await setParam("initialVelocityMS", 5);
await page.locator("#verticalToggle").click();
await page.waitForTimeout(650);
const upwardEnd = await snapshot();
check("竖直上抛完整播放后精确停在地面时刻", Math.abs(numeric(upwardEnd.clock) - 1) < 1e-2, upwardEnd.clock);
check("竖直上抛到地面后播放状态停止", upwardEnd.toggle === "播放", upwardEnd.toggle);
check("竖直上抛终点图像游标与时钟一致", Math.abs(numeric(upwardEnd.chartTime) - numeric(upwardEnd.clock)) < 1e-2, `${upwardEnd.clock} / ${upwardEnd.chartTime}`);

await setParam("initialVelocityMS", 0.0001);
const tiny = await snapshot();
check("极小初速度仍生成正时长场景", Math.abs(numeric(tiny.timelineMax) - 2e-5) < 1e-12, tiny.timelineMax);
await page.locator("#verticalSeekTop").click();
await page.waitForTimeout(150);
const tinyTop = await snapshot();
check("极小初速度最高点事件未被 epsilon 删除", tinyTop.currentEvent.includes("最高点") && Math.abs(numeric(tinyTop.clock) - 1e-5) < 1e-12, `${tinyTop.clock} / ${tinyTop.currentEvent}`);
check("极小时间场景不产生 NaN 或 Infinity", !/NaN|Infinity/.test(await page.locator("body").innerText()));
check("极小时间场景浏览器无脚本错误", errors.length === 0, errors.join(" | "));

await page.screenshot({ path: resolve(SHOT, "MOT-005-boundary.png"), fullPage: true });
await browser.close();
const failed = results.filter((item) => !item.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length > 0) process.exitCode = 1;
