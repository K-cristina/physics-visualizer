import assert from "node:assert/strict";
import test from "node:test";
import { createMotionVerticalConfig } from "../src/motion-vertical/config.js";
import { generateMotionVerticalResult } from "../src/motion-vertical/frames.js";
import { stateAt, terminalTimeS } from "../src/motion-vertical/solver.js";
import type { MotionVerticalConfig, MotionVerticalEventType } from "../src/motion-vertical/types.js";

const EPS = 1e-9;

function close(actual: number, expected: number, label: string, tolerance = EPS): void {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}: expected ${expected}, got ${actual}`,
  );
}

interface StandardCase {
  id: string;
  config: MotionVerticalConfig;
  durationS: number;
  finalVelocityMS: number;
  maxHeightM: number;
  topTimeS: number | null;
  returnTimeS: number | null;
  eventTypes: MotionVerticalEventType[];
}

const STANDARD_CASES: StandardCase[] = [
  {
    id: "V01",
    config: { scene: "FREE_FALL", initialHeightM: 20, groundHeightM: 0, gravityMS2: 10, initialVelocityMS: 0 },
    durationS: 2,
    finalVelocityMS: -20,
    maxHeightM: 20,
    topTimeS: null,
    returnTimeS: null,
    eventTypes: ["RELEASE", "GROUND_IMPACT"],
  },
  {
    id: "V02",
    config: { scene: "FREE_FALL", initialHeightM: 45, groundHeightM: 5, gravityMS2: 10, initialVelocityMS: 0 },
    durationS: Math.sqrt(8),
    finalVelocityMS: -Math.sqrt(800),
    maxHeightM: 45,
    topTimeS: null,
    returnTimeS: null,
    eventTypes: ["RELEASE", "GROUND_IMPACT"],
  },
  {
    id: "V03",
    config: { scene: "VERTICAL_UPWARD_THROW", initialHeightM: 0, groundHeightM: 0, gravityMS2: 10, initialVelocityMS: 20 },
    durationS: 4,
    finalVelocityMS: -20,
    maxHeightM: 20,
    topTimeS: 2,
    returnTimeS: 4,
    eventTypes: ["THROW", "MAX_HEIGHT", "RETURN_TO_INITIAL_HEIGHT", "GROUND_IMPACT"],
  },
  {
    id: "V04",
    config: { scene: "VERTICAL_UPWARD_THROW", initialHeightM: 5, groundHeightM: 0, gravityMS2: 10, initialVelocityMS: 10 },
    durationS: 1 + Math.sqrt(2),
    finalVelocityMS: -10 * Math.sqrt(2),
    maxHeightM: 10,
    topTimeS: 1,
    returnTimeS: 2,
    eventTypes: ["THROW", "MAX_HEIGHT", "RETURN_TO_INITIAL_HEIGHT", "GROUND_IMPACT"],
  },
  {
    id: "V05",
    config: { scene: "VERTICAL_UPWARD_THROW", initialHeightM: 15, groundHeightM: 5, gravityMS2: 10, initialVelocityMS: 10 },
    durationS: 1 + Math.sqrt(3),
    finalVelocityMS: -10 * Math.sqrt(3),
    maxHeightM: 20,
    topTimeS: 1,
    returnTimeS: 2,
    eventTypes: ["THROW", "MAX_HEIGHT", "RETURN_TO_INITIAL_HEIGHT", "GROUND_IMPACT"],
  },
  {
    id: "V06",
    config: { scene: "VERTICAL_UPWARD_THROW", initialHeightM: 0, groundHeightM: 0, gravityMS2: 10, initialVelocityMS: 1e-4 },
    durationS: 2e-5,
    finalVelocityMS: -1e-4,
    maxHeightM: 5e-10,
    topTimeS: 1e-5,
    returnTimeS: 2e-5,
    eventTypes: ["THROW", "MAX_HEIGHT", "RETURN_TO_INITIAL_HEIGHT", "GROUND_IMPACT"],
  },
];

for (const item of STANDARD_CASES) {
  test(`MOT005-${item.id} 解析模型、事件与终止状态符合独立预期`, () => {
    const config = createMotionVerticalConfig(item.config);
    const result = generateMotionVerticalResult(config);

    close(terminalTimeS(config), item.durationS, `${item.id} T`, 1e-8);
    close(result.derived.durationS, item.durationS, `${item.id} derived T`, 1e-8);
    close(result.summary.finalHeightM, config.groundHeightM, `${item.id} y(T)`, 1e-7);
    close(result.summary.finalVelocityMS, item.finalVelocityMS, `${item.id} v(T)`, 1e-7);
    close(result.derived.maxHeightM, item.maxHeightM, `${item.id} y_top`, 1e-9);
    if (item.topTimeS === null) {
      assert.equal(result.derived.topTimeS, null);
    } else {
      close(result.derived.topTimeS ?? Number.NaN, item.topTimeS, `${item.id} t_top`, 1e-9);
    }
    if (item.returnTimeS === null) {
      assert.equal(result.derived.returnTimeS, null);
    } else {
      close(result.derived.returnTimeS ?? Number.NaN, item.returnTimeS, `${item.id} t_return`, 1e-9);
    }

    assert.deepEqual(result.events.map((event) => event.type), item.eventTypes);
    for (const event of result.events) {
      assert.ok(event.timeS >= 0 && event.timeS <= item.durationS + 1e-9);
      close(event.heightM, stateAt(config, event.timeS).heightM, `${item.id} 事件高度同源`, 1e-8);
    }
    for (const frame of result.frames) {
      assert.ok(frame.timeS >= 0 && frame.timeS <= item.durationS + 1e-9);
      close(frame.accelerationMS2, -config.gravityMS2, `${item.id} a(t)=-g`, 1e-12);
      assert.ok(frame.heightM >= config.groundHeightM - 1e-7);
    }
  });
}

test("MOT005-V13 上升、最高点、下降与返回阶段的阶段文案和方向一致", () => {
  const config = createMotionVerticalConfig({
    scene: "VERTICAL_UPWARD_THROW",
    initialHeightM: 5,
    groundHeightM: 0,
    gravityMS2: 10,
    initialVelocityMS: 10,
  });
  const result = generateMotionVerticalResult(config);
  const atRise = stateAt(config, 0.5);
  const atTop = stateAt(config, 1);
  const atFall = stateAt(config, 1.5);
  const atReturn = stateAt(config, 2);

  assert.equal(atRise.phase, "UPWARD_DECELERATION");
  assert.equal(atRise.direction, 1);
  assert.ok(atRise.velocityMS > 0);
  assert.equal(atTop.phase, "TOP_INSTANT_REST");
  assert.equal(atTop.velocityMS, 0);
  assert.equal(atTop.accelerationMS2, -10);
  assert.equal(atFall.phase, "DOWNWARD_ACCELERATION");
  assert.equal(atFall.direction, -1);
  assert.ok(atFall.velocityMS < 0);
  assert.equal(atReturn.phase, "DOWNWARD_ACCELERATION");
  close(atReturn.heightM, config.initialHeightM, "返回初始高度");
  assert.ok(result.events.some((event) => event.type === "MAX_HEIGHT"));
  assert.ok(result.events.some((event) => event.type === "RETURN_TO_INITIAL_HEIGHT"));
});

test("MOT005-V14 播放严格终止于 T，地面以下无有效帧", () => {
  const config = createMotionVerticalConfig({
    scene: "VERTICAL_UPWARD_THROW",
    initialHeightM: 0,
    groundHeightM: 0,
    gravityMS2: 10,
    initialVelocityMS: 20,
  });
  const result = generateMotionVerticalResult(config);
  assert.equal(result.events.filter((event) => event.type === "GROUND_IMPACT").length, 1);
  for (const frame of result.frames) {
    assert.ok(frame.heightM >= config.groundHeightM - 1e-9);
  }
  close(result.frames[result.frames.length - 1].timeS, result.derived.durationS, "末帧时间");
  close(result.frames[result.frames.length - 1].heightM, config.groundHeightM, "末帧高度");
});

test("MOT005-V03 返回初始高度与地面到达同刻时保留两个事件语义", () => {
  const result = generateMotionVerticalResult(createMotionVerticalConfig({
    scene: "VERTICAL_UPWARD_THROW",
    initialHeightM: 0,
    groundHeightM: 0,
    gravityMS2: 10,
    initialVelocityMS: 20,
  }));
  const returned = result.events.find((event) => event.type === "RETURN_TO_INITIAL_HEIGHT");
  const ground = result.events.find((event) => event.type === "GROUND_IMPACT");
  assert.ok(returned);
  assert.ok(ground);
  assert.equal(returned?.timeS, ground?.timeS);
  assert.equal(returned?.heightM, ground?.heightM);
  assert.notDeepEqual(returned?.semantics, ground?.semantics);
});
