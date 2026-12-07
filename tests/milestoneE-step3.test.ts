import assert from "node:assert/strict";
import test from "node:test";
import { locateEventTime as legacyLocateEventTime } from "../src/physics/eventSystem.js";
import type { InclineVars, StepResult } from "../src/physics/types.js";
import {
  buildEvent,
  createEventProbe,
  estimateEventTime,
  eventShouldTrigger,
  locateEventTime,
} from "../src/model/eventSystem.js";
import type {
  ModelContext,
  ModelEventModel,
  ModelPhysicsState,
} from "../src/model/types.js";

function stateAt(time: number, stageId: string): ModelPhysicsState {
  return {
    time,
    body: {
      id: "block_001",
      mass: 1,
      position: { x: 0, y: 0 },
      velocity: { x: 0, y: 0 },
      acceleration: { x: 0, y: 0 },
    },
    stageId,
    q: {},
    activeConstraints: [],
    forces: { gravity: { x: 0, y: -9.8 } },
    scalars: {},
  };
}

function eventDefinition(
  overrides: Partial<ModelEventModel> = {},
): ModelEventModel {
  return {
    id: "event.detach",
    type: "DETACH_TRACK",
    priority: 30,
    fromStages: ["circular"],
    guard: () => true,
    condition: () => true,
    locate: (probe, h) => locateEventTime(probe, h),
    action: () => ({}),
    ...overrides,
  };
}

test("E3-1 参数化二分定位与旧实现结果一致", () => {
  const threshold = 0.37;

  const modelProbe = createEventProbe(
    (h) => ({ q: { t: h }, state: stateAt(h, "circular") }),
    (result) => result.q.t >= threshold,
  );

  const legacyProbe = {
    integrate: (h: number) => ({
      vars: { s: h, v: 0 },
      state: {
        time: h,
        position: { x: 0, y: 0 },
        velocity: { x: 0, y: 0 },
        acceleration: { x: 0, y: 0 },
        stage: "circular" as const,
        forces: { gravity: { x: 0, y: -9.8 } },
      },
    }),
    hasEvent: (result: StepResult) =>
      (result.vars as InclineVars).s >= threshold,
  };

  const legacyResult = legacyLocateEventTime(legacyProbe, 1);
  const modelResult = locateEventTime(modelProbe, 1);

  assert.equal(modelResult, legacyResult);
  assert.ok(Math.abs(modelResult - threshold) < 1e-14);

  const noEventProbe = createEventProbe(
    (h) => ({ q: { t: h }, state: stateAt(h, "circular") }),
    () => false,
  );
  assert.equal(locateEventTime(noEventProbe, 1), 1);

  console.log(
    `  [E3-1] legacy=${legacyResult.toFixed(15)} model=${modelResult.toFixed(15)} threshold=${threshold}`,
  );
});

test("E3-2 事件记录构建保持旧格式", () => {
  const before = stateAt(1, "circular");
  before.body.position = { x: 1, y: 2 };
  before.body.velocity = { x: 3, y: 4 };

  const at = stateAt(1.2, "projectile");
  at.body.position = { x: 5, y: 6 };
  at.body.velocity = { x: 7, y: 8 };

  const built = buildEvent(eventDefinition(), before, at, 2);

  assert.deepEqual(built, {
    id: "DETACH_TRACK_2",
    type: "DETACH_TRACK",
    time: 1.2,
    position: { x: 5, y: 6 },
    velocity: { x: 7, y: 8 },
    previousStage: "circular",
    nextStage: "projectile",
  });

  console.log(`  [E3-2] id=${built.id} ${built.previousStage} → ${built.nextStage}`);
});

test("E3-3 guard 与 condition 组合决定是否触发", () => {
  const ctx: ModelContext = {
    time: 0,
    state: stateAt(0, "circular"),
    scene: {} as never,
    q: {},
    geometry: {},
  };

  const always = eventDefinition();
  const blocked = eventDefinition({ guard: () => false });

  assert.equal(eventShouldTrigger(always, ctx), true);
  assert.equal(eventShouldTrigger(blocked, ctx), false);
  assert.equal(estimateEventTime(always, ctx), Number.POSITIVE_INFINITY);
  assert.equal(
    estimateEventTime(eventDefinition({ estimateTime: () => 0.5 }), ctx),
    0.5,
  );

  console.log("  [E3-3] guard+condition 与 estimateTime 均按模型接口返回");
});
