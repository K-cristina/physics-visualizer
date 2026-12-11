import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCausalExplanation,
  FRICTION_CAUSAL_STEPS,
  mapCausalStepStatuses,
  type FrictionCausalCurveId,
  type FrictionCausalEvidence,
  type FrictionCausalStepId,
  type FrictionCausalStepStatus,
  type FrictionCausalExplanation,
} from "../src/friction/causalExplanation.js";
import {
  renderCausalPanel,
  renderCausalPanelHtml,
} from "../src/friction/causalRenderer.js";
import { DEFAULT_FRICTION_CONFIG } from "../src/friction/config.js";
import { generateResult } from "../src/friction/frames.js";
import { FrictionPlaybackController } from "../src/friction/playback.js";
import { selectTeachingViewModel } from "../src/friction/teachingViewModel.js";
import type { FrictionTeachingViewModel } from "../src/friction/types.js";

const cfg = DEFAULT_FRICTION_CONFIG;
const result = generateResult(cfg);
const controller = new FrictionPlaybackController(result);
const tc = 1.96;
const TOL = 1e-9;

function near(actual: number, expected: number, label: string, tol = TOL): void {
  assert.ok(Math.abs(actual - expected) <= tol, `${label}: 期望 ${expected}，实际 ${actual}`);
}

type StatusMap = Record<FrictionCausalStepId, FrictionCausalStepStatus>;

function statusMap(explanation: FrictionCausalExplanation): StatusMap {
  return Object.fromEntries(
    explanation.steps.map((step) => [step.id, step.status]),
  ) as StatusMap;
}

function at(time: number): {
  explanation: FrictionCausalExplanation;
  vm: FrictionTeachingViewModel;
  snapshotTime: number;
} {
  controller.seek(time);
  const snapshot = controller.snapshot();
  const vm = selectTeachingViewModel(result, snapshot);
  return { explanation: buildCausalExplanation(vm), vm, snapshotTime: snapshot.time };
}

// ---------- C1：因果链完整性 ----------

test("C1-1 六步内容完整且顺序与 P1 教学设计 v0.1 一致", () => {
  assert.deepEqual(
    FRICTION_CAUSAL_STEPS.map((step) => step.id),
    ["E1", "E2", "E3", "E4", "E5", "E6"],
  );
  assert.deepEqual(
    FRICTION_CAUSAL_STEPS.map((step) => step.title),
    [
      "拉力逐渐增加",
      "静摩擦力同步增加",
      "达到最大静摩擦力",
      "静止约束不能继续维持",
      "摩擦力切换为滑动摩擦力",
      "合力不为零，物体开始加速",
    ],
  );
  for (const step of FRICTION_CAUSAL_STEPS) {
    assert.ok(step.conclusion.length > 0, `${step.id} 缺少结论`);
    assert.ok(step.reason.length > 0, `${step.id} 缺少原因`);
    assert.ok(step.eventSemantics.length > 0, `${step.id} 缺少阶段/事件语义`);
    assert.ok(step.curveIds.length > 0, `${step.id} 缺少关联曲线`);
    assert.ok(
      ["static", "critical", "slip-transition", "sliding"].includes(step.phase),
      `${step.id} 阶段语义非法`,
    );
  }
});

// ---------- C2：时间状态映射 ----------

test("C2-1 0≤t<tc：E1/E2 active，E3–E6 upcoming", () => {
  for (const t of [0, 0.5, 1, 1.95]) {
    const { explanation } = at(t);
    assert.deepEqual(statusMap(explanation), {
      E1: "active",
      E2: "active",
      E3: "upcoming",
      E4: "upcoming",
      E5: "upcoming",
      E6: "upcoming",
    }, `t=${t} 的因果状态`);
    assert.equal(explanation.boundarySide, "before");
    assert.equal(explanation.isCriticalBoundary, false);
  }
});

test("C2-2 t=tc：E3 active，E1/E2 completed，E4–E6 upcoming，边界左右侧分离", () => {
  const { explanation } = at(tc);
  assert.deepEqual(statusMap(explanation), {
    E1: "completed",
    E2: "completed",
    E3: "active",
    E4: "upcoming",
    E5: "upcoming",
    E6: "upcoming",
  });
  assert.equal(explanation.boundarySide, "at-critical");
  assert.equal(explanation.isCriticalBoundary, true);
  assert.equal(explanation.stage, "static", "t=tc 当前帧仍归 static 侧");
  near(explanation.boundary.staticSide.friction, 3.92, "静态侧摩擦力", 1e-6);
  near(explanation.boundary.staticSide.acceleration, 0, "静态侧加速度", 1e-6);
  assert.ok(explanation.boundary.rightLimit, "临界帧携带滑动侧右极限");
  near(explanation.boundary.rightLimit!.friction, 2.94, "右极限摩擦力", 1e-6);
  near(explanation.boundary.rightLimit!.acceleration, 0.98, "右极限加速度", 1e-6);
});

test("C2-3 tc<t<4：E1–E5 completed，E6 active", () => {
  for (const t of [1.97, 2, 2.5, 3, 3.999]) {
    const { explanation } = at(t);
    assert.deepEqual(statusMap(explanation), {
      E1: "completed",
      E2: "completed",
      E3: "completed",
      E4: "completed",
      E5: "completed",
      E6: "active",
    }, `t=${t} 的因果状态`);
    assert.equal(explanation.boundarySide, "after");
  }
});

test("C2-4 t=4：六步全部 completed，进入总结态且不引入新物理过程", () => {
  const { explanation } = at(4);
  assert.deepEqual(Object.values(statusMap(explanation)), Array(6).fill("completed"));
  assert.equal(explanation.isSummary, true);
  assert.ok(explanation.summaryText, "终点提供总结文案");
  assert.ok(explanation.summaryText!.includes("{duration}"), "模板占位符由渲染层替换");
  assert.ok(explanation.summaryText!.includes("不引入仿真结束后的新物理过程"));
  const panel = renderCausalPanel(explanation);
  assert.ok(panel.summaryText && panel.summaryText.includes("4.000"), "渲染后显示终点数值");
});

test("C2-5 E1/E2 时间重叠，E4/E5 为紧邻因果转换（不伪造互斥区间）", () => {
  const before = statusMap(at(1).explanation);
  assert.equal(before.E1, before.E2, "E1 与 E2 同时 active");
  const after = statusMap(at(2.5).explanation);
  assert.equal(after.E4, after.E5, "E4 与 E5 同时 completed");
  const critical = statusMap(at(tc).explanation);
  assert.equal(critical.E4, critical.E5, "E4 与 E5 同时 upcoming");
  assert.ok(FRICTION_CAUSAL_STEPS[1].eventSemantics.includes("重叠"));
  assert.ok(FRICTION_CAUSAL_STEPS[4].eventSemantics.includes("紧邻"));
});

// ---------- C3：证据与 ViewModel 同源 ----------

function allViewModelNumbers(vm: FrictionTeachingViewModel): number[] {
  const right = vm.boundary.rightLimit;
  return [
    vm.time,
    vm.readings.time,
    vm.readings.appliedForce,
    vm.readings.friction,
    vm.readings.acceleration,
    vm.readings.velocity,
    vm.readings.position,
    vm.boundary.criticalTime,
    vm.boundary.staticSide.friction,
    vm.boundary.staticSide.acceleration,
    vm.boundary.staticSide.velocity,
    vm.boundary.staticSide.position,
    ...(right
      ? [right.friction, right.acceleration, right.velocity, right.position]
      : []),
  ];
}

test("C3-1 每步证据数值严格取自 ViewModel，不重算物理量", () => {
  for (const t of [0, 1, tc, 2.5, 4]) {
    const { explanation, vm, snapshotTime } = at(t);
    near(explanation.time, vm.time, `t=${t} explanation.time`);
    near(explanation.time, snapshotTime, `t=${t} snapshot.time`);
    const allowed = allViewModelNumbers(vm);
    for (const step of explanation.steps) {
      const evidence: FrictionCausalEvidence[] = step.evidence;
      assert.ok(evidence.length > 0, `${step.id} 缺少证据`);
      for (const item of evidence) {
        assert.ok(
          allowed.some((value) => value === item.value),
          `t=${t} ${step.id}/${item.label} 的数值 ${item.value} 不在 ViewModel 读数集合中`,
        );
        assert.ok(["readings", "boundary.staticSide", "boundary.rightLimit"].includes(item.source));
      }
    }
  }
});

test("C3-2 临界证据区分 static 边界与 sliding 右极限", () => {
  const { explanation, vm } = at(tc);
  const e3 = explanation.steps.find((step) => step.id === "E3")!;
  const staticEvidence = e3.evidence.find((item) => item.source === "boundary.staticSide")!;
  const rightEvidence = e3.evidence.find((item) => item.source === "boundary.rightLimit")!;
  near(staticEvidence.value, vm.boundary.staticSide.friction, "E3 静止侧读数");
  near(rightEvidence.value, vm.boundary.rightLimit!.friction, "E3 右极限读数");
  assert.notEqual(staticEvidence.value, rightEvidence.value, "两个边界值不得合并");
  near(vm.readings.friction, vm.boundary.staticSide.friction, "当前读数取 static 侧");
  assert.notEqual(vm.readings.friction, vm.boundary.rightLimit!.friction, "当前读数未被右极限覆盖");
});

test("C3-3 滑动阶段证据体现 F>f_k、a≠0、v/x 增长", () => {
  const { explanation, vm } = at(2.5);
  const e6 = explanation.steps.find((step) => step.id === "E6")!;
  const pull = e6.evidence.find((item) => item.label === "当前拉力 F")!;
  const kinetic = e6.evidence.find((item) => item.label === "滑动摩擦力 f_k")!;
  const acceleration = e6.evidence.find((item) => item.label === "当前加速度 a")!;
  const velocity = e6.evidence.find((item) => item.label === "当前速度 v")!;
  const position = e6.evidence.find((item) => item.label === "当前位移 x")!;
  assert.ok(pull.value > kinetic.value, "拉力大于滑动摩擦力");
  near(kinetic.value, 2.94, "滑动摩擦力", 1e-6);
  near(acceleration.value, vm.readings.acceleration, "加速度同源");
  assert.ok(acceleration.value !== 0, "加速度非零");
  assert.ok(velocity.value > 0 && position.value > 0, "速度与位移已增长");
});

test("C3-4 因果模块是纯函数：不修改输入、不持有播放状态", () => {
  controller.seek(2.5);
  const snapshot = controller.snapshot();
  const vm = selectTeachingViewModel(result, snapshot);
  const inputsBefore = JSON.stringify({ result, snapshot, vm });
  const first = buildCausalExplanation(vm);
  const second = buildCausalExplanation(vm);
  assert.deepEqual(first, second, "相同输入产出相同解释");
  assert.equal(JSON.stringify({ result, snapshot, vm }), inputsBefore, "输入未被修改");
  assert.ok(!("timer" in first) && !("controller" in first) && !("playing" in first));
  assert.deepEqual(mapCausalStepStatuses(vm), statusMap(first), "状态映射与解释一致");
});

// ---------- C4：关联曲线与渲染内容 ----------

test("C4-1 因果步骤关联五条正确曲线 ID", () => {
  const expectedIds: FrictionCausalCurveId[] = [
    "force-applied",
    "force-friction",
    "acceleration",
    "velocity",
    "position",
  ];
  const all = new Set(FRICTION_CAUSAL_STEPS.flatMap((step) => [...step.curveIds]));
  assert.deepEqual([...all].sort(), [...expectedIds].sort());
  for (const id of ["E2", "E6"]) {
    const step = FRICTION_CAUSAL_STEPS.find((item) => item.id === id)!;
    assert.deepEqual([...step.curveIds].sort(), [...expectedIds].sort(), `${id} 覆盖五条曲线`);
  }
  assert.deepEqual([...FRICTION_CAUSAL_STEPS[0].curveIds], ["force-applied"]);
  assert.deepEqual([...FRICTION_CAUSAL_STEPS[4].curveIds], ["force-friction", "acceleration"]);
});

test("C4-2 面板结构完整：结论/原因/数值/曲线/边界说明齐备且无播放控件", () => {
  const { explanation } = at(tc);
  const panel = renderCausalPanel(explanation);
  const html = renderCausalPanelHtml(panel);
  assert.equal(panel.steps.length, 6);
  assert.deepEqual(panel.steps.map((step) => step.id), ["E1", "E2", "E3", "E4", "E5", "E6"]);
  for (const step of panel.steps) {
    assert.ok(step.conclusion.length > 0 && step.reason.length > 0);
    assert.ok(step.evidence.length > 0 && step.curveLabels.length > 0);
    assert.ok(step.statusLabel && step.className.includes(step.status));
    assert.ok(step.eventSemantics.length > 0 && step.phaseLabel.length > 0);
  }
  assert.ok(panel.boundaryNote.includes("静止侧") && panel.boundaryNote.includes("右极限"));
  assert.ok(html.includes("data-step=\"E3\"") && html.includes("data-status=\"active\""));
  assert.ok(html.includes("按需平衡拉力") && html.includes("m/s²"));
  assert.ok(!/\{(tc|duration|fMax|fStatic|aStatic|fRight|aRight|fk)\}/.test(html), "占位符已全部替换");
  for (const forbidden of ["<input", "<button", "<script", "onclick", "requestAnimationFrame"]) {
    assert.ok(!html.includes(forbidden), `面板不得包含播放控件或计时逻辑：${forbidden}`);
  }
});

test("C4-3 4 秒终点面板显示总结，且仍保留六步结构", () => {
  const panel = renderCausalPanel(at(4).explanation);
  assert.equal(panel.isSummary, true);
  assert.ok(panel.summaryText && panel.summaryText.includes("六步因果链均已完成"));
  assert.ok(panel.steps.every((step) => step.status === "completed"));
  const html = renderCausalPanelHtml(panel);
  assert.ok(html.includes("causal-panel__summary"));
});

// ---------- C5：物理语义与文案约束 ----------

test("C5-1 静止阶段表述为按需平衡，拒绝“始终等于最大值”类错误文案", () => {
  const { explanation } = at(1);
  const panel = renderCausalPanel(explanation);
  const allText = [
    ...FRICTION_CAUSAL_STEPS.flatMap((step) => [step.conclusion, step.reason]),
    ...explanation.steps.flatMap((step) => [
      step.conclusion,
      step.reason,
      ...step.evidence.map((item) => item.label),
    ]),
    panel.boundaryNote,
  ].join("\n");
  assert.ok(allText.includes("按需"), "必须说明静摩擦力按需变化");
  assert.ok(allText.includes("上限"), "必须说明存在最大静摩擦力上限");
  const forbidden = [
    ["静摩擦力", "一直等于", "最大静摩擦力"].join(""),
    ["静摩擦力", "始终等于", "最大静摩擦力"].join(""),
    ["静摩擦力", "总是等于", "最大静摩擦力"].join(""),
  ];
  for (const phrase of forbidden) {
    assert.ok(!allText.includes(phrase), `出现错误表述：${phrase}`);
  }
});

test("C5-2 文案数值随统一时间更新，且临界/滑动语义不串台", () => {
  const before = renderCausalPanel(at(1).explanation);
  const critical = renderCausalPanel(at(tc).explanation);
  const after = renderCausalPanel(at(2.5).explanation);
  assert.ok(before.subtitle.includes("1.000000 s"));
  assert.ok(critical.subtitle.includes("1.960000 s"));
  assert.ok(after.subtitle.includes("2.500000 s"));
  assert.ok(critical.boundaryNote.includes("临界说明"));
  assert.ok(!after.boundaryNote.includes("临界说明"));
  assert.ok(after.steps.find((step) => step.id === "E5")!.conclusion.includes("2.940"));
  assert.ok(after.steps.find((step) => step.id === "E3")!.conclusion.includes("3.920"));
});
