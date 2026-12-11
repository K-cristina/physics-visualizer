import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DEFAULT_FRICTION_CONFIG } from "../src/friction/config.js";
import { generateResult } from "../src/friction/frames.js";
import { FrictionPlaybackController } from "../src/friction/playback.js";
import {
  buildSolutionSteps,
  mapSolutionStepStatuses,
  mapSolutionTimeState,
  SOLUTION_STEPS,
  type SolutionStepId,
  type SolutionStepStatus,
  type SolutionStepsModel,
} from "../src/friction/solutionSteps.js";
import { selectTeachingViewModel } from "../src/friction/teachingViewModel.js";
import type { FrictionTeachingViewModel } from "../src/friction/types.js";

const TOL = 1e-9;
const cfg = DEFAULT_FRICTION_CONFIG;
const result = generateResult(cfg);
const tc = result.derived.criticalTime;

function near(actual: number, expected: number, label: string, tol = TOL): void {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${label}: 期望 ${expected}，实际 ${actual}`,
  );
}

function at(time: number) {
  const controller = new FrictionPlaybackController(result);
  controller.seek(time);
  const snapshot = controller.snapshot();
  const vm = selectTeachingViewModel(result, snapshot);
  const model = buildSolutionSteps(vm);
  return { controller, snapshot, vm, model };
}

function stepOf(model: SolutionStepsModel, id: SolutionStepId) {
  const step = model.steps.find((item) => item.id === id);
  assert.ok(step, `缺少步骤 ${id}`);
  return step;
}

function allText(model: SolutionStepsModel): string {
  return model.steps
    .flatMap((step) => [
      step.conclusionText,
      ...step.formulasText,
      step.explanationText,
    ])
    .join("\n");
}

// ---------- SOL-1：五步内容与顺序 ----------

test("SOL-1 五步 ID/顺序/标题严格遵循已批准设计 §4.1", () => {
  assert.deepEqual(
    SOLUTION_STEPS.map((step) => step.id),
    ["S1", "S2", "S3", "S4", "S5"],
  );
  assert.deepEqual(SOLUTION_STEPS.map((step) => step.order), [1, 2, 3, 4, 5]);
  assert.deepEqual(
    SOLUTION_STEPS.map((step) => step.title),
    [
      "研究对象与受力分析",
      "静止阶段",
      "临界条件",
      "滑动阶段",
      "运动分析",
    ],
  );

  const { vm, model } = at(1);
  assert.equal(model.caseId, "PHYS-FRICTION-001");
  assert.equal(model.schemaVersion, 1);
  assert.equal(model.steps.length, 5);
  near(model.time, vm.time, "model.time");
  assert.match(stepOf(model, "S1").conclusionText, /研究对象为水平面上的物体/);
  assert.match(stepOf(model, "S1").conclusionText, /重力 mg/);
});

// ---------- SOL-2~6：四状态步骤映射 ----------

test("SOL-2 步骤 1 在所有时刻始终作为前置分析内容", () => {
  for (const t of [0, 1, tc - 1e-3, tc, tc + 1e-3, 2.5, 4]) {
    const { model } = at(t);
    assert.equal(model.steps[0].id, "S1", `t=${t} 步骤 1 仍居首位`);
    assert.equal(stepOf(model, "S1").status, "prerequisite", `t=${t} S1 前置`);
  }
});

test("SOL-3 0≤t<tc：突出步骤 2，步骤 3 保留临界提示，4/5 为后续分析", () => {
  for (const t of [0, 1, tc - 1e-3]) {
    const { vm, model } = at(t);
    assert.equal(vm.boundary.side, "before", `t=${t} 边界侧`);
    assert.equal(model.timeState, "before-critical", `t=${t} 时间状态`);
    assert.equal(model.stage, "static", `t=${t} 阶段`);
    assert.deepEqual(
      mapSolutionStepStatuses(model.timeState),
      {
        S1: "prerequisite",
        S2: "focus",
        S3: "upcoming",
        S4: "upcoming",
        S5: "upcoming",
      } satisfies Record<SolutionStepId, SolutionStepStatus>,
      `t=${t} 状态映射`,
    );
    assert.ok(
      stepOf(model, "S3").formulasText.some((formula) =>
        formula.includes("3.92 N"),
      ),
      "步骤 3 仍给出临界条件提示",
    );
  }
});

test("SOL-4 t=tc：突出步骤 3，阶段取静止侧，步骤 2 为已建立前提", () => {
  const { vm, model } = at(tc);
  assert.equal(vm.boundary.isCriticalBoundary, true);
  assert.equal(model.timeState, "at-critical");
  assert.equal(model.stage, "static");
  assert.deepEqual(mapSolutionStepStatuses(model.timeState), {
    S1: "prerequisite",
    S2: "established",
    S3: "focus",
    S4: "upcoming",
    S5: "upcoming",
  } satisfies Record<SolutionStepId, SolutionStepStatus>);
  assert.match(stepOf(model, "S3").conclusionText, /增大到最大静摩擦力/);
  assert.match(stepOf(model, "S3").conclusionText, /即将滑动的临界状态/);
});

test("SOL-5 tc<t<4：突出步骤 4、5，步骤 2、3 保留为已建立前提", () => {
  for (const t of [tc + 1e-3, 2, 2.5, 3, 3.99]) {
    const { model } = at(t);
    assert.equal(model.timeState, "sliding", `t=${t} 时间状态`);
    assert.equal(model.stage, "sliding", `t=${t} 阶段`);
    assert.deepEqual(
      mapSolutionStepStatuses(model.timeState),
      {
        S1: "prerequisite",
        S2: "established",
        S3: "established",
        S4: "focus",
        S5: "focus",
      } satisfies Record<SolutionStepId, SolutionStepStatus>,
      `t=${t} 状态映射`,
    );
  }
});

test("SOL-6 t=4：突出步骤 5 并给出终点总结，不引入新物理阶段", () => {
  const { vm, model } = at(4);
  assert.equal(model.timeState, "endpoint");
  assert.equal(model.isEndpoint, true);
  assert.equal(model.stage, "sliding");
  assert.deepEqual(mapSolutionStepStatuses(model.timeState), {
    S1: "prerequisite",
    S2: "established",
    S3: "established",
    S4: "established",
    S5: "focus",
  } satisfies Record<SolutionStepId, SolutionStepStatus>);
  assert.ok(model.summary, "终点含总结");
  assert.match(model.summary!, /0–4 s/);
  assert.match(model.summary!, /t_c = 1\.96 s/);
  assert.match(model.summary!, /v = 6\.1608 m\/s/);
  assert.match(model.summary!, /x = 4\.869072 m/);
  near(vm.readings.velocity, 6.1608, "终点速度", 1e-6);
  near(vm.readings.position, 4.869072, "终点位移", 1e-6);

  for (const t of [0, tc, 3.999]) {
    assert.equal(at(t).model.summary, null, `t=${t} 非终点无总结`);
  }
  assert.equal(mapSolutionTimeState(at(4 - 1e-10).vm), "endpoint", "终点容差 1e-9");
  assert.equal(mapSolutionTimeState(at(3.999).vm), "sliding", "容差外仍为滑动");
});

// ---------- SOL-7：临界双侧语义 ----------

test("SOL-7 临界 static 侧与 sliding 右极限分别带标签、不合并", () => {
  const { vm, model } = at(tc);
  const left = model.boundary.staticSide;
  const right = model.boundary.slidingRightLimit;
  assert.ok(right, "临界模型保留滑动侧右极限");

  assert.equal(left.side, "static");
  assert.equal(left.sideLabel, "临界静止侧");
  near(left.friction, 3.92, "静止侧 f", 1e-6);
  near(left.acceleration, 0, "静止侧 a", 1e-6);

  assert.equal(right.side, "sliding");
  assert.equal(right.sideLabel, "滑动侧右极限");
  near(right.friction, 2.94, "右极限 f", 1e-6);
  near(right.acceleration, 0.98, "右极限 a", 1e-6);

  assert.notEqual(left.side, right.side, "两侧标签不得相同");
  assert.notEqual(left.friction, right.friction, "摩擦力跳变不得合并");
  assert.notEqual(left.acceleration, right.acceleration, "加速度跳变不得合并");
  near(vm.readings.friction, left.friction, "当前读数取静止侧", 1e-6);
  near(vm.readings.acceleration, left.acceleration, "当前加速度取静止侧", 1e-6);
  assert.ok(
    stepOf(model, "S3").explanationText.includes("滑动侧右极限另列，不覆盖临界帧"),
    "临界步骤说明两侧不可覆盖",
  );
});

// ---------- SOL-8~11：参数同源、数值证据与文案边界 ----------

test("SOL-8 案例参数原样来自 ViewModel，模块不读取第二套配置", () => {
  const { vm, model } = at(2.5);
  assert.deepEqual(model.parameters, vm.parameters);
  assert.deepEqual(model.parameters, {
    mass: cfg.mass,
    gravity: cfg.gravity,
    staticFrictionCoefficient: cfg.staticFrictionCoefficient,
    kineticFrictionCoefficient: cfg.kineticFrictionCoefficient,
    forceGrowthRate: cfg.forceGrowthRate,
    startTime: cfg.startTime,
    endTime: cfg.endTime,
  });

  const source = readFileSync(
    new URL("../src/friction/solutionSteps.ts", import.meta.url),
    "utf8",
  );
  assert.equal(
    /from\s+"\.\/(config|solver|playback|frames)\.js"/.test(source),
    false,
    "解题模型不直接依赖配置/求解器/播放器/帧生成器",
  );
});

test("SOL-9 文案占位符全部由 ViewModel 插值，不硬编码基线数值", () => {
  const { vm, model } = at(2);
  const text = allText(model);
  for (const expected of ["9.8 N", "3.92 N", "1.96 s", "2.94 N"]) {
    assert.ok(text.includes(expected), `文案含 ViewModel 数值 ${expected}`);
  }

  const mutated: FrictionTeachingViewModel = {
    ...vm,
    readings: { ...vm.readings, normalForce: 12.5 },
    boundary: {
      ...vm.boundary,
      staticSide: { ...vm.boundary.staticSide, friction: 5.5 },
      rightLimit: vm.boundary.rightLimit
        ? { ...vm.boundary.rightLimit, friction: 1.25 }
        : null,
    },
  };
  const changedText = allText(buildSolutionSteps(mutated));
  for (const expected of ["12.5 N", "5.5 N", "1.25 N"]) {
    assert.ok(changedText.includes(expected), `插值随 ViewModel 更新为 ${expected}`);
  }
  for (const stale of ["9.8 N", "3.92 N", "2.94 N"]) {
    assert.ok(!changedText.includes(stale), `旧基线数值 ${stale} 未被硬编码`);
  }
});

test("SOL-10 精简数值证据标注来源且与 ViewModel 字段严格一致", () => {
  const allowed = [
    "parameters",
    "readings",
    "boundary.staticSide",
    "boundary.rightLimit",
  ];
  for (const t of [0, tc, 2, 4]) {
    const { vm, model } = at(t);
    for (const step of model.steps) {
      assert.ok(step.values.length > 0, `${step.id} 含数值证据`);
      for (const value of step.values) {
        assert.ok(allowed.includes(value.source), `t=${t} ${value.source} 来源合法`);
        assert.ok(Number.isFinite(value.value), `t=${t} 数值有限`);
      }
    }

    const s1 = stepOf(model, "S1");
    assert.equal(s1.values.find((v) => v.label === "质量 m")?.value, cfg.mass);
    assert.equal(
      s1.values.find((v) => v.label === "重力加速度 g")?.value,
      cfg.gravity,
    );
    near(
      s1.values.find((v) => v.label === "支持力 N")!.value,
      vm.readings.normalForce,
      "S1 支持力同源",
    );

    const s4 = stepOf(model, "S4");
    const fk = s4.values.find((v) => v.label.includes("f_k"))!;
    assert.equal(fk.source, "boundary.rightLimit");
    assert.ok(vm.boundary.rightLimit, "全程保留右极限读数");
    near(fk.value, vm.boundary.rightLimit!.friction, "S4 f_k 同源");

    const s5 = stepOf(model, "S5");
    for (const [label, expected] of [
      ["当前拉力 F", vm.readings.appliedForce],
      ["当前摩擦力 f", vm.readings.friction],
      ["当前加速度 a", vm.readings.acceleration],
      ["当前速度 v", vm.readings.velocity],
      ["当前位移 x", vm.readings.position],
    ] as const) {
      const item = s5.values.find((v) => v.label === label)!;
      assert.equal(item.source, "readings");
      near(item.value, expected, `S5 ${label} 同源`);
    }
  }
});

test("SOL-11 教学表述排除错误结论与普遍化措辞", () => {
  const s2 = stepOf(at(1).model, "S2");
  assert.match(s2.explanationText, /不能写成静摩擦力始终等于最大静摩擦力/);
  assert.match(s2.explanationText, /0 ≤ f_s ≤ 3\.92 N/);

  const s4 = stepOf(at(2).model, "S4");
  assert.match(s4.conclusionText, /方向与相对运动方向相反/);
  assert.match(s4.explanationText, /不是普遍结论/);

  const s5 = stepOf(at(2).model, "S5");
  assert.match(s5.formulasText.join("\n"), /F − f_k = m·a/);
  assert.match(s5.conclusionText, /牛顿第二定律/);
});

// ---------- SOL-12~14：纯函数与边界降级 ----------

test("SOL-12 解题模型是纯函数：不改输入、无播放状态、状态映射一致", () => {
  const { snapshot, vm, model } = at(2.5);
  const inputsBefore = JSON.stringify({ result, snapshot, vm });
  const first = buildSolutionSteps(vm);
  const second = buildSolutionSteps(vm);
  assert.deepEqual(first, second, "相同输入产出相同模型");
  assert.equal(JSON.stringify({ result, snapshot, vm }), inputsBefore, "输入未被修改");

  assert.ok(!("playing" in model) && !("controller" in model) && !("timer" in model));
  near(model.time, vm.time, "模型时间同源");
  near(model.time, snapshot.time, "模型时间与 snapshot 同源");
  const statusMap = Object.fromEntries(
    model.steps.map((step) => [step.id, step.status]),
  ) as Record<SolutionStepId, SolutionStepStatus>;
  assert.deepEqual(mapSolutionStepStatuses(model.timeState), statusMap);
});

test("SOL-13 模块边界：无独立计时器、求解入口或页面副作用", () => {
  const source = readFileSync(
    new URL("../src/friction/solutionSteps.ts", import.meta.url),
    "utf8",
  );
  for (const [label, pattern] of [
    ["求解入口", /stateAt|deriveFriction|generateResult/],
    ["计时器", /setTimeout|setInterval|requestAnimationFrame|performance\.now|new Date/],
    ["DOM 访问", /document\.|window\./],
  ] as const) {
    assert.equal(pattern.test(source), false, `解题模型不含${label}`);
  }
});

test("SOL-14 右极限不可用时降级到读数来源且不崩溃", () => {
  const { vm } = at(2);
  const withoutRightLimit: FrictionTeachingViewModel = {
    ...vm,
    boundary: { ...vm.boundary, rightLimit: null },
  };
  const model = buildSolutionSteps(withoutRightLimit);
  assert.equal(model.boundary.slidingRightLimit, null);
  assert.ok(
    stepOf(model, "S4").formulasText.some((formula) => formula.includes("不可用")),
    "文案明确右极限不可用",
  );
  const fk = stepOf(model, "S4").values.find((v) => v.label.includes("f_k"))!;
  assert.equal(fk.source, "readings");
  near(fk.value, vm.readings.friction, "缺失右极限时回退到当前读数");
});
