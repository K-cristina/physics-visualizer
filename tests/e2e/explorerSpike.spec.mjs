import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const BASE = process.env.EXPLORER_SPIKE_BASE ?? "http://127.0.0.1:8765/explorer-spike.html";
const SHOT = resolve("reports/product-reset-001/screenshots");
mkdirSync(SHOT, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 1400 } });
const errors = [];
page.on("requestfailed", (request) => {
  const url = request.url();
  if (/favicon/i.test(url)) return;
  errors.push(`requestfailed ${url}`);
});
page.on("response", (response) => {
  if (response.status() >= 400 && !/favicon/i.test(response.url())) {
    errors.push(`http ${response.status()} ${response.url()}`);
  }
});
page.on("console", (msg) => {
  // 浏览器对 404 资源只报通用文案，URL 已由 response 事件单独记录，这里忽略。
  if (msg.type() === "error" && !/Failed to load resource/i.test(msg.text())) {
    errors.push(msg.text());
  }
});
page.on("pageerror", (err) => errors.push(String(err)));

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(400);

const initial = await page.evaluate(() => ({
  capability: document.querySelector(".explorer header h2")?.textContent ?? "",
  readouts: document.querySelectorAll(".readout").length,
  charts: document.querySelectorAll(".chart").length,
  steps: document.querySelectorAll(".step").length,
  hasNaN: /NaN|Infinity/.test(document.querySelector("#explorerRoot")?.innerHTML ?? ""),
  gate: document.querySelector("#explorerGate")?.textContent ?? "",
}));
console.log("initial", JSON.stringify(initial));

await page.screenshot({ path: resolve(SHOT, "reset-001-spike-t0.png"), fullPage: true });

// 拖到共速时刻
const max = await page.evaluate(() => Number(document.querySelector("#explorerTime")?.getAttribute("max")));
await page.evaluate((value) => {
  const slider = document.querySelector("#explorerTime");
  slider.value = String(value);
  slider.dispatchEvent(new Event("input", { bubbles: true }));
}, max);
await page.waitForTimeout(300);
const atCommon = await page.evaluate(() => ({
  clock: document.querySelector("#explorerTimeOut")?.textContent ?? "",
  event: document.querySelector(".event")?.textContent ?? "",
  readouts: [...document.querySelectorAll(".readout")].map((node) => node.textContent?.trim() ?? ""),
}));
console.log("atCommon", JSON.stringify(atCommon));
await page.screenshot({ path: resolve(SHOT, "reset-001-spike-tc.png"), fullPage: true });

console.log("consoleErrors", JSON.stringify(errors));
await browser.close();
