import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

/**
 * PHYS-FRICTION-P2-004-004：P2-004 布局、KaTeX 公式、精确数值与统一时间状态的真实浏览器集成验收。
 *
 * 运行方式（不向仓库新增依赖）：
 *   NODE_PATH=<已缓存 playwright-core 的 node_modules> \
 *     node tests/e2e/frictionTeachingWorkbench.spec.mjs
 * 需要先启动 http://127.0.0.1:8765 静态服务并提供生产构建。
 * 截图目录默认为仓库相对路径 reports/friction/screenshots，可用
 * FRICTION_E2E_SHOT_DIR 覆盖；页面地址可用 FRICTION_E2E_BASE 覆盖；
 * 截图前缀可用 FRICTION_E2E_SHOT_PREFIX 覆盖，避免覆盖前序任务证据。
 */

const BASE = process.env.FRICTION_E2E_BASE ?? "http://127.0.0.1:8765/friction.html";
const SHOT = resolve(
  process.env.FRICTION_E2E_SHOT_DIR ?? "reports/friction/screenshots",
);
const SHOT_PREFIX = process.env.FRICTION_E2E_SHOT_PREFIX ?? "P2-004-004";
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
const readoutGroups = () =>
  page.evaluate(() => ({
    primary: document.querySelector("#frictionReadout .readout__primary")?.textContent ?? "",
    motion: document.querySelector("#frictionReadout .readout__motion")?.textContent ?? "",
    secondary: document.querySelector("#frictionReadout .readout__secondary")?.textContent ?? "",
    boundary: document.querySelector("#frictionReadout .readout__boundary")?.textContent ?? "",
  }));
const bcCompact = () =>
  page.evaluate(() => {
    const shell = document.getElementById("sceneShell").getBoundingClientRect();
    const corners = Array.from(document.querySelectorAll("#frictionReadout .hud-corner"));
    // 中央观察安全区：横纵各保留中间 30%，四角 HUD 不得进入。
    const safe = {
      left: shell.left + shell.width * 0.35,
      right: shell.left + shell.width * 0.65,
      top: shell.top + shell.height * 0.25,
      bottom: shell.top + shell.height * 0.65,
    };
    const intersects = corners.some((el) => {
      const r = el.getBoundingClientRect();
      return !(r.right <= safe.left || r.left >= safe.right || r.bottom <= safe.top || r.top >= safe.bottom);
    });
    const widths = corners.map((el) => el.getBoundingClientRect().width / shell.width);
    return {
      cornerCount: corners.length,
      centralClear: !intersects,
      maxCornerWidthRatio: widths.length ? Math.max(...widths) : 1,
      primary: document.querySelectorAll("#frictionReadout .readout__primary").length,
      secondary: document.querySelectorAll("#frictionReadout .readout__secondary").length,
    };
  });
// HUD 角块只检查锚点位置是否稳定；内容长度变化允许改变尺寸，但不得移动角点。
const hudPositions = () =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll("#frictionReadout .hud-corner")).map((el) => {
      const r = el.getBoundingClientRect();
      if (el.classList.contains("hud-corner--tl")) return [Math.round(r.left), Math.round(r.top)];
      if (el.classList.contains("hud-corner--tr")) return [Math.round(r.right), Math.round(r.top)];
      if (el.classList.contains("hud-corner--br")) return [Math.round(r.right), Math.round(r.bottom)];
      return [Math.round(r.left), Math.round(r.bottom)];
    }),
  );
const solutionText = () => page.locator("#solutionPanel").innerText();
const focusTitles = () =>
  page.locator("#solutionPanel .solution-step--focus .solution-step__title").allInnerTexts();
const stepCount = () => page.locator("#solutionPanel .solution-step").count();
const chartPanelCount = () => page.locator("#frictionCharts .chart-panel").count();
const chartSvgCount = () => page.locator("#frictionCharts svg").count();
const cursorX = () =>
  page.evaluate(() => document.querySelector("#frictionCharts .cursor-line")?.getAttribute("x1") ?? null);
// 同一时刻的 A/E/B/C/D 快照：时钟、B/C 读数、E 高亮、D 游标、A canvas 均来自同一页面状态。
const syncState = () =>
  page.evaluate(() => {
    const clockText = document.querySelector("#globalClock")?.textContent ?? "";
    const primaryText = document.querySelector("#frictionReadout .readout__primary")?.textContent ?? "";
    const canvas = document.querySelector("#frictionScene");
    return {
      clock: clockText.match(/≈?\s*(\d+(?:\.\d+)?)/)?.[1] ?? "",
      readoutTime: primaryText.match(/时间：\s*≈?\s*(\d+(?:\.\d+)?)/)?.[1] ?? "",
      focus: Array.from(
        document.querySelectorAll("#solutionPanel .solution-step--focus .solution-step__title"),
      ).map((node) => node.textContent.trim()),
      cursor: document.querySelector("#frictionCharts .cursor-line")?.getAttribute("x1") ?? null,
      canvasReady: Boolean(canvas && canvas.width > 0 && canvas.height > 0),
      secondaryVisible: Boolean(
        document.querySelector("#frictionReadout .readout__secondary")?.getClientRects().length,
      ),
    };
  });
async function assertChannelSync(label) {
  const state = await syncState();
  const ok =
    state.clock !== "" &&
    state.clock === state.readoutTime &&
    state.canvasReady &&
    state.focus.length > 0 &&
    state.cursor !== null &&
    state.secondaryVisible;
  check(
    `${label}：A/E/B/C/D 同一时间状态`,
    ok,
    `t=${state.clock} readout=${state.readoutTime} focus=${state.focus.join("、")} cursor=${state.cursor}`,
  );
  return state;
}

// P2-004-004：真实浏览器内检查 KaTeX DOM、公式溢出与裸 LaTeX 残留。
const mathDomState = () =>
  page.evaluate(() => {
    const root = document.querySelector("#solutionPanel");
    if (!root) {
      return { katex: 0, fallback: 1, display: 0, rawLatex: true, overflow: true, docOverflow: true };
    }
    const mathNodes = Array.from(root.querySelectorAll(".math"));
    const visibleText = root.innerText ?? "";
    const rawLatex =
      visibleText.includes("\\") ||
      /\\(?:frac|sqrt|mathrm|mu|cdot|le|ge|neq|approx|quad|qquad|max|min|Delta|alpha|beta|theta)/.test(
        visibleText,
      );
    const overflow = mathNodes.some(
      (node) => node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 2,
    );
    return {
      katex: root.querySelectorAll(".katex").length,
      fallback: root.querySelectorAll(".math--fallback").length,
      display: root.querySelectorAll(".math--display").length,
      rawLatex,
      overflow,
      panelWidth: Math.round(root.getBoundingClientRect().width),
      docOverflow:
        document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    };
  });

// 在真实浏览器里执行 formatter，验证分数/根式/有限小数/近似值不是仅靠 Node 单测。
const browserExactFormatting = () =>
  page.evaluate(async () => {
    const exact = await import("./dist/friction/exactValue.js");
    const fmt = await import("./dist/friction/numericFormatter.js");
    const oneThird = exact.exactFromRational(exact.makeRational(1n, 3n), "test-sample");
    const sqrt8 = exact.exactRadical(
      8n,
      exact.makeRational(1n),
      exact.makeRational(1n),
      "test-sample",
    );
    const finite = exact.exactDecimal(9.8, 6, "test-sample");
    const approx = fmt.asApproximate(3.229643, 3);
    return {
      rationalText: fmt.formatExactText(oneThird),
      rationalLatex: fmt.formatExactLatex(oneThird),
      radicalText: fmt.formatExactText(sqrt8, "m"),
      radicalLatex: fmt.formatExactLatex(sqrt8, "m"),
      finiteText: fmt.formatExactText(finite, "m/s²"),
      approxText: fmt.formatExactText(approx, "s"),
      approxLatex: fmt.formatExactLatex(approx, "s"),
    };
  });

// 在真实浏览器里触发非法公式，检查单条降级且 accessibleText 已被转义。
const browserFormulaFallback = () =>
  page.evaluate(async () => {
    const { renderFormula } = await import("./dist/friction/mathRenderer.js");
    const rendered = renderFormula({
      id: "e2e-invalid-formula",
      source: "\\write18{bad}",
      mode: "inline",
      accessibleText: "降级 <b>可读</b>",
    });
    const host = document.createElement("div");
    host.dataset.e2eProbe = "1";
    host.style.position = "absolute";
    host.style.left = "-9999px";
    host.innerHTML = rendered.html;
    document.body.appendChild(host);
    const fallbackNode = host.querySelector(".math--fallback");
    const result = {
      rendered: rendered.rendered,
      hasFallback: Boolean(fallbackNode),
      text: fallbackNode?.textContent ?? "",
      reason: fallbackNode?.getAttribute("data-fallback") ?? "",
      hasInjectedTag: host.querySelector("b") !== null,
    };
    host.remove();
    return result;
  });

async function dragTimelineTo(time) {
  const slider = page.locator("#frictionTimeline");
  const box = await slider.boundingBox();
  const min = Number((await slider.getAttribute("min")) ?? 0);
  const max = Number((await slider.getAttribute("max")) ?? 4);
  const x = box.x + ((time - min) / (max - min)) * box.width;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.05, y);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(120);
}
// P2-003-002 最终采用“常驻次级行”而非 disclosure；若后续实现改用 details，此检查自动覆盖展开/收起。
async function verifyBcSecondaryInteraction(label) {
  const details = page.locator("#channelBC details, #frictionReadout details");
  const before = {
    time: await clock(),
    play: await page.locator("#toggle").innerText(),
    speed: await page.locator("#speed").inputValue(),
  };
  if ((await details.count()) === 0) {
    check(`${label}：B/C 次级信息常驻可访问`, await page.locator("#frictionReadout .readout__secondary").isVisible());
    return;
  }
  const wasOpen = await details.first().evaluate((el) => el.open);
  await details.first().locator("summary").click();
  await page.waitForTimeout(100);
  check(`${label}：B/C 次级信息可展开/收起`, (await details.first().evaluate((el) => el.open)) !== wasOpen);
  check(
    `${label}：B/C 次级信息切换不改时间状态`,
    (await clock()) === before.time &&
      (await page.locator("#toggle").innerText()) === before.play &&
      (await page.locator("#speed").inputValue()) === before.speed,
  );
}
const regionTops = () =>
  page.evaluate(() =>
    ["problemBrief", "channelA", "channelE"].map(
      (id) => document.getElementById(id).getBoundingClientRect().top,
    ),
  );
const ordered = (list) => list.every((value, i) => i === 0 || value > list[i - 1]);
// 桌面 A/E 并列时 top 相同，DOM 阅读顺序应直接按文档位置判断。
const domSequenceOk = () =>
  page.evaluate(() => {
    const ids = ["problemBrief", "channelA", "channelE"];
    const nodes = ids.map((id) => document.getElementById(id));
    return nodes.every(
      (node, i) =>
        i === 0 ||
        Boolean(nodes[i - 1].compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING),
    );
  });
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
check("DOM 顺序 题目条件→A→E", await domSequenceOk(), initialTops.join(" / "));

const brief = await page.evaluate(() => {
  const b = document.getElementById("problemBrief").getBoundingClientRect();
  const wrap = document.querySelector(".wrap").getBoundingClientRect();
  return {
    top: b.top,
    height: b.height,
    width: b.width,
    wrapWidth: wrap.width,
    title: document.getElementById("caseTitle").textContent.trim(),
    statement: document.getElementById("problemStatement").textContent.trim(),
    params: document.getElementById("paramsSummary").textContent.trim(),
  };
});
check(
  "顶部题目条件区跨全宽且紧凑",
  brief.top < initialTops[1] && brief.height < 180 && Math.abs(brief.width - brief.wrapWidth) < 2,
  `top=${brief.top.toFixed(0)} height=${brief.height.toFixed(0)} width=${brief.width.toFixed(0)} wrap=${brief.wrapWidth.toFixed(0)}`,
);
check(
  "题目标题/题干/已知条件齐全",
  brief.title.length > 0 && brief.statement.includes("F(t)=kt") && brief.params.includes("μs=0.4"),
  `${brief.title} | ${brief.params.slice(0, 30)}`,
);

const nested = await page.evaluate(() => {
  const a = document.getElementById("channelA");
  const d = document.getElementById("chartDisclosure");
  return {
    controls: a.contains(document.getElementById("globalControls")),
    readout: a.contains(document.getElementById("frictionReadout")),
    d: a.contains(d),
    charts: d.contains(document.getElementById("frictionCharts")),
    bcPanel: Boolean(document.querySelector(".panel#channelBC")),
  };
});
check(
  "控制/HUD/D 归入 A，且无独立 B/C 面板",
  nested.controls && nested.readout && nested.d && nested.charts && !nested.bcPanel,
  JSON.stringify(nested),
);
await page.screenshot({ path: `${SHOT}/${SHOT_PREFIX}-desktop-first-screen.png`, fullPage: false });

const layout = await page.evaluate(() => {
  const a = document.getElementById("channelA").getBoundingClientRect();
  const e = document.getElementById("channelE").getBoundingClientRect();
  const canvas = document.getElementById("frictionScene").getBoundingClientRect();
  return {
    aLeft: a.left, aRight: a.right, aTop: a.top, aWidth: a.width,
    eLeft: e.left, eTop: e.top, eWidth: e.width,
    aShare: a.width / (a.width + e.width),
    canvasWidth: canvas.width,
    sideBySide: e.left >= a.right - 2 && Math.abs(a.top - e.top) < 80,
    canvasRatio: canvas.width / canvas.height,
    canvasInside: a.left <= canvas.left && canvas.right <= a.right + 1,
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
  };
});
check("桌面 A/E 并列且 A 在前", layout.sideBySide, `A.right=${layout.aRight.toFixed(1)} E.left=${layout.eLeft.toFixed(1)}`);
check(
  "A/E 宽度约 58:42，A 场景显著放大",
  Math.abs(layout.aShare - 0.58) < 0.05 && layout.canvasWidth > 650,
  `share=${layout.aShare.toFixed(3)} canvas=${layout.canvasWidth.toFixed(0)}`,
);
check("Canvas 保持 960:560 比例且不溢出容器", Math.abs(layout.canvasRatio - 960 / 560) < 0.02 && layout.canvasInside, `ratio=${layout.canvasRatio.toFixed(3)}`);
check("桌面无横向溢出", !layout.overflow);

check("A 场景 canvas 存在", (await page.locator("#frictionScene").count()) === 1);
check("E 五步规范解题存在", (await stepCount()) === 5, `steps=${await stepCount()}`);
check(
  "E 默认可见",
  (await page.locator("#channelE").boundingBox()).height > 100,
);
const eReadability = await page.evaluate(() => {
  const e = document.getElementById("channelE").getBoundingClientRect();
  const fontSize = parseFloat(getComputedStyle(document.querySelector("#solutionPanel")).fontSize);
  return { width: e.width, height: e.height, fontSize };
});
check(
  "E 五步主区域宽度足够阅读",
  eReadability.width > 350 && eReadability.fontSize >= 12,
  `width=${eReadability.width.toFixed(0)} fontSize=${eReadability.fontSize}`,
);
check("E 不再使用旧六步因果插槽", (await page.locator("#causalPanel").count()) === 0);
check("E 不含旧六步编号", !/E[1-6]/.test(await solutionText()));

const initialMath = await mathDomState();
check(
  "E 公式实际由 KaTeX 排版且无裸 LaTeX",
  initialMath.katex >= 9 && initialMath.fallback === 0 && !initialMath.rawLatex,
  JSON.stringify(initialMath),
);
check(
  "E 公式与工作台无横向溢出",
  !initialMath.overflow && !initialMath.docOverflow && initialMath.panelWidth >= 400,
  JSON.stringify(initialMath),
);

const browserFormat = await browserExactFormatting();
check(
  "真实浏览器 formatter 覆盖分数/根式/有限小数/近似值",
  browserFormat.rationalText === "1/3" &&
    browserFormat.rationalLatex.includes(String.raw`\frac{1}{3}`) &&
    browserFormat.radicalText === "2√2 m" &&
    browserFormat.radicalLatex === String.raw`2\sqrt{2} \mathrm{m}` &&
    browserFormat.finiteText === "9.8 m/s²" &&
    browserFormat.approxText === "≈ 3.23 s" &&
    browserFormat.approxLatex === String.raw`\approx 3.23 \mathrm{s}`,
  JSON.stringify(browserFormat),
);

const browserFallback = await browserFormulaFallback();
check(
  "真实浏览器公式失败只降级该公式且文本已转义",
  browserFallback.rendered === false &&
    browserFallback.hasFallback &&
    browserFallback.reason.includes("不允许的 LaTeX 命令") &&
    browserFallback.text.includes("降级 <b>可读</b>") &&
    browserFallback.hasInjectedTag === false,
  JSON.stringify(browserFallback),
);

const hud = await bcCompact();
check(
  "B/C 以四角 HUD 融入 A 仿真画面",
  hud.cornerCount === 4 && hud.primary === 1 && hud.secondary === 1,
  `corners=${hud.cornerCount} primary=${hud.primary} secondary=${hud.secondary}`,
);
check("HUD 不遮挡中央物理观察安全区", hud.centralClear, `clear=${hud.centralClear}`);
check("HUD 角块不覆盖大半画布", hud.maxCornerWidthRatio <= 0.42, `maxRatio=${hud.maxCornerWidthRatio.toFixed(3)}`);
const initialHudPositions = await hudPositions();

const initialReadout = await readoutGroups();
const primaryFields = ["时间", "阶段"];
const motionFields = ["x", "v", "a"];
const secondaryFields = ["拉力 F", "摩擦力 f", "支持力 N", "重力 mg"];
check(
  "B/C 核心运动读数全部保留",
  primaryFields.every((field) => initialReadout.primary.includes(field)) &&
    motionFields.every((field) => initialReadout.motion.includes(field)),
  `${initialReadout.primary.replace(/\s+/g, " ").trim()} | ${initialReadout.motion.replace(/\s+/g, " ").trim()}`,
);
check(
  "B/C 受力明细全部保留",
  secondaryFields.every((field) => initialReadout.secondary.includes(field)),
  initialReadout.secondary.replace(/\s+/g, " ").trim(),
);
const sixDigitTail = /\d+\.\d{6}/.test(
  [initialReadout.primary, initialReadout.motion, initialReadout.secondary].join(" "),
);
check(
  "B/C 不再无意义补齐六位小数",
  !sixDigitTail && initialReadout.primary.includes("0 s"),
  `${initialReadout.primary.replace(/\s+/g, " ").trim()}`,
);
await verifyBcSecondaryInteraction("初始");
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
await assertChannelSync("初始 t=0");

// ---------- Step 4：四类时间状态 ----------

check("初始 t=0", (await clock()) === "0", await clock());
check(
  "初始 S1 前置且突出静止阶段",
  (await page.locator("#solutionPanel .solution-step--prerequisite .solution-step__title").innerText()) === "研究对象与受力分析" &&
    (await focusTitles()).join("、") === "静止阶段",
);

await seek(1.5);
check("临界前时间显示", (await clock()) === "1.5", await clock());
check("临界前阶段 static", (await readoutText()).includes("static"));
check("临界前突出静止阶段", (await focusTitles()).join("、") === "静止阶段", (await focusTitles()).join("、"));
await assertChannelSync("临界前 t=1.5");
const cursorBefore = await cursorX();
await page.screenshot({ path: `${SHOT}/${SHOT_PREFIX}-before-critical.png`, fullPage: true });

await page.locator("#seekSlip").click();
await page.waitForTimeout(120);
check("事件跳转精确到 1.96", (await clock()) === "1.96", await clock());
const atReadout = await readoutText();
check("边界当前读数 static 侧 f=3.92/a=0", atReadout.includes("f=3.92 N，a=0 m/s²"), atReadout);
check("边界右极限 f=2.94/a=0.98", atReadout.includes("f=2.94 N，a=0.98 m/s²"), atReadout);
check("临界解析点不显示近似标记", !atReadout.includes("≈"), atReadout);
const atBoundary = await readoutGroups();
check(
  "B/C 临界边界仍独立标注 static 与 sliding right-limit",
  atBoundary.boundary.includes("临界边界（static 侧）") && atBoundary.boundary.includes("滑动侧右极限"),
  atBoundary.boundary.replace(/\s+/g, " ").trim(),
);
check(
  "临界事件标签位于左下 HUD，左上 HUD 下方无内容",
  (await page.locator("#frictionReadout .hud-corner--tl .readout__event").count()) === 0 &&
    (await page.locator("#frictionReadout .hud-corner--bl .readout__event").count()) === 1,
);
check("临界突出临界条件", (await focusTitles()).join("、") === "临界条件", (await focusTitles()).join("、"));
const atSolution = await solutionText();
const staticBlock = await page
  .locator("#solutionPanel .solution-boundary__side--static")
  .innerText();
const slidingBlock = await page
  .locator("#solutionPanel .solution-boundary__side--sliding")
  .innerText();
check(
  "E 临界静止侧带标签与数值",
  atSolution.includes("临界静止侧") &&
    staticBlock.includes("3.92") &&
    /\b0\b/.test(staticBlock) &&
    !staticBlock.includes("2.94"),
  staticBlock.replace(/\s+/g, " ").trim().slice(0, 180),
);
check(
  "E 滑动侧右极限独立带标签与数值",
  atSolution.includes("滑动侧右极限") &&
    slidingBlock.includes("2.94") &&
    slidingBlock.includes("0.98"),
  slidingBlock.replace(/\s+/g, " ").trim().slice(0, 180),
);
const criticalMath = await mathDomState();
check(
  "临界态 9 条步骤公式 + 2 条边界公式均由 KaTeX 排版",
  criticalMath.katex === 11 &&
    criticalMath.fallback === 0 &&
    !criticalMath.rawLatex &&
    !criticalMath.overflow,
  JSON.stringify(criticalMath),
);
await assertChannelSync("临界 t=1.96");
await page.screenshot({ path: `${SHOT}/${SHOT_PREFIX}-at-critical.png`, fullPage: true });

await seek(2.5);
check("临界后时间显示", (await clock()) === "2.5", await clock());
const afterReadout = await readoutText();
check("临界后阶段 sliding", afterReadout.includes("sliding"));
check("非解析点读数显式标记近似", afterReadout.includes("≈"), afterReadout.replace(/\s+/g, " ").trim());
check("临界后突出滑动阶段与运动分析", (await focusTitles()).join("、") === "滑动阶段、运动分析", (await focusTitles()).join("、"));
check("临界后 E 含牛顿第二定律", (await solutionText()).includes("牛顿第二定律"));
await assertChannelSync("临界后 t=2.5");
const stableHudPositions = await hudPositions();
check(
  "HUD 四角位置不随数值更新抖动",
  JSON.stringify(stableHudPositions) === JSON.stringify(initialHudPositions),
  `${JSON.stringify(initialHudPositions)} -> ${JSON.stringify(stableHudPositions)}`,
);
const cursorAfter = await cursorX();
check("D 游标随时间更新", cursorAfter !== cursorBefore, `${cursorBefore} -> ${cursorAfter}`);
await page.screenshot({ path: `${SHOT}/${SHOT_PREFIX}-after-critical.png`, fullPage: true });

// 折叠/展开不更改时间、播放状态与倍速，展开后游标即时恢复。
await page.locator("#speed").selectOption("2");
await assertChannelSync("倍速 2x");
const timeBeforeFold = await clock();
const playLabelBeforeFold = await page.locator("#toggle").innerText();
const speedBeforeFold = await page.locator("#speed").inputValue();
await toggleDisclosure();
await toggleDisclosure();
check("折叠/展开不改时间", (await clock()) === timeBeforeFold, `${timeBeforeFold} -> ${await clock()}`);
check("折叠/展开不改播放状态", (await page.locator("#toggle").innerText()) === playLabelBeforeFold);
check("折叠/展开不改倍速", (await page.locator("#speed").inputValue()) === speedBeforeFold);
check("展开后游标恢复当前时间", (await cursorX()) === cursorAfter, `${cursorAfter} -> ${await cursorX()}`);

// 滚动不改变唯一时间状态，B/C 次级信息在滚动后仍可访问。
const beforeScroll = {
  time: await clock(),
  play: await page.locator("#toggle").innerText(),
  speed: await page.locator("#speed").inputValue(),
};
await page.evaluate(() => window.scrollTo(0, 360));
await page.waitForTimeout(120);
check("滚动不改时间", (await clock()) === beforeScroll.time, `${beforeScroll.time} -> ${await clock()}`);
check("滚动不改播放状态", (await page.locator("#toggle").innerText()) === beforeScroll.play);
check("滚动不改倍速", (await page.locator("#speed").inputValue()) === beforeScroll.speed);
await verifyBcSecondaryInteraction("滚动后");
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(80);

// ---------- Step 4：播放交互 ----------

await page.locator("#reset").click();
await page.waitForTimeout(80);
check("重置回 0", (await clock()) === "0", await clock());
await page.locator("#stepForward").click();
await page.waitForTimeout(80);
check("下一帧前进一步", (await clock()) !== "0", await clock());
await page.locator("#stepBack").click();
await page.waitForTimeout(80);
check("上一帧回到 0", (await clock()) === "0", await clock());
await assertChannelSync("逐帧回到 t=0");

// 真实鼠标拖动时间轴（非程序化 dispatch），验证所有通道同步。
await dragTimelineTo(3.2);
const draggedT = await clock();
check("真实拖动时间轴推进时间", Math.abs(Number(draggedT) - 3.2) < 0.2, `0 -> ${draggedT}`);
await assertChannelSync("拖动到 t≈3.2");
await seek(0);

await page.locator("#toggle").click();
await page.waitForTimeout(300);
const playingT = await clock();
check("播放推进时间", playingT !== "0", playingT);
await assertChannelSync("播放中");
await page.locator("#toggle").click();
await page.waitForTimeout(120);
const pausedT = await clock();
await page.waitForTimeout(250);
check("暂停后时间不变", (await clock()) === pausedT, `${pausedT} -> ${await clock()}`);
await assertChannelSync("暂停后");

await seek(4);
const endReadout = await readoutText();
check("终点时间 4", (await clock()) === "4", await clock());
check("终点 v=6.1608", endReadout.includes("6.1608"));
check("终点 x=4.869072", endReadout.includes("4.869072"));
check("终点突出运动分析", (await focusTitles()).join("、") === "运动分析", (await focusTitles()).join("、"));
check("终点 E 总结出现", (await solutionText()).includes("6.1608") && (await solutionText()).includes("4.869072"));
await assertChannelSync("终点 t=4");
await page.screenshot({ path: `${SHOT}/${SHOT_PREFIX}-end-4s.png`, fullPage: true });

check("无页面运行时错误", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));

// ---------- Step 5：窄屏视口 ----------

const timeBeforeResize = await clock();
const playBeforeResize = await page.locator("#toggle").innerText();
const speedBeforeResize = await page.locator("#speed").inputValue();
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(150);
check("窗口 resize 不改时间", (await clock()) === timeBeforeResize, `${timeBeforeResize} -> ${await clock()}`);
check("窗口 resize 不改播放状态", (await page.locator("#toggle").innerText()) === playBeforeResize);
check("窗口 resize 不改倍速", (await page.locator("#speed").inputValue()) === speedBeforeResize);

await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(200);
const narrowTops = await regionTops();
check("窄屏视觉顺序为 题目条件→A→E", ordered(narrowTops), narrowTops.join(" < "));
const narrowBrief = await page.evaluate(() => {
  const b = document.getElementById("problemBrief").getBoundingClientRect();
  return { height: b.height, width: b.width, innerWidth: window.innerWidth };
});
check(
  "窄屏题目条件区仍在前且不横向溢出",
  narrowBrief.height < 260 && narrowBrief.width <= narrowBrief.innerWidth + 1,
  `height=${narrowBrief.height.toFixed(0)} width=${narrowBrief.width.toFixed(0)}`,
);
const narrowLayout = await page.evaluate(() => {
  const a = document.getElementById("channelA").getBoundingClientRect();
  const e = document.getElementById("channelE").getBoundingClientRect();
  return {
    stacked: e.top >= a.bottom - 2 && Math.abs(a.left - e.left) < 2,
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
  };
});
check("窄屏 A/E 单列不横挤", narrowLayout.stacked);
check("窄屏无横向溢出", !narrowLayout.overflow);
const narrowBc = await bcCompact();
check(
  "窄屏 B/C 四角 HUD 仍完整且不遮挡中央",
  narrowBc.cornerCount === 4 &&
    narrowBc.primary === 1 &&
    narrowBc.secondary === 1 &&
    narrowBc.centralClear &&
    narrowBc.maxCornerWidthRatio <= 0.5,
  `corners=${narrowBc.cornerCount} clear=${narrowBc.centralClear} maxRatio=${narrowBc.maxCornerWidthRatio.toFixed(3)}`,
);
await verifyBcSecondaryInteraction("窄屏");
check("窄屏 E 五步可见", (await stepCount()) === 5 && (await page.locator("#channelE").boundingBox()).height > 100);
const narrowMath = await mathDomState();
check(
  "窄屏公式仍由 KaTeX 排版且不溢出",
  narrowMath.katex >= 9 &&
    narrowMath.fallback === 0 &&
    !narrowMath.rawLatex &&
    !narrowMath.overflow &&
    !narrowMath.docOverflow,
  JSON.stringify(narrowMath),
);
check("窄屏 D 默认折叠", (await page.locator("#chartDisclosure").evaluate((el) => el.open)) === false);
await page.locator("#chartDisclosure > summary").focus();
await page.keyboard.press("Enter");
await page.waitForTimeout(120);
check("窄屏键盘展开后五图可见", (await chartPanelCount()) === 5, `panels=${await chartPanelCount()}`);
await page.screenshot({ path: `${SHOT}/${SHOT_PREFIX}-narrow.png`, fullPage: true });

await browser.close();

const pass = results.filter((r) => r.ok).length;
const fail = results.filter((r) => !r.ok).length;
console.log(`\n=== E2E 汇总: ${pass} pass / ${fail} fail / ${results.length} total ===`);
console.log(`截图目录: ${SHOT}`);
if (fail > 0) process.exit(1);
