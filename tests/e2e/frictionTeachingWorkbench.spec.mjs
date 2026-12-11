import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

/**
 * PHYS-FRICTION-P2-002-004：P2-002 重构后的真实浏览器端到端验收。
 *
 * 运行方式（不向仓库新增依赖）：
 *   NODE_PATH=<已缓存 playwright-core 的 node_modules> \
 *     node tests/e2e/frictionTeachingWorkbench.spec.mjs
 * 需要先启动 http://127.0.0.1:8765 静态服务并提供生产构建。
 * 截图目录默认为仓库相对路径 reports/friction/screenshots，可用
 * FRICTION_E2E_SHOT_DIR 覆盖；页面地址可用 FRICTION_E2E_BASE 覆盖。
 */

const BASE = process.env.FRICTION_E2E_BASE ?? "http://127.0.0.1:8765/friction.html";
const SHOT = resolve(
  process.env.FRICTION_E2E_SHOT_DIR ?? "reports/friction/screenshots",
);
mkdirSync(SHOT, { recursive: true });

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  | ${detail}` : ""}`);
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
await page.waitForTimeout(300);

const clock = async () => (await page.locator("#globalClock").innerText()).match(/[\d.]+/)?.[0] ?? "";
const readoutText = () => page.locator("#frictionReadout").innerText();
const solutionText = () => page.locator("#solutionPanel").innerText();
const focusTitles = () =>
  page.locator("#solutionPanel .solution-step--focus .solution-step__title").allInnerTexts();
const stepCount = () => page.locator("#solutionPanel .solution-step").count();
const chartPanelCount = () => page.locator("#frictionCharts .chart-panel").count();
const chartSvgCount = () => page.locator("#frictionCharts svg").count();
const cursorX = () =>
  page.evaluate(() => document.querySelector("#frictionCharts .cursor-line")?.getAttribute("x1") ?? null);
const regionTops = () =>
  page.evaluate(() =>
    ["channelA", "globalControls", "channelBC", "channelE", "chartDisclosure"].map(
      (id) => document.getElementById(id).getBoundingClientRect().top,
    ),
  );
const ordered = (list) => list.every((value, i) => i === 0 || value > list[i - 1]);
async function seek(time) {
  await page.locator("#frictionTimeline").fill(String(time));
  await page.locator("#frictionTimeline").dispatchEvent("input");
  await page.waitForTimeout(120);
}
async function toggleDisclosure() {
  await page.locator("#chartDisclosure > summary").click();
  await page.waitForTimeout(120);
}

// ---------- Step 2：页面结构与新信息顺序 ----------

const initialTops = await regionTops();
check("DOM 顺序 A→时间控制→B/C→E→D", ordered(initialTops), initialTops.join(" < "));
check("A 场景 canvas 存在", (await page.locator("#frictionScene").count()) === 1);
check("E 五步规范解题存在", (await stepCount()) === 5, `steps=${await stepCount()}`);
check(
  "E 默认可见",
  (await page.locator("#channelE").boundingBox()).height > 100,
);
check("E 不再使用旧六步因果插槽", (await page.locator("#causalPanel").count()) === 0);
check("E 不含旧六步编号", !/E[1-6]/.test(await solutionText()));
check("D 默认折叠", (await page.locator("#chartDisclosure").evaluate((el) => el.open)) === false);
check("折叠时D不绘制图表", (await chartSvgCount()) === 0, `svg=${await chartSvgCount()}`);
check(
  "D summary 文案符合设计",
  (await page.locator("#chartDisclosure > summary").innerText()).trim() === "查看物理量变化曲线（辅助理解）",
);
check("无参数编辑入口", (await page.locator("input[type=number], input[type=text], textarea").count()) === 0);
check(
  "时间轴 step=any / max=4",
  (await page.locator("#frictionTimeline").getAttribute("step")) === "any" &&
    (await page.locator("#frictionTimeline").getAttribute("max")) === "4",
);

// ---------- Step 3：D disclosure 行为 ----------

await toggleDisclosure();
check("点击入口展开 D", (await page.locator("#chartDisclosure").evaluate((el) => el.open)) === true);
check("展开后渲染一个 SVG", (await chartSvgCount()) === 1, `svg=${await chartSvgCount()}`);
check("展开后含五张子图", (await chartPanelCount()) === 5, `panels=${await chartPanelCount()}`);
check("临界事件标记仍存在", (await page.locator("#frictionCharts .event-line").count()) > 0);

await toggleDisclosure();
check("二次点击折叠 D", (await page.locator("#chartDisclosure").evaluate((el) => el.open)) === false);
check("折叠后图表隐藏", (await chartSvgCount()) === 0, `svg=${await chartSvgCount()}`);

await page.locator("#chartDisclosure > summary").focus();
await page.keyboard.press("Enter");
await page.waitForTimeout(120);
check("键盘 Enter 可展开 D", (await page.locator("#chartDisclosure").evaluate((el) => el.open)) === true);
check("键盘展开后五图可见", (await chartPanelCount()) === 5, `panels=${await chartPanelCount()}`);

// ---------- Step 4：四类时间状态 ----------

check("初始 t=0.000000", (await clock()) === "0.000000", await clock());
check(
  "初始 S1 前置且突出静止阶段",
  (await page.locator("#solutionPanel .solution-step--prerequisite .solution-step__title").innerText()) === "研究对象与受力分析" &&
    (await focusTitles()).join("、") === "静止阶段",
);

await seek(1.5);
check("临界前时间显示", (await clock()) === "1.500000", await clock());
check("临界前阶段 static", (await readoutText()).includes("static"));
check("临界前突出静止阶段", (await focusTitles()).join("、") === "静止阶段", (await focusTitles()).join("、"));
const cursorBefore = await cursorX();
await page.screenshot({ path: `${SHOT}/P2-002-004-before-critical.png`, fullPage: true });

await page.locator("#seekSlip").click();
await page.waitForTimeout(120);
check("事件跳转精确到 1.960000", (await clock()) === "1.960000", await clock());
const atReadout = await readoutText();
check("边界当前读数 static 侧 f=3.92/a=0", atReadout.includes("3.920000") && atReadout.includes("0.000000"));
check("边界右极限 f=2.94/a=0.98", atReadout.includes("2.940000") && atReadout.includes("0.980000"));
check("临界突出临界条件", (await focusTitles()).join("、") === "临界条件", (await focusTitles()).join("、"));
const atSolution = await solutionText();
check("E 临界静止侧带标签与数值", atSolution.includes("临界静止侧") && atSolution.includes("f = 3.92 N，a = 0 m/s²"));
check("E 滑动侧右极限独立带标签与数值", atSolution.includes("滑动侧右极限") && atSolution.includes("f = 2.94 N，a = 0.98 m/s²"));
await page.screenshot({ path: `${SHOT}/P2-002-004-at-critical.png`, fullPage: true });

await seek(2.5);
check("临界后时间显示", (await clock()) === "2.500000", await clock());
check("临界后阶段 sliding", (await readoutText()).includes("sliding"));
check("临界后突出滑动阶段与运动分析", (await focusTitles()).join("、") === "滑动阶段、运动分析", (await focusTitles()).join("、"));
check("临界后 E 含牛顿第二定律", (await solutionText()).includes("牛顿第二定律"));
const cursorAfter = await cursorX();
check("D 游标随时间更新", cursorAfter !== cursorBefore, `${cursorBefore} -> ${cursorAfter}`);
await page.screenshot({ path: `${SHOT}/P2-002-004-after-critical.png`, fullPage: true });

// 折叠/展开不更改时间、播放状态与倍速，展开后游标即时恢复。
await page.locator("#speed").selectOption("2");
const timeBeforeFold = await clock();
const playLabelBeforeFold = await page.locator("#toggle").innerText();
const speedBeforeFold = await page.locator("#speed").inputValue();
await toggleDisclosure();
await toggleDisclosure();
check("折叠/展开不改时间", (await clock()) === timeBeforeFold, `${timeBeforeFold} -> ${await clock()}`);
check("折叠/展开不改播放状态", (await page.locator("#toggle").innerText()) === playLabelBeforeFold);
check("折叠/展开不改倍速", (await page.locator("#speed").inputValue()) === speedBeforeFold);
check("展开后游标恢复当前时间", (await cursorX()) === cursorAfter, `${cursorAfter} -> ${await cursorX()}`);

// ---------- Step 4：播放交互 ----------

await page.locator("#reset").click();
await page.waitForTimeout(80);
check("重置回 0.000000", (await clock()) === "0.000000", await clock());
await page.locator("#stepForward").click();
await page.waitForTimeout(80);
check("下一帧前进一步", (await clock()) !== "0.000000", await clock());
await page.locator("#stepBack").click();
await page.waitForTimeout(80);
check("上一帧回到 0.000000", (await clock()) === "0.000000", await clock());

await page.locator("#toggle").click();
await page.waitForTimeout(300);
const playingT = await clock();
check("播放推进时间", playingT !== "0.000000", playingT);
await page.locator("#toggle").click();
await page.waitForTimeout(120);
const pausedT = await clock();
await page.waitForTimeout(250);
check("暂停后时间不变", (await clock()) === pausedT, `${pausedT} -> ${await clock()}`);

await seek(4);
const endReadout = await readoutText();
check("终点时间 4.000000", (await clock()) === "4.000000", await clock());
check("终点 v=6.160800", endReadout.includes("6.160800"));
check("终点 x=4.869072", endReadout.includes("4.869072"));
check("终点突出运动分析", (await focusTitles()).join("、") === "运动分析", (await focusTitles()).join("、"));
check("终点 E 总结出现", (await solutionText()).includes("6.1608") && (await solutionText()).includes("4.869072"));
await page.screenshot({ path: `${SHOT}/P2-002-004-end-4s.png`, fullPage: true });

check("无页面运行时错误", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));

// ---------- Step 5：窄屏视口 ----------

await page.setViewportSize({ width: 390, height: 844 });
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(200);
const narrowTops = await regionTops();
check("窄屏 DOM 视觉顺序一致", ordered(narrowTops), narrowTops.join(" < "));
check("窄屏 E 五步可见", (await stepCount()) === 5 && (await page.locator("#channelE").boundingBox()).height > 100);
check("窄屏 D 默认折叠", (await page.locator("#chartDisclosure").evaluate((el) => el.open)) === false);
await page.locator("#chartDisclosure > summary").focus();
await page.keyboard.press("Enter");
await page.waitForTimeout(120);
check("窄屏键盘展开后五图可见", (await chartPanelCount()) === 5, `panels=${await chartPanelCount()}`);
await page.screenshot({ path: `${SHOT}/P2-002-004-narrow.png`, fullPage: true });

await browser.close();

const pass = results.filter((r) => r.ok).length;
const fail = results.filter((r) => !r.ok).length;
console.log(`\n=== E2E 汇总: ${pass} pass / ${fail} fail / ${results.length} total ===`);
console.log(`截图目录: ${SHOT}`);
if (fail > 0) process.exit(1);
