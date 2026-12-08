/**
 * 答案取值词汇测试
 *
 * 覆盖 state_q / scalar / body_state 三种新增来源，以及"取末帧"和"取事件帧"
 * 两种时点。真实仿真的垂直切片在 p1b-spring / p1b-rope 测试里验证。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { solveTargets, ProblemSolveError } from "../src/problem/solve.js";
import type { TargetIR } from "../src/problem/types.js";
import type {
  ModelBody,
  ModelOutputDef,
  ModelPhysicsState,
  ModelSimulationResult,
} from "../src/model/types.js";
import type { ProblemIR } from "../src/problem/types.js";

function body(id: string, x: number, y: number): ModelBody {
  return {
    id,
    mass: 1,
    position: { x, y },
    velocity: { x: 3, y: 4 },
    acceleration: { x: 0, y: -10 },
  };
}

const frameAt = (
  time: number,
  q: Record<string, number>,
  scalars: Record<string, number>,
  bodies?: Record<string, ModelBody>,
): ModelPhysicsState => ({
  time,
  body: bodies?.A ?? body("A", 0, 0),
  stageId: time === 0 ? "approach" : "rest",
  q,
  activeConstraints: [],
  forces: {},
  scalars,
  ...(bodies ? { bodies } : {}),
});

const result: ModelSimulationResult = {
  frames: [
    frameAt(0, { x: 0.1, T: 2 }, { T: 2 }),
    frameAt(
      1,
      { x: 0.2, T: 3 },
      { T: 3, vABefore: -10, vBBefore: 10 },
      { A: body("A", 1, 2), B: body("B", -1, -2) },
    ),
  ],
  events: [
    {
      id: "event.collision",
      type: "COLLISION",
      time: 1,
      position: { x: 1, y: 2 },
      velocity: { x: 0, y: 0 },
      previousStage: "approach",
      nextStage: "rest",
    },
  ],
  meta: { dt: 0.001, duration: 1, solver: "fixture", tolerance: {} },
};

function irOf(...targets: TargetIR[]): ProblemIR {
  return {
    frame: { origin: { x: 0, y: 0 } },
    targets,
  } as unknown as ProblemIR;
}

function target(id: string): TargetIR {
  return { id, label: id, unit: "m" };
}

test("OS-1 state_q / scalar / body_state 默认取末帧", () => {
  const outputs: ModelOutputDef[] = [
    { id: "extension", label: "伸长量", unit: "m", source: { kind: "state_q", key: "x" } },
    { id: "tension", label: "张力", unit: "N", source: { kind: "scalar", key: "T" } },
    {
      id: "bodyA_speed",
      label: "A 的速率",
      unit: "m/s",
      source: { kind: "body_state", bodyId: "A", field: "velocity" },
    },
    {
      id: "bodyB_x",
      label: "B 的横坐标",
      unit: "m",
      source: { kind: "body_state", bodyId: "B", field: "position", component: "x" },
    },
  ];
  const answers = solveTargets(
    irOf(target("extension"), target("tension"), target("bodyA_speed"), target("bodyB_x")),
    outputs,
    result,
  );
  assert.equal(answers[0].value, 0.2);
  assert.equal(answers[1].value, 3);
  assert.equal(answers[2].value, 5);
  assert.equal(answers[3].value, -1);
  assert.match(answers[0].basis, /末帧 q\.x/);
  assert.match(answers[2].basis, /A\.velocity\.magnitude/);
});

test("OS-2 指定 eventType 时从事件帧取值，含事件 action 写入的标量", () => {
  const outputs: ModelOutputDef[] = [
    {
      id: "deformation",
      label: "事件时形变",
      unit: "m",
      source: { kind: "state_q", key: "x", eventType: "COLLISION" },
    },
    {
      id: "before",
      label: "碰撞前速度",
      unit: "m/s",
      source: { kind: "scalar", key: "vABefore", eventType: "COLLISION" },
    },
  ];
  const answers = solveTargets(irOf(target("deformation"), target("before")), outputs, result);
  assert.equal(answers[0].value, 0.2);
  assert.equal(answers[1].value, -10);
  assert.match(answers[1].basis, /COLLISION@t=1 scalars\.vABefore=-10/);
});

test("OS-3 缺失字段与缺失事件分别报出可区分的原因", () => {
  assert.throws(
    () =>
      solveTargets(
        irOf(target("missing")),
        [{ id: "missing", label: "缺字段", unit: "", source: { kind: "scalar", key: "nope" } }],
        result,
      ),
    (error: unknown) => error instanceof ProblemSolveError && error.reason === "missing_value",
  );
  assert.throws(
    () =>
      solveTargets(
        irOf(target("missing")),
        [
          {
            id: "missing",
            label: "缺事件",
            unit: "",
            source: { kind: "scalar", key: "T", eventType: "NOT_EXIST" },
          },
        ],
        result,
      ),
    (error: unknown) => error instanceof ProblemSolveError && error.reason === "missing_event",
  );
});

test("OS-4 单体场景 body_state 回退到 state.body，加速度仍取模长", () => {
  const outputs: ModelOutputDef[] = [
    {
      id: "acc",
      label: "加速度大小",
      unit: "m/s^2",
      source: { kind: "body_state", bodyId: "A", field: "acceleration" },
    },
  ];
  const single = { ...result, frames: [result.frames[0]] };
  const [answer] = solveTargets(irOf(target("acc")), outputs, single);
  assert.equal(answer.value, 10);
});
