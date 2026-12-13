import assert from "node:assert/strict";
import test from "node:test";
import { createMotionPursuitConfig } from "../src/motion-pursuit/config.js";
import { frameAt, generateMotionPursuitResult } from "../src/motion-pursuit/frames.js";
import { stateAt } from "../src/motion-pursuit/solver.js";
import type {
  MotionPursuitConfig,
  MotionPursuitEventType,
} from "../src/motion-pursuit/types.js";

function close(actual: number, expected: number, label: string, tolerance = 1e-9): void {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}: expected ${expected}, got ${actual}`,
  );
}

interface StandardCase {
  id: string;
  a: [number, number, number];
  b: [number, number, number];
  t1: number;
  checkTime: number;
  expected: {
    xA: number;
    xB: number;
    r: number;
    vr: number;
    d: number;
  };
  events: Array<[MotionPursuitEventType, number]>;
  continuous?: "CONSTANT_SEPARATION" | "CONTINUOUS_COINCIDENCE";
}

const STANDARD_CASES: StandardCase[] = [
  {
    id: "TEST-01",
    a: [0, 2, 0],
    b: [5, 2, 0],
    t1: 4,
    checkTime: 2,
    expected: { xA: 4, xB: 9, r: 5, vr: 0, d: 5 },
    events: [],
    continuous: "CONSTANT_SEPARATION",
  },
  {
    id: "TEST-02",
    a: [0, 4, 0],
    b: [10, 2, 0],
    t1: 6,
    checkTime: 2,
    expected: { xA: 8, xB: 14, r: 6, vr: -2, d: 6 },
    events: [
      ["MEETING", 5],
      ["DISTANCE_MINIMUM", 5],
    ],
  },
  {
    id: "TEST-03",
    a: [0, 3, 0],
    b: [10, -1, 0],
    t1: 4,
    checkTime: 1,
    expected: { xA: 3, xB: 9, r: 6, vr: -4, d: 6 },
    events: [
      ["MEETING", 2.5],
      ["DISTANCE_MINIMUM", 2.5],
    ],
  },
  {
    id: "TEST-04",
    a: [0, 0, 0],
    b: [10, 4, -2],
    t1: 4,
    checkTime: 2,
    expected: { xA: 0, xB: 14, r: 14, vr: 0, d: 14 },
    events: [
      ["RELATIVE_VELOCITY_ZERO", 2],
      ["DISTANCE_MAXIMUM", 2],
    ],
  },
  {
    id: "TEST-05",
    a: [0, 0, 0],
    b: [1, -2, 2],
    t1: 2,
    checkTime: 1,
    expected: { xA: 0, xB: 0, r: 0, vr: 0, d: 0 },
    events: [
      ["MEETING", 1],
      ["RELATIVE_VELOCITY_ZERO", 1],
      ["DISTANCE_MINIMUM", 1],
    ],
  },
  {
    id: "TEST-06",
    a: [0, 0, 0],
    b: [3, -4, 2],
    t1: 4,
    checkTime: 2,
    expected: { xA: 0, xB: -1, r: -1, vr: 0, d: 1 },
    events: [
      ["MEETING", 1],
      ["DISTANCE_MINIMUM", 1],
      ["RELATIVE_VELOCITY_ZERO", 2],
      ["DISTANCE_MAXIMUM", 2],
      ["MEETING", 3],
      ["DISTANCE_MINIMUM", 3],
    ],
  },
  {
    id: "TEST-07",
    a: [0, 1, 0],
    b: [0, -1, 0],
    t1: 3,
    checkTime: 1,
    expected: { xA: 1, xB: -1, r: -2, vr: -2, d: 2 },
    events: [["MEETING", 0]],
  },
  {
    id: "TEST-08",
    a: [2, 1, 0],
    b: [2, 1, 0],
    t1: 5,
    checkTime: 2,
    expected: { xA: 4, xB: 4, r: 0, vr: 0, d: 0 },
    events: [],
    continuous: "CONTINUOUS_COINCIDENCE",
  },
  {
    id: "TEST-09",
    a: [0, 0, 0],
    b: [5, 2, 2],
    t1: 3,
    checkTime: 1,
    expected: { xA: 0, xB: 8, r: 8, vr: 4, d: 8 },
    events: [],
  },
  {
    id: "TEST-10",
    a: [0, 0, 0],
    b: [8, -2, 0],
    t1: 4,
    checkTime: 2,
    expected: { xA: 0, xB: 4, r: 4, vr: -2, d: 4 },
    events: [["MEETING", 4]],
  },
];

function makeConfig(item: StandardCase): MotionPursuitConfig {
  return createMotionPursuitConfig({
    finalTimeS: item.t1,
    bodyA: { positionM: item.a[0], velocityMS: item.a[1], accelerationMS2: item.a[2] },
    bodyB: { positionM: item.b[0], velocityMS: item.b[1], accelerationMS2: item.b[2] },
  });
}

for (const item of STANDARD_CASES) {
  test(`${item.id} 解析状态、相对量与事件符合独立预期`, () => {
    const config = makeConfig(item);
    const result = generateMotionPursuitResult(config);
    const state = stateAt(config, item.checkTime);
    close(state.bodyA.positionM, item.expected.xA, `${item.id} x_A`);
    close(state.bodyB.positionM, item.expected.xB, `${item.id} x_B`);
    close(state.relativePositionM, item.expected.r, `${item.id} r`);
    close(state.relativeVelocityMS, item.expected.vr, `${item.id} v_r`);
    close(state.distanceM, item.expected.d, `${item.id} d`);

    const actual = result.events.map((event) => [event.type, event.timeS] as [MotionPursuitEventType, number]);
    assert.deepEqual(actual, item.events, `${item.id} 事件类型与时间`);
    if (item.continuous) {
      assert.equal(result.continuousStates.length, 1, `${item.id} 持续状态数量`);
      assert.equal(result.continuousStates[0].type, item.continuous);
    } else {
      assert.equal(result.continuousStates.length, 0, `${item.id} 不应有持续状态`);
    }

    for (let i = 1; i < result.events.length; i += 1) {
      assert.ok(result.events[i].timeS >= result.events[i - 1].timeS, `${item.id} 事件按时间排序`);
    }
    const ids = result.events.map((event) => event.id);
    assert.equal(new Set(ids).size, ids.length, `${item.id} 事件 ID 唯一`);
  });
}

test("MOT-003-STD-001 事件时刻可由精确帧定位，不依赖最近采样帧", () => {
  const config = createMotionPursuitConfig({
    finalTimeS: 6,
    bodyA: { positionM: 0, velocityMS: 4, accelerationMS2: 0 },
    bodyB: { positionM: 10, velocityMS: 2, accelerationMS2: 0 },
  });
  const result = generateMotionPursuitResult(config);
  const meeting = result.events.find((event) => event.type === "MEETING");
  assert.ok(meeting);
  const frame = frameAt(result, meeting.timeS);
  close(frame.relativePositionM, 0, "精确相遇帧 r");
  close(frame.distanceM, 0, "精确相遇帧 d");
  assert.ok(frame.eventIds.includes(meeting.id));
});

test("MOT-003-STD-001 距离最小值与相遇事件关联", () => {
  const config = createMotionPursuitConfig();
  const result = generateMotionPursuitResult(config);
  const meeting = result.events.find((event) => event.type === "MEETING");
  const minimum = result.events.find((event) => event.type === "DISTANCE_MINIMUM");
  assert.ok(meeting);
  assert.ok(minimum);
  assert.ok(minimum.relatedEventIds.includes(meeting.id));
  close(minimum.distanceM, 0, "相遇点距离最小值");
});
