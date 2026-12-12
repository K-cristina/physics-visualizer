import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

/**
 * PHYS-SLIDER-PLANK-001 浏览器验收。
 * 不向仓库新增依赖；使用环境中已缓存的 playwright-core：
 *   NODE_PATH=/Users/tinakuang/.npm/_npx/bbb8a2c4738e2b0c/node_modules \
 *     node tests/e2e/sliderPlankWorkbench.spec.mjs
 * 需要 127.0.0.1:8765 提供最新构建产物。
 */
const BASE = process.env.SLIDER_PLANK_E2E_BASE ?? "http://127.0.0.1:8765/slider-plank.html";
const SHOT = resolve(
  process.env.SLIDER_PLANK_E2E_SHOT_DIR ?? "reports/slider-plank/screenshots",
);
mkdirSync(SHOT, { recursive: true });

const results = [];
function check(name, ok, detail = "") {
  const value = Boolean(ok);
  results.push({ name, ok: value, detail });
  console.log(`${value ? "PASS" : "FAIL"}  ${name}${detail ? `  | ${detail}` : ""}`);
}

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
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

const clock = async () =>
  Number((await page.locator("#globalClock").innerText()).match(/[\d.]+/)?.[0] ?? NaN);
const setVelocity = async (value) => {
  await page.locator("#initialVelocitySlider").evaluate((el, next) => {
    el.value = String(next);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
  await page.waitForTimeout(120);
};
const syncState = () =>
  page.evaluate(() => {
    const readout = document.querySelector("#sliderPlankReadout")?.textContent ?? "";
    const solution = document.querySelector("#sliderPlankSolutionPanelHost")?.textContent ?? "";
    const canvas = document.querySelector("#sliderPlankScene");
    return {
      clock: Number((document.querySelector("#globalClock")?.textContent ?? "").match(/[\d.]+/)?.[0] ?? NaN),
      readout,
      solution,
      canvasReady: Boolean(canvas && canvas.width > 0 && canvas.height > 0),
      chartPanels: document.querySelectorAll("#sliderPlankCharts .chart-panel").length,
      cursorDots: document.querySelectorAll("#sliderPlankCharts .cursor-dot").length,
      katex: document.querySelectorAll("#sliderPlankSolutionPanelHost .katex").length,
    };
  });

const layout = await page.evaluate(() => {
  const statement = document.querySelector("#problemStatement").getBoundingClientRect();
  const control = document.querySelector("#velocityControl").getBoundingClientRect();
  const channelA = document.querySelector("#channelA").getBoundingClientRect();
  const channelE = document.querySelector("#channelE").getBoundingClientRect();
  return {
    sideBySide: Math.abs(statement.top - control.top) < 40 && control.left >= statement.right,
    mainSideBySide: Math.abs(channelA.top - channelE.top) < 2 && channelE.left > channelA.right,
  };
});
check("题目区与初速度调参区并排", layout.sideBySide);
check("A/E 主区域保持并列信息层级", layout.mainSideBySide);

const sliderMeta = await page.locator("#initialVelocitySlider").evaluate((el) => ({
  min: el.min,
  max: el.max,
  step: el.step,
  count: document.querySelectorAll(".velocity-control input[type=range]").length,
}));
check(
  "调参区仅一个初速度滑块且范围/步长正确",
  sliderMeta.count === 1 && sliderMeta.min === "0" && sliderMeta.max === "10" && sliderMeta.step === "0.1",
  JSON.stringify(sliderMeta),
);

await setVelocity(5);
const standard = await syncState();
const eventText = await page.locator("#eventSummary").innerText();
check("v0=5 首次共速时间按物理公式", eventText.includes("1.133787"), eventText);
check("v0=5 明确相对位移而非对地位移", standard.readout.includes("滑块相对木板位移") && standard.solution.includes("2.834467"));
check("v0=5 A/E/读数同帧", standard.canvasReady && standard.katex > 0 && standard.readout.includes("滑块相对木板位移"));
await page.screenshot({ path: resolve(SHOT, "PHYS-SLIDER-PLANK-001-v0-5.png"), fullPage: true });

await page.locator("#seekCommon").click();
await page.waitForTimeout(120);
const atCommon = await syncState();
check("跳到首次共速后停止在 tc", Math.abs(atCommon.clock - 1.133787) < 1e-4 && atCommon.readout.includes("首次共速"), `t=${atCommon.clock}`);

await setVelocity(0);
const zero = await syncState();
const zeroSeekDisabled = await page.locator("#seekCommon").isDisabled();
const zeroToggleDisabled = await page.locator("#toggle").isDisabled();
const zeroMarkers = await page.locator("#sliderPlankMarkers .marker").count();
check(
  "v0=0 初始已共速且无虚假事件",
  zero.readout.includes("初始已共速") &&
    zero.readout.includes("tc=0") &&
    zeroSeekDisabled &&
    zeroToggleDisabled &&
    zeroMarkers === 0 &&
    !/NaN|Infinity/.test(zero.readout + zero.solution),
);
await page.screenshot({ path: resolve(SHOT, "PHYS-SLIDER-PLANK-001-v0-0.png"), fullPage: true });

await setVelocity(10);
const tenMax = await page.locator("#sliderPlankTimeline").getAttribute("max");
check("v0=10 时间轴动态覆盖 tc", Math.abs(Number(tenMax) - 2.267574) < 1e-5, `max=${tenMax}`);

await setVelocity(3.7);
const midEvent = await page.locator("#eventSummary").innerText();
check("中间值 v0=3.7 重算成功", midEvent.includes("0.839002") && !/NaN|Infinity/.test(midEvent), midEvent);

await page.locator("#chartDisclosure summary").click();
await page.waitForTimeout(120);
const chartState = await syncState();
check("曲线展开后包含速度/对地位移/相对位移", chartState.chartPanels >= 3 && chartState.cursorDots >= 5, JSON.stringify({ panels: chartState.chartPanels, dots: chartState.cursorDots }));

check("浏览器无未忽略的脚本错误", consoleErrors.length === 0, consoleErrors.join(" | "));

await browser.close();
const failed = results.filter((item) => !item.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length > 0) process.exitCode = 1;
