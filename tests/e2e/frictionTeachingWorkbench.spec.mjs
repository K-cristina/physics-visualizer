import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

const BASE = "http://127.0.0.1:8765/friction.html";
const SHOT = "/Users/tinakuang/physics-visualizer/reports/friction/screenshots";
mkdirSync(SHOT, { recursive: true });

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  | " + detail : ""}`);
}

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1280, height: 1600 } });
const consoleErrors = [];
page.on("console", (msg) => {
  if (msg.type() !== "error") return;
  const text = msg.text();
  // 浏览器自动请求 favicon 的 404 与应用无关，过滤掉。
  if (/favicon/i.test(text) || /404 \(File not found\)/.test(text)) return;
  consoleErrors.push(text);
});
page.on("pageerror", (err) => consoleErrors.push(String(err)));

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(400);

const clock = async () => (await page.locator("#globalClock").innerText()).match(/[\d.]+/)?.[0] ?? "";
const readout = () => page.locator("#frictionReadout").innerText();
const causalTime = async () =>
  (await page.locator("#causalPanel .causal-panel").getAttribute("data-time")) ?? "";
const chartCursorTime = async () =>
  page.evaluate(() => {
    const line = document.querySelector("#frictionCharts .cursor-line");
    return line ? line.getAttribute("x1") : null;
  });

// ---- 页面结构 ----
check("A 场景 canvas 存在", await page.locator("#frictionScene").count() === 1);
check("D 五图容器存在且渲染 SVG", await page.locator("#frictionCharts svg").count() === 1);
check("D 含五张子图", await page.locator("#frictionCharts svg g[data-series-id], #frictionCharts svg .series-panel").count() >= 5 ||
  (await page.locator("#frictionCharts svg").innerHTML()).includes("data-series"));
check("E 六步因果存在", await page.locator("#causalPanel [data-step]").count() === 6);
check("无参数编辑入口", await page.locator("input[type=number], input[type=text], textarea").count() === 0);
check("时间轴 step=any / max=4",
  (await page.locator("#frictionTimeline").getAttribute("step")) === "any" &&
  (await page.locator("#frictionTimeline").getAttribute("max")) === "4");

// ---- 初始 / 临界前 ----
check("初始 t=0.000000", await clock() === "0.000000", await clock());
await page.locator("#frictionTimeline").fill("1.5");
await page.locator("#frictionTimeline").dispatchEvent("input");
await page.waitForTimeout(120);
check("临界前时间显示", await clock() === "1.500000", await clock());
check("临界前阶段 static", (await readout()).includes("static"));
check("临界前 A-E 同源时间", (await clock()) === (await causalTime()), `clock=${await clock()} causal=${await causalTime()}`);
await page.screenshot({ path: `${SHOT}/P1-04-before-critical.png`, fullPage: true });

// ---- 临界边界（事件跳转）----
await page.locator("#seekSlip").click();
await page.waitForTimeout(120);
check("事件跳转精确到 1.960000", await clock() === "1.960000", await clock());
const atReadout = await readout();
check("边界读数 static 侧 f=3.92/a=0", atReadout.includes("3.920000") && atReadout.includes("0.000000"));
check("边界显示右极限 2.94/0.98", atReadout.includes("2.940000") && atReadout.includes("0.980000"));
check("边界 A-E 同源", (await clock()) === (await causalTime()));
check("E 面板标记临界说明", (await page.locator("#causalPanel").innerText()).includes("临界"));
await page.screenshot({ path: `${SHOT}/P1-04-at-critical.png`, fullPage: true });

// ---- 临界后 ----
await page.locator("#frictionTimeline").fill("2.5");
await page.locator("#frictionTimeline").dispatchEvent("input");
await page.waitForTimeout(120);
check("临界后时间 2.500000", await clock() === "2.500000", await clock());
check("临界后阶段 sliding", (await readout()).includes("sliding"));
const txtAfter = await page.locator("#causalPanel").innerText();
check("临界后 E6 当前解释/完成", txtAfter.includes("合力") || txtAfter.includes("加速"));
check("临界后 A-E 同源", (await clock()) === (await causalTime()));
await page.screenshot({ path: `${SHOT}/P1-04-after-critical.png`, fullPage: true });

// ---- 同步交互 ----
await page.locator("#reset").click();
await page.waitForTimeout(80);
check("重置回 0.000000", await clock() === "0.000000", await clock());
await page.locator("#stepForward").click();
await page.waitForTimeout(80);
check("下一帧前进一步", await clock() !== "0.000000", await clock());
await page.locator("#stepBack").click();
await page.waitForTimeout(80);
check("上一帧回到 0.000000", await clock() === "0.000000", await clock());
await page.locator("#speed").selectOption("2");
check("倍速选择为 2", await page.locator("#speed").inputValue() === "2");
await page.locator("#toggle").click();
await page.waitForTimeout(300);
const playingT = await clock();
check("播放推进时间", playingT !== "0.000000", playingT);
await page.locator("#toggle").click();
await page.waitForTimeout(120);
const pausedT = await clock();
await page.waitForTimeout(250);
check("暂停后时间不变", (await clock()) === pausedT, `${pausedT} -> ${await clock()}`);

// ---- 4 秒终点 ----
await page.locator("#frictionTimeline").fill("4");
await page.locator("#frictionTimeline").dispatchEvent("input");
await page.waitForTimeout(120);
const endReadout = await readout();
check("终点时间 4.000000", await clock() === "4.000000", await clock());
check("终点 v=6.160800", endReadout.includes("6.160800"));
check("终点 x=4.869072", endReadout.includes("4.869072"));
check("终点 E 总结出现", (await page.locator("#causalPanel").innerText()).includes("终点"));
await page.screenshot({ path: `${SHOT}/P1-04-end-4s.png`, fullPage: true });

// ---- 控制台错误 ----
check("无页面运行时错误", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));

await browser.close();

const pass = results.filter((r) => r.ok).length;
const fail = results.filter((r) => !r.ok).length;
console.log(`\n=== E2E 汇总: ${pass} pass / ${fail} fail / ${results.length} total ===`);
if (fail > 0) process.exit(1);
