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

test("W2-1 DOM 阅读顺序为 时间控制→A→E→B/C→D，不靠 CSS order 重排", () => {
  const order = [
    'id="globalControls"',
    'id="channelA"',
    'id="channelE"',
    'id="channelBC"',
    'id="chartDisclosure"',
  ].map((token) => pageHtml.indexOf(token));
  assert.ok(order.every((index) => index >= 0), "五个区域均存在");
  for (let i = 1; i < order.length; i += 1) {
    assert.ok(order[i] > order[i - 1], `区域 ${i} 位于 ${i - 1} 之后`);
  }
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
  const eStart = pageHtml.indexOf('id="channelE"');
  const dStart = pageHtml.indexOf('id="chartDisclosure"');
  assert.ok(eStart >= 0 && eStart < dStart, "E 位于 D 之前");
  const eBlock = pageHtml.slice(eStart, dStart);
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

test("W3-1 全局时间控制先于所有内容区域，A/E 位于同一主区域", () => {
  const controls = pageHtml.indexOf('id="globalControls"');
  const mainGrid = pageHtml.indexOf('id="mainGrid"');
  const a = pageHtml.indexOf('id="channelA"');
  const e = pageHtml.indexOf('id="channelE"');
  const bc = pageHtml.indexOf('id="channelBC"');
  const d = pageHtml.indexOf('id="chartDisclosure"');
  assert.ok(controls >= 0 && controls < mainGrid, "控制在主内容最上方");
  assert.ok(mainGrid < a && a < e && e < bc && bc < d, "主区域内 A 先于 E，B/C 与 D 在后");
  assert.ok(pageHtml.includes('class="main-grid" id="mainGrid"'), "存在 A/E 网格容器");
});

test("W3-2 桌面 A/E 并列、窄屏单列，Canvas 不裁切且无 CSS order", () => {
  assert.match(
    pageHtml,
    /\.main-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1\.1fr\)\s+minmax\(0,\s*1fr\)/,
    "桌面两列且 A 权重略高",
  );
  assert.match(pageHtml, /@media\s*\(max-width:\s*860px\)\s*\{\s*\.main-grid\s*\{\s*grid-template-columns:\s*1fr/);
  assert.match(pageHtml, /canvas\s*\{[^}]*width:\s*100%[^}]*height:\s*auto/, "Canvas 保持比例");
  assert.match(pageHtml, /canvas\s*\{[^}]*max-width:\s*100%|canvas\s*\{[^}]*width:\s*100%/, "Canvas 不超出容器");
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

test("W4-1 B/C 采用核心读数 + 受力明细两级分层，全部字段保留", () => {
  assert.match(readoutBody, /class="readout__primary"/, "核心运动读数层");
  assert.match(readoutBody, /class="readout__secondary"/, "受力明细次级层");
  for (const field of [
    "vm.time.toFixed(6)",
    "stageText",
    "r.position.toFixed(6)",
    "r.velocity.toFixed(6)",
    "r.acceleration.toFixed(6)",
    "r.appliedForce.toFixed(6)",
    "r.friction.toFixed(6)",
    "r.frictionType",
    "r.normalForce.toFixed(6)",
    "r.gravity.toFixed(6)",
  ]) {
    assert.ok(readoutBody.includes(field), `保留读数字段 ${field}`);
  }
  for (const unit of [" m/s²", " m/s", " N", " m"]) {
    assert.ok(readoutBody.includes(unit), `保留单位 ${unit}`);
  }
  assert.ok(readoutBody.includes("toFixed(6)"), "精度仍为 6 位小数");
});

test("W4-2 临界双侧仍独立标注 static 与 sliding right-limit", () => {
  assert.match(readoutBody, /readout__boundary/);
  assert.match(readoutBody, /临界边界（static 侧）/);
  assert.match(readoutBody, /滑动侧右极限/);
  assert.match(readoutBody, /vm\.boundary\.staticSide\.friction\.toFixed\(6\)/);
  assert.match(readoutBody, /right\.friction\.toFixed\(6\)/);
  assert.match(readoutBody, /right\.acceleration\.toFixed\(6\)/);
  assert.ok(readoutBody.includes("vm.boundary.isCriticalBoundary"), "仍按临界状态显示");
});

test("W4-3 B/C 只展示读数，不重复 E 的推导文案", () => {
  for (const derivation of ["牛顿第二定律", "临界条件", "研究对象", "f_s = F", "F − f_k"]) {
    assert.ok(!readoutBody.includes(derivation), `B/C 不重复 E 文案 ${derivation}`);
  }
  assert.equal((readoutBody.match(/controller\.snapshot\(\)/g) ?? []).length, 0, "B/C 不自取快照");
  assert.equal((readoutBody.match(/selectTeachingViewModel\(/g) ?? []).length, 0, "B/C 不派生第二 ViewModel");
});

test("W4-4 B/C 样式更低调、可换行且窄屏无横向溢出", () => {
  assert.match(pageHtml, /#channelBC\s*\{[^}]*padding:\s*8px 12px/, "B/C 面板内边距收窄");
  assert.match(pageHtml, /#channelBC h2\s*\{[^}]*font-size:\s*12px/, "B/C 标题降为 12px");
  assert.match(pageHtml, /\.readout\s*\{[^}]*font-size:\s*12px/, "读数字号低于原 13px");
  assert.match(pageHtml, /\.readout__primary,\s*\.readout__secondary\s*\{[^}]*flex-wrap:\s*wrap/, "读数可换行");
  assert.match(pageHtml, /\.readout__secondary\s*\{[^}]*font-size:\s*11px/, "受力明细次级更小");
  assert.match(pageHtml, /\.readout__primary,\s*\.readout__secondary\s*\{[^}]*min-width:\s*0/, "允许收缩防溢出");
});
