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
import { selectTeachingViewModel } from "../src/friction/teachingViewModel.js";

const TOL = 1e-9;
const cfg = DEFAULT_FRICTION_CONFIG;
const result = generateResult(cfg);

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
    "frictionScene", "frictionReadout", "frictionCharts", "causalPanel",
    "frictionTimeline", "globalClock", "seekSlip", "paramsSummary",
  ]) {
    assert.ok(html.includes(`id="${id}"`), `页面含 ${id}`);
  }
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
