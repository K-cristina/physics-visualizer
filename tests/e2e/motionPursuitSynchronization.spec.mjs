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
  if (/favicon|404/i.test(text)) return;
  consoleErrors.push(text);
});
page.on("pageerror", (err) => consoleErrors.push(String(err)));

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(200);

await page.locator('#motionParameterFields input[data-param="xB0"]').fill("8");
await page.locator('#motionParameterFields input[data-param="xB0"]').dispatchEvent("change");
await page.locator("#motionChartDisclosure").evaluate((el) => {
  if (!el.open) el.open = true;
});
await page.waitForFunction(() => document.querySelectorAll("#motionCharts .chart-panel").length >= 2);

const readState = () =>
  page.evaluate(() => {
    const clockText = document.querySelector("#globalClock")?.textContent ?? "";
    const clock = Number(clockText.match(/[\d.+-]+/)?.[0] ?? NaN);
    const chartTime = Number(
      document.querySelector("#motionCharts .chart-wrap")?.getAttribute("data-chart-time") ?? NaN,
    );
    const solutionText = document.querySelector("#motionSolutionPanel")?.innerText ?? "";
    const hudText = document.querySelector("#motionHud")?.innerText ?? "";
    const currentEventText = document.querySelector("#motionCurrentEvent")?.innerText ?? "";
    return { clock, chartTime, solutionText, hudText, currentEventText };
  });

await page.locator("#reset").click();
const atStart = await readState();
check(
  "参数修改后初始时刻各通道共用同一时间",
  Math.abs(atStart.clock - 0) < 1e-2 &&
    Math.abs(atStart.chartTime - atStart.clock) < 1e-2 &&
    atStart.solutionText.includes("t≈0"),
  JSON.stringify({ clock: atStart.clock, chartTime: atStart.chartTime }),
);

await page.locator("#toggle").click();
await page.waitForTimeout(300);
await page.locator("#toggle").click();
const afterPlay = await readState();
check("播放后时间推进", afterPlay.clock > 0, String(afterPlay.clock));
check(
  "播放后图表游标与时钟同步",
  Math.abs(afterPlay.chartTime - afterPlay.clock) < 1e-2,
  `${afterPlay.clock} / ${afterPlay.chartTime}`,
);

await page.locator("#motionTimeline").evaluate((el) => {
  el.value = "1.5";
  el.dispatchEvent(new Event("input", { bubbles: true }));
});
await page.waitForTimeout(120);
const afterSeek = await readState();
check(
  "时间轴定位后 HUD、曲线和解题说明均更新",
  Math.abs(afterSeek.clock - 1.5) < 1e-2 &&
    Math.abs(afterSeek.chartTime - 1.5) < 1e-2 &&
    afterSeek.solutionText.includes("1.50") &&
    afterSeek.hudText.includes("r"),
  JSON.stringify({ clock: afterSeek.clock, chartTime: afterSeek.chartTime }),
);

await page.locator("#seekMeeting").click();
await page.waitForTimeout(120);
const atEvent = await readState();
check(
  "事件定位后所有通道停在相遇时刻",
  Math.abs(atEvent.clock - 2) < 1e-2 &&
    Math.abs(atEvent.chartTime - 2) < 1e-2 &&
    atEvent.solutionText.includes("2.00") &&
    atEvent.currentEventText.includes("相遇"),
  JSON.stringify({ clock: atEvent.clock, chartTime: atEvent.chartTime, currentEvent: atEvent.currentEventText }),
);

await page.screenshot({ path: resolve(SHOT, "MOT-003-synchronization.png"), fullPage: true });
check("浏览器无未忽略脚本错误", consoleErrors.length === 0, consoleErrors.join(" | "));

await browser.close();
const failed = results.filter((item) => !item.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length > 0) process.exitCode = 1;
