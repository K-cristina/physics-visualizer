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

const snapshot = () =>
  page.evaluate(() => ({
    derived: document.querySelector("#motionDerived")?.innerText ?? "",
    solution: document.querySelector("#motionSolutionPanel")?.innerText ?? "",
    feedback: document.querySelector("#motionFeedback")?.innerText ?? "",
    error: document.querySelector("#motionValidationMessage")?.textContent ?? "",
    timelineMax: document.querySelector("#motionTimeline")?.getAttribute("max") ?? "",
    hud: document.querySelector("#motionHud")?.innerText ?? "",
  }));

await page.locator("#motionModeSlider").check();
const sliderMeta = await page.locator("#motionParameterFields").evaluate((host) => {
  const input = host.querySelector('input[data-param="xB0"]');
  return {
    ranges: host.querySelectorAll('input[data-param][type="range"]').length,
    min: input?.getAttribute("min"),
    max: input?.getAttribute("max"),
    step: input?.getAttribute("step"),
  };
});
check(
  "滑块模式提供 8 个范围输入，范围与步长来自配置",
  sliderMeta.ranges === 8 && sliderMeta.min === "-20" && sliderMeta.max === "20" && sliderMeta.step === "0.1",
  JSON.stringify(sliderMeta),
);

await page.locator('input[data-param="xB0"]').evaluate((el) => {
  el.value = "8";
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
});
await page.waitForTimeout(150);
const sliderUpdated = await snapshot();
check("滑块修改 B 初始位置后派生量同步为 8 m", sliderUpdated.derived.includes("8"), sliderUpdated.derived);
check("滑块修改后事件时间重算为 2.00 s", sliderUpdated.solution.includes("2.00"), sliderUpdated.solution.match(/\d+\.\d+ s/g)?.join(" ") ?? "");
check("参数变化反馈说明相遇时刻变化", sliderUpdated.feedback.includes("相遇时刻"), sliderUpdated.feedback);

await page.locator("#motionModeExact").check();
await page.locator('#motionParameterFields input[data-param="xB0"]').fill("8");
await page.locator('#motionParameterFields input[data-param="xB0"]').dispatchEvent("change");
await page.waitForTimeout(150);
const exactUpdated = await snapshot();
check(
  "精确输入与滑块对同一参数产生同一事件结果",
  exactUpdated.solution.includes("2.00") && exactUpdated.derived.includes("8"),
  exactUpdated.solution.match(/\d+\.\d+ s/g)?.join(" ") ?? "",
);

await page.locator('#motionParameterFields input[data-param="xB0"]').fill("21");
await page.locator('#motionParameterFields input[data-param="xB0"]').dispatchEvent("change");
await page.waitForTimeout(120);
const invalid = await snapshot();
check("越界输入显示校验错误", invalid.error.includes("必须在"), invalid.error);
check("非法输入不污染最近有效配置", invalid.derived.includes("8") && invalid.solution.includes("2.00"), invalid.derived);
check("派生量没有可编辑输入框", await page.locator("#motionDerived input").count() === 0);

await page.locator('#motionParameterFields input[data-param="t0"]').fill("2");
await page.locator('#motionParameterFields input[data-param="t0"]').dispatchEvent("change");
await page.waitForTimeout(120);
await page.locator('#motionParameterFields input[data-param="t1"]').fill("1");
await page.locator('#motionParameterFields input[data-param="t1"]').dispatchEvent("change");
await page.waitForTimeout(120);
const invalidTime = await snapshot();
check("非法时间区间被拒绝并回滚", invalidTime.error.includes("t1>t0") && invalidTime.timelineMax === "4", `${invalidTime.error} / max=${invalidTime.timelineMax}`);

await page.screenshot({ path: resolve(SHOT, "MOT-003-parameters.png"), fullPage: true });
check("浏览器无未忽略脚本错误", consoleErrors.length === 0, consoleErrors.join(" | "));

await browser.close();
const failed = results.filter((item) => !item.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length > 0) process.exitCode = 1;
