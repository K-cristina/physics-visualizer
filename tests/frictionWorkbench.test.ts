import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  buildCausalExplanation,
  mapCausalStepStatuses,
} from "../src/friction/causalExplanation.js";
import { renderCausalPanel, renderCausalPanelHtml } from "../src/friction/causalRenderer.js";
import { renderFrictionChartFromViewModel } from "../src/friction/chartRenderer.js";
import { getFrictionChartCursorFromViewModel } from "../src/friction/chartSeries.js";
import { DEFAULT_FRICTION_CONFIG } from "../src/friction/config.js";
import { generateResult } from "../src/friction/frames.js";
import { FrictionPlaybackController } from "../src/friction/playback.js";
import { renderSolutionHtmlFromModel } from "../src/friction/solutionRenderer.js";
import { buildSolutionSteps } from "../src/friction/solutionSteps.js";
import { selectTeachingViewModel } from "../src/friction/teachingViewModel.js";

const TOL = 1e-9;
const cfg = DEFAULT_FRICTION_CONFIG;
const result = generateResult(cfg);
const tc = result.derived.criticalTime;

function near(a: number, b: number, tol = TOL): boolean {
  return Math.abs(a - b) <= tol;
}

/**
 * 模拟 casePage.ts 的唯一 render 管线：一次 snapshot → 一次 ViewModel →
 * A(frame)/B/C(readings)/D(chart)/E(causal) 全部从同一 vm 派生。
 * 这里不访问 DOM，只验证数据流同源与时间一致性。
 */
function deriveAllChannelsAt(time: number) {
  const controller = new FrictionPlaybackController(result);
  controller.seek(time);
  const snapshot = controller.snapshot();
  const vm = selectTeachingViewModel(result, snapshot);
  const chart = renderFrictionChartFromViewModel(result, vm);
  const cursor = getFrictionChartCursorFromViewModel(result, vm);
  const causal = buildCausalExplanation(vm);
  const causalHtml = renderCausalPanelHtml(renderCausalPanel(causal));
  return { snapshot, vm, chart, cursor, causal, causalHtml };
}

// ---------- P1-04：单一时间源 / A–E 同源 ----------

test("W1-1 任意时刻 A/B/C/D/E 共享同一 snapshot.time", () => {
  for (const t of [0, 0.5, 1, 1.96, 2, 2.5, 3, 3.99, 4]) {
    const { snapshot, vm, chart, cursor, causal } = deriveAllChannelsAt(t);
    assert.ok(near(vm.time, snapshot.time, TOL), `t=${t} vm.time`);
    assert.ok(near(chart.layout.cursor.time, snapshot.time, TOL), `t=${t} chart cursor`);
    assert.ok(near(cursor.time, snapshot.time, TOL), `t=${t} series cursor`);
    assert.ok(near(causal.time, snapshot.time, TOL), `t=${t} causal.time`);
    assert.ok(near(vm.readings.time, snapshot.time, TOL), `t=${t} readings.time`);
    assert.ok(near(vm.frame.time, snapshot.time, 1e-9), `t=${t} frame.time`);
  }
});

test("W1-2 时间轴范围为 0–4 s，事件跳转精确到 1.960000", () => {
  assert.equal(cfg.startTime, 0);
  assert.equal(cfg.endTime, 4);
  const controller = new FrictionPlaybackController(result);
  assert.ok(near(controller.duration, 4, TOL));
  controller.seekToEvent("SLIP_START");
  assert.ok(near(controller.snapshot().time, 1.96, TOL), "事件跳转精确停在 1.960000");
  assert.equal(controller.snapshot().frame.isEventBoundary, true, "事件帧为边界帧");
});

test("W1-3 临界边界：当前读数取 static 侧，右极限独立展示", () => {
  const { vm, cursor, causal, causalHtml } = deriveAllChannelsAt(1.96);
  assert.equal(vm.readings.stage, "static");
  assert.ok(near(vm.readings.friction, 3.92, 1e-6), "边界摩擦 3.92");
  assert.ok(near(vm.readings.acceleration, 0, 1e-6), "边界加速度取静态侧 0");
  assert.ok(vm.boundary.rightLimit, "含右极限");
  assert.ok(near(vm.boundary.rightLimit.friction, 2.94, 1e-6));
  assert.ok(near(vm.boundary.rightLimit.acceleration, 0.98, 1e-6));
  assert.equal(causal.isCriticalBoundary, true);
  assert.match(causalHtml, /临界说明|临界边界/);
  assert.ok(cursor.criticalRightValues, "游标含临界右侧值");
});

test("W1-4 四秒终点：v=6.1608、x=4.869072，六步全部完成", () => {
  const { vm, causal } = deriveAllChannelsAt(4);
  assert.ok(near(vm.readings.velocity, 6.1608, 1e-6));
  assert.ok(near(vm.readings.position, 4.869072, 1e-6));
  assert.equal(causal.isSummary, true, "终点为总结状态");
  const statuses = mapCausalStepStatuses(vm);
  for (const id of ["E1", "E2", "E3", "E4", "E5", "E6"] as const) {
    assert.equal(statuses[id], "completed", `${id} 完成`);
  }
});

test("W1-5 D 通道 f/a 有跳变，F/v/x 连续", () => {
  const { chart } = deriveAllChannelsAt(2.5);
  const byId = (id: string) => chart.layout.panels.find((p) => p.seriesId === id);
  assert.ok(byId("force-friction")?.jump, "f-t 有跳变");
  assert.ok(byId("acceleration")?.jump, "a-t 有跳变");
  assert.equal(byId("force-applied")?.jump, null, "F-t 无跳变");
  assert.equal(byId("velocity")?.jump, null, "v-t 无跳变");
  assert.equal(byId("position")?.jump, null, "x-t 无跳变");
});

test("W1-6 E 面板六步完整且无编辑/脚本入口", () => {
  const { causalHtml } = deriveAllChannelsAt(1);
  for (const id of ["E1", "E2", "E3", "E4", "E5", "E6"]) {
    assert.ok(causalHtml.includes(`data-step="${id}"`), `含步骤 ${id}`);
  }
  assert.ok(!/<input|<button|<script/i.test(causalHtml), "E 面板无输入/按钮/脚本");
});

test("W1-7 页面 A–E 容器齐全且时间轴为 0–4 / step=any", () => {
  const html = readFileSync(new URL("../friction.html", import.meta.url), "utf8");
  for (const id of [
    "frictionScene", "frictionReadout", "frictionCharts", "solutionPanel",
    "chartDisclosure", "frictionTimeline", "globalClock", "seekSlip", "paramsSummary",
  ]) {
    assert.ok(html.includes(`id="${id}"`), `页面含 ${id}`);
  }
  assert.ok(!html.includes('id="causalPanel"'), "页面不再使用旧因果插槽");
  assert.ok(/id="frictionTimeline"[^>]*step="any"/.test(html), "时间轴 step=any");
  assert.ok(/id="frictionTimeline"[^>]*max="4"/.test(html), "时间轴 max=4");
  assert.ok(!/type="number"|type="text"|<textarea/i.test(html), "页面无参数编辑入口");
});

test("W1-8 PHYS-001 Golden 未被工作台集成改动", () => {
  const golden = JSON.parse(
    readFileSync(new URL("./golden/PHYS-001-baseline.json", import.meta.url), "utf8"),
  ) as { integrity: { sha256: string } };
  assert.equal(
    golden.integrity.sha256,
    "ceeea14e92ef353c0439421d97a8b04554c2979e2b1ecccf172ef7f10f4bb1e3",
    "Golden 内容 SHA 与冻结基线一致",
  );
});

// ---------- P2-002-003：页面信息架构 / D 折叠 / 单一时间源 ----------

const pageHtml = readFileSync(new URL("../friction.html", import.meta.url), "utf8");

function deriveSolutionAt(time: number) {
  const controller = new FrictionPlaybackController(result);
  controller.seek(time);
  const snapshot = controller.snapshot();
  const vm = selectTeachingViewModel(result, snapshot);
  const model = buildSolutionSteps(vm);
  return {
    snapshot,
    vm,
    model,
    solutionHtml: renderSolutionHtmlFromModel(model),
    chart: renderFrictionChartFromViewModel(result, vm),
  };
}

test("W2-1 DOM 阅读顺序为 题目条件→A→E，控制与 D 归入 A，不靠 CSS order 重排", () => {
  const order = [
    'id="problemBrief"',
    'id="channelA"',
    'id="channelE"',
  ].map((token) => pageHtml.indexOf(token));
  assert.ok(order.every((index) => index >= 0), "三个主区域均存在");
  assert.ok(order[1] > order[0] && order[2] > order[1], "题目区→A→E 顺序正确");
  const aStart = pageHtml.indexOf('id="channelA"');
  const eStart = pageHtml.indexOf('id="channelE"');
  const aBlock = pageHtml.slice(aStart, eStart);
  assert.ok(aBlock.includes('id="globalControls"'), "仿真控制在 A 内");
  assert.ok(aBlock.includes('id="chartDisclosure"'), "D 曲线在 A 内");
  assert.ok(aBlock.includes('id="frictionReadout"'), "B/C HUD 在 A 内");
  assert.equal(/\border\s*:\s*-?\d/i.test(pageHtml), false, "不使用 CSS order 改变阅读顺序");
});

test("W2-2 D 使用语义化 details/summary 且默认折叠", () => {
  const detailMatch = pageHtml.match(/<details\b[^>]*id="chartDisclosure"[^>]*>/);
  assert.ok(detailMatch, "存在 details 容器");
  assert.ok(!/\bopen\b/.test(detailMatch![0]), "默认不带 open 属性");
  assert.match(pageHtml, /<summary>查看物理量变化曲线（辅助理解）<\/summary>/);
  assert.match(pageHtml, /曲线用于观察物理量随时间的变化，不是完成本题解题步骤的前提。/);
  const detailStart = pageHtml.indexOf('<details');
  const chartsStart = pageHtml.indexOf('id="frictionCharts"');
  const detailEnd = pageHtml.indexOf("</details>");
  assert.ok(chartsStart > detailStart && chartsStart < detailEnd, "五图容器位于 details 内");
});

test("W2-3 E 默认可见、使用新插槽且旧六步不再是主内容", () => {
  const aStart = pageHtml.indexOf('id="channelA"');
  const eStart = pageHtml.indexOf('id="channelE"');
  assert.ok(aStart >= 0 && eStart > aStart, "E 位于 A 之后");
  const eBlock = pageHtml.slice(eStart);
  assert.match(eBlock, /规范解题过程/);
  assert.ok(eBlock.includes('id="solutionPanel"'), "使用五步解题插槽");
  assert.ok(!eBlock.includes('id="causalPanel"'), "不再挂载旧因果列表");
  assert.ok(!/display\s*:\s*none|hidden\b/.test(eBlock), "E 默认可见");
});

test("W2-4 casePage 每次 render 只取一次 snapshot 与一个 ViewModel", () => {
  const source = readFileSync(
    new URL("../src/friction/casePage.ts", import.meta.url),
    "utf8",
  );
  const renderBody = source.slice(source.indexOf("function render(): void"), source.indexOf("for (const event of result.events)"));
  assert.equal((renderBody.match(/controller\.snapshot\(\)/g) ?? []).length, 1);
  assert.equal((renderBody.match(/selectTeachingViewModel\(/g) ?? []).length, 1);
  assert.match(renderBody, /buildSolutionSteps\(vm\)/);
  assert.match(renderBody, /chartDisclosure\.open/);
  assert.match(renderBody, /renderFrictionChartFromViewModel\(result, vm\)/);
  assert.ok(!/buildCausalExplanation|renderCausalPanel/.test(source), "页面不再调用旧因果渲染");
});

test("W2-5 折叠/展开只触发一次 render，不改时间/播放/速度", () => {
  const source = readFileSync(
    new URL("../src/friction/casePage.ts", import.meta.url),
    "utf8",
  );
  const listener = source.match(/chartDisclosure\.addEventListener\("toggle",\s*([^;)]+)\);/);
  assert.ok(listener, "存在折叠切换监听");
  assert.equal(listener![1].trim(), "render", "监听只调用 render");
  assert.ok(!listener![1].includes("seek"), "折叠处理不 seek");
  assert.ok(!listener![1].includes("pause"), "折叠处理不 pause");
  assert.ok(!listener![1].includes("reset"), "折叠处理不 reset");
});

test("W2-6 新 E 与 A/B/C/D 共用同一时间，临界与终点内容正确", () => {
  for (const t of [0, 1, tc, 2.5, 4]) {
    const { snapshot, vm, model, solutionHtml, chart } = deriveSolutionAt(t);
    assert.ok(near(model.time, vm.time, TOL), `t=${t} E 时间同源`);
    assert.ok(near(model.time, snapshot.time, TOL), `t=${t} E 与 snapshot 同源`);
    assert.ok(near(chart.layout.cursor.time, snapshot.time, TOL), `t=${t} D 游标同源`);
    assert.equal((solutionHtml.match(/data-step="/g) ?? []).length, 5, `t=${t} 五步齐全`);
  }
  const critical = deriveSolutionAt(tc).solutionHtml;
  assert.match(critical, /临界静止侧/);
  assert.match(critical, /滑动侧右极限/);
  assert.match(critical, /f = 3\.92 N，a = 0 m\/s²/);
  assert.match(critical, /f = 2\.94 N，a = 0\.98 m\/s²/);
  const endpoint = deriveSolutionAt(4).solutionHtml;
  assert.match(endpoint, /solution-panel__summary/);
  assert.match(endpoint, /6\.1608/);
});

test("W2-7 D 展开后五图、临界跳变与共享游标保持 P1 数据", () => {
  const { chart, snapshot } = deriveSolutionAt(2.5);
  assert.equal(chart.layout.panels.length, 5, "五张小图完整");
  const byId = (id: string) => chart.layout.panels.find((panel) => panel.seriesId === id);
  assert.ok(byId("force-friction")?.jump, "f-t 保留跳变");
  assert.ok(byId("acceleration")?.jump, "a-t 保留跳变");
  assert.equal(byId("force-applied")?.jump, null, "F-t 连续");
  assert.ok(near(chart.layout.cursor.time, snapshot.time, TOL));
  assert.ok(chart.layout.eventMarker, "存在临界事件标记");
  assert.ok(near(chart.layout.eventMarker.time, tc, TOL), "临界事件标记仍为 1.96 s");
});

// ---------- P2-003-001：顶部时间控制 / A/E 主区域 / 响应式断点 ----------

test("W3-1 题目区先于主区域，控制/D/B-C-HUD 归入 A，E 独立并列", () => {
  const brief = pageHtml.indexOf('id="problemBrief"');
  const mainGrid = pageHtml.indexOf('id="mainGrid"');
  const a = pageHtml.indexOf('id="channelA"');
  const e = pageHtml.indexOf('id="channelE"');
  const readout = pageHtml.indexOf('id="frictionReadout"');
  const controls = pageHtml.indexOf('id="globalControls"');
  const d = pageHtml.indexOf('id="chartDisclosure"');
  const charts = pageHtml.indexOf('id="frictionCharts"');
  assert.ok(brief >= 0 && brief < mainGrid && mainGrid < a && a < e, "题目区→A→E 顺序正确");
  assert.ok(a < readout && readout < controls && controls < d && d < e, "A 内依次为 HUD→控制→D");
  assert.ok(charts > d, "五图容器位于 D 内");
  assert.ok(pageHtml.includes('class="main-grid" id="mainGrid"'), "存在 A/E 网格容器");
  assert.equal(pageHtml.includes('id="channelBC"'), false, "不再保留独立 B/C 大面板");
});

test("W3-2 桌面 A/E 约 58:42、窄屏单列，Canvas 不裁切且无 CSS order", () => {
  assert.match(
    pageHtml,
    /\.main-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1\.38fr\)\s+minmax\(0,\s*1fr\)/,
    "桌面两列约 58:42",
  );
  assert.match(pageHtml, /@media\s*\(max-width:\s*860px\)\s*\{\s*\.main-grid\s*\{\s*grid-template-columns:\s*1fr/);
  assert.match(pageHtml, /\.wrap\s*\{[^}]*max-width:\s*1320px/, "主区域较 P2-003 更宽");
  assert.match(pageHtml, /canvas\s*\{[^}]*width:\s*100%[^}]*height:\s*auto/, "Canvas 保持比例");
  assert.match(pageHtml, /canvas\s*\{[^}]*max-width:\s*100%|canvas\s*\{[^}]*width:\s*100%/, "Canvas 不超出容器");
  assert.ok(pageHtml.includes('id="frictionScene" width="960" height="560"'), "Canvas 绘制分辨率未改");
  assert.equal(/\border\s*:\s*-?\d/i.test(pageHtml), false, "不靠 CSS order 造成阅读顺序错位");
});

// ---------- P2-003-002：B/C 紧凑辅助读数 ----------

const caseSource = readFileSync(
  new URL("../src/friction/casePage.ts", import.meta.url),
  "utf8",
);
const readoutBody = caseSource.slice(
  caseSource.indexOf("function renderReadout"),
  caseSource.indexOf("/** 唯一渲染入口"),
);

test("W4-1 B/C 全部字段保留并分层进入 A 内 HUD", () => {
  assert.match(readoutBody, /class="[^"]*readout__primary"/, "核心运动读数层");
  assert.match(readoutBody, /class="[^"]*readout__secondary"/, "受力明细层");
  for (const field of [
    "display.time",
    "stageText",
    "display.position",
    "display.velocity",
    "display.acceleration",
    "display.appliedForce",
    "display.friction",
    "r.frictionType",
    "display.normalForce",
    "display.gravity",
  ]) {
    assert.ok(readoutBody.includes(field), `保留读数字段 ${field}`);
  }
  for (const unit of [" m/s²", " m/s", " N", " m"]) {
    assert.ok(readoutBody.includes(unit), `保留单位 ${unit}`);
  }
  assert.match(readoutBody, /const num = \(value: Parameters<typeof formatExactText>\[0\]\)/, "B/C 使用统一 formatter");
  assert.equal(readoutBody.includes("toFixed(6)"), false, "不再固定补齐六位小数");
});

test("W4-2 临界双侧仍独立标注 static 与 sliding right-limit", () => {
  assert.match(readoutBody, /readout__boundary/);
  assert.match(readoutBody, /临界边界（static 侧）/);
  assert.match(readoutBody, /滑动侧右极限/);
  assert.match(readoutBody, /num\(display\.staticFriction\)/);
  assert.match(readoutBody, /num\(display\.slidingFriction\)/);
  assert.match(readoutBody, /num\(display\.slidingAcceleration\)/);
  assert.ok(readoutBody.includes("vm.boundary.isCriticalBoundary"), "仍按临界状态显示");
});

test("W4-3 B/C 只展示读数，不重复 E 的推导文案", () => {
  for (const derivation of ["牛顿第二定律", "临界条件", "研究对象", "f_s = F", "F − f_k"]) {
    assert.ok(!readoutBody.includes(derivation), `B/C 不重复 E 文案 ${derivation}`);
  }
  assert.equal((readoutBody.match(/controller\.snapshot\(\)/g) ?? []).length, 0, "B/C 不自取快照");
  assert.equal((readoutBody.match(/selectTeachingViewModel\(/g) ?? []).length, 0, "B/C 不派生第二 ViewModel");
});

test("W4-4 B/C 以低干扰四角 HUD 呈现，中央安全区无遮挡", () => {
  assert.match(pageHtml, /\.scene-hud\s*\{[^}]*position:\s*absolute/, "HUD 叠加在仿真容器");
  assert.match(pageHtml, /\.scene-hud\s*\{[^}]*pointer-events:\s*none/, "HUD 不拦截场景交互");
  assert.match(pageHtml, /\.hud-corner\s*\{[^}]*max-width:\s*38%/, "四角各自收缩，中央留空");
  assert.match(pageHtml, /\.hud-corner\s*\{[^}]*background:\s*rgba\(255,\s*255,\s*255,\s*0\.82\)/, "半透明低干扰背景");
  for (const corner of [
    /\.hud-corner--tl\s*\{[^}]*top:\s*8px[^}]*left:\s*8px/,
    /\.hud-corner--tr\s*\{[^}]*top:\s*8px[^}]*right:\s*8px/,
    /\.hud-corner--br\s*\{[^}]*right:\s*8px[^}]*bottom:\s*8px/,
    /\.hud-corner--bl\s*\{[^}]*left:\s*8px[^}]*bottom:\s*8px/,
  ]) {
    assert.match(pageHtml, corner, `固定四角位置 ${corner}`);
  }
  assert.match(pageHtml, /@media\s*\(max-width:\s*640px\)[\s\S]*?\.hud-corner\s*\{[^}]*font-size:\s*10px/, "窄屏 HUD 自适应");
});

// ---------- P2-004-001：顶部题目条件区 / 大型 A 场景 / 四角 HUD ----------

test("W5-1 题目标题、题干与固定参数组成顶部横向紧凑区", () => {
  const briefStart = pageHtml.indexOf('id="problemBrief"');
  const briefEnd = pageHtml.indexOf('id="mainGrid"');
  assert.ok(briefStart >= 0 && briefEnd > briefStart, "顶部题目区存在且先于 A/E");
  const brief = pageHtml.slice(briefStart, briefEnd);
  for (const id of ["caseTitle", "problemStatement", "paramsSummary"]) {
    assert.ok(brief.includes(`id="${id}"`), `题目区含 ${id}`);
  }
  assert.match(brief, /固定案例 · 参数不可编辑/);
  assert.match(pageHtml, /\.problem-brief__body\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1\.4fr\)\s+minmax\(0,\s*1fr\)/, "题干与参数横向排列");
  assert.match(pageHtml, /@media\s*\(max-width:\s*860px\)[\s\S]*?\.problem-brief__body\s*\{\s*grid-template-columns:\s*1fr/, "窄屏题目区可换行");
});

test("W5-2 A 区域成为更大主场景，E 保持适中宽度", () => {
  assert.match(pageHtml, /\.main-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1\.38fr\)\s+minmax\(0,\s*1fr\)/);
  assert.match(pageHtml, /\.wrap\s*\{[^}]*max-width:\s*1320px/);
  const aStart = pageHtml.indexOf('id="channelA"');
  const eStart = pageHtml.indexOf('id="channelE"');
  const aBlock = pageHtml.slice(aStart, eStart);
  assert.ok(aBlock.includes('id="sceneShell"'));
  assert.ok(aBlock.includes('id="frictionScene"'));
  assert.ok(aBlock.includes('id="globalControls"'));
  assert.ok(aBlock.includes('id="chartDisclosure"'));
});

test("W5-3 B/C 读数由同一 ViewModel 渲染到四个固定 HUD 角", () => {
  for (const cls of ["hud-corner--tl", "hud-corner--tr", "hud-corner--br", "hud-corner--bl"]) {
    assert.ok(readoutBody.includes(cls), `HUD 含 ${cls}`);
  }
  for (const field of [
    "display.time",
    "stageText",
    "display.position",
    "display.velocity",
    "display.acceleration",
    "display.appliedForce",
    "display.friction",
    "display.normalForce",
    "display.gravity",
  ]) {
    assert.ok(readoutBody.includes(field), `HUD 保留 ${field}`);
  }
  assert.equal((readoutBody.match(/controller\.snapshot\(\)/g) ?? []).length, 0, "HUD 不自取快照");
  assert.equal((readoutBody.match(/selectTeachingViewModel\(/g) ?? []).length, 0, "HUD 不派生第二 ViewModel");
});

test("W5-4 临界双侧显示在左下辅助 HUD，不进入中央观察区", () => {
  assert.match(readoutBody, /hud-corner--bl readout__boundary/);
  assert.match(readoutBody, /hud-idle/, "非临界时左下仅显示不遮挡的辅助信息");
  assert.match(readoutBody, /临界边界（static 侧）/);
  assert.match(readoutBody, /滑动侧右极限/);
  assert.match(readoutBody, /hud-corner--bl readout__boundary[\s\S]*readout__event/, "临界事件标签位于左下辅助区");
  assert.equal((readoutBody.match(/hud-corner--/g) ?? []).length, 4, "恰好四个固定 HUD 角");
});
