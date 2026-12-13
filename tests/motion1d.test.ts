import assert from "node:assert/strict";
import test from "node:test";
import { createMotion1DConfig } from "../src/motion-1d/config.js";
import { generateMotion1DResult } from "../src/motion-1d/frames.js";
import { stateAt, velocityAt } from "../src/motion-1d/solver.js";
import type { Motion1DConfig } from "../src/motion-1d/types.js";

const EPS = 1e-9;

function close(actual: number, expected: number, label: string, tolerance = EPS): void {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}: expected ${expected}, got ${actual}`,
  );
}

interface StandardCase {
  id: string;
  config: Motion1DConfig;
  finalPositionM: number;
  finalVelocityMS: number;
  displacementM: number;
  distanceM: number;
  events: Array<{ timeS: number; positionM: number }>;
}

const STANDARD_CASES: StandardCase[] = [
  {
    id: "MOT004-T01",
    config: { initialPositionM: 2, initialVelocityMS: 3, accelerationMS2: 0, finalTimeS: 4 },
    finalPositionM: 14, finalVelocityMS: 3, displacementM: 12, distanceM: 12, events: [],
  },
  {
    id: "MOT004-T02",
    config: { initialPositionM: 10, initialVelocityMS: -2, accelerationMS2: 0, finalTimeS: 3 },
    finalPositionM: 4, finalVelocityMS: -2, displacementM: -6, distanceM: 6, events: [],
  },
  {
    id: "MOT004-T03",
    config: { initialPositionM: 0, initialVelocityMS: 0, accelerationMS2: 2, finalTimeS: 3 },
    finalPositionM: 9, finalVelocityMS: 6, displacementM: 9, distanceM: 9, events: [],
  },
  {
    id: "MOT004-T04",
    config: { initialPositionM: 0, initialVelocityMS: 6, accelerationMS2: -2, finalTimeS: 5 },
    finalPositionM: 5, finalVelocityMS: -4, displacementM: 5, distanceM: 13,
    events: [{ timeS: 3, positionM: 9 }],
  },
  {
    id: "MOT004-T05",
    config: { initialPositionM: 4, initialVelocityMS: -4, accelerationMS2: 2, finalTimeS: 4 },
    finalPositionM: 4, finalVelocityMS: 4, displacementM: 0, distanceM: 8,
    events: [{ timeS: 2, positionM: 0 }],
  },
  {
    id: "MOT004-T06",
    config: { initialPositionM: 1, initialVelocityMS: 2, accelerationMS2: -1, finalTimeS: 2 },
    finalPositionM: 3, finalVelocityMS: 0, displacementM: 2, distanceM: 2, events: [],
  },
  {
    id: "MOT004-T07",
    config: { initialPositionM: 5, initialVelocityMS: 0, accelerationMS2: 0, finalTimeS: 5 },
    finalPositionM: 5, finalVelocityMS: 0, displacementM: 0, distanceM: 0, events: [],
  },
  {
    id: "MOT004-T08",
    config: { initialPositionM: 0, initialVelocityMS: -3, accelerationMS2: 1, finalTimeS: 2 },
    finalPositionM: -4, finalVelocityMS: -1, displacementM: -4, distanceM: 4, events: [],
  },
  {
    id: "MOT004-T09",
    config: { initialPositionM: 0, initialVelocityMS: 1, accelerationMS2: -2, finalTimeS: 1 },
    finalPositionM: 0, finalVelocityMS: -1, displacementM: 0, distanceM: 0.5,
    events: [{ timeS: 0.5, positionM: 0.25 }],
  },
  {
    id: "MOT004-T10",
    config: { initialPositionM: 0, initialVelocityMS: 1, accelerationMS2: -2, finalTimeS: 0.5 },
    finalPositionM: 0.25, finalVelocityMS: 0, displacementM: 0.25, distanceM: 0.25, events: [],
  },
  {
    id: "MOT004-T11",
    config: { initialPositionM: 7, initialVelocityMS: -2, accelerationMS2: 3, finalTimeS: 0 },
    finalPositionM: 7, finalVelocityMS: -2, displacementM: 0, distanceM: 0, events: [],
  },
  {
    id: "MOT004-T12",
    config: { initialPositionM: 0, initialVelocityMS: -2, accelerationMS2: -1, finalTimeS: 3 },
    finalPositionM: -10.5, finalVelocityMS: -5, displacementM: -10.5, distanceM: 10.5, events: [],
  },
];

for (const item of STANDARD_CASES) {
  test(`${item.id} 解析状态、位移路程与事件符合独立预期`, () => {
    const config = createMotion1DConfig(item.config);
    const result = generateMotion1DResult(config);
    close(result.summary.finalPositionM, item.finalPositionM, `${item.id} x(T)`);
    close(result.summary.finalVelocityMS, item.finalVelocityMS, `${item.id} v(T)`);
    close(result.summary.displacementM, item.displacementM, `${item.id} 位移`);
    close(result.summary.distanceM, item.distanceM, `${item.id} 路程`);

    assert.equal(result.events.length, item.events.length, `${item.id} 事件数量`);
    result.events.forEach((event, index) => {
      close(event.timeS, item.events[index].timeS, `${item.id} 事件时间`);
      close(event.positionM, item.events[index].positionM, `${item.id} 事件位置`);
      assert.deepEqual(event.semantics, ["VELOCITY_ZERO", "DIRECTION_REVERSAL"]);
    });

    const start = stateAt(config, 0);
    close(start.positionM, config.initialPositionM, `${item.id} x(0)`);
    close(start.velocityMS, config.initialVelocityMS, `${item.id} v(0)`);
    for (const frame of result.frames) {
      close(frame.accelerationMS2, config.accelerationMS2, `${item.id} a(t)`);
      assert.ok(frame.timeS >= 0 && frame.timeS <= config.finalTimeS + EPS);
    }
    assert.ok(result.summary.distanceM >= 0);
    assert.ok(result.summary.distanceM >= Math.abs(result.summary.displacementM) - EPS);
    for (const event of result.events) {
      assert.ok(event.timeS >= 0 && event.timeS <= config.finalTimeS);
      close(stateAt(config, event.timeS).positionM, event.positionM, `${item.id} 事件位置同源`);
      const before = velocityAt(config, event.timeS - 1e-6);
      const after = velocityAt(config, event.timeS + 1e-6);
      assert.ok(before * after < 0, `${item.id} 反转前后速度符号相反`);
    }
  });
}

test("MOT-004 端点速度为零不误报内部方向反转", () => {
  const endZero = generateMotion1DResult(createMotion1DConfig({
    initialPositionM: 1, initialVelocityMS: 2, accelerationMS2: -1, finalTimeS: 2,
  }));
  assert.equal(endZero.events.length, 0);
  close(endZero.derived.stopTimeS ?? Number.NaN, 2, "结束边界速度过零候选");

  const startZero = generateMotion1DResult(createMotion1DConfig({
    initialPositionM: 0, initialVelocityMS: 0, accelerationMS2: 2, finalTimeS: 3,
  }));
  assert.equal(startZero.events.length, 0);
  close(startZero.derived.stopTimeS ?? Number.NaN, 0, "起始边界速度过零候选");
});

test("MOT-004 事件帧按精确时刻插入，不落在最近采样帧近似时刻", () => {
  const result = generateMotion1DResult(createMotion1DConfig({
    initialPositionM: 0, initialVelocityMS: 6, accelerationMS2: -2, finalTimeS: 5,
  }));
  const event = result.events[0];
  const exactFrame = result.frames.find((frame) => Math.abs(frame.timeS - event.timeS) <= EPS);
  assert.ok(exactFrame);
  assert.ok(exactFrame.eventIds.includes(event.id));
  close(exactFrame.positionM, 9, "精确事件帧位置");
});
